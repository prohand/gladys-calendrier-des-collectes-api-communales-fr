// -----------------------------------------------------------------------------
// The collection schedule of the household: rules fetched from the metropolis
// portal (cloud), rules typed by the user (local), and the dates computed from
// both.
//
// The last fetched rules are kept in /data (the only writable volume of the
// container): after a restart without network, the schedule is still known.
// The network is only needed to (re)read the rules, every `refresh_hours`.
// -----------------------------------------------------------------------------

import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { createLogger } from '@gladysassistant/integration-sdk';
import { STREAMS, manualRule, remoteKey } from './config.js';
import { addDays, collectionDates, daysBetween, parseRule } from './schedule.js';
import { CollectionError } from './sources/http.js';
import { fetchRemoteRules } from './sources/index.js';

const logger = createLogger({ name: 'collections' });

const HOUR_MS = 60 * 60 * 1000;

// After a failed refresh, retry sooner than the normal interval.
const RETRY_AFTER_ERROR_MS = HOUR_MS;

// How far ahead the dates are computed (widget, next collection of a rare stream).
export const HORIZON_DAYS = 400;

function emptyState(key = null) {
  return {
    key, // remoteKey(config) the remote rules belong to
    source: null, // key of the source that answered
    location: null, // { label, citycode, city } of the geocoded address
    streams: {}, // { [stream]: { rule, area, note? } }, rules as published
    fetched_at: null, // ms of the last successful refresh
    attempted_at: null, // ms of the last refresh attempt
    error: null, // { reason, message } of the last failed refresh
    fired: [], // scene events already fired: `${date}|${trigger}|${stream}`
  };
}

/**
 * JSON file storage under /data. Failures are logged, never thrown: the
 * schedule works without persistence, it is only re-fetched after a restart.
 */
export function createFileStorage(file) {
  return {
    async load() {
      try {
        return JSON.parse(await readFile(file, 'utf8'));
      } catch (err) {
        if (err.code !== 'ENOENT') {
          logger.warn(`Cannot read ${file}: ${err.message}`);
        }
        return null;
      }
    },
    async save(state) {
      try {
        await mkdir(dirname(file), { recursive: true });
        // Write then rename: a crash never leaves a truncated file behind.
        await writeFile(`${file}.tmp`, JSON.stringify(state));
        await rename(`${file}.tmp`, file);
      } catch (err) {
        logger.warn(`Cannot write ${file}: ${err.message}`);
      }
    },
  };
}

export class CollectionService {
  /**
   * @param {{ fetchImpl?: typeof fetch, storage?: { load(): Promise<object|null>, save(state: object): Promise<void> } | null }} options
   */
  constructor({ fetchImpl = globalThis.fetch, storage = null } = {}) {
    this.fetchImpl = fetchImpl;
    this.storage = storage;
    this.state = emptyState();
    this.inFlight = null;
  }

  async load() {
    const stored = await this.storage?.load();
    if (stored && typeof stored === 'object' && stored.streams) {
      this.state = { ...emptyState(), ...stored };
    }
  }

  async save() {
    await this.storage?.save(this.state);
  }

  /**
   * Follow a configuration change: rules fetched for another address or source
   * are dropped. Resolves true when a new fetch is needed.
   */
  async applyConfig(config) {
    const key = remoteKey(config);
    if (this.state.key === key) {
      return false;
    }
    this.state = { ...emptyState(key), fired: this.state.fired };
    await this.save();
    return true;
  }

  isRefreshDue(config, nowMs) {
    if (config.source === 'manual') {
      return false;
    }
    const last = this.state.attempted_at;
    if (last === null || this.state.key !== remoteKey(config)) {
      return true;
    }
    const interval = this.state.error ? RETRY_AFTER_ERROR_MS : config.refresh_hours * HOUR_MS;
    return nowMs - last >= interval;
  }

  /**
   * Read the rules again from the portal. Resolves
   *   { ok: true, changes: [{ stream, previous, current }], recovered }
   * or { ok: false, error: { reason, message }, errorStarted }:
   * `errorStarted` is true on the first failure after a success, the moment
   * to tell the user once (not at every retry). Concurrent calls share one
   * request.
   */
  refresh(config, nowMs = Date.now()) {
    this.inFlight ??= this.doRefresh(config, nowMs).finally(() => {
      this.inFlight = null;
    });
    return this.inFlight;
  }

  async doRefresh(config, nowMs) {
    await this.applyConfig(config);
    if (config.source === 'manual') {
      this.state.error = null;
      return { ok: true, changes: [], recovered: false };
    }
    this.state.attempted_at = nowMs;
    const hadError = this.state.error !== null;
    let result;
    try {
      result = await fetchRemoteRules(
        { address: config.address, source: config.source, side: config.street_side },
        this.fetchImpl,
      );
    } catch (err) {
      const reason = err instanceof CollectionError ? err.reason : 'source_error';
      // Never log the address: the message only names the failing step.
      logger.warn(`Schedule refresh failed (${reason}): ${err.message}`);
      this.state.error = { reason, message: err.message };
      await this.save();
      return { ok: false, error: this.state.error, errorStarted: !hadError };
    }

    const changes = [];
    for (const stream of STREAMS) {
      const previous = this.state.streams[stream]?.rule ?? null;
      const current = result.streams[stream]?.rule ?? null;
      // A first fetch is not a change; a rule that disappears is one.
      if (previous !== null && previous !== current) {
        changes.push({ stream, previous, current: current ?? '' });
      }
    }
    const { label, citycode, city } = result.location;
    this.state = {
      ...this.state,
      source: result.source,
      location: { label, citycode, city },
      streams: result.streams,
      fetched_at: nowMs,
      error: null,
    };
    await this.save();
    logger.info(
      `Schedule refreshed from ${result.source}: ${Object.keys(result.streams).join(', ')}`,
    );
    return { ok: true, changes, recovered: hadError };
  }

  /**
   * The rule in force for every stream: the manual rule when the user typed
   * one (it corrects the portal), else the rule of the portal.
   * `{ [stream]: { text, rule, origin: 'manual' | 'source', area?, note? } | null }`
   */
  rules(config) {
    const remote = config.source === 'manual' ? {} : this.state.streams;
    return Object.fromEntries(
      STREAMS.map((stream) => {
        const manual = manualRule(config, stream);
        if (manual) {
          return [stream, { text: manual, rule: parseRule(manual), origin: 'manual' }];
        }
        const published = remote[stream];
        if (published) {
          return [
            stream,
            {
              ...published,
              text: published.rule,
              rule: parseRule(published.rule, { side: config.street_side }),
              origin: 'source',
            },
          ];
        }
        return [stream, null];
      }),
    );
  }

  /**
   * The collection days from `today` (included) over `days` days, grouped by
   * date: `[{ date, days_until, streams: ['household', 'glass'] }]`.
   */
  upcoming(config, today, days = 60) {
    const options = { holidays: config.holidays, excluded: config.excludedDates };
    const byDate = new Map();
    for (const [stream, entry] of Object.entries(this.rules(config))) {
      if (!entry?.rule) {
        continue;
      }
      for (const date of collectionDates(entry.rule, today, days, options)) {
        if (!byDate.has(date)) {
          byDate.set(date, []);
        }
        byDate.get(date).push(stream);
      }
    }
    return [...byDate.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, streams]) => ({
        date,
        days_until: daysBetween(today, date),
        streams: STREAMS.filter((stream) => streams.includes(stream)),
      }));
  }

  /** The next collection of every stream: `{ [stream]: { date, days_until } | null }`. */
  nextByStream(config, today) {
    const next = Object.fromEntries(STREAMS.map((stream) => [stream, null]));
    for (const day of this.upcoming(config, today, HORIZON_DAYS)) {
      for (const stream of day.streams) {
        next[stream] ??= { date: day.date, days_until: day.days_until };
      }
    }
    return next;
  }

  /** Remember a fired scene event, so a restart in the same hour does not repeat it. */
  hasFired(id) {
    return this.state.fired.includes(id);
  }

  async markFired(ids, today) {
    const oldest = addDays(today, -2);
    // Ids start with their date: forget the ones older than two days.
    this.state.fired = [...this.state.fired, ...ids].filter((id) => id.slice(0, 10) >= oldest);
    await this.save();
  }
}
