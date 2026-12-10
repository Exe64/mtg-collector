import test from 'node:test';
import assert from 'node:assert/strict';

// Lecture de la valeur (#65) : mouvements pondérés, alertes réarmables, courbe complète,
// rapport hebdomadaire. Mêmes prérequis que api.test.js : RUN_DB_TESTS=1 + Postgres/Redis migrés.
const RUN = process.env.RUN_DB_TESTS === '1';

test('intégration valeur : mouvements, alertes, courbe, rapport', { skip: RUN ? false : 'RUN_DB_TESTS!=1' }, async (t) => {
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

  await pool.query('TRUNCATE collection_entries, collection_log, collection_snapshots, card_price_history, notifications, job_status, refresh_tokens, users, cards RESTART IDENTITY CASCADE');
  const id = (n) => `65656565-6565-4565-8565-${String(n).padStart(12, '0')}`;
  // Bolt : +0,50 € l'unité, 10 exemplaires. Ring : +2 € l'unité, 1 exemplaire.
  // Mox : −3 € l'unité en non-foil (2 exemplaires), possédée aussi en foil (5, non suivis).
  // Promo : impression foil uniquement, −1 € l'unité, 3 exemplaires. Forêt : prix inchangé.
  await pool.query(
    `INSERT INTO cards (scryfall_id, name, type_line, prices_eur, prices_eur_foil) VALUES
       ($1, 'Lightning Bolt', 'Instant', 1.50, NULL), ($2, 'Sol Ring', 'Artifact', 5.00, NULL),
       ($3, 'Mox Opal', 'Artifact', 60.00, 90.00), ($4, 'Promo Foil', 'Creature', NULL, 4.00),
       ($5, 'Forest', 'Basic Land', 0.10, NULL)`,
    [1, 2, 3, 4, 5].map(id),
  );
  const reg = await request(app).post('/api/auth/register').send({ email: 'value@test.io', password: 'Password1', display_name: 'Value' });
  assert.equal(reg.status, 201);
  const userId = reg.body.user.id;
  const as = (method, url) => request(app)[method](url).set({ Authorization: `Bearer ${reg.body.accessToken}` });
  await pool.query(
    `INSERT INTO collection_entries (user_id, card_id, quantity, finish) VALUES
       ($1, 1, 10, 'nonfoil'), ($1, 2, 1, 'nonfoil'), ($1, 3, 2, 'nonfoil'), ($1, 3, 5, 'foil'),
       ($1, 4, 3, 'foil'), ($1, 5, 20, 'nonfoil')`,
    [userId],
  );
  await pool.query(
    `INSERT INTO card_price_history (card_id, snapshot_date, eur, eur_foil) VALUES
       (1, CURRENT_DATE - 7, 1.00, NULL), (1, CURRENT_DATE, 1.50, NULL),
       (2, CURRENT_DATE - 7, 3.00, NULL), (2, CURRENT_DATE, 5.00, NULL),
       (3, CURRENT_DATE - 7, 63.00, 80.00), (3, CURRENT_DATE, 60.00, 90.00),
       (4, CURRENT_DATE - 7, NULL, 5.00), (4, CURRENT_DATE, NULL, 4.00),
       (5, CURRENT_DATE - 7, 0.10, NULL), (5, CURRENT_DATE, 0.10, NULL)`,
  );

  await t.test('mouvements : quantité de la finition suivie, impact total, tri au choix, effet marché', async () => {
    const names = (list) => list.map((m) => m.name);
    const unit = (await as('get', '/api/collection/price-movers?days=7')).body;
    assert.deepEqual(names(unit.gainers), ['Sol Ring', 'Lightning Bolt']);
    assert.deepEqual(names(unit.losers), ['Mox Opal', 'Promo Foil']);

    const impact = (await as('get', '/api/collection/price-movers?days=7&sort=impact')).body;
    assert.deepEqual(names(impact.gainers), ['Lightning Bolt', 'Sol Ring']);
    assert.deepEqual(
      impact.gainers.map((m) => [m.quantity, Number(m.diff_eur), Number(m.impact_eur)]),
      [[10, 0.5, 5], [1, 2, 2]],
    );
    // Mox : 2 non-foil suivis, pas les 5 foil. Promo : 3 foil, seule finition possédée.
    assert.deepEqual(
      impact.losers.map((m) => [m.name, m.tracked_finish, m.quantity, Number(m.impact_eur)]),
      [['Mox Opal', 'nonfoil', 2, -6], ['Promo Foil', 'foil', 3, -3]],
    );
    assert.deepEqual(impact.marketEffect, { eur: -2, gains: 7, losses: -9, cards: 4 });
    assert.deepEqual(unit.marketEffect, impact.marketEffect);

    // L'effet marché compte toutes les cartes, pas seulement celles que `limit` laisse passer.
    const capped = (await as('get', '/api/collection/price-movers?days=7&sort=impact&limit=1')).body;
    assert.deepEqual([names(capped.gainers), names(capped.losers)], [['Lightning Bolt'], ['Mox Opal']]);
    assert.deepEqual(capped.marketEffect, impact.marketEffect);
  });
});
