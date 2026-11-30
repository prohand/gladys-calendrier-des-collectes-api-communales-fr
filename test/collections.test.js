import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { CollectionService, createFileStorage } from '../src/collections.js';
import { normalizeConfig } from '../src/config.js';
import { TOULOUSE_RECYCLING, createFakeFetch, toulouseWorld } from './helpers.js';

const config = normalizeConfig({ address: '10 route de Grenade 31700 Blagnac' });
const NOW = Date.parse('2026-11-30T10:00:00Z');
const HOUR = 60 * 60 * 1000;

test('a refresh reads the rules of the address, then the dates are computed locally', async () => {
  const fetchImpl = createFakeFetch(toulouseWorld());
  const service = new CollectionService({ fetchImpl });
  const result = await service.refresh(config, NOW);
  assert.deepEqual(result, { ok: true, changes: [], recovered: false });
  assert.equal(service.state.source, 'toulouse');
  assert.deepEqual(service.state.location, {
    label: '10 Route de Grenade 31700 Blagnac',
    citycode: '31069',
    city: 'Blagnac',
  });

  // Monday 30 November 2026, ISO week 49 (odd).
  assert.deepEqual(service.upcoming(config, '2026-11-30', 7), [
    { date: '2026-11-30', days_until: 0, streams: ['household'] },
    { date: '2026-12-02', days_until: 2, streams: ['recycling'] },
    { date: '2026-12-03', days_until: 3, streams: ['household'] },
  ]);
  assert.deepEqual(service.nextByStream(config, '2026-12-01'), {
    household: { date: '2026-12-03', days_until: 2 },
    recycling: { date: '2026-12-02', days_until: 1 },
    green: null,
    glass: null,
  });
  // Computing dates never calls the network again.
  const calls = fetchImpl.calls.length;
  service.upcoming(config, '2027-06-01', 60);
  assert.equal(fetchImpl.calls.length, calls);
});

test('a manual rule replaces the portal rule of its stream and adds new streams', async () => {
  const service = new CollectionService({ fetchImpl: createFakeFetch(toulouseWorld()) });
  await service.refresh(config, NOW);
  const corrected = normalizeConfig({
    ...config,
    household_rule: 'Vendredi',
    glass_rule: '2026-12-04',
  });
  const rules = service.rules(corrected);
  assert.equal(rules.household.origin, 'manual');
  assert.equal(rules.recycling.origin, 'source');
  assert.equal(rules.glass.text, '2026-12-04');
  assert.equal(rules.green, null);
  assert.deepEqual(service.upcoming(corrected, '2026-11-30', 7).at(-1), {
    date: '2026-12-04',
    days_until: 4,
    streams: ['household', 'glass'],
  });
});

test('the manual source never calls the network', async () => {
  const fetchImpl = createFakeFetch({ down: true });
  const service = new CollectionService({ fetchImpl });
  const manual = normalizeConfig({ source: 'manual', household_rule: 'Lundi', address: 'ignored' });
  assert.equal(service.isRefreshDue(manual, NOW), false);
  assert.equal((await service.refresh(manual, NOW)).ok, true);
  assert.equal(fetchImpl.calls.length, 0);
  assert.equal(service.nextByStream(manual, '2026-12-01').household.date, '2026-12-07');
});

test('a changed rule is reported, a first fetch is not', async () => {
  const world = toulouseWorld();
  const service = new CollectionService({ fetchImpl: createFakeFetch(world) });
  await service.refresh(config, NOW);
  world.datasets['dechets-collecte-selective'] = [
    { ...TOULOUSE_RECYCLING[0], infobulle_pdi: 'Mercredi semaine paire' },
  ];
  const result = await service.refresh(config, NOW + 12 * HOUR);
  assert.deepEqual(result.changes, [
    {
      stream: 'recycling',
      previous: 'Mercredi semaine impaire',
      current: 'Mercredi semaine paire',
    },
  ]);
});

test('a failed refresh keeps the last rules and reports the failure once', async () => {
  const world = toulouseWorld();
  const service = new CollectionService({ fetchImpl: createFakeFetch(world) });
  await service.refresh(config, NOW);
  world.down = true;
  const first = await service.refresh(config, NOW + 12 * HOUR);
  assert.equal(first.ok, false);
  assert.equal(first.error.reason, 'source_error');
  assert.equal(first.errorStarted, true);
  assert.equal((await service.refresh(config, NOW + 13 * HOUR)).errorStarted, false);
  // The schedule is still known.
  assert.equal(service.nextByStream(config, '2026-12-01').household.date, '2026-12-03');
  world.down = false;
  assert.equal((await service.refresh(config, NOW + 14 * HOUR)).recovered, true);
});

test('refreshes are due every refresh_hours, and within the hour after a failure', async () => {
  const world = toulouseWorld();
  const service = new CollectionService({ fetchImpl: createFakeFetch(world) });
  assert.equal(service.isRefreshDue(config, NOW), true);
  await service.refresh(config, NOW);
  assert.equal(service.isRefreshDue(config, NOW + 11 * HOUR), false);
  assert.equal(service.isRefreshDue(config, NOW + 12 * HOUR), true);
  world.down = true;
  await service.refresh(config, NOW + 12 * HOUR);
  assert.equal(service.isRefreshDue(config, NOW + 12.5 * HOUR), false);
  assert.equal(service.isRefreshDue(config, NOW + 13 * HOUR), true);
});

test('a new address drops the rules of the previous one', async () => {
  const service = new CollectionService({ fetchImpl: createFakeFetch(toulouseWorld()) });
  await service.refresh(config, NOW);
  const moved = normalizeConfig({ address: '1 rue Ailleurs 31000 Toulouse' });
  assert.equal(service.isRefreshDue(moved, NOW + 1), true);
  assert.equal(await service.applyConfig(moved), true);
  assert.deepEqual(service.state.streams, {});
  assert.equal(await service.applyConfig(moved), false);
});

test('concurrent refreshes share one request', async () => {
  const fetchImpl = createFakeFetch(toulouseWorld());
  const service = new CollectionService({ fetchImpl });
  await Promise.all([service.refresh(config, NOW), service.refresh(config, NOW)]);
  assert.equal(fetchImpl.calls.length, 3); // one geocoding, two datasets
});

test('the state survives a restart through the /data file', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'collectes-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const file = join(dir, 'schedule.json');
  const first = new CollectionService({
    fetchImpl: createFakeFetch(toulouseWorld()),
    storage: createFileStorage(file),
  });
  await first.refresh(config, NOW);
  await first.markFired(['2026-11-30|collection_today|household'], '2026-11-30');

  // Restarted without network: the schedule and the fired events are known.
  const second = new CollectionService({
    fetchImpl: createFakeFetch({ down: true }),
    storage: createFileStorage(file),
  });
  await second.load();
  assert.equal(second.nextByStream(config, '2026-12-01').household.date, '2026-12-03');
  assert.equal(second.hasFired('2026-11-30|collection_today|household'), true);
  assert.equal(second.isRefreshDue(config, NOW + HOUR), false);
  // The coordinates are not stored: only the label, the town and its code.
  assert.ok(!(await readFile(file, 'utf8')).includes('latitude'));
});

test('a missing or unwritable storage never breaks the schedule', async () => {
  // A regular file used as a directory: every read and write fails at once.
  const storage = createFileStorage(
    new URL('../package.json/data/schedule.json', import.meta.url).pathname,
  );
  assert.equal(await storage.load(), null);
  await storage.save({ streams: {} }); // logged, not thrown
});

test('fired events are forgotten after two days', async () => {
  const service = new CollectionService({ fetchImpl: createFakeFetch({}) });
  await service.markFired(
    ['2026-11-27|collection_today|glass', '2026-11-29|collection_today|glass'],
    '2026-11-29',
  );
  await service.markFired(['2026-12-01|collection_tomorrow|glass'], '2026-11-30');
  assert.deepEqual(service.state.fired, [
    '2026-11-29|collection_today|glass',
    '2026-12-01|collection_tomorrow|glass',
  ]);
});
