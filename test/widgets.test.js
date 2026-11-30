import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateWidgetContent } from '@gladysassistant/integration-sdk';
import { LANGUAGES } from '../src/i18n.js';
import { TOULOUSE_CONFIG, startIntegration } from './helpers.js';

const getContent = async (gladys, language = 'en') => {
  const ack = await gladys.fake.widgetGet('next_collections', { language });
  assert.equal(ack.success, true);
  return ack.data.content;
};

test('the next_collections content is rendered exactly as sent, in every language', async () => {
  const { gladys } = await startIntegration({
    config: { ...TOULOUSE_CONFIG, glass_rule: 'Thursday' },
  });
  for (const language of LANGUAGES) {
    // [] = nothing the core would drop, truncate or trim to the content budget.
    assert.deepEqual(validateWidgetContent(await getContent(gladys, language)), [], language);
  }
});

test('the content shows the next collection, the coming ones and the source', async () => {
  const { gladys } = await startIntegration({ config: TOULOUSE_CONFIG });
  const content = await getContent(gladys, 'fr');
  const tile = content.components.find((c) => c.type === 'value');
  assert.equal(tile.value, "Aujourd'hui");
  assert.equal(tile.label, 'Ordures ménagères');
  const list = content.components.find((c) => c.type === 'card-list');
  assert.equal(list.items.length, 8);
  assert.deepEqual(list.items[1], {
    title: 'Emballages et papiers',
    subtitle: 'Mercredi 2 décembre',
    badge: { text: 'Dans 2 jours', color: 'neutral' },
  });
  const status = content.components.find((c) => c.type === 'status');
  assert.deepEqual(
    status.items.map((item) => item.value).filter((value) => !/\d/.test(value)),
    ['Toulouse Métropole', 'Blagnac', 'À jour'],
  );
  // The town only, never the address: a dashboard can hang on a public wall.
  assert.ok(!JSON.stringify(content).includes('Grenade'));
});

test('a later collection shows its number of days', async () => {
  const { gladys, setTime } = await startIntegration({
    config: { source: 'manual', glass_rule: 'Samedi' },
  });
  setTime('2026-11-30T10:00:00Z');
  const tile = (await getContent(gladys, 'de')).components.find((c) => c.type === 'value');
  assert.deepEqual([tile.value, tile.unit], [5, 'Tage']);
});

test('without schedule the widget explains what to do, and stays valid', async () => {
  const { gladys } = await startIntegration({ config: {} });
  const content = await getContent(gladys, 'es');
  assert.deepEqual(validateWidgetContent(content), []);
  assert.match(content.components[0].text, /Ninguna recogida prevista/);
});

test('the refresh button reads the portal again and answers a short toast', async () => {
  const { gladys, world } = await startIntegration({ config: TOULOUSE_CONFIG });
  const button = (await getContent(gladys)).components.find((c) => c.type === 'button');
  let ack = await gladys.fake.widgetAction('next_collections', button.action.key);
  assert.equal(ack.success, true);
  assert.equal(ack.data.message.fr, 'Calendrier mis à jour.');
  world.down = true;
  ack = await gladys.fake.widgetAction('next_collections', button.action.key);
  assert.equal(ack.success, true);
  assert.match(ack.data.message.en, /did not answer/);
  for (const text of Object.values(ack.data.message)) {
    assert.ok(text.length <= 200, text);
  }
});

test('an unknown widget action fails, so the user sees the error', async () => {
  const { gladys } = await startIntegration({ config: TOULOUSE_CONFIG });
  const ack = await gladys.fake.widgetAction('next_collections', 'explode');
  assert.equal(ack.success, false);
  assert.match(ack.error, /Unknown widget action/);
});
