import test from 'node:test';
import assert from 'node:assert/strict';

// Wishlist orientée achat : quantité, prix cible, signal « cible atteinte », manquantes d'un deck.
// Mêmes prérequis que api.test.js : RUN_DB_TESTS=1 + Postgres/Redis migrés.
const RUN = process.env.RUN_DB_TESTS === '1';

test('intégration wishlist : quantité et prix cible', { skip: RUN ? false : 'RUN_DB_TESTS!=1' }, async (t) => {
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
  const id = (n) => `55555555-5555-5555-5555-${String(n).padStart(12, '0')}`;
  await pool.query(
    `INSERT INTO cards (scryfall_id, name, type_line, prices_eur) VALUES
       ($1, 'Lightning Bolt', 'Instant', 1.50), ($2, 'Lightning Bolt', 'Instant', 0.80),
       ($3, 'Sol Ring', 'Artifact', 3.00), ($4, 'Steam Vents', 'Land — Island Mountain', NULL)`,
    [1, 2, 3, 4].map(id),
  );

  const reg = await request(app).post('/api/auth/register')
    .send({ email: 'wish@test.io', password: 'Password1', display_name: 'Wish' });
  assert.equal(reg.status, 201);
  const api = (method, url) => request(app)[method](url).set({ Authorization: `Bearer ${reg.body.accessToken}` });
  const line = async (name) => (await api('get', '/api/wishlist')).body.items.find((i) => i.name === name);
  const notifs = async () => (await api('get', '/api/alerts/notifications')).body.notifications;

  const added = await api('post', '/api/wishlist').send({ scryfall_id: id(1) });
  assert.equal(added.status, 201);
  const bolt = `/api/wishlist/${added.body.id}`;

  await t.test('quantité : 1 par défaut, modifiable, coût estimé multiplié', async () => {
    const before = (await api('get', '/api/wishlist')).body;
    assert.deepEqual(
      [before.items[0].quantity, before.items[0].target_eur, before.items[0].target_reached, before.totalEur],
      [1, null, false, 1.5],
    );
    assert.equal((await api('patch', bolt).send({ quantity: 3 })).status, 204);
    assert.equal((await api('get', '/api/wishlist')).body.totalEur, 4.5);
  });

  await t.test('modification refusée : valeurs hors bornes, corps vide, ligne inconnue', async () => {
    const refused = await Promise.all([
      { quantity: 0 }, { quantity: 1000 }, { quantity: 1.5 }, { target_eur: 0 }, { target_eur: -1 }, { target_eur: '2' }, {},
    ].map((body) => api('patch', bolt).send(body)));
    assert.deepEqual(refused.map((r) => r.status), [400, 400, 400, 400, 400, 400, 400]);
    assert.equal((await api('patch', '/api/wishlist/999999').send({ quantity: 2 })).status, 404);
    assert.equal((await line('Lightning Bolt')).quantity, 3);
  });

  await t.test('prix cible atteint : une notification, une seule fois', async () => {
    assert.equal((await api('patch', bolt).send({ target_eur: 1 })).status, 204);
    assert.equal((await line('Lightning Bolt')).target_reached, false);
    assert.equal(await evaluateAlerts(), 0); // 1,50 € au-dessus de la cible de 1 €

    assert.equal((await api('patch', bolt).send({ target_eur: 2 })).status, 204);
    assert.deepEqual([(await line('Lightning Bolt')).target_eur, (await line('Lightning Bolt')).target_reached], ['2.00', true]);
    assert.equal(await evaluateAlerts(), 1);
    const [first] = await notifs();
    assert.deepEqual([first.type, first.message, first.scryfall_id], ['wishlist_target', 'Lightning Bolt est à 1.50 € (prix cible 2.00 €)', id(1)]);
    assert.equal(await evaluateAlerts(), 0);
  });

  await t.test('réarmement : seulement quand le prix cible change', async () => {
    assert.equal((await api('patch', bolt).send({ target_eur: 2, quantity: 2 })).status, 204);
    assert.equal(await evaluateAlerts(), 0);
    assert.equal((await api('patch', bolt).send({ target_eur: 1.8 })).status, 204);
    assert.equal(await evaluateAlerts(), 1);
    assert.equal((await notifs()).length, 2);
    assert.equal((await api('patch', bolt).send({ target_eur: null })).status, 204);
    assert.deepEqual([(await line('Lightning Bolt')).target_eur, (await line('Lightning Bolt')).target_reached], [null, false]);
    assert.equal(await evaluateAlerts(), 0);
  });

  await t.test('cible atteinte : relayée vers Discord', async () => {
    const discord = t.mock.method(globalThis, 'fetch', async () => ({ ok: true, status: 204 }));
    assert.equal((await api('put', '/api/alerts/discord').send({ url: 'https://discord.com/api/webhooks/1/x' })).status, 204);
    assert.equal((await api('patch', bolt).send({ target_eur: 5 })).status, 204);
    assert.equal(await evaluateAlerts(), 1);
    assert.equal(discord.mock.callCount(), 1);
    assert.match(JSON.parse(discord.mock.calls[0].arguments[1].body).content, /Lightning Bolt est à 1\.50 € \(prix cible 5\.00 €\)/);
  });

  await t.test('manquantes d\'un deck : quantité reportée, ligne existante relevée, jamais baissée', async () => {
    const deck = await api('post', '/api/decks').send({ name: 'Burn', format: 'modern', text: '4 Lightning Bolt\n1 Sol Ring\n2 Steam Vents' });
    assert.equal(deck.status, 201);
    const push = () => api('post', `/api/decks/${deck.body.id}/missing-to-wishlist`);

    // Lightning Bolt est déjà en wishlist (2 exemplaires) : pas de seconde ligne, quantité portée à 4.
    assert.deepEqual((await push()).body, { added: 2, missing: 3 });
    const { items } = (await api('get', '/api/wishlist')).body;
    assert.deepEqual(
      items.map((i) => [i.name, i.quantity]).sort(),
      [['Lightning Bolt', 4], ['Sol Ring', 1], ['Steam Vents', 2]],
    );

    assert.equal((await api('patch', bolt).send({ quantity: 10 })).status, 204);
    assert.deepEqual((await push()).body, { added: 0, missing: 3 });
    assert.equal((await line('Lightning Bolt')).quantity, 10);
  });

  await t.test('copie hors ligne : collection et wishlist du compte, en lignes compactes', async () => {
    await pool.query("UPDATE cards SET name_fr = 'Foudre', set_code = 'tst', collector_number = '7' WHERE scryfall_id = $1", [id(2)]);
    assert.equal((await api('post', '/api/collection/adjust')
      .send({ scryfall_id: id(2), delta: 2, finish: 'foil', language: 'fr', location: 'Classeur A' })).status, 200);

    const res = await api('get', '/api/collection/offline');
    assert.equal(res.status, 200);
    assert.ok(Date.now() - Date.parse(res.body.at) < 60000);
    assert.deepEqual(res.body.collection, [['Lightning Bolt', 'Foudre', 'tst', '7', 'foil', 'fr', 'NM', 2, 'Classeur A']]);
    assert.deepEqual(res.body.wishlist, [
      ['Lightning Bolt', null, null, null, 10, 5, 1.5],
      ['Sol Ring', null, null, null, 1, null, 3],
      ['Steam Vents', null, null, null, 2, null, null],
    ]);

    // Un autre compte ne reçoit rien de celui-ci.
    assert.equal((await api('post', '/api/auth/users').send({ email: 'other@test.io', password: 'Password1', display_name: 'Other' })).status, 201);
    const login = await request(app).post('/api/auth/login').send({ email: 'other@test.io', password: 'Password1' });
    const other = await request(app).get('/api/collection/offline').set({ Authorization: `Bearer ${login.body.accessToken}` });
    assert.deepEqual([other.body.collection, other.body.wishlist], [[], []]);
    assert.notEqual(other.body.user, res.body.user);
    assert.equal((await request(app).get('/api/collection/offline')).status, 401);
  });
});
