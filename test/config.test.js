import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeConfig, DEFAULT_CONFIG, remoteKey } from '../src/config.js';

test('normalizeConfig returns the defaults when called with no argument', () => {
  const { excludedDates, ...config } = normalizeConfig();
  assert.deepEqual(config, DEFAULT_CONFIG);
  assert.deepEqual(excludedDates, []);
});

test('normalizeConfig keeps user values over the defaults', () => {
  const config = normalizeConfig({
    address: ' 1 place du Capitole 31000 Toulouse ',
    source: 'toulouse',
    street_side: 'second',
    household_rule: 'Lundi',
    holidays: 'all',
    language: 'de',
  });
  assert.equal(config.address, '1 place du Capitole 31000 Toulouse');
  assert.equal(config.source, 'toulouse');
  assert.equal(config.street_side, 'second');
  assert.equal(config.household_rule, 'Lundi');
  assert.equal(config.holidays, 'all');
  assert.equal(config.language, 'de');
});

test('normalizeConfig coerces numeric strings coming from a form, within their range', () => {
  const config = normalizeConfig({ reminder_hour: '20', morning_hour: '30', refresh_hours: '0' });
  assert.equal(config.reminder_hour, 20);
  assert.equal(config.morning_hour, 23);
  assert.equal(config.refresh_hours, 1);
});

test('normalizeConfig falls back to the default for a missing or invalid value', () => {
  const config = normalizeConfig({
    reminder_hour: '',
    source: 'paris',
    language: 'it',
    holidays: 1,
  });
  assert.equal(config.reminder_hour, DEFAULT_CONFIG.reminder_hour);
  assert.equal(config.source, 'auto');
  assert.equal(config.language, 'fr');
  assert.equal(config.holidays, 'fixed');
});

test('normalizeConfig reads the excluded dates once', () => {
  const config = normalizeConfig({
    excluded_dates: '24/12/2026, 2026-12-31 and nonsense 2026-02-30',
  });
  assert.deepEqual(config.excludedDates, ['2026-12-24', '2026-12-31']);
});

test('remoteKey changes with the address, the source or the side, not with the rest', () => {
  const base = normalizeConfig({ address: '1 rue A', source: 'auto' });
  assert.equal(
    remoteKey(base),
    remoteKey(normalizeConfig({ address: '1 RUE A', reminder_hour: 8 })),
  );
  assert.notEqual(remoteKey(base), remoteKey(normalizeConfig({ address: '2 rue A' })));
  assert.notEqual(
    remoteKey(base),
    remoteKey(normalizeConfig({ address: '1 rue A', source: 'nantes' })),
  );
  assert.notEqual(
    remoteKey(base),
    remoteKey(normalizeConfig({ address: '1 rue A', street_side: 'second' })),
  );
  assert.equal(remoteKey(normalizeConfig({ source: 'manual', address: 'x' })), 'manual');
});
