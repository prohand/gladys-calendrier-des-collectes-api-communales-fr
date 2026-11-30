// The integration driven end to end by the SDK's fake Gladys, with a stub
// fetch and a clock the tests move. Monday 30 November 2026 is in ISO week 49
// (odd): household waste on Mondays and Thursdays, recycling on Wednesdays of
// odd weeks (fixtures of test/helpers.js).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TRIGGERS } from '../src/devices/collectionSchedule.js';
import {
  BORDEAUX_SECTORS,
  LOCATIONS,
  TOULOUSE_CONFIG,
  TOULOUSE_RECYCLING,
  startIntegration,
} from './helpers.js';

const feature = (stream, kind) =>
  `ext:test-integration:collection-schedule:household:${stream}-${kind}`;
const eventsOf = (gladys, key) => gladys.fake.sceneEvents.filter((event) => event.key === key);

test('on connection: devices published, rules read, days until the next collections published', async () => {
  const { gladys } = await startIntegration({ config: TOULOUSE_CONFIG });
  assert.equal(gladys.fake.discoveredDevices.length, 1);
  assert.equal(gladys.fake.lastState(feature('household', 'days')), 0);
  assert.equal(gladys.fake.lastState(feature('household', 'date')), '2026-11-30');
  assert.equal(gladys.fake.lastState(feature('recycling', 'days')), 2);
  assert.equal(gladys.fake.lastState(feature('green', 'days')), undefined);
  assert.deepEqual(gladys.fake.connectionStatus, { connected: true });
  assert.ok(gladys.fake.widgetRefreshes.includes('next_collections'));
});

test('the days until move at midnight, published only when they change', async () => {
  const { gladys, app, setTime } = await startIntegration({ config: TOULOUSE_CONFIG });
  const published = gladys.fake.states.length;
  setTime('2026-11-30T11:00:00Z');
  await app.tick();
  assert.equal(gladys.fake.states.length, published, 'nothing changed, nothing sent');
  setTime('2026-11-30T23:30:00Z'); // 00:30 in Paris, Tuesday
  await app.tick();
  assert.equal(gladys.fake.lastState(feature('household', 'days')), 2);
  assert.equal(gladys.fake.lastState(feature('recycling', 'days')), 1);
});

test('collection_tomorrow fires on the eve at the reminder hour, once per stream', async () => {
  const { gladys, app, setTime } = await startIntegration({ config: TOULOUSE_CONFIG });
  setTime('2026-12-01T17:30:00Z'); // Tuesday 18:30 in Paris: not yet
  await app.tick();
  assert.equal(eventsOf(gladys, TRIGGERS.COLLECTION_TOMORROW).length, 0);
  setTime('2026-12-01T18:00:00Z'); // 19:00
  await app.tick();
  setTime('2026-12-01T18:30:00Z'); // still 19:xx: not fired twice
  await app.tick();
  assert.deepEqual(eventsOf(gladys, TRIGGERS.COLLECTION_TOMORROW), [
    {
      key: 'collection_tomorrow',
      data: {
        stream: 'recycling',
        stream_label: 'Emballages et papiers',
        date: '2026-12-02',
        all_streams: 'Emballages et papiers',
        message: 'Demain (mercredi 2 décembre) : Emballages et papiers.',
      },
    },
  ]);
});

test('collection_today fires on the morning of the collection, in the chosen language', async () => {
  const { gladys, app, setTime } = await startIntegration({
    config: { ...TOULOUSE_CONFIG, morning_hour: 6, language: 'en', glass_rule: 'Thursday' },
  });
  setTime('2026-12-03T05:10:00Z'); // Thursday 06:10 in Paris
  await app.tick();
  const events = eventsOf(gladys, TRIGGERS.COLLECTION_TODAY);
  assert.deepEqual(
    events.map((event) => event.data.stream),
    ['household', 'glass'],
  );
  assert.equal(events[0].data.message, 'Today (Thursday, December 3): Household waste, Glass.');
  assert.equal(events[1].data.all_streams, 'Household waste, Glass');
});

test('a reminder already fired is not repeated after a restart', async () => {
  const saved = { value: null };
  const storage = {
    async load() {
      return saved.value && JSON.parse(saved.value);
    },
    async save(state) {
      saved.value = JSON.stringify(state);
    },
  };
  const first = await startIntegration({
    config: TOULOUSE_CONFIG,
    now: '2026-12-01T18:05:00Z',
    storage,
  });
  assert.equal(eventsOf(first.gladys, TRIGGERS.COLLECTION_TOMORROW).length, 1);
  const second = await startIntegration({
    config: TOULOUSE_CONFIG,
    now: '2026-12-01T18:20:00Z',
    storage,
  });
  assert.equal(eventsOf(second.gladys, TRIGGERS.COLLECTION_TOMORROW).length, 0);
});

test('schedule_changed fires when the portal publishes a new rule', async () => {
  const { gladys, app, world, setTime } = await startIntegration({ config: TOULOUSE_CONFIG });
  world.datasets['dechets-collecte-selective'] = [
    { ...TOULOUSE_RECYCLING[0], infobulle_pdi: 'Vendredi' },
  ];
  setTime('2026-11-30T22:00:00Z'); // 12 hours later: refresh due
  await app.tick();
  assert.deepEqual(eventsOf(gladys, TRIGGERS.SCHEDULE_CHANGED), [
    {
      key: 'schedule_changed',
      data: {
        stream: 'recycling',
        stream_label: 'Emballages et papiers',
        previous_rule: 'Mercredi semaine impaire',
        new_rule: 'Vendredi',
        message: 'Emballages et papiers: Mercredi semaine impaire → Vendredi',
      },
    },
  ]);
  assert.equal(gladys.fake.lastState(feature('recycling', 'date')), '2026-12-04');
});

test('schedule_unavailable fires once when the portal fails, the connection status explains it', async () => {
  const { gladys, app, world, setTime } = await startIntegration({ config: TOULOUSE_CONFIG });
  world.down = true;
  setTime('2026-11-30T22:00:00Z');
  await app.tick();
  setTime('2026-11-30T23:10:00Z'); // retried within the hour, still down
  await app.tick();
  const events = eventsOf(gladys, TRIGGERS.SCHEDULE_UNAVAILABLE);
  assert.equal(events.length, 1);
  assert.equal(events[0].data.reason, 'source_error');
  assert.equal(gladys.fake.connectionStatus.connected, false);
  assert.match(gladys.fake.connectionStatus.message.fr, /dernier calendrier connu est conservé/);
  // The last known schedule is still published.
  assert.equal(gladys.fake.lastState(feature('household', 'days')), 2);
});

test('an empty configuration asks for an address, without a scene event', async () => {
  const { gladys } = await startIntegration({ config: {} });
  assert.equal(gladys.fake.connectionStatus.connected, false);
  assert.match(gladys.fake.connectionStatus.message.en, /Type your address/);
  assert.equal(gladys.fake.sceneEvents.length, 0);
});

test('manual rules work without any network access', async () => {
  const { gladys, fetchImpl } = await startIntegration({
    config: { source: 'manual', household_rule: 'Mardi', recycling_rule: 'Vendredi semaine paire' },
    world: { down: true },
  });
  assert.equal(fetchImpl.calls.length, 0);
  assert.deepEqual(gladys.fake.connectionStatus, { connected: true });
  assert.equal(gladys.fake.lastState(feature('household', 'date')), '2026-12-01');
  assert.equal(gladys.fake.lastState(feature('recycling', 'date')), '2026-12-11'); // week 50
});

test('a configuration update re-reads the rules of the new address and renames the device', async () => {
  const { gladys, fetchImpl } = await startIntegration({
    config: { source: 'manual', household_rule: 'Mardi' },
  });
  await gladys.fake.configUpdated({ ...TOULOUSE_CONFIG, language: 'es' });
  assert.ok(fetchImpl.calls.length > 0);
  assert.equal(gladys.fake.discoveredDevices[0].name, 'Recogida de residuos');
  assert.equal(gladys.fake.lastState(feature('household', 'date')), '2026-11-30');
});

test('a local-only change (holidays, exclusions) recomputes without network', async () => {
  const { gladys, fetchImpl } = await startIntegration({ config: TOULOUSE_CONFIG });
  const calls = fetchImpl.calls.length;
  await gladys.fake.configUpdated({ ...TOULOUSE_CONFIG, excluded_dates: '30/11/2026' });
  assert.equal(fetchImpl.calls.length, calls);
  assert.equal(gladys.fake.lastState(feature('household', 'date')), '2026-12-03');
});

test('the check_schedule action describes the schedule in four languages', async () => {
  const { gladys } = await startIntegration({ config: TOULOUSE_CONFIG });
  const ack = await gladys.fake.action('check_schedule');
  assert.equal(ack.success, true);
  const message = ack.data.message;
  assert.deepEqual(Object.keys(message).sort(), ['de', 'en', 'es', 'fr']);
  assert.match(message.fr, /10 Route de Grenade 31700 Blagnac \(Toulouse Métropole\)/);
  assert.match(message.fr, /Ordures ménagères: Le lundi et jeudi → lundi 30 novembre/);
  assert.match(message.en, /Glass: no schedule/);
  // A received action never fires a scene event.
  assert.equal(gladys.fake.sceneEvents.length, 0);
});

test('the check_schedule action explains an address that is not found', async () => {
  const { gladys, world } = await startIntegration({ config: TOULOUSE_CONFIG });
  world.geocode = { features: [] };
  await gladys.fake.configUpdated({ ...TOULOUSE_CONFIG, address: '1 rue Introuvable' });
  const ack = await gladys.fake.action('check_schedule');
  assert.match(ack.data.message.fr, /Adresse introuvable/);
});

test('the check_schedule action tells when a Bordeaux round runs at night', async () => {
  const { gladys } = await startIntegration({
    config: { address: '12 rue Sainte-Catherine Bordeaux' },
    world: { geocode: LOCATIONS.bordeaux, datasets: { en_frcol_s: BORDEAUX_SECTORS } },
  });
  const ack = await gladys.fake.action('check_schedule');
  assert.match(
    ack.data.message.fr,
    /Emballages et papiers: Mardi, Vendredi → .*\(collecte de nuit/,
  );
});

test('disconnecting stops the timer', async () => {
  const { gladys, app } = await startIntegration({ config: TOULOUSE_CONFIG });
  await gladys.disconnect();
  app.stop(); // idempotent
});
