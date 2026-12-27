// -----------------------------------------------------------------------------
// Collection schedule engine: pure, local, no network.
//
// The open-data portals of the French metropolises publish WEEKLY rules
// ("Mardi", "Le lundi et jeudi", "Mercredi semaine impaire"), never a dated
// agenda. Everything dated — the next collection, the reminders, the widget —
// is computed here from those rules, so the integration keeps working from its
// last known rules when a portal is down, and a manual rule typed by the user
// needs no network at all.
//
// Dates are plain calendar dates, 'YYYY-MM-DD' strings, computed in UTC to stay
// clear of the daylight-saving shifts; "today" is read in Europe/Paris
// (parisNow), the time zone of every supported metropolis.
// -----------------------------------------------------------------------------

import { dateFormatter } from './dateFormatter.js';

const DAY_MS = 24 * 60 * 60 * 1000;

export const TIME_ZONE = 'Europe/Paris';

// Weekday names in the four languages of the integration (accents removed,
// lower case): the portals write French, a user may type another language.
// ISO numbering: 1 = Monday ... 7 = Sunday.
const WEEKDAY_WORDS = new Map(
  Object.entries({
    1: ['lundi', 'lundis', 'monday', 'mondays', 'montag', 'montags', 'lunes'],
    2: ['mardi', 'mardis', 'tuesday', 'tuesdays', 'dienstag', 'dienstags', 'martes'],
    3: ['mercredi', 'mercredis', 'wednesday', 'wednesdays', 'mittwoch', 'mittwochs', 'miercoles'],
    4: ['jeudi', 'jeudis', 'thursday', 'thursdays', 'donnerstag', 'donnerstags', 'jueves'],
    5: ['vendredi', 'vendredis', 'friday', 'fridays', 'freitag', 'freitags', 'viernes'],
    6: ['samedi', 'samedis', 'saturday', 'saturdays', 'samstag', 'samstags', 'sabado', 'sabados'],
    7: ['dimanche', 'dimanches', 'sunday', 'sundays', 'sonntag', 'sonntags', 'domingo', 'domingos'],
  }).flatMap(([day, words]) => words.map((word) => [word, Number(day)])),
);

// Week parity words: "semaine paire" (even ISO week), "semaine impaire" (odd).
const EVEN_WORDS = new Set(['paire', 'paires', 'pair', 'pairs', 'even', 'gerade', 'par', 'pares']);
const ODD_WORDS = new Set(['impaire', 'impaires', 'impair', 'impairs', 'odd', 'ungerade', 'impar']);

// "7 jours / 7", "tous les jours", "every day", "täglich", "todos los dias".
const EVERY_DAY = /7\s*j(ours?)?\s*\/\s*7|tous les jours|every ?day|daily|taglich|todos los dias/;

export const HOLIDAY_MODES = { NONE: 'none', FIXED: 'fixed', ALL: 'all' };

/** Lower case, accents and typographic apostrophes removed. */
export function normalizeText(text) {
  return String(text ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[’`]/g, "'")
    .toLowerCase();
}

// --- Calendar dates ----------------------------------------------------------

function toUtc(iso) {
  const [year, month, day] = iso.split('-').map(Number);
  return Date.UTC(year, month - 1, day);
}

function fromUtc(ms) {
  return new Date(ms).toISOString().slice(0, 10);
}

/** True for a real 'YYYY-MM-DD' calendar date (2026-02-30 is not one). */
export function isIsoDate(text) {
  return /^\d{4}-\d{2}-\d{2}$/.test(text) && fromUtc(toUtc(text)) === text;
}

export function addDays(iso, days) {
  return fromUtc(toUtc(iso) + days * DAY_MS);
}

/** Whole days from `from` to `to` (negative when `to` is earlier). */
export function daysBetween(from, to) {
  return Math.round((toUtc(to) - toUtc(from)) / DAY_MS);
}

/** ISO weekday: 1 = Monday ... 7 = Sunday. */
export function isoWeekday(iso) {
  return new Date(toUtc(iso)).getUTCDay() || 7;
}

/** ISO 8601 week number (the week holding the year's first Thursday is week 1). */
export function isoWeek(iso) {
  const thursday = toUtc(iso) + (4 - isoWeekday(iso)) * DAY_MS;
  const yearStart = Date.UTC(new Date(thursday).getUTCFullYear(), 0, 1);
  return Math.floor((thursday - yearStart) / DAY_MS / 7) + 1;
}

/**
 * The calendar date and the hour in Europe/Paris at `now`, whatever the time
 * zone of the container (UTC in the Gladys sandbox).
 */
export function parisNow(now = new Date()) {
  const parts = Object.fromEntries(
    dateFormatter('en-CA', {
      timeZone: TIME_ZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(now)
      .map(({ type, value }) => [type, value]),
  );
  return { date: `${parts.year}-${parts.month}-${parts.day}`, hour: Number(parts.hour) };
}

// --- Public holidays ---------------------------------------------------------

/** Easter Sunday (Gregorian calendar, anonymous algorithm). */
export function easterSunday(year) {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/**
 * The public holidays of mainland France for a year. `fixed` keeps the three
 * days most services skip (1 January, 1 May, 25 December — the official rule of
 * Toulouse Métropole); `all` the eleven legal holidays.
 */
export function frenchHolidays(year, mode = HOLIDAY_MODES.FIXED) {
  if (mode === HOLIDAY_MODES.NONE) {
    return new Set();
  }
  const fixed = [`${year}-01-01`, `${year}-05-01`, `${year}-12-25`];
  if (mode !== HOLIDAY_MODES.ALL) {
    return new Set(fixed);
  }
  const easter = easterSunday(year);
  return new Set([
    ...fixed,
    addDays(easter, 1), // Easter Monday
    `${year}-05-08`,
    addDays(easter, 39), // Ascension Day
    addDays(easter, 50), // Whit Monday
    `${year}-07-14`,
    `${year}-08-15`,
    `${year}-11-01`,
    `${year}-11-11`,
  ]);
}

// --- Rules -------------------------------------------------------------------

/**
 * Read explicit dates in a text: '2026-12-08' or '08/12/2026'. Returns the
 * valid ISO dates found, sorted and deduplicated, and the text without them.
 */
export function extractDates(text) {
  const dates = new Set();
  const rest = String(text ?? '')
    .replace(/\b(\d{4})-(\d{1,2})-(\d{1,2})\b/g, (match, year, month, day) => {
      dates.add(`${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`);
      return ' ';
    })
    .replace(/\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/g, (match, day, month, year) => {
      dates.add(`${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`);
      return ' ';
    });
  return { dates: [...dates].filter(isIsoDate).sort(), rest };
}

/**
 * Parse a collection rule, as the portals or the user write it, into
 * `{ text, clauses: [{ weekdays, parity }], dates }`:
 *
 *   'Mardi'                                     every Tuesday
 *   'Le lundi et jeudi'                         every Monday and Thursday
 *   'Mercredi semaine impaire'                  Wednesdays of odd ISO weeks
 *   'Lundi semaine paire, jeudi semaine impaire' one parity per day
 *   '7 jours / 7'                               every day
 *   '2026-12-08, 22/12/2026'                    explicit dates
 *   "Lundi d'un côté de la voie ; Jeudi de l'autre"
 *                                               one rule per street side
 *
 * `side` ('first' | 'second') picks the half of a rule that differs on each
 * side of the street (Toulouse). Returns null when nothing usable is found
 * (an empty text, "en colonnes", a phone number...).
 */
export function parseRule(text, { side = 'first' } = {}) {
  const original = String(text ?? '').trim();
  if (!original) {
    return null;
  }
  let working = original;
  const halves = working.split(';');
  if (halves.length > 1 && /cote/.test(normalizeText(working))) {
    working = side === 'second' ? halves[1] : halves[0];
  }
  const { dates, rest } = extractDates(working);
  const normalized = normalizeText(rest);

  const clauses = [];
  if (EVERY_DAY.test(normalized)) {
    clauses.push({ weekdays: [1, 2, 3, 4, 5, 6, 7], parity: null });
  } else {
    let pending = [];
    const flush = (parity) => {
      if (pending.length > 0) {
        clauses.push({ weekdays: [...new Set(pending)].sort(), parity });
        pending = [];
      }
    };
    for (const word of normalized.split(/[^a-z0-9]+/)) {
      if (WEEKDAY_WORDS.has(word)) {
        pending.push(WEEKDAY_WORDS.get(word));
      } else if (EVEN_WORDS.has(word)) {
        flush('even');
      } else if (ODD_WORDS.has(word)) {
        flush('odd');
      }
    }
    flush(null);
  }

  if (clauses.length === 0 && dates.length === 0) {
    return null;
  }
  return { text: original, clauses, dates };
}

/** True when the weekly part of a rule (its clauses) falls on `iso`. */
function matchesClauses(rule, iso) {
  const weekday = isoWeekday(iso);
  return rule.clauses.some(({ weekdays, parity }) => {
    if (!weekdays.includes(weekday)) {
      return false;
    }
    if (parity === null) {
      return true;
    }
    return (isoWeek(iso) % 2 === 0) === (parity === 'even');
  });
}

/**
 * Is there a collection on `iso`? The weekly rule skips the public holidays
 * of the chosen mode (the portals publish no catch-up date); an explicit date
 * always counts; `excluded` dates (typed by the user) win over everything.
 */
export function isCollectionDay(rule, iso, { holidays = HOLIDAY_MODES.FIXED, excluded = [] } = {}) {
  if (!rule || excluded.includes(iso)) {
    return false;
  }
  if (rule.dates.includes(iso)) {
    return true;
  }
  if (frenchHolidays(Number(iso.slice(0, 4)), holidays).has(iso)) {
    return false;
  }
  return matchesClauses(rule, iso);
}

/** The collection dates of a rule from `from` (included) over `days` days. */
export function collectionDates(rule, from, days, options = {}) {
  const dates = [];
  for (let offset = 0; offset < days; offset += 1) {
    const iso = addDays(from, offset);
    if (isCollectionDay(rule, iso, options)) {
      dates.push(iso);
    }
  }
  return dates;
}

/** The next collection date from `from` (included), or null within `horizon` days. */
export function nextCollection(rule, from, options = {}, horizon = 400) {
  return collectionDates(rule, from, horizon, options)[0] ?? null;
}
