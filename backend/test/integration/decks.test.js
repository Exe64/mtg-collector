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

  // --- Plan #66 -------------------------------------------------------------
  const lines = async (deckId) => (await pool.query(
    `SELECT c.name, d.zone, d.quantity, d.finish FROM deck_cards d JOIN cards c ON c.id = d.card_id
     WHERE d.deck_id = $1 ORDER BY c.name, d.zone`,
    [deckId],
  )).rows.map((r) => `${r.quantity} ${r.name} ${r.zone} ${r.finish}`);

  await t.test('duplication : copie indépendante, cartes, format, notes et image de fond repris', async () => {
    const made = await api('post', '/api/decks')
      .send({ name: 'Original', format: 'modern', notes: 'à tester', text: '2 Foudre *F*\nSideboard\n1 Comet' });
    assert.equal(made.status, 201);
    assert.equal((await api('patch', `/api/decks/${made.body.id}`).send({ cover_scryfall_id: id(1) })).status, 200);

    const copy = await api('post', `/api/decks/${made.body.id}/duplicate`);
    assert.equal(copy.status, 201);
    assert.notEqual(copy.body.id, made.body.id);
    const { body } = await api('get', `/api/decks/${copy.body.id}`);
    assert.deepEqual([body.deck.name, body.deck.format, body.deck.notes, body.deck.cover_scryfall_id],
      ['Original (copie)', 'modern', 'à tester', id(1)]);
    assert.deepEqual(await lines(copy.body.id), ['1 Comet side nonfoil', '2 Lightning Bolt main foil']);

    // Modifier la copie ne touche pas l'original.
    assert.equal((await api('post', `/api/decks/${copy.body.id}/cards`).send({ name: 'Meteor' })).status, 201);
    assert.deepEqual(await lines(made.body.id), ['1 Comet side nonfoil', '2 Lightning Bolt main foil']);

    // Deck d'un autre compte, deck inconnu : 404 ; nom de 200 caractères : la copie tient dans la colonne.
    const account = { email: 'autre@test.io', password: 'Password1' };
    assert.equal((await api('post', '/api/auth/users').send({ ...account, display_name: 'Autre' })).status, 201);
    const other = await request(app).post('/api/auth/login').send(account);
    assert.equal(other.status, 200);
    const stranger = await request(app).post(`/api/decks/${made.body.id}/duplicate`)
      .set({ Authorization: `Bearer ${other.body.accessToken}` });
    assert.equal(stranger.status, 404);
    assert.equal((await api('post', '/api/decks/999999/duplicate')).status, 404);
    const long = await api('post', '/api/decks').send({ name: 'x'.repeat(200), format: 'casual' });
    const longCopy = await api('post', `/api/decks/${long.body.id}/duplicate`);
    assert.equal(longCopy.status, 201);
    const { rows: [{ name }] } = await pool.query('SELECT name FROM decks WHERE id = $1', [longCopy.body.id]);
    assert.equal(name, `${'x'.repeat(192)} (copie)`);
  });

  await t.test('pack de lands : nom français reconnu', async () => {
    const res = await api('post', '/api/land-packs')
      .send({ name: 'Izzet', cards: [{ name: 'Cheminées à vapeur', quantity: 1 }] });
    assert.equal(res.status, 201);
    assert.deepEqual(res.body.unknown, []);
    assert.deepEqual(res.body.pack.cards.map((c) => c.name), ['Steam Vents']);
  });
});
