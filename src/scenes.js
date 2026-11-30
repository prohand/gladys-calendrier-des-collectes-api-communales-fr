// -----------------------------------------------------------------------------
// Scene actions (SDK v0.14+, Gladys 5.1+).
//
// Declared in the manifest `scene_actions` field and handled here, keyed by
// the same `key`; src/app.js registers every entry with
// `gladys.onSceneAction(key, ...)`. Each handler receives the integration
// context (src/app.js) and the RESOLVED fields, and returns the declared
// `outputs` (scalars only).
//
// Scene TRIGGERS are the other direction ("this happened"): they are fired by
// src/app.js (reminders, schedule changes, unavailable schedule).
//
// No loops: an action never fires a scene event, even when the refresh it runs
// finds a changed rule (`fireEvents: false`).
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { STREAMS } from './config.js';
import { streamList } from './i18n.js';

const logger = createLogger({ name: 'scenes' });

/**
 * The next collection: of one stream, or of any stream (`'any'`) with every
 * stream collected that day. Null when nothing is scheduled.
 */
export function findNextCollection(ctx, stream = 'any') {
  const today = ctx.today();
  if (STREAMS.includes(stream)) {
    const next = ctx.service.nextByStream(ctx.config, today)[stream];
    return next ? { ...next, streams: [stream] } : null;
  }
  return ctx.service.upcoming(ctx.config, today, 400)[0] ?? null;
}

export const SCENE_ACTIONS = {
  // Read the rules again from the portal now (after a known change of tour).
  async refresh_schedule(ctx) {
    logger.info('Scene action refresh_schedule');
    const result = await ctx.refresh({ fireEvents: false });
    const next = findNextCollection(ctx);
    return {
      success: result.ok,
      next_date: next?.date ?? '',
      next_streams: next ? streamList(next.streams, ctx.config.language) : '',
    };
  },

  // The next collection, for the conditions and messages of a scene.
  async get_next_collection(ctx, fields) {
    const next = findNextCollection(ctx, fields.stream ?? 'any');
    return {
      found: next !== null,
      date: next?.date ?? '',
      days_until: next?.days_until ?? -1,
      streams: next ? streamList(next.streams, ctx.config.language) : '',
      is_today: next?.days_until === 0,
      is_tomorrow: next?.days_until === 1,
    };
  },
};
