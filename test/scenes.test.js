import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TOULOUSE_CONFIG, TOULOUSE_RECYCLING, startIntegration } from './helpers.js';

test('get_next_collection returns the next collection of any stream', async () => {
  const { gladys, setTime } = await startIntegration({ config: TOULOUSE_CONFIG });
  setTime('2026-12-01T10:00:00Z'); // Tuesday
  const ack = await gladys.fake.sceneAction('get_next_collection', { stream: 'any' });
  assert.deepEqual(ack, {
    success: true,
    data: {
      outputs: {
        found: true,
        date: '2026-12-02',
        days_until: 1,
        streams: 'Emballages et papiers',
        is_today: false,
        is_tomorrow: true,
      },
    },
  });
});

test('get_next_collection returns the next collection of one stream', async () => {
  const { gladys } = await startIntegration({ config: TOULOUSE_CONFIG });
  const ack = await gladys.fake.sceneAction('get_next_collection', { stream: 'household' });
  assert.equal(ack.data.outputs.date, '2026-11-30');
  assert.equal(ack.data.outputs.is_today, true);
});

test('get_next_collection says when a stream has no schedule', async () => {
  const { gladys } = await startIntegration({ config: TOULOUSE_CONFIG });
  const ack = await gladys.fake.sceneAction('get_next_collection', { stream: 'glass' });
  assert.deepEqual(ack.data.outputs, {
    found: false,
    date: '',
    days_until: -1,
    streams: '',
    is_today: false,
    is_tomorrow: false,
  });
});

test('refresh_schedule reads the portal again, without firing a scene event', async () => {
  const { gladys, world, fetchImpl } = await startIntegration({ config: TOULOUSE_CONFIG });
  const calls = fetchImpl.calls.length;
  world.datasets['dechets-collecte-selective'] = [
    { ...TOULOUSE_RECYCLING[0], infobulle_pdi: 'Mardi' },
  ];
  const ack = await gladys.fake.sceneAction('refresh_schedule');
  assert.ok(fetchImpl.calls.length > calls);
  assert.deepEqual(ack.data.outputs, {
    success: true,
    next_date: '2026-11-30',
    next_streams: 'Ordures ménagères',
  });
  // The rule changed, but an action never fires an event (no scene loops).
  assert.equal(gladys.fake.sceneEvents.length, 0);
  assert.equal(
    gladys.fake.lastState('ext:test-integration:collection-schedule:household:recycling-date'),
    '2026-12-01',
  );
});

test('refresh_schedule reports a failure through its output', async () => {
  const { gladys, world } = await startIntegration({ config: TOULOUSE_CONFIG });
  world.down = true;
  const ack = await gladys.fake.sceneAction('refresh_schedule');
  assert.equal(ack.success, true);
  assert.equal(ack.data.outputs.success, false);
  assert.equal(ack.data.outputs.next_date, '2026-11-30', 'the last known schedule still answers');
});
