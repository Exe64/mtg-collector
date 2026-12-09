import test from 'node:test';
import assert from 'node:assert/strict';

// Listes collées en français (import de deck, Vérif deck, packs de lands). Mêmes
// prérequis que api.test.js : RUN_DB_TESTS=1 + Postgres/Redis migrés.
const RUN = process.env.RUN_DB_TESTS === '1';

test('intégration decks : noms français des listes collées', { skip: RUN ? false : 'RUN_DB_TESTS!=1' }, async (t) => {
  process.env.JWT_SECRET ||= 'integration-secret-integration-secret-xx';
  process.env.JWT_REFRESH_SECRET ||= 'integration-refresh-integration-refresh-x';
  process.env.COOKIE_SECURE = 'false';
  process.env.TRUST_PROXY = '0';

  const request = (await import('supertest')).default;
  const { pool } = await import('../../src/config/db.js');
  const { redis } = await import('../../src/config/redis.js');
  const { default: app } = await import('../../src/app.js');

  t.after(async () => {
    await pool.end().catch(() => {});
    await redis.quit().catch(() => {});
  });

  await pool.query('TRUNCATE collection_entries, collection_log, refresh_tokens, users, cards RESTART IDENTITY CASCADE');
  const id = (n) => `33333333-3333-3333-3333-${String(n).padStart(12, '0')}`;
  // « Meteor » est à la fois un nom anglais et le nom français de « Comet » : l'anglais prime.
  await pool.query(
    `INSERT INTO cards (scryfall_id, name, name_fr, type_line) VALUES
       ($1, 'Lightning Bolt', 'Foudre', 'Instant'),
       ($2, 'Meteor', NULL, 'Sorcery'),
       ($3, 'Comet', 'Meteor', 'Sorcery'),
       ($4, 'Fire // Ice', 'Feu // Glace', 'Instant // Instant'),
       ($5, 'Steam Vents', 'Cheminées à vapeur', 'Land — Island Mountain')`,
    [1, 2, 3, 4, 5].map(id),
  );

  const reg = await request(app).post('/api/auth/register')
    .send({ email: 'decks@test.io', password: 'Password1', display_name: 'Decks' });
  assert.equal(reg.status, 201);
  const api = (method, url) => request(app)[method](url).set({ Authorization: `Bearer ${reg.body.accessToken}` });

  await t.test('import de deck : noms français résolus, nom anglais prioritaire', async () => {
    const res = await api('post', '/api/decks')
      .send({ name: 'FR', format: 'casual', text: '2 Foudre\n1 Meteor\n1 Feu // Glace\n1 lightning bolt' });
    assert.equal(res.status, 201);
    assert.deepEqual(res.body.unknown, []);
    const { rows } = await pool.query(
      `SELECT c.name, d.quantity FROM deck_cards d JOIN cards c ON c.id = d.card_id
       WHERE d.deck_id = $1 ORDER BY c.name`,
      [res.body.id],
    );
    assert.deepEqual(rows.map((r) => [r.name, r.quantity]), [['Fire // Ice', 1], ['Lightning Bolt', 3], ['Meteor', 1]]);
  });

  await t.test('Vérif deck : un nom français compte les exemplaires possédés', async () => {
    assert.equal((await api('post', '/api/collection/adjust').send({ scryfall_id: id(1), delta: 1 })).status, 200);
    const res = await api('post', '/api/decks/check').send({ text: '2 Foudre' });
    assert.equal(res.status, 200);
    const [card] = res.body.cards;
    assert.deepEqual([card.name, card.needed, card.owned, card.missing], ['Lightning Bolt', 2, 1, 1]);
  });

  await t.test('pack de lands : nom français reconnu', async () => {
    const res = await api('post', '/api/land-packs')
      .send({ name: 'Izzet', cards: [{ name: 'Cheminées à vapeur', quantity: 1 }] });
    assert.equal(res.status, 201);
    assert.deepEqual(res.body.unknown, []);
    assert.deepEqual(res.body.pack.cards.map((c) => c.name), ['Steam Vents']);
  });
});
