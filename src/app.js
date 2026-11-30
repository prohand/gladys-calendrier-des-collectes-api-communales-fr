// -----------------------------------------------------------------------------
// The integration, wired to the SDK.
//
// createIntegration(gladys) registers every handler (to call before
// connect()) and runs the minute tick that:
//   1. re-reads the rules from the portal every `refresh_hours` (cloud);
//   2. publishes the days until the next collections when they change (local);
//   3. fires the reminder scene triggers at the configured hours.
//
// It takes the gladys client as a parameter, so the tests drive it with the
// SDK's fake Gladys (createFakeGladys) and a fixed clock, without network.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { CollectionService } from './collections.js';
import { STREAMS, normalizeConfig } from './config.js';
import { buildDiscoveredDevices } from './devices/index.js';
import { TRIGGERS, collectionSchedule } from './devices/collectionSchedule.js';
import {
  ERROR_TEXTS,
  STREAM_LABELS,
  TEXTS,
  formatDate,
  pick,
  reminderMessage,
  streamList,
  translate,
} from './i18n.js';
import { addDays, parisNow } from './schedule.js';
import { SCENE_ACTIONS } from './scenes.js';
import { SOURCES } from './sources/index.js';
import { WIDGETS, refreshWidgets } from './widgets.js';

const logger = createLogger({ name: 'app' });

const TICK_MS = 60_000;

// Keys of the manifest `actions` (buttons of the Configuration screen).
export const ACTIONS = { CHECK_SCHEDULE: 'check_schedule' };

// A stable value is re-sent this often, so it stays recently dated in Gladys.
const STATE_HEARTBEAT_MS = 6 * 60 * 60 * 1000;

/**
 * The summary shown under the "Check the schedule" button: where the rules
 * come from and the next date of every stream.
 */
export function describeSchedule(ctx) {
  const { config, service } = ctx;
  const rules = service.rules(config);
  const next = service.nextByStream(config, ctx.today());
  const error = service.state.error;
  return translate((language) => {
    const lines = [];
    if (config.source !== 'manual' && service.state.location) {
      const sourceName = SOURCES[service.state.source]?.name ?? '';
      lines.push(`${service.state.location.label} (${sourceName})`);
    } else if (config.source === 'manual') {
      lines.push(pick(TEXTS.manual, language));
    }
    if (error && config.source !== 'manual') {
      lines.push(pick(ERROR_TEXTS[error.reason], language));
    }
    for (const stream of STREAMS) {
      const label = pick(STREAM_LABELS[stream], language);
      const rule = rules[stream];
      const when = next[stream]
        ? formatDate(next[stream].date, language)
        : pick(TEXTS.noRule, language);
      const night = rule?.note === 'night' ? ` (${pick(TEXTS.night, language)})` : '';
      lines.push(rule ? `${label}: ${rule.text} → ${when}${night}` : `${label}: ${when}`);
    }
    return lines.join('\n');
  });
}

/**
 * @param {import('@gladysassistant/integration-sdk').GladysIntegration} gladys
 * @param {{ service?: CollectionService, clock?: () => Date, tickMs?: number | null }} options
 *   `tickMs: null` disables the timer (the tests call tick() themselves).
 */
export function createIntegration(gladys, options = {}) {
  const service = options.service ?? new CollectionService();
  const clock = options.clock ?? (() => new Date());
  const tickMs = options.tickMs === undefined ? TICK_MS : options.tickMs;

  let config = normalizeConfig();
  let timer = null;
  let loaded = false;
  let lastDay = null;

  // What the scene actions and the widgets receive.
  const ctx = {
    gladys,
    service,
    get config() {
      return config;
    },
    today: () => parisNow(clock()).date,
    refresh: (refreshOptions) => refresh(refreshOptions),
  };

  async function publishDevices() {
    await gladys.publishDiscoveredDevices(buildDiscoveredDevices(gladys, config));
  }

  async function publishStates() {
    const states = collectionSchedule.buildStates(
      gladys,
      service.nextByStream(config, ctx.today()),
    );
    if (states.length > 0) {
      await gladys.publishChangedStates(states, { heartbeat: STATE_HEARTBEAT_MS });
    }
  }

  // Application-level status, shown in the Configuration screen.
  async function reportConnection() {
    const error = service.state.error;
    if (config.source !== 'manual' && error) {
      await gladys.setConnectionStatus(false, ERROR_TEXTS[error.reason]);
    } else {
      await gladys.setConnectionStatus(true);
    }
  }

  async function fireSceneEvent(key, data) {
    try {
      await gladys.publishSceneEvent(key, data);
      return true;
    } catch (err) {
      logger.error(`Scene event ${key} refused`, err);
      return false;
    }
  }

  // Tell the scenes what a refresh found: a rule changed, or the schedule
  // became unavailable (once, not at every retry).
  async function publishRefreshEvents(result) {
    const { language } = config;
    if (result.ok) {
      for (const { stream, previous, current } of result.changes) {
        const label = pick(STREAM_LABELS[stream], language);
        await fireSceneEvent(TRIGGERS.SCHEDULE_CHANGED, {
          stream,
          stream_label: label,
          previous_rule: previous,
          new_rule: current,
          message: `${label}: ${previous} → ${current || pick(TEXTS.noRule, language)}`,
        });
      }
    } else if (result.errorStarted && result.error.reason !== 'not_configured') {
      await fireSceneEvent(TRIGGERS.SCHEDULE_UNAVAILABLE, {
        reason: result.error.reason,
        message: pick(ERROR_TEXTS[result.error.reason], language),
      });
    }
  }

  /**
   * Read the rules again, then publish everything that follows from them.
   * `fireEvents: false` for a refresh asked by a scene action or a button: a
   * scene action never fires a scene event (no loops).
   */
  async function refresh({ fireEvents = true } = {}) {
    const result = await service.refresh(config, clock().getTime());
    if (fireEvents) {
      await publishRefreshEvents(result);
    }
    await reportConnection();
    await publishStates();
    refreshWidgets(gladys);
    return result;
  }

  // Fire the reminders whose hour has come: the eve of a collection at
  // `reminder_hour`, the day itself at `morning_hour`. One event per stream,
  // so a scene can filter on the stream; each fired once (remembered in /data).
  async function fireReminders() {
    const { date: today, hour } = parisNow(clock());
    const due = [];
    if (hour === config.reminder_hour) {
      due.push({ trigger: TRIGGERS.COLLECTION_TOMORROW, date: addDays(today, 1), days: 1 });
    }
    if (hour === config.morning_hour) {
      due.push({ trigger: TRIGGERS.COLLECTION_TODAY, date: today, days: 0 });
    }
    const fired = [];
    for (const { trigger, date, days } of due) {
      const [day] = service.upcoming(config, date, 1);
      for (const stream of day?.streams ?? []) {
        const id = `${date}|${trigger}|${stream}`;
        if (service.hasFired(id)) {
          continue;
        }
        const sent = await fireSceneEvent(trigger, {
          stream,
          stream_label: pick(STREAM_LABELS[stream], config.language),
          date,
          all_streams: streamList(day.streams, config.language),
          message: reminderMessage(days, date, day.streams, config.language),
        });
        if (sent) {
          fired.push(id);
        }
      }
    }
    if (fired.length > 0) {
      await service.markFired(fired, today);
    }
  }

  async function tick() {
    try {
      if (service.isRefreshDue(config, clock().getTime())) {
        await refresh();
      } else {
        await publishStates();
      }
      await fireReminders();
      // At midnight every "days until" moves: re-pull the widget.
      const today = ctx.today();
      if (lastDay !== null && lastDay !== today) {
        refreshWidgets(gladys);
      }
      lastDay = today;
    } catch (err) {
      logger.error('Tick failed', err);
    }
  }

  function startTimer() {
    stopTimer();
    if (tickMs) {
      timer = setInterval(tick, tickMs);
    }
  }

  function stopTimer() {
    if (timer) {
      clearInterval(timer);
      timer = null;
    }
  }

  // --- Discovery: Gladys asks for the list of devices ------------------------
  gladys.onScanRequest(async () => {
    await publishDevices();
  });

  // --- Manifest action: "Check the schedule" ---------------------------------
  gladys.onAction(ACTIONS.CHECK_SCHEDULE, async () => {
    logger.info('Action check_schedule');
    await refresh({ fireEvents: false });
    return describeSchedule(ctx);
  });

  // --- Scene actions ---------------------------------------------------------
  for (const [key, handler] of Object.entries(SCENE_ACTIONS)) {
    gladys.onSceneAction(key, (fields) => handler(ctx, fields));
  }

  // --- Dashboard widgets -----------------------------------------------------
  for (const [key, widget] of Object.entries(WIDGETS)) {
    gladys.onWidgetGet(key, (request) => widget.get(ctx, request));
    gladys.onWidgetAction(key, (actionKey, params, { settings }) =>
      widget.action(ctx, { actionKey, params, settings }),
    );
  }

  // --- Configuration updated by the user -------------------------------------
  gladys.onConfigUpdated(async (newConfig) => {
    config = normalizeConfig(newConfig);
    // The device and feature names follow the language of the configuration.
    await publishDevices();
    if (await service.applyConfig(config)) {
      await refresh();
    } else {
      // Only the manual rules, holidays or hours changed: recompute locally.
      await reportConnection();
      await publishStates();
      refreshWidgets(gladys);
    }
  });

  // --- Connection lifecycle --------------------------------------------------
  gladys.on('connected', async () => {
    try {
      config = normalizeConfig(await gladys.getConfig());
      if (!loaded) {
        await service.load();
        loaded = true;
      }
      await publishDevices();
      await service.applyConfig(config);
      // The nudges sent while disconnected were dropped: tick re-publishes
      // the states (refreshing the rules when due) and re-pulls the widget.
      await tick();
      await reportConnection();
      refreshWidgets(gladys);
      startTimer();
    } catch (err) {
      logger.error('Post-connection initialization failed', err);
      await gladys
        .setConnectionStatus(false, {
          en: 'Initialization failed, check the integration logs.',
          fr: "L'initialisation a échoué, consultez les logs de l'intégration.",
          de: 'Initialisierung fehlgeschlagen, prüfen Sie die Logs der Integration.',
          es: 'La inicialización falló, revise los registros de la integración.',
        })
        .catch(() => {});
    }
  });

  gladys.on('disconnected', () => {
    stopTimer();
  });

  return { ctx, tick, refresh, stop: stopTimer };
}
