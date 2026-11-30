import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  addDays,
  collectionDates,
  daysBetween,
  easterSunday,
  extractDates,
  frenchHolidays,
  isCollectionDay,
  isoWeek,
  isoWeekday,
  nextCollection,
  parisNow,
  parseRule,
} from '../src/schedule.js';

test('calendar date arithmetic crosses months, years and leap days', () => {
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(addDays('2028-02-28', 1), '2028-02-29');
  assert.equal(addDays('2026-03-01', -1), '2026-02-28');
  assert.equal(daysBetween('2026-11-30', '2027-01-01'), 32);
  // The daylight-saving change of 29 March 2026 does not shift a day.
  assert.equal(daysBetween('2026-03-28', '2026-03-30'), 2);
});

test('ISO weekdays and week numbers', () => {
  assert.equal(isoWeekday('2026-11-30'), 1); // Monday
  assert.equal(isoWeekday('2026-12-06'), 7); // Sunday
  assert.equal(isoWeek('2026-11-30'), 49);
  assert.equal(isoWeek('2026-01-01'), 1);
  assert.equal(isoWeek('2027-01-01'), 53); // 2026 has 53 ISO weeks
  assert.equal(isoWeek('2024-12-30'), 1); // belongs to 2025's week 1
});

test('parisNow reads the date and hour in Europe/Paris, in winter and in summer', () => {
  assert.deepEqual(parisNow(new Date('2026-11-30T18:30:00Z')), { date: '2026-11-30', hour: 19 });
  assert.deepEqual(parisNow(new Date('2026-07-01T22:30:00Z')), { date: '2026-07-02', hour: 0 });
});

test('Easter and the French public holidays', () => {
  assert.equal(easterSunday(2026), '2026-04-05');
  assert.equal(easterSunday(2027), '2027-03-28');
  assert.deepEqual([...frenchHolidays(2026, 'fixed')], ['2026-01-01', '2026-05-01', '2026-12-25']);
  const all = frenchHolidays(2026, 'all');
  assert.equal(all.size, 11);
  for (const day of ['2026-04-06', '2026-05-14', '2026-05-25', '2026-07-14', '2026-11-11']) {
    assert.ok(all.has(day), day);
  }
  assert.equal(frenchHolidays(2026, 'none').size, 0);
});

test('parseRule reads the rules written by the portals', () => {
  assert.deepEqual(parseRule('Mardi').clauses, [{ weekdays: [2], parity: null }]);
  assert.deepEqual(parseRule('Le lundi et jeudi').clauses, [{ weekdays: [1, 4], parity: null }]);
  assert.deepEqual(parseRule('Le lundi, mercredi et vendredi').clauses, [
    { weekdays: [1, 3, 5], parity: null },
  ]);
  assert.deepEqual(parseRule('Mercredi semaine impaire').clauses, [
    { weekdays: [3], parity: 'odd' },
  ]);
  assert.deepEqual(parseRule('Jeudi semaine paire').clauses, [{ weekdays: [4], parity: 'even' }]);
  assert.deepEqual(parseRule('7 jours / 7').clauses, [
    { weekdays: [1, 2, 3, 4, 5, 6, 7], parity: null },
  ]);
  assert.deepEqual(parseRule('LUNDI, MERCREDI, JEUDI, SAMEDI').clauses, [
    { weekdays: [1, 3, 4, 6], parity: null },
  ]);
});

test('parseRule picks the side of the street', () => {
  const rule = "Lundi d'un côté de la voie ; Jeudi de l'autre";
  assert.deepEqual(parseRule(rule).clauses, [{ weekdays: [1], parity: null }]);
  assert.deepEqual(parseRule(rule, { side: 'second' }).clauses, [{ weekdays: [4], parity: null }]);
  // The text stays the one published, for the user to compare.
  assert.equal(parseRule(rule, { side: 'second' }).text, rule);
});

test('parseRule reads rules typed in the four languages, with dates and parities', () => {
  assert.deepEqual(parseRule('Monday even week, Thursday odd').clauses, [
    { weekdays: [1], parity: 'even' },
    { weekdays: [4], parity: 'odd' },
  ]);
  assert.deepEqual(parseRule('Mittwoch ungerade Woche').clauses, [
    { weekdays: [3], parity: 'odd' },
  ]);
  assert.deepEqual(parseRule('miércoles semana par').clauses, [{ weekdays: [3], parity: 'even' }]);
  const dated = parseRule('16/03/2026, 2026-04-13');
  assert.deepEqual(dated.clauses, []);
  assert.deepEqual(dated.dates, ['2026-03-16', '2026-04-13']);
});

test('parseRule returns null when nothing usable is written', () => {
  assert.equal(parseRule(''), null);
  assert.equal(parseRule(undefined), null);
  assert.equal(parseRule('en colonnes'), null);
  assert.equal(
    parseRule(
      "Pour plus d'informations :\nRésidant sur Toulouse : contacter Allo Toulouse au 05 61 222 222",
    ),
    null,
  );
});

test('extractDates ignores impossible dates', () => {
  assert.deepEqual(extractDates('2026-02-30, 31/04/2026, 1/5/2026').dates, ['2026-05-01']);
});

test('a weekly rule with a parity only falls on the weeks of that parity', () => {
  const odd = parseRule('Mercredi semaine impaire');
  // Week 49 (odd) → 2 Dec 2026; week 50 (even) → skipped; week 51 → 16 Dec.
  assert.deepEqual(collectionDates(odd, '2026-11-30', 21), ['2026-12-02', '2026-12-16']);
  const even = parseRule('Mercredi semaine paire');
  assert.deepEqual(collectionDates(even, '2026-11-30', 21), ['2026-12-09']);
});

test('public holidays are skipped by the weekly rules, not by explicit dates', () => {
  const friday = parseRule('Vendredi');
  assert.equal(isCollectionDay(friday, '2026-12-25'), false); // fixed holidays by default
  assert.equal(isCollectionDay(friday, '2026-12-25', { holidays: 'none' }), true);
  const monday = parseRule('Lundi');
  assert.equal(isCollectionDay(monday, '2026-04-06', { holidays: 'fixed' }), true); // Easter Monday
  assert.equal(isCollectionDay(monday, '2026-04-06', { holidays: 'all' }), false);
  const dated = parseRule('2026-12-25');
  assert.equal(isCollectionDay(dated, '2026-12-25'), true);
});

test('excluded dates win over everything', () => {
  const rule = parseRule('Jeudi, 2026-12-26');
  assert.equal(isCollectionDay(rule, '2026-12-24', { excluded: ['2026-12-24'] }), false);
  assert.equal(isCollectionDay(rule, '2026-12-26', { excluded: ['2026-12-26'] }), false);
  assert.equal(isCollectionDay(rule, '2026-12-31', { excluded: ['2026-12-24'] }), true);
});

test('nextCollection includes today, and is null when nothing is left', () => {
  const monday = parseRule('Lundi');
  assert.equal(nextCollection(monday, '2026-11-30'), '2026-11-30');
  assert.equal(nextCollection(monday, '2026-12-01'), '2026-12-07');
  assert.equal(nextCollection(parseRule('2026-01-10'), '2026-11-30'), null);
});
