// -----------------------------------------------------------------------------
// Integration configuration.
//
// The configuration is filled in by the user in Gladys, from the `config_schema`
// declared in `gladys-assistant-integration.json`. The SDK fetches it for you
// (`gladys.getConfig()`) and notifies you of every change through
// `gladys.onConfigUpdated()`.
//
// This module only provides defaults and normalizes the received object, so the
// rest of the code never has to deal with `undefined`.
// -----------------------------------------------------------------------------

import { extractDates, HOLIDAY_MODES } from './schedule.js';
import { DEFAULT_LANGUAGE, LANGUAGES } from './i18n.js';

// The waste streams, in display order. Keys are forever (scenes, features).
export const STREAMS = ['household', 'recycling', 'green', 'glass'];

// `source` values: `auto` picks the metropolis from the address, `manual`
// never calls the network. The others name one source of src/sources/.
export const SOURCE_OPTIONS = ['auto', 'toulouse', 'bordeaux', 'nantes', 'manual'];

// Defaults: they MUST stay consistent with the `default` values declared in the
// `config_schema` of the manifest (checked by test/manifest.test.js).
export const DEFAULT_CONFIG = {
  address: '',
  source: 'auto',
  street_side: 'first', // 'first' | 'second' (Toulouse: "d'un côté ... de l'autre")
  household_rule: '',
  recycling_rule: '',
  green_rule: '',
  glass_rule: '',
  excluded_dates: '',
  holidays: HOLIDAY_MODES.FIXED,
  reminder_hour: 19,
  morning_hour: 7,
  language: DEFAULT_LANGUAGE,
  refresh_hours: 12,
};

function clampInteger(value, fallback, min, max) {
  const number = Math.round(Number(value));
  return Number.isFinite(number) && value !== '' && value !== null
    ? Math.min(max, Math.max(min, number))
    : fallback;
}

function oneOf(value, allowed, fallback) {
  return allowed.includes(value) ? value : fallback;
}

/**
 * Merge the user config with the defaults, coerce the types (a form may send
 * numbers as strings) and parse the excluded dates once.
 * @param {Record<string, unknown>} raw config returned by the SDK
 */
export function normalizeConfig(raw = {}) {
  const text = (key) => String(raw[key] ?? DEFAULT_CONFIG[key]).trim();
  const config = {
    address: text('address'),
    source: oneOf(raw.source, SOURCE_OPTIONS, DEFAULT_CONFIG.source),
    street_side: oneOf(raw.street_side, ['first', 'second'], DEFAULT_CONFIG.street_side),
    household_rule: text('household_rule'),
    recycling_rule: text('recycling_rule'),
    green_rule: text('green_rule'),
    glass_rule: text('glass_rule'),
    excluded_dates: text('excluded_dates'),
    holidays: oneOf(raw.holidays, Object.values(HOLIDAY_MODES), DEFAULT_CONFIG.holidays),
    reminder_hour: clampInteger(raw.reminder_hour, DEFAULT_CONFIG.reminder_hour, 0, 23),
    morning_hour: clampInteger(raw.morning_hour, DEFAULT_CONFIG.morning_hour, 0, 23),
    language: oneOf(raw.language, LANGUAGES, DEFAULT_CONFIG.language),
    refresh_hours: clampInteger(raw.refresh_hours, DEFAULT_CONFIG.refresh_hours, 1, 168),
  };
  config.excludedDates = extractDates(config.excluded_dates).dates;
  return config;
}

/** The manual rule typed for a stream ('' when none). */
export function manualRule(config, stream) {
  return config[`${stream}_rule`] ?? '';
}

/**
 * What identifies the remote schedule: when it changes, the rules fetched for
 * the previous address are dropped and fetched again.
 */
export function remoteKey(config) {
  if (config.source === 'manual') {
    return 'manual';
  }
  return [config.source, config.street_side, config.address.toLowerCase()].join('|');
}
