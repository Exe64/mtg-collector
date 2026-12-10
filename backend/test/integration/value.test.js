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
  // Revenante : rachetée après un trou d'historique, sa dernière cote connue date de 60 jours.
  await pool.query(
    `INSERT INTO cards (scryfall_id, name, type_line, prices_eur, prices_eur_foil) VALUES
       ($1, 'Lightning Bolt', 'Instant', 1.50, NULL), ($2, 'Sol Ring', 'Artifact', 5.00, NULL),
       ($3, 'Mox Opal', 'Artifact', 60.00, 90.00), ($4, 'Promo Foil', 'Creature', NULL, 4.00),
       ($5, 'Forest', 'Basic Land', 0.10, NULL), ($6, 'Revenante', 'Creature', 40.00, NULL)`,
    [1, 2, 3, 4, 5, 6].map(id),
  );
  const reg = await request(app).post('/api/auth/register').send({ email: 'value@test.io', password: 'Password1', display_name: 'Value' });
  assert.equal(reg.status, 201);
  const userId = reg.body.user.id;
  const as = (method, url) => request(app)[method](url).set({ Authorization: `Bearer ${reg.body.accessToken}` });
  await pool.query(
    `INSERT INTO collection_entries (user_id, card_id, quantity, finish) VALUES
       ($1, 1, 10, 'nonfoil'), ($1, 2, 1, 'nonfoil'), ($1, 3, 2, 'nonfoil'), ($1, 3, 5, 'foil'),
       ($1, 4, 3, 'foil'), ($1, 5, 20, 'nonfoil'), ($1, 6, 1, 'nonfoil')`,
    [userId],
  );
  await pool.query(
    `INSERT INTO card_price_history (card_id, snapshot_date, eur, eur_foil) VALUES
       (1, CURRENT_DATE - 7, 1.00, NULL), (1, CURRENT_DATE, 1.50, NULL),
       (2, CURRENT_DATE - 7, 3.00, NULL), (2, CURRENT_DATE, 5.00, NULL),
       (3, CURRENT_DATE - 7, 63.00, 80.00), (3, CURRENT_DATE, 60.00, 90.00),
       (4, CURRENT_DATE - 7, NULL, 5.00), (4, CURRENT_DATE, NULL, 4.00),
       (5, CURRENT_DATE - 7, 0.10, NULL), (5, CURRENT_DATE, 0.10, NULL),
       (6, CURRENT_DATE - 60, 10.00, NULL), (6, CURRENT_DATE, 40.00, NULL)`,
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

    // Trou d'historique : une cote vieille de 60 jours n'est pas celle « d'il y a 7 jours »
    // (référence vieille de deux périodes au plus) ; sur 45 jours, elle l'est.
    assert.ok(![...impact.gainers, ...impact.spikes].some((m) => m.name === 'Revenante'));
    const wide = (await as('get', '/api/collection/price-movers?days=45&sort=impact')).body;
    assert.deepEqual(wide.gainers.map((m) => [m.name, Number(m.impact_eur)]), [['Revenante', 30]]);
  });

  await t.test('alertes : réarmement, nouveau seuil, refus des valeurs invalides et des alertes d\'un autre compte', async () => {
    const { evaluateAlerts } = await import('../../src/services/alerts.js');
    const created = await as('post', '/api/alerts').send({ scryfall_id: id(1), direction: 'below', threshold_eur: 2 });
    assert.equal(created.status, 201);
    const alertId = created.body.id;
    const alert = async () => (await as('get', '/api/alerts')).body.alerts.find((a) => a.id === alertId);
    const patch = (body, target = alertId) => as('patch', `/api/alerts/${target}`).send(body);

    // Bolt est à 1,50 € : sous le seuil de 2 €, l'alerte se déclenche et se désactive.
    assert.equal(await evaluateAlerts(), 1);
    assert.equal((await alert()).active, false);
    assert.ok((await alert()).triggered_at);

    // Réarmée telle quelle : elle se déclenchera de nouveau, le seuil est toujours franchi.
    assert.equal((await patch({})).status, 204);
    assert.deepEqual([(await alert()).active, (await alert()).triggered_at, Number((await alert()).threshold_eur)], [true, null, 2]);
    assert.equal(await evaluateAlerts(), 1);

    // Nouveau seuil : réarmée, et elle attend désormais 1 €.
    assert.equal((await patch({ threshold_eur: '1.00' })).status, 204);
    assert.deepEqual([(await alert()).active, Number((await alert()).threshold_eur)], [true, 1]);
    assert.equal(await evaluateAlerts(), 0);

    const refused = await Promise.all([{ threshold_eur: 0 }, { threshold_eur: -3 }, { threshold_eur: 'cher' }, { threshold_eur: 1e9 }, { threshold_eur: 0.004 }].map((b) => patch(b)));
    assert.deepEqual(refused.map((r) => r.status), [400, 400, 400, 400, 400]);
    assert.equal((await as('post', '/api/alerts').send({ scryfall_id: id(2), direction: 'above', threshold_eur: 0.004 })).status, 400);
    assert.equal((await patch({}, 999999)).status, 404);
    assert.equal((await patch({}, 'abc')).status, 400);
    assert.equal((await as('delete', '/api/alerts/abc')).status, 400);
    assert.equal(Number((await alert()).threshold_eur), 1);

    assert.equal((await as('post', '/api/auth/users').send({ email: 'other@test.io', password: 'Password1', display_name: 'Other' })).status, 201);
    const other = await request(app).post('/api/auth/login').send({ email: 'other@test.io', password: 'Password1' });
    const foreign = await request(app).patch(`/api/alerts/${alertId}`).set({ Authorization: `Bearer ${other.body.accessToken}` }).send({ threshold_eur: 50 });
    assert.equal(foreign.status, 404);
    assert.equal(Number((await alert()).threshold_eur), 1);
  });

  await t.test('courbe : 90 jours par défaut, 365 au plus, « all » rend tout l\'historique', async () => {
    await pool.query(
      `INSERT INTO collection_snapshots (user_id, total_value_eur, total_value_usd, card_count, unique_card_count, snapshot_date)
       SELECT $1, 100 + g, 0, 10, 5, CURRENT_DATE - g FROM unnest(ARRAY[0, 7, 30, 200, 400, 900]) AS g`,
      [userId],
    );
    const count = async (query) => (await as('get', `/api/collection/snapshots${query}`)).body.snapshots.length;
    assert.deepEqual(
      [await count(''), await count('?days=30'), await count('?days=5000'), await count('?days=all'), await count('?days=nimporte')],
      [3, 3, 4, 6, 3],
    );
    const all = (await as('get', '/api/collection/snapshots?days=all')).body.snapshots;
    assert.deepEqual([Number(all[0].total_value_eur), Number(all.at(-1).total_value_eur)], [1000, 100]);
  });

  await t.test('rapport hebdomadaire : contenu, interrupteur, fraîcheur des prix, Discord', async () => {
    const { runWeeklyReport, weeklyMessage } = await import('../../src/services/weeklyReport.js');
    const discord = t.mock.method(globalThis, 'fetch', async () => ({ ok: true, status: 204 }));
    const reports = async (uid = userId) => (await pool.query(
      "SELECT message FROM notifications WHERE user_id = $1 AND type = 'weekly_report' ORDER BY id", [uid],
    )).rows.map((r) => r.message);

    // Relevés du test précédent : 100 € aujourd'hui, 107 € il y a 7 jours.
    const expected = /^Rapport de la semaine : collection à 100,00 € \(−7,00 €, −6,5 % depuis le \d{2}\/\d{2}\/\d{4}\)\. Effet marché sur 7 jours : −2,00 € \(4 cartes\)\. Plus forte hausse : Lightning Bolt ×10 \(\+5,00 €\)\. Plus forte baisse : Mox Opal ×2 \(−6,00 €\)\.$/;
    assert.match(await weeklyMessage(userId), expected);

    // Job du lundi : un rapport pour le compte qui a des relevés, rien pour le compte sans collection.
    assert.deepEqual(await runWeeklyReport(), { reports: 1 });
    assert.equal((await reports()).length, 1);
    assert.match((await reports())[0], expected);
    assert.equal(discord.mock.callCount(), 0, 'aucun webhook enregistré : rien ne part');

    // Interrupteur : activé par défaut, coupé → plus de rapport planifié ; l'envoi à la demande reste possible.
    assert.deepEqual((await as('get', '/api/alerts/report')).body, { enabled: true });
    assert.equal((await as('put', '/api/alerts/report').send({ enabled: 'non' })).status, 400);
    assert.equal((await as('put', '/api/alerts/report').send({ enabled: false })).status, 204);
    assert.deepEqual((await as('get', '/api/alerts/report')).body, { enabled: false });
    assert.deepEqual(await runWeeklyReport(), { reports: 0 });
    assert.equal((await reports()).length, 1);

    // À la demande, avec un webhook : cloche et Discord.
    assert.equal((await as('put', '/api/alerts/discord').send({ url: 'https://discord.com/api/webhooks/123456789/abc-DEF_123' })).status, 204);
    const now = await as('post', '/api/alerts/report/send');
    assert.equal(now.status, 200);
    assert.match(now.body.message, expected);
    assert.equal((await reports()).length, 2);
    assert.equal(discord.mock.callCount(), 1);
    assert.match(JSON.parse(discord.mock.calls[0].arguments[1].body).content, /Rapport de la semaine/);

    // Moins d'une semaine d'historique : valeur donnée, pas de variation inventée.
    await pool.query('DELETE FROM collection_snapshots WHERE user_id = $1 AND snapshot_date < CURRENT_DATE', [userId]);
    // Rien n'a été comparé : pas de phrase sur l'effet marché non plus.
    assert.equal(await weeklyMessage(userId), 'Rapport de la semaine : collection à 100,00 €. Pas encore une semaine d\'historique pour mesurer la variation.');

    // Job de prix en panne : dernier relevé vieux de 3 jours → le rapport le dit, sans variation.
    await pool.query(
      `UPDATE collection_snapshots SET snapshot_date = CURRENT_DATE - 3 WHERE user_id = $1;`, [userId],
    );
    const stale = await weeklyMessage(userId);
    assert.match(stale, /^Rapport de la semaine : collection à 100,00 € au \d{2}\/\d{2}\/\d{4}\. Les prix n'ont pas été mis à jour depuis cette date/);
    assert.doesNotMatch(stale, /Effet marché|hausse|baisse/);

    // Aucun relevé : pas de rapport, la route le dit par un message nul.
    await pool.query('DELETE FROM collection_snapshots WHERE user_id = $1', [userId]);
    assert.equal(await weeklyMessage(userId), null);
    assert.deepEqual((await as('post', '/api/alerts/report/send')).body, { message: null });
    assert.equal((await reports()).length, 2);

    // Collection vidée : son dernier relevé reste en base pour toujours, mais plus de rapport,
    // et surtout pas un faux « prix non mis à jour » chaque lundi.
    await pool.query(
      `INSERT INTO collection_snapshots (user_id, total_value_eur, total_value_usd, card_count, unique_card_count, snapshot_date)
       VALUES ($1, 1234, 0, 40, 6, CURRENT_DATE - 20)`,
      [userId],
    );
    assert.match(await weeklyMessage(userId), /Les prix n'ont pas été mis à jour/);
    await pool.query('DELETE FROM collection_entries WHERE user_id = $1', [userId]);
    assert.equal(await weeklyMessage(userId), null);
    await as('put', '/api/alerts/report').send({ enabled: true });
    assert.deepEqual(await runWeeklyReport(), { reports: 0 });
    assert.equal((await reports()).length, 2);
  });
});
