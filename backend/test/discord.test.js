import test from 'node:test';
import assert from 'node:assert/strict';

import { DISCORD_WEBHOOK, discordMessage, sendDiscord } from '../src/services/discord.js';

test('webhook Discord : seule la forme officielle est acceptée', () => {
  for (const ok of [
    'https://discord.com/api/webhooks/123456789012345678/AbC-dEf_012',
    'https://discordapp.com/api/webhooks/1/x',
  ]) assert.ok(DISCORD_WEBHOOK.test(ok), ok);
  for (const ko of [
    'http://discord.com/api/webhooks/1/x',
    'https://discord.com.evil.io/api/webhooks/1/x',
    'https://evil.io/?https://discord.com/api/webhooks/1/x',
    'https://discord.com@127.0.0.1/api/webhooks/1/x',
    'https://discord.com/api/webhooks/1/x/../../users/@me',
    'https://discord.com/api/webhooks/1/x?wait=true',
    'https://discord.com/api/webhooks/1/x\nhttps://evil.io',
    'http://localhost:6379/',
    '',
  ]) assert.ok(!DISCORD_WEBHOOK.test(ko), ko);
});

test('sendDiscord : une adresse hors forme n\'est jamais appelée', async (t) => {
  const fetchMock = t.mock.method(globalThis, 'fetch', async () => ({ ok: true }));
  assert.equal(await sendDiscord('http://127.0.0.1:5432/', 'x'), false);
  assert.equal(fetchMock.mock.callCount(), 0);
  assert.equal(await sendDiscord('https://discord.com/api/webhooks/1/x', '@everyone'), true);
  const [url, init] = fetchMock.mock.calls[0].arguments;
  assert.equal(url, 'https://discord.com/api/webhooks/1/x');
  assert.equal(init.redirect, 'error');
  assert.deepEqual(JSON.parse(init.body), { content: '@everyone', allowed_mentions: { parse: [] } });
});

test('sendDiscord : refus ou panne réseau → false, sans exception', async (t) => {
  const fetchMock = t.mock.method(globalThis, 'fetch', async () => ({ ok: false, status: 404 }));
  assert.equal(await sendDiscord('https://discord.com/api/webhooks/1/x', 'x'), false);
  fetchMock.mock.mockImplementation(async () => { throw new Error('réseau'); });
  assert.equal(await sendDiscord('https://discord.com/api/webhooks/1/x', 'x'), false);
});

test('discordMessage : regroupe, et coupe sous 2000 caractères', () => {
  assert.equal(discordMessage(['a', 'b']), '**MTG Collector**\n• a\n• b');
  const long = discordMessage(Array.from({ length: 100 }, (_, i) => `Carte ${i} est descendue à 1.00 € (seuil 2.00 €)`));
  assert.ok(long.length <= 2000);
  const kept = long.split('\n').filter((l) => l.startsWith('• ')).length;
  assert.match(long, new RegExp(`… et ${100 - kept} autre\\(s\\), à voir dans l'application$`));
});
