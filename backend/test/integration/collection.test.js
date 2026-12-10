import test from 'node:test';
import assert from 'node:assert/strict';

// Mutations d'inventaire (adjust, patch, bulk, annulation). Mêmes prérequis que
// api.test.js : RUN_DB_TESTS=1 + Postgres/Redis migrés.
const RUN = process.env.RUN_DB_TESTS === '1';

test('intégration mutations de collection', { skip: RUN ? false : 'RUN_DB_TESTS!=1' }, async (t) => {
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
  const bolt = '22222222-2222-2222-2222-222222222222';
  await pool.query('INSERT INTO cards (scryfall_id, name) VALUES ($1, $2)', [bolt, 'Test Bolt']);

  const reg = await request(app).post('/api/auth/register')
    .send({ email: 'inv@test.io', password: 'Password1', display_name: 'Inv' });
  assert.equal(reg.status, 201);
  const auth = { Authorization: `Bearer ${reg.body.accessToken}` };
  const api = (method, url) => request(app)[method](url).set(auth);

  const qty = async () => (await pool.query('SELECT COALESCE(SUM(quantity), 0)::int AS q FROM collection_entries')).rows[0].q;
  const logSum = async () => (await pool.query('SELECT COALESCE(SUM(quantity_delta), 0)::int AS s FROM collection_log')).rows[0].s;
  const adjust = (delta, extra = {}) => api('post', '/api/collection/adjust').send({ scryfall_id: bolt, delta, ...extra });

  await t.test('adjust concurrent : 10 × +1 en parallèle → quantité 10, journal = 10', async () => {
    const res = await Promise.all(Array.from({ length: 10 }, () => adjust(1)));
    assert.ok(res.every((r) => r.status === 200), res.map((r) => r.status).join(','));
    assert.equal(await qty(), 10);
    assert.equal(await logSum(), 10);
  });

  await t.test('adjust concurrent : 4 × -3 en parallèle → plancher 0, journal = inventaire', async () => {
    const res = await Promise.all(Array.from({ length: 4 }, () => adjust(-3)));
    assert.ok(res.every((r) => r.status === 200));
    assert.equal(await qty(), 0);
    assert.equal(await logSum(), 0);
  });

  await t.test('adjust -1 sur variante absente → 0, aucun journal', async () => {
    const before = (await pool.query('SELECT COUNT(*)::int AS n FROM collection_log')).rows[0].n;
    const res = await adjust(-1);
    assert.equal(res.body.quantity, 0);
    assert.equal((await pool.query('SELECT COUNT(*)::int AS n FROM collection_log')).rows[0].n, before);
  });

  await t.test('validation : :id non entier → 400 (patch, delete, undo, wishlist)', async () => {
    assert.equal((await api('patch', '/api/collection/abc').send({ notes: 'x' })).status, 400);
    assert.equal((await api('delete', '/api/collection/1;drop')).status, 400);
    assert.equal((await api('post', '/api/collection/log/x/undo')).status, 400);
    assert.equal((await api('delete', '/api/wishlist/abc')).status, 400);
  });

  await t.test('validation : acquired_at invalide → 400, date ISO → 200', async () => {
    await adjust(1);
    const { rows: [e] } = await pool.query('SELECT id FROM collection_entries LIMIT 1');
    assert.equal((await api('patch', `/api/collection/${e.id}`).send({ acquired_at: 'hier' })).status, 400);
    const ok = await api('patch', `/api/collection/${e.id}`).send({ acquired_at: '2026-01-31' });
    assert.equal(ok.status, 200);
    assert.equal((await api('patch', `/api/collection/${e.id}`).send({ acquired_at: null })).status, 200);
  });

  // --- Étape 4 : déplacements journalisés ---------------------------------
  const entry = async (where = '') => (await pool.query(`SELECT * FROM collection_entries ${where} ORDER BY id LIMIT 1`)).rows[0];
  const lastLog = async (n) => (await pool.query('SELECT * FROM collection_log ORDER BY id DESC LIMIT $1', [n])).rows.reverse();
  const reset = () => pool.query('TRUNCATE collection_entries, collection_log RESTART IDENTITY');

  await t.test('PATCH emplacement → paire move (−n ancienne, +n nouvelle), Σ journal = inventaire', async () => {
    await reset();
    await adjust(3);
    const e = await entry();
    const res = await api('patch', `/api/collection/${e.id}`).send({ location: 'Classeur A' });
    assert.equal(res.status, 200);
    const [out, inn] = await lastLog(2);
    assert.deepEqual([out.source, out.quantity_delta, out.location], ['move', -3, '']);
    assert.deepEqual([inn.source, inn.quantity_delta, inn.location], ['move', 3, 'Classeur A']);
    assert.equal(await logSum(), await qty());
  });

  await t.test('PATCH état + quantité → paire move + delta edit sur la nouvelle variante', async () => {
    const e = await entry();
    const res = await api('patch', `/api/collection/${e.id}`).send({ condition: 'LP', quantity: 5 });
    assert.equal(res.status, 200);
    const rows = await lastLog(3);
    assert.deepEqual(rows.map((r) => [r.source, r.quantity_delta, r.condition]), [['move', -3, 'NM'], ['move', 3, 'LP'], ['edit', 2, 'LP']]);
    assert.equal(await logSum(), await qty());
  });

  await t.test('PATCH notes seules → aucune ligne de journal', async () => {
    const before = (await lastLog(1))[0].id;
    const e = await entry();
    assert.equal((await api('patch', `/api/collection/${e.id}`).send({ notes: 'promo' })).status, 200);
    assert.equal((await lastLog(1))[0].id, before);
  });

  await t.test('PATCH vers une variante existante → 409, rien de journalisé', async () => {
    await adjust(1); // variante par défaut (NM, sans emplacement) recréée
    const before = (await lastLog(1))[0].id;
    const lp = await entry("WHERE condition = 'LP'");
    const res = await api('patch', `/api/collection/${lp.id}`).send({ condition: 'NM', location: '' });
    assert.equal(res.status, 409);
    assert.equal((await lastLog(1))[0].id, before);
  });

  await t.test('bulk avec conflit → une ligne déplacée, un conflit, journal cohérent', async () => {
    // Entrées NM/'' (1) et LP/'Classeur A' (5). 1er bulk location='Boîte' → NM/Boîte + LP/Boîte ;
    // 2e bulk condition=LP → NM/Boîte entre en conflit avec LP/Boîte (déjà LP, inchangée).
    const { rows } = await pool.query('SELECT id FROM collection_entries ORDER BY id');
    const res = await api('post', '/api/collection/bulk').send({ ids: rows.map((r) => r.id), patch: { location: 'Boîte' } });
    assert.equal(res.status, 200);
    assert.deepEqual(res.body, { updated: 2, conflicts: 0 });
    const res2 = await api('post', '/api/collection/bulk').send({ ids: rows.map((r) => r.id), patch: { condition: 'LP' } });
    assert.equal(res2.status, 200);
    assert.deepEqual(res2.body, { updated: 1, conflicts: 1 });
    assert.equal(await logSum(), await qty());
  });

  await t.test('Journal : move exposé avec sa variante, non annulable ; undo move → 400', async () => {
    const res = await api('get', '/api/collection/log');
    const move = res.body.log.find((r) => r.source === 'move');
    assert.ok(move);
    assert.equal(move.undoable, false);
    assert.ok('location' in move && 'condition' in move);
    assert.equal((await api('post', `/api/collection/log/${move.id}/undo`)).status, 400);
  });

  // --- #63 : le − vise la variante réellement possédée ----------------------
  await t.test('#63 variants : variantes de l\'impression ; adjust −1 dit ce qui a été retiré', async () => {
    await reset();
    await adjust(2, { location: 'Classeur A' });
    await adjust(1, { finish: 'etched', condition: 'EX', language: 'fr' });
    const { body } = await api('get', `/api/collection/variants/${bolt}`);
    assert.deepEqual(
      body.variants.map((v) => [v.finish, v.condition, v.language, v.location, v.quantity]),
      [['etched', 'EX', 'fr', '', 1], ['nonfoil', 'NM', 'en', 'Classeur A', 2]],
    );
    // Variante par défaut absente : rien n'est retiré, et la réponse le dit.
    assert.deepEqual((await adjust(-1)).body, { applied: 0, quantity: 0 });
    assert.deepEqual((await adjust(-1, { location: 'Classeur A' })).body, { applied: -1, quantity: 1 });
    assert.equal(await qty(), 2);
    assert.deepEqual((await api('get', '/api/collection/variants/pas-un-uuid')).body, { variants: [] });
  });

  await t.test('#63 ajout et suppression : sans ligne de journal, pas de mouvement', async () => {
    await reset();
    await adjust(1);
    const kept = await entry();
    // Journal rendu inscriptible pour 'add' et 'delete' : l'écriture échoue, tout doit être annulé.
    await pool.query("ALTER TABLE collection_log ADD CONSTRAINT it_block CHECK (source NOT IN ('add', 'delete')) NOT VALID");
    try {
      assert.equal((await api('post', '/api/collection').send({ scryfall_id: bolt, quantity: 2 })).status, 500);
      assert.equal((await api('delete', `/api/collection/${kept.id}`)).status, 500);
      assert.equal(await qty(), 1);
    } finally {
      await pool.query('ALTER TABLE collection_log DROP CONSTRAINT it_block');
    }
    // Sans le blocage : les deux mouvements passent et sont tracés.
    assert.equal((await api('post', '/api/collection').send({ scryfall_id: bolt, quantity: 2 })).status, 201);
    assert.equal((await api('delete', `/api/collection/${kept.id}`)).status, 204);
    assert.equal((await api('delete', `/api/collection/${kept.id}`)).status, 404);
    assert.equal(await logSum(), await qty());
  });

  // --- Étape 5 : annulation et import --------------------------------------
  await t.test('undo d\'un adjust → inverse appliqué, double undo → 409', async () => {
    await reset();
    await adjust(2);
    const [log] = await lastLog(1);
    const res = await api('post', `/api/collection/log/${log.id}/undo`);
    assert.equal(res.status, 200);
    assert.equal(res.body.applied, -2);
    assert.equal(await qty(), 0);
    assert.equal((await api('post', `/api/collection/log/${log.id}/undo`)).status, 409);
    assert.equal((await api('post', '/api/collection/log/999999/undo')).status, 404);
  });

  await pool.query("INSERT INTO sets (code, name) VALUES ('tst', 'Test Set') ON CONFLICT DO NOTHING");
  await pool.query(
    "INSERT INTO cards (scryfall_id, name, set_code, collector_number) VALUES ($1, 'Test Elf', 'tst', '7')",
    ['33333333-3333-3333-3333-333333333333'],
  );
  const csv = (body) => api('post', '/api/import/csv').field('mode', body.mode).attach('file', Buffer.from(body.csv), 'c.csv');

  await t.test('import merge (format ManaBox) → ajoute à l\'existant', async () => {
    await reset();
    await adjust(1);
    const res = await csv({ mode: 'merge', csv: `Name,Set code,Collector number,Quantity,Foil,Condition,Language,Scryfall ID\nTest Bolt,,,2,normal,near_mint,English,${bolt}\nTest Elf,tst,7,1,foil,near_mint,English,\n` });
    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.equal(res.body.imported, 2);
    assert.equal(await qty(), 4);
    assert.equal(await logSum(), 4);
  });

  await t.test('import replace (format Moxfield) → remplace tout, journal = inventaire', async () => {
    const res = await csv({ mode: 'replace', csv: '"Count","Name","Edition","Condition","Language","Foil","Collector Number"\n"3","Test Elf","tst","Near Mint","English","","7"\n' });
    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.equal(res.body.imported, 1);
    assert.equal(await qty(), 3);
    assert.equal(await logSum(), 3);
  });

  // --- Étape 6 : lots ------------------------------------------------------
  await t.test('import : ligne au nom seul → repli resolveLocal, dry-run cohérent', async () => {
    const body = 'Name,Quantity\nTest Elf,1\nCarte Inexistante Zzz,1\nTest Bolt,0\n';
    const dry = await api('post', '/api/import/csv').field('dryRun', 'true').attach('file', Buffer.from(body), 'c.csv');
    assert.equal(dry.status, 200);
    assert.deepEqual([dry.body.resolvedLocally, dry.body.needsScryfall, dry.body.invalid], [1, 1, 1]);
  });

  await t.test('#63 owned-by-set : complétion du set de base, variantes hors numérotation exclues', async () => {
    await reset();
    await pool.query("UPDATE sets SET printed_size = 10, card_count = 14 WHERE code = 'tst'");
    // Set de base : n° 7 (Test Elf, déjà en base) et n° 8. Hors set de base : n° 12 et n° 7a.
    const extra = (n) => `55555555-5555-5555-5555-${String(n).padStart(12, '0')}`;
    await pool.query(
      `INSERT INTO cards (scryfall_id, name, set_code, collector_number) VALUES
         ($1, 'Test Orc', 'tst', '8'), ($2, 'Test Elf sans bord', 'tst', '12'), ($3, 'Test Elf promo', 'tst', '7a')`,
      [extra(1), extra(2), extra(3)],
    );
    const own = (id) => api('post', '/api/collection/adjust').send({ scryfall_id: id, delta: 1 });
    await own('33333333-3333-3333-3333-333333333333'); // n° 7
    await own(extra(2)); // n° 12
    await own(extra(3)); // n° 7a
    const { body } = await api('get', '/api/collection/owned-by-set');
    assert.deepEqual(
      [body.ownedBySet.tst.owned, body.ownedBySet.tst.baseOwned, body.ownedBySet.tst.baseTotal],
      [3, 1, 2],
    );
  });

  await t.test('#63 import : les aperçus ne comptent pas dans la limite, fichier trop gros → 413 lisible', async () => {
    const dryRun = () => api('post', '/api/import/csv').field('dryRun', '1').attach('file', Buffer.from('Name,Quantity\nTest Elf,1\n'), 'c.csv');
    // La limite est de 10 imports par quart d'heure : 12 aperçus de suite passent tous.
    const statuses = [];
    for (let i = 0; i < 12; i += 1) statuses.push((await dryRun()).status); // eslint-disable-line no-await-in-loop
    assert.deepEqual([...new Set(statuses)], [200]);
    const big = await api('post', '/api/import/csv').field('dryRun', '1').attach('file', Buffer.alloc(5 * 1024 * 1024 + 1, 'a'), 'big.csv');
    assert.equal(big.status, 413);
    assert.match(big.body.error, /5 Mo/);
  });

  await t.test('syncCollectionPrices : un lot Scryfall → prix mis à jour + historique du jour', async () => {
    const { syncCollectionPrices } = await import('../../src/services/priceSync.js');
    const realFetch = globalThis.fetch;
    const tracked = (await pool.query(
      'SELECT DISTINCT c.scryfall_id, c.name FROM cards c JOIN collection_entries e ON e.card_id = c.id',
    )).rows;
    globalThis.fetch = async () => new Response(JSON.stringify({
      object: 'list',
      not_found: [],
      data: tracked.map((c) => ({ id: c.scryfall_id, name: c.name, prices: { eur: '1.50' }, legalities: {} })),
    }), { status: 200, headers: { 'content-type': 'application/json' } });
    try {
      assert.deepEqual(await syncCollectionPrices(), { updated: tracked.length, failed: 0, notFound: 0 });
    } finally {
      globalThis.fetch = realFetch;
    }
    const { rows } = await pool.query('SELECT prices_eur FROM cards WHERE scryfall_id = $1', [tracked[0].scryfall_id]);
    assert.equal(Number(rows[0].prices_eur), 1.5);
    const hist = await pool.query('SELECT COUNT(*)::int AS n FROM card_price_history WHERE snapshot_date = CURRENT_DATE');
    assert.equal(hist.rows[0].n, tracked.length);
  });

  await t.test('#63 Scryfall : erreur passagère retentée, lot en échec écarté, panne totale → échec du job', async () => {
    const { syncCollectionPrices } = await import('../../src/services/priceSync.js');
    const realFetch = globalThis.fetch;
    // 240 cartes suivies de plus : quatre lots de 75 au maximum.
    await pool.query("INSERT INTO cards (scryfall_id, name) SELECT gen_random_uuid(), 'Lot ' || g FROM generate_series(1, 240) g");
    await pool.query(
      `INSERT INTO collection_entries (user_id, card_id, quantity, finish, condition, language, location)
       SELECT (SELECT id FROM users LIMIT 1), id, 1, 'nonfoil', 'NM', 'en', '' FROM cards WHERE name LIKE 'Lot %'`,
    );
    const names = new Map((await pool.query('SELECT scryfall_id, name FROM cards')).rows.map((c) => [c.scryfall_id, c.name]));
    const total = (await pool.query('SELECT COUNT(DISTINCT card_id)::int AS n FROM collection_entries')).rows[0].n;
    const idsOf = (init) => JSON.parse(init.body).identifiers.map((i) => i.id);
    const ok = (ids) => new Response(JSON.stringify({
      not_found: [],
      data: ids.map((id) => ({ id, name: names.get(id), prices: { eur: '2.00' }, legalities: {} })),
    }), { status: 200, headers: { 'content-type': 'application/json' } });
    try {
      // Une réponse coupée en cours de corps, une 503, puis Scryfall répond : rien n'est perdu.
      let calls = 0;
      const cut = { status: 200, ok: true, headers: new Headers(), text: async () => { throw new DOMException('timeout', 'TimeoutError'); } };
      globalThis.fetch = async (url, init) => {
        calls += 1;
        if (calls === 1) return cut;
        return calls === 2 ? new Response('down', { status: 503 }) : ok(idsOf(init));
      };
      assert.ok(total > 225 && total <= 300, `quatre lots attendus, ${total} cartes`);
      assert.deepEqual(await syncCollectionPrices(), { updated: total, failed: 0, notFound: 0 });

      // Un lot reste en échec : il est écarté, l'autre passe, l'historique du jour est écrit.
      let bad = null;
      globalThis.fetch = async (url, init) => {
        const ids = idsOf(init);
        bad ??= ids[0];
        return ids[0] === bad ? new Response('down', { status: 503 }) : ok(ids);
      };
      assert.deepEqual(await syncCollectionPrices(), { updated: total - 75, failed: 75, notFound: 0 });
      const hist = await pool.query('SELECT COUNT(*)::int AS n FROM card_price_history WHERE snapshot_date = CURRENT_DATE');
      assert.equal(hist.rows[0].n, total);

      // Scryfall injoignable pour tous les lots : le job échoue au lieu d'écrire un relevé périmé.
      // Au troisième lot en échec d'affilée on n'insiste plus : 3 lots × 3 tentatives, le quatrième n'est pas tenté.
      calls = 0;
      globalThis.fetch = async () => { calls += 1; throw new TypeError('fetch failed'); };
      await assert.rejects(syncCollectionPrices(), /aucun prix mis à jour/);
      assert.equal(calls, 9);
    } finally {
      globalThis.fetch = realFetch;
    }
  });

  await t.test('#63 groupe « couleur » : les lignes ouvertes sont celles que le groupe a comptées', async () => {
    const ids = (await pool.query(
      `INSERT INTO cards (scryfall_id, name, color_identity) VALUES
         (gen_random_uuid(), 'Mono Blanc', '{W}'), (gen_random_uuid(), 'Blanc Bleu', '{W,U}')
       RETURNING id`,
    )).rows.map((r) => r.id);
    await pool.query(
      `INSERT INTO collection_entries (user_id, card_id, quantity, finish, condition, language, location)
       SELECT (SELECT id FROM users LIMIT 1), id, 1, 'nonfoil', 'NM', 'en', '' FROM cards WHERE id = ANY($1)`,
      [ids],
    );
    const groups = (await api('get', '/api/collection/groups?by=color')).body.groups;
    const count = (key) => groups.find((g) => g.key === key)?.count;
    const names = async (qs) => (await api('get', `/api/collection?pageSize=500&${qs}`)).body.entries.map((e) => e.card.name).sort();
    assert.equal(count('W'), 1);
    assert.deepEqual(await names('colorKey=W'), ['Mono Blanc']);
    assert.equal((await names('colorKey=M')).length, count('M'));
    assert.equal((await names('colorKey=C')).length, count('C'));
    // Le filtre « contient du blanc » garde son sens d'origine.
    assert.deepEqual(await names('color=W'), ['Blanc Bleu', 'Mono Blanc']);
  });
});

