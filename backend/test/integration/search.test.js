import test from 'node:test';
import assert from 'node:assert/strict';

// Recherche avancée (#68) : toutes les cartes Scryfall, marquées possédées par oracle_id.
// Mêmes prérequis que api.test.js : RUN_DB_TESTS=1 + Postgres/Redis migrés. Scryfall est simulé.
const RUN = process.env.RUN_DB_TESTS === '1';

test('intégration recherche avancée', { skip: RUN ? false : 'RUN_DB_TESTS!=1' }, async (t) => {
  process.env.JWT_SECRET ||= 'integration-secret-integration-secret-xx';
  process.env.JWT_REFRESH_SECRET ||= 'integration-refresh-integration-refresh-x';
  process.env.COOKIE_SECURE = 'false';
  process.env.TRUST_PROXY = '0';

  const request = (await import('supertest')).default;
  const { pool } = await import('../../src/config/db.js');
  const { redis } = await import('../../src/config/redis.js');
  const { default: app } = await import('../../src/app.js');

  const realFetch = globalThis.fetch;
  t.after(async () => {
    globalThis.fetch = realFetch;
    await pool.end().catch(() => {});
    await redis.quit().catch(() => {});
  });

  await pool.query('TRUNCATE collection_entries, collection_log, refresh_tokens, users, cards RESTART IDENTITY CASCADE');
  const keys = await redis.keys('scry:*');
  if (keys.length) await redis.del(...keys);

  const oracle = (n) => `66666666-6666-6666-6666-${String(n).padStart(12, '0')}`;
  const print = (n) => `77777777-7777-7777-7777-${String(n).padStart(12, '0')}`;
  // Exemplaire possédé : une autre impression (print 101) de la carte oracle 1.
  await pool.query(
    "INSERT INTO cards (scryfall_id, oracle_id, name, type_line) VALUES ($1, $2, 'Elf 1', 'Creature — Elf')",
    [print(101), oracle(1)],
  );

  // Scryfall simulé : 3 pages de 2 cartes ; seule la carte 1 (page 1) est possédée.
  const pages = [[1, 2], [3, 4], [5, 6]];
  const calls = [];
  globalThis.fetch = async (url) => {
    const u = new URL(url);
    calls.push(u.pathname + u.search);
    if (u.pathname === '/catalog/creature-types') {
      return new Response(JSON.stringify({ data: ['Elf', 'Goblin'] }), { status: 200 });
    }
    const q = u.searchParams.get('q');
    if (q === 'bad:syntax') return new Response(JSON.stringify({ details: 'bad' }), { status: 400 });
    if (q === 'nothing') return new Response('{}', { status: 404 });
    const p = Number(u.searchParams.get('page'));
    const data = pages[p - 1].map((n) => ({
      id: print(n), oracle_id: oracle(n), name: `Elf ${n}`, type_line: 'Creature — Elf', set: 'tst', prices: {},
    }));
    return new Response(JSON.stringify({ total_cards: 6, has_more: p < pages.length, data }), { status: 200 });
  };

  const reg = await request(app).post('/api/auth/register')
    .send({ email: 'search@test.io', password: 'Password1', display_name: 'Search' });
  assert.equal(reg.status, 201);
  const api = (url) => request(app).get(url).set({ Authorization: `Bearer ${reg.body.accessToken}` });
  assert.equal((await request(app).post('/api/collection/adjust').set({ Authorization: `Bearer ${reg.body.accessToken}` })
    .send({ scryfall_id: print(101), delta: 3 })).status < 300, true);

  await t.test('toutes : une page, carte possédée marquée par oracle_id, quelle que soit l\'impression', async () => {
    const r = await api('/api/cards/advanced?q=t%3Aelf');
    assert.equal(r.status, 200);
    assert.deepEqual(r.body.cards.map((c) => [c.name, c.owned, c.type_line]), [['Elf 1', 3, 'Creature — Elf'], ['Elf 2', 0, 'Creature — Elf']]);
    assert.deepEqual([r.body.total, r.body.nextPage, r.body.scanned], [6, 2, 1]);
  });

  await t.test('manquantes : la possédée est écartée, pages enchaînées jusqu\'à la fin', async () => {
    const r = await api('/api/cards/advanced?q=t%3Aelf&owned=missing');
    assert.deepEqual(r.body.cards.map((c) => c.name), ['Elf 2', 'Elf 3', 'Elf 4', 'Elf 5', 'Elf 6']);
    assert.deepEqual([r.body.nextPage, r.body.scanned], [null, 3]);
  });

  await t.test('possédées : reprise depuis la page demandée', async () => {
    const r = await api('/api/cards/advanced?q=t%3Aelf&owned=owned');
    assert.deepEqual(r.body.cards.map((c) => c.name), ['Elf 1']);
    const later = await api('/api/cards/advanced?q=t%3Aelf&owned=owned&page=2');
    assert.deepEqual([later.body.cards.length, later.body.nextPage, later.body.scanned], [0, null, 2]);
  });

  await t.test('cache partagé : une page déjà lue ne rappelle pas Scryfall', async () => {
    const before = calls.length;
    await api('/api/cards/advanced?q=t%3Aelf');
    assert.equal(calls.length, before);
  });

  await t.test('requête vide, sans résultat, syntaxe invalide, sans connexion', async () => {
    assert.deepEqual((await api('/api/cards/advanced?q=')).body, { cards: [], total: 0, nextPage: null, scanned: 0 });
    assert.deepEqual((await api('/api/cards/advanced?q=nothing')).body.cards, []);
    const bad = await api('/api/cards/advanced?q=bad%3Asyntax');
    assert.deepEqual([bad.status, bad.body.error], [400, 'Recherche invalide : vérifie la syntaxe Scryfall.']);
    assert.equal((await request(app).get('/api/cards/advanced?q=t%3Aelf')).status, 401);
  });

  await t.test('types de créature : catalogue Scryfall mis en cache', async () => {
    assert.deepEqual((await api('/api/cards/creature-types')).body, { types: ['Elf', 'Goblin'] });
    const before = calls.length;
    await api('/api/cards/creature-types');
    assert.equal(calls.length, before);
  });
});
