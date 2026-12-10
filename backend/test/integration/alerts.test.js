import test from 'node:test';
import assert from 'node:assert/strict';

// Webhook Discord par compte et relais des alertes de prix. Mêmes prérequis que
// api.test.js : RUN_DB_TESTS=1 + Postgres/Redis migrés.
const RUN = process.env.RUN_DB_TESTS === '1';

test('intégration alertes : webhook Discord', { skip: RUN ? false : 'RUN_DB_TESTS!=1' }, async (t) => {
  process.env.JWT_SECRET ||= 'integration-secret-integration-secret-xx';
  process.env.JWT_REFRESH_SECRET ||= 'integration-refresh-integration-refresh-x';
  process.env.COOKIE_SECURE = 'false';
  process.env.TRUST_PROXY = '0';

  const request = (await import('supertest')).default;
  const { pool } = await import('../../src/config/db.js');
  const { redis } = await import('../../src/config/redis.js');
  const { default: app } = await import('../../src/app.js');
  const { evaluateAlerts } = await import('../../src/services/alerts.js');

  t.after(async () => {
    await pool.end().catch(() => {});
    await redis.quit().catch(() => {});
  });

  await pool.query('TRUNCATE collection_entries, collection_log, refresh_tokens, users, cards RESTART IDENTITY CASCADE');
  const id = (n) => `44444444-4444-4444-4444-${String(n).padStart(12, '0')}`;
  await pool.query(
    `INSERT INTO cards (scryfall_id, name, type_line, prices_eur) VALUES
       ($1, 'Lightning Bolt', 'Instant', 1.50), ($2, 'Sol Ring', 'Artifact', 3.00)`,
    [id(1), id(2)],
  );

  // Le premier compte (admin) crée le second : l'inscription libre se ferme après lui.
  const bearer = (token) => (method, url) => request(app)[method](url).set({ Authorization: `Bearer ${token}` });
  const reg = await request(app).post('/api/auth/register').send({ email: 'hook@test.io', password: 'Password1', display_name: 'Hook' });
  assert.equal(reg.status, 201);
  const withHook = bearer(reg.body.accessToken);
  assert.equal((await withHook('post', '/api/auth/users').send({ email: 'nohook@test.io', password: 'Password1', display_name: 'NoHook' })).status, 201);
  const login = await request(app).post('/api/auth/login').send({ email: 'nohook@test.io', password: 'Password1' });
  assert.equal(login.status, 200);
  const without = bearer(login.body.accessToken);
  const HOOK = 'https://discord.com/api/webhooks/123456789/abc-DEF_123';

  // supertest passe par http, pas par fetch : seul l'appel sortant vers Discord est intercepté.
  const discord = t.mock.method(globalThis, 'fetch', async () => ({ ok: true, status: 204 }));

  await t.test('enregistrement : forme stricte, adresse jamais renvoyée', async () => {
    const refused = await Promise.all(
      ['http://127.0.0.1:6379/', 'https://example.com/api/webhooks/1/x', 'https://discord.com/api/webhooks/1/x?wait=1', 42]
        .map((url) => withHook('put', '/api/alerts/discord').send({ url })),
    );
    assert.deepEqual(refused.map((r) => r.status), [400, 400, 400, 400]);
    assert.deepEqual((await withHook('get', '/api/alerts/discord')).body, { configured: false });
    assert.equal((await withHook('post', '/api/alerts/discord/test')).status, 400);
    assert.equal((await withHook('put', '/api/alerts/discord').send({ url: HOOK })).status, 204);
    assert.deepEqual((await withHook('get', '/api/alerts/discord')).body, { configured: true });
    assert.deepEqual((await without('get', '/api/alerts/discord')).body, { configured: false });
    assert.equal(discord.mock.callCount(), 0);
  });

  await t.test('envoi de test : 204 si Discord accepte, 502 sinon', async () => {
    assert.equal((await withHook('post', '/api/alerts/discord/test')).status, 204);
    assert.equal(discord.mock.calls.at(-1).arguments[0], HOOK);
    discord.mock.mockImplementationOnce(async () => ({ ok: false, status: 404 }));
    assert.equal((await withHook('post', '/api/alerts/discord/test')).status, 502);
  });

  await t.test('job de prix : un seul message, pour le compte qui a un webhook', async () => {
    const created = await Promise.all([withHook, without].flatMap((api) => [
      api('post', '/api/alerts').send({ scryfall_id: id(1), direction: 'below', threshold_eur: 2 }),
      api('post', '/api/alerts').send({ scryfall_id: id(2), direction: 'above', threshold_eur: 2.5 }),
    ]));
    assert.deepEqual(created.map((r) => r.status), [201, 201, 201, 201]);
    discord.mock.resetCalls();
    assert.equal(await evaluateAlerts(), 4);
    assert.equal(discord.mock.callCount(), 1);
    const [url, init] = discord.mock.calls[0].arguments;
    assert.equal(url, HOOK);
    const { content } = JSON.parse(init.body);
    assert.match(content, /Lightning Bolt est descendue à 1\.50 € \(seuil 2\.00 €\)/);
    assert.match(content, /Sol Ring est montée à 3\.00 € \(seuil 2\.50 €\)/);
    // La cloche garde les deux notifications de chaque compte, Discord ou non.
    assert.equal((await without('get', '/api/alerts/notifications')).body.unread, 2);
    // Alertes déjà déclenchées : rien de neuf, rien d'envoyé.
    assert.equal(await evaluateAlerts(), 0);
    assert.equal(discord.mock.callCount(), 1);
  });

  await t.test('Discord en panne : le job continue, la cloche est servie', async () => {
    assert.equal((await withHook('post', '/api/alerts').send({ scryfall_id: id(1), direction: 'below', threshold_eur: 2 })).status, 201);
    discord.mock.mockImplementationOnce(async () => { throw new Error('réseau'); });
    assert.equal(await evaluateAlerts(), 1);
    assert.equal((await withHook('get', '/api/alerts/notifications')).body.notifications.length, 3);
  });

  await t.test('#63 impression foil uniquement : alerte et prix cible suivent la cote foil', async () => {
    // Aucune cote non-foil : avant #63, ni l'alerte ni le prix cible ne se déclenchaient.
    await pool.query("INSERT INTO cards (scryfall_id, name, type_line, prices_eur_foil) VALUES ($1, 'Promo Foil', 'Creature', 4.00)", [id(3)]);
    assert.equal((await without('post', '/api/alerts').send({ scryfall_id: id(3), direction: 'below', threshold_eur: 5 })).status, 201);
    assert.equal((await without('post', '/api/wishlist').send({ scryfall_id: id(3) })).status, 201);
    const { body: { items: [w] } } = await without('get', '/api/wishlist');
    assert.equal((await without('patch', `/api/wishlist/${w.id}`).send({ target_eur: 4.5 })).status, 204);
    const { body: { items: [item] } } = await without('get', '/api/wishlist');
    assert.deepEqual([Number(item.eur), item.foil_price, item.target_reached], [4, true, true]);
    assert.equal(Number((await without('get', '/api/alerts')).body.alerts.find((a) => a.name === 'Promo Foil').current_eur), 4);
    assert.equal(await evaluateAlerts(), 2);
    const { notifications } = (await without('get', '/api/alerts/notifications')).body;
    assert.ok(notifications.some((n) => /Promo Foil est descendue à 4\.00 € \(seuil 5\.00 €\)/.test(n.message)));
    assert.ok(notifications.some((n) => /Promo Foil est à 4\.00 € \(prix cible 4\.50 €\)/.test(n.message)));
  });

  await t.test('retrait du webhook : plus aucun envoi', async () => {
    assert.equal((await withHook('put', '/api/alerts/discord').send({ url: null })).status, 204);
    assert.deepEqual((await withHook('get', '/api/alerts/discord')).body, { configured: false });
    assert.equal((await withHook('post', '/api/alerts').send({ scryfall_id: id(1), direction: 'below', threshold_eur: 2 })).status, 201);
    discord.mock.resetCalls();
    assert.equal(await evaluateAlerts(), 1);
    assert.equal(discord.mock.callCount(), 0);
  });
});
