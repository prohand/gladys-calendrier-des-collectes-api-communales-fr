import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEVICE_FEATURE_CATEGORIES, DEVICE_FEATURE_UNITS } from '@gladysassistant/integration-sdk';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { DEVICE_BLUEPRINTS, buildDiscoveredDevices } from '../src/devices/index.js';
import { collectionSchedule } from '../src/devices/collectionSchedule.js';
import { STREAMS, normalizeConfig } from '../src/config.js';

const gladys = createFakeGladys();
const config = normalizeConfig();

test('every blueprint exposes the required shape', () => {
  for (const bp of DEVICE_BLUEPRINTS) {
    assert.equal(typeof bp.key, 'string', 'key must be a string');
    assert.equal(typeof bp.deviceExternalId, 'function', 'deviceExternalId must be a function');
    assert.equal(typeof bp.buildDevice, 'function', 'buildDevice must be a function');
  }
});

test('Gladys accepts the discovery payload', async () => {
  // The SDK fake checks the payload like the host API does: external_id
  // prefix, known category/type/unit, and the NOT NULL feature columns.
  const fresh = createFakeGladys();
  await fresh.publishDiscoveredDevices(buildDiscoveredDevices(fresh, config));
  assert.equal(fresh.fake.discoveredDevices.length, DEVICE_BLUEPRINTS.length);
});

test('every feature carries the columns Gladys needs to create it', () => {
  for (const device of buildDiscoveredDevices(gladys, config)) {
    for (const feature of device.features) {
      const where = `${device.name} / ${feature.name ?? feature.external_id}`;
      assert.ok(typeof feature.name === 'string' && feature.name.length > 0, `${where}: name`);
      assert.ok(Number.isFinite(feature.min), `${where}: min must be a finite number`);
      assert.ok(Number.isFinite(feature.max), `${where}: max must be a finite number`);
      assert.ok(feature.min <= feature.max, `${where}: min must not exceed max`);
      assert.equal(typeof feature.read_only, 'boolean', `${where}: read_only`);
      assert.equal(typeof feature.has_feedback, 'boolean', `${where}: has_feedback`);
    }
  }
});

test('the schedule device has a days and a date feature per stream, never polled', () => {
  const device = collectionSchedule.buildDevice(gladys, config);
  assert.equal(device.name, 'Collectes des déchets');
  assert.equal(device.poll_frequency, undefined, 'the integration publishes on its own tick');
  assert.equal(device.features.length, STREAMS.length * 2);
  const days = device.features.find((f) => f.external_id.endsWith(':household-days'));
  assert.equal(days.category, DEVICE_FEATURE_CATEGORIES.DURATION);
  assert.equal(days.unit, DEVICE_FEATURE_UNITS.DAYS);
  assert.equal(days.read_only, true);
  const date = device.features.find((f) => f.external_id.endsWith(':household-date'));
  assert.equal(date.category, DEVICE_FEATURE_CATEGORIES.TEXT);
  assert.deepEqual([date.min, date.max], [0, 0]);
});

test('the names follow the language of the configuration, the external ids do not', () => {
  const french = collectionSchedule.buildDevice(gladys, normalizeConfig({ language: 'fr' }));
  const german = collectionSchedule.buildDevice(gladys, normalizeConfig({ language: 'de' }));
  assert.equal(german.name, 'Müllabfuhr');
  assert.equal(german.features[0].name, 'Restmüll – Tage bis zur Abholung');
  assert.equal(german.external_id, french.external_id);
  assert.deepEqual(
    german.features.map((f) => f.external_id),
    french.features.map((f) => f.external_id),
  );
});

test('external ids are built with gladys.externalIds and stay stable', () => {
  assert.equal(
    collectionSchedule.deviceExternalId(gladys),
    'ext:test-integration:collection-schedule:household',
  );
  assert.equal(
    collectionSchedule.featureExternalId(gladys, 'glass', 'date'),
    'ext:test-integration:collection-schedule:household:glass-date',
  );
});

test('buildStates publishes only the streams that have a next collection', async () => {
  const states = collectionSchedule.buildStates(gladys, {
    household: { date: '2026-12-03', days_until: 3 },
    recycling: null,
    green: null,
    glass: null,
  });
  assert.deepEqual(states, [
    {
      device_feature_external_id:
        'ext:test-integration:collection-schedule:household:household-days',
      state: 3,
    },
    {
      device_feature_external_id:
        'ext:test-integration:collection-schedule:household:household-date',
      text: '2026-12-03',
    },
  ]);
  // Gladys accepts them (numeric state, text state).
  const fresh = createFakeGladys();
  await fresh.publishStates(states);
  assert.equal(fresh.fake.lastState(states[1].device_feature_external_id), '2026-12-03');
});
