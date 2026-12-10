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

  await t.test('versions : enregistrer, comparer à l\'état actuel, restaurer sans rien perdre, 20 gardées', async () => {
    await pool.query(`UPDATE cards SET prices_eur = 2, prices_eur_foil = 5 WHERE name = 'Lightning Bolt'`);
    await pool.query(`UPDATE cards SET prices_eur = 10 WHERE name = 'Meteor'`);
    await pool.query(`UPDATE cards SET prices_eur = 1 WHERE name = 'Comet'`);
    const { body: { id: deck } } = await api('post', '/api/decks')
      .send({ name: 'Versions', format: 'casual', text: '2 Foudre *F*\n1 Comet\nSideboard\n1 Meteor' });
    const v = (suffix = '') => `/api/decks/${deck}/versions${suffix}`;

    assert.equal((await api('post', v()).send({ label: '  ' })).status, 400);
    const first = await api('post', v()).send({ label: ' Départ ' });
    assert.equal(first.status, 201);
    assert.deepEqual((await api('get', v())).body.versions.map((x) => [x.label, x.count]), [['Départ', 3]]);

    // Sans changement : aucun écart. Puis : −1 Bolt foil, Comet retirée, Meteor passée au principal.
    const same = await api('get', v(`/${first.body.id}`));
    assert.deepEqual([same.body.added, same.body.removed, same.body.costDiff], [[], [], 0]);
    const cards = (await api('get', `/api/decks/${deck}`)).body.cards;
    const line = (name) => cards.find((c) => c.name === name).id;
    assert.equal((await api('patch', `/api/decks/${deck}/cards/${line('Lightning Bolt')}`).send({ quantity: 1 })).status, 200);
    assert.equal((await api('delete', `/api/decks/${deck}/cards/${line('Comet')}`)).status, 204);
    assert.equal((await api('patch', `/api/decks/${deck}/cards/${line('Meteor')}`).send({ zone: 'main' })).status, 200);
    const diff = (await api('get', v(`/${first.body.id}`))).body;
    assert.equal(diff.version.label, 'Départ');
    assert.deepEqual(diff.added, [{ name: 'Meteor', quantity: 1, eur: 10 }]);
    assert.deepEqual(diff.removed, [{ name: 'Comet', quantity: 1, eur: 1 }, { name: 'Lightning Bolt', quantity: 1, eur: 5 }]);
    assert.equal(diff.costDiff, 4); // (5 + 10) − (2 × 5 + 1)

    // Restauration : la liste d'origine revient, zones et finitions comprises ; l'état remplacé reste disponible.
    const changed = await lines(deck);
    assert.equal((await api('post', v(`/${first.body.id}/restore`))).status, 200);
    assert.deepEqual(await lines(deck), ['1 Comet main nonfoil', '2 Lightning Bolt main foil', '1 Meteor side nonfoil']);
    const [undo] = (await api('get', v())).body.versions;
    assert.equal(undo.label, 'Avant restauration de « Départ »');
    assert.equal((await api('post', v(`/${undo.id}/restore`))).status, 200);
    assert.deepEqual(await lines(deck), changed);

    // Version d'un autre deck, version inconnue, identifiant non entier.
    const { body: { id: elsewhere } } = await api('post', '/api/decks').send({ name: 'Ailleurs', format: 'casual' });
    assert.equal((await api('get', `/api/decks/${elsewhere}/versions/${first.body.id}`)).status, 404);
    assert.equal((await api('post', `/api/decks/${elsewhere}/versions/${first.body.id}/restore`)).status, 404);
    assert.equal((await api('get', v('/999999'))).status, 404);
    assert.equal((await api('get', v('/abc'))).status, 400);
    assert.deepEqual(await lines(elsewhere), []);

    // 20 versions gardées : la plus ancienne part ; la restaurer au moment où elle est évincée fonctionne encore.
    for (let i = 0; i < 20; i += 1) {
      // eslint-disable-next-line no-await-in-loop
      assert.equal((await api('post', v()).send({ label: `v${i}` })).status, 201);
    }
    const kept = (await api('get', v())).body.versions;
    assert.equal(kept.length, 20);
    assert.deepEqual([kept[0].label, kept[19].label], ['v19', 'v0']);
    assert.equal((await api('post', v(`/${kept[19].id}/restore`))).status, 200);
    assert.deepEqual(await lines(deck), changed);
    assert.equal((await api('get', v())).body.versions.length, 20);

    // Supprimer le deck emporte ses versions.
    assert.equal((await api('delete', `/api/decks/${deck}`)).status, 204);
    const { rows: [{ n }] } = await pool.query('SELECT COUNT(*)::int AS n FROM deck_versions WHERE deck_id = $1', [deck]);
    assert.equal(n, 0);
  });

  await t.test('Vérif deck : coût des manquantes à l\'impression la moins chère, wishlist sans deck', async () => {
    // Deux impressions de Fire // Ice : la moins chère chiffre le manque. « Inconnue » n'est pas en base.
    await pool.query(
      `INSERT INTO cards (scryfall_id, name, type_line, prices_eur, updated_at) VALUES
         ($1, 'Fire // Ice', 'Instant // Instant', 0.5, '2026-11-01T00:00:00Z'),
         ($2, 'Mountain', 'Basic Land — Mountain', 0.1, now())`,
      [id(6), id(7)],
    );
    await pool.query(`UPDATE cards SET prices_eur = 3 WHERE scryfall_id = $1`, [id(4)]);
    await pool.query(`UPDATE cards SET updated_at = '2026-12-01T00:00:00Z' WHERE name = 'Meteor'`);
    const text = '3 Foudre\n2 Fire // Ice\n1 Meteor\n1 Inconnue\n4 Mountain\nMaybeboard\n1 Comet';

    const res = await api('post', '/api/decks/check').send({ text });
    assert.equal(res.status, 200);
    const by = Object.fromEntries(res.body.cards.map((c) => [c.name, c]));
    // Lightning Bolt : 1 possédé sur 3, 2 € pièce ; Mountain : terrain de base, ni manquant ni chiffré.
    assert.deepEqual([by['Lightning Bolt'].missing, by['Lightning Bolt'].eur], [2, 2]);
    assert.deepEqual([by['Fire // Ice'].missing, by['Fire // Ice'].eur], [2, 0.5]);
    assert.deepEqual([by.Meteor.eur, by.Inconnue.eur, by.Mountain.eur], [10, null, undefined]);
    const { summary } = res.body;
    assert.deepEqual([summary.missingDistinct, summary.missingTotal, summary.missingEur, summary.missingUnpriced], [4, 6, 15, 1]);
    assert.equal(new Date(summary.pricedAt).toISOString(), '2026-11-01T00:00:00.000Z'); // le plus ancien des relevés utilisés

    // Rien à compléter : total nul, pas de date.
    const full = (await api('post', '/api/decks/check').send({ text: '1 Foudre' })).body.summary;
    assert.deepEqual([full.missingDistinct, full.missingEur, full.pricedAt], [0, 0, null]);

    // Wishlist sans deck : quantités manquantes, carte inconnue laissée de côté, second envoi sans doublon.
    const decksBefore = (await api('get', '/api/decks')).body.decks.length;
    const sent = await api('post', '/api/decks/missing-to-wishlist').send({ text });
    assert.equal(sent.status, 200);
    assert.deepEqual(sent.body, { added: 3, missing: 4 });
    const { rows } = await pool.query(
      `SELECT c.name, w.quantity, w.note FROM wishlist w JOIN cards c ON c.id = w.card_id
       JOIN users u ON u.id = w.user_id WHERE u.email = 'decks@test.io' ORDER BY c.name`,
    );
    assert.deepEqual(rows.map((r) => [r.name, r.quantity, r.note]),
      [['Fire // Ice', 2, 'Vérif deck'], ['Lightning Bolt', 2, 'Vérif deck'], ['Meteor', 1, 'Vérif deck']]);
    assert.deepEqual((await api('post', '/api/decks/missing-to-wishlist').send({ text })).body, { added: 0, missing: 4 });
    assert.equal((await api('get', '/api/decks')).body.decks.length, decksBefore);
    assert.equal((await api('post', '/api/decks/missing-to-wishlist').send({})).status, 400);
    assert.equal((await api('post', '/api/decks/missing-to-wishlist').send({ text: 'Maybeboard\n1 Comet' })).status, 400);
  });

  await t.test('fiche deck : Game Changers et terrains de toutes couleurs signalés pour les statistiques', async () => {
    await pool.query(
      `INSERT INTO cards (scryfall_id, name, type_line, oracle_text, game_changer) VALUES
         ($1, 'Command Tower', 'Land', 'Add one mana of any color in your commander''s color identity.', false),
         ($2, 'Evolving Wilds', 'Land', 'Search your library for a basic land card, put it onto the battlefield tapped.', false),
         ($3, 'Rhystic Study', 'Enchantment', 'Whenever an opponent casts a spell, you may draw a card.', true),
         ($4, 'Chromatic Lantern', 'Artifact', 'Lands you control have "{T}: Add one mana of any color."', false)`,
      [id(8), id(9), id(10), id(11)],
    );
    const { body: { id: deck } } = await api('post', '/api/decks').send({
      name: 'Stats', format: 'commander',
      text: '1 Command Tower\n1 Evolving Wilds\n1 Steam Vents\n1 Rhystic Study\n1 Chromatic Lantern',
    });
    const by = Object.fromEntries((await api('get', `/api/decks/${deck}`)).body.cards.map((c) => [c.name, c]));
    // Seuls les terrains portent `any_color` : la Lanterne a le même texte mais n'est pas une source comptée.
    assert.deepEqual(
      ['Command Tower', 'Evolving Wilds', 'Steam Vents', 'Rhystic Study', 'Chromatic Lantern'].map((n) => [by[n].any_color, by[n].game_changer]),
      [[true, false], [true, false], [false, false], [false, true], [false, false]],
    );
    assert.equal('oracle_text' in by['Command Tower'], false);
  });

  await t.test('pack de lands : nom français reconnu', async () => {
    const res = await api('post', '/api/land-packs')
      .send({ name: 'Izzet', cards: [{ name: 'Cheminées à vapeur', quantity: 1 }] });
    assert.equal(res.status, 201);
    assert.deepEqual(res.body.unknown, []);
    assert.deepEqual(res.body.pack.cards.map((c) => c.name), ['Steam Vents']);
  });
});
