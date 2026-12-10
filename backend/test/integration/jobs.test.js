import test from 'node:test';
import assert from 'node:assert/strict';

// Suivi des jobs (#64) : état en base, alerte des administrateurs, rattrapage au démarrage.
// Mêmes prérequis que api.test.js : RUN_DB_TESTS=1 + Postgres/Redis migrés.
const RUN = process.env.RUN_DB_TESTS === '1';

test('intégration jobs : état durable, alerte, rattrapage', { skip: RUN ? false : 'RUN_DB_TESTS!=1' }, async (t) => {
  process.env.JWT_SECRET ||= 'integration-secret-integration-secret-xx';
  process.env.JWT_REFRESH_SECRET ||= 'integration-refresh-integration-refresh-x';
  process.env.COOKIE_SECURE = 'false';
  process.env.TRUST_PROXY = '0';

  // Dossier des sauvegardes lu par l'Administration : un dossier jetable, posé avant l'import de l'application.
  const { mkdtemp, writeFile, utimes, rm } = await import('node:fs/promises');
  const backupDir = await mkdtemp(`${(await import('node:os')).tmpdir()}/mtg-backups-`);
  process.env.BACKUP_DIR_RO = backupDir;

  const request = (await import('supertest')).default;
  const { pool } = await import('../../src/config/db.js');
  const { redis } = await import('../../src/config/redis.js');
  const { default: app } = await import('../../src/app.js');
  const { startJob, jobState } = await import('../../src/services/jobRunner.js');
  const { catchUpPriceJob } = await import('../../src/services/dailyJob.js');

  t.after(async () => {
    await pool.end().catch(() => {});
    await redis.quit().catch(() => {});
    await rm(backupDir, { recursive: true, force: true });
  });

  await pool.query('TRUNCATE collection_entries, collection_log, refresh_tokens, users, cards, job_status RESTART IDENTITY CASCADE');
  const bearer = (token) => (method, url) => request(app)[method](url).set({ Authorization: `Bearer ${token}` });
  const reg = await request(app).post('/api/auth/register').send({ email: 'boss@test.io', password: 'Password1', display_name: 'Boss' });
  assert.equal(reg.status, 201);
  const admin = bearer(reg.body.accessToken);
  assert.equal((await admin('post', '/api/auth/users').send({ email: 'guest@test.io', password: 'Password1', display_name: 'Guest' })).status, 201);
  assert.equal((await admin('put', '/api/alerts/discord').send({ url: 'https://discord.com/api/webhooks/123456789/abc-DEF_123' })).status, 204);

  // supertest passe par http, pas par fetch : seul l'appel sortant vers Discord est intercepté.
  const discord = t.mock.method(globalThis, 'fetch', async () => ({ ok: true, status: 204 }));
  const run = async (name, fn) => {
    assert.equal(startJob(name, fn), true);
    while (jobState()[name].running) await new Promise((r) => { setTimeout(r, 5); }); // eslint-disable-line no-await-in-loop
  };
  const status = async () => (await admin('get', '/api/admin/status')).body;
  const failures = async () => (await pool.query(
    "SELECT u.email, n.message FROM notifications n JOIN users u ON u.id = n.user_id WHERE n.type = 'job_failed' ORDER BY n.id",
  )).rows;
  const boom = async () => { throw new Error('Scryfall injoignable'); };

  await t.test('réussite : enregistrée en base avec son compte rendu', async () => {
    assert.deepEqual((await status()).jobs, {});
    assert.equal((await status()).data.lastBulkSync, null);
    await run('sync-bulk', async () => ({ count: 3 }));
    const s = await status();
    assert.deepEqual(s.jobs['sync-bulk'].info, { count: 3 });
    assert.equal(s.jobs['sync-bulk'].running, false);
    assert.equal(s.jobs['sync-bulk'].lastFailAt, null);
    assert.equal(s.data.lastBulkSync, s.jobs['sync-bulk'].lastOkAt);
    assert.ok(Date.now() - new Date(s.data.lastBulkSync).getTime() < 60000);
  });

  await t.test('pendant le run : le nom est pris, l\'état dit « en cours »', async () => {
    let release;
    const gate = new Promise((r) => { release = r; });
    assert.equal(startJob('sync-fr', () => gate), true);
    assert.equal(startJob('sync-fr', async () => {}), false);
    assert.equal((await status()).jobs['sync-fr'].running, true);
    release({ matched: 1 });
    while (jobState()['sync-fr'].running) await new Promise((r) => { setTimeout(r, 5); }); // eslint-disable-line no-await-in-loop
    assert.deepEqual((await status()).jobs['sync-fr'].info, { matched: 1 });
  });

  await t.test('échec : message gardé, administrateurs prévenus une fois par série d\'échecs', async () => {
    await run('price-job', boom);
    let s = await status();
    assert.equal(s.jobs['price-job'].error, 'Scryfall injoignable');
    assert.equal(s.jobs['price-job'].lastOkAt, null);
    assert.equal(s.data.lastPriceJob, null);
    assert.deepEqual(await failures(), [{ email: 'boss@test.io', message: 'Le job « Mise à jour des prix » a échoué : Scryfall injoignable' }]);
    assert.equal(discord.mock.callCount(), 1);
    assert.match(JSON.parse(discord.mock.calls[0].arguments[1].body).content, /Mise à jour des prix/);
    const bell = (await admin('get', '/api/alerts/notifications')).body;
    assert.equal(bell.unread, 1);

    // Deuxième échec de suite : pas de nouveau signal.
    await run('price-job', boom);
    assert.equal((await failures()).length, 1);

    // Réussite, puis nouvel échec : la série repart, un nouveau signal.
    await run('price-job', async () => ({ updated: 2, failed: 0, notFound: 0, alertsFired: 0 }));
    s = await status();
    assert.equal(s.data.lastPriceJob, s.jobs['price-job'].lastOkAt);
    assert.ok(new Date(s.jobs['price-job'].lastOkAt) > new Date(s.jobs['price-job'].lastFailAt));
    assert.equal(s.jobs['price-job'].error, 'Scryfall injoignable'); // dernier échec conservé à côté de la réussite
    await run('price-job', boom);
    assert.equal((await failures()).length, 2);
    assert.equal(discord.mock.callCount(), 2);
  });

  await t.test('l\'état survit à un redémarrage : il vient de la base, pas de la mémoire', async () => {
    for (const name of Object.keys(jobState())) delete jobState()[name];
    const s = await status();
    assert.deepEqual(Object.keys(s.jobs).sort(), ['price-job', 'sync-bulk', 'sync-fr']);
    assert.ok(s.data.lastBulkSync);
  });

  await t.test('sauvegardes : ancienneté signalée au-delà de 48 h, dernier test de restauration affiché', async () => {
    let s = await status();
    assert.equal(s.backup, null);
    assert.equal(s.restoreTest, null);

    const dump = `${backupDir}/magic_collection_20261208-020000.sql.gz`;
    await writeFile(dump, 'x');
    assert.equal((await status()).backup.stale, false);
    const old = new Date(Date.now() - 49 * 3600 * 1000);
    await utimes(dump, old, old);
    const test = (at, ok, message) => writeFile(`${backupDir}/restore-test.json`, JSON.stringify({ at, ok, dump: 'magic_collection_20261208-020000.sql.gz', message, tables: {} }));
    await test(new Date().toISOString(), false, 'sauvegarde incomplète — users : 0 ligne(s) restaurée(s) pour 3 en production');
    s = await status();
    assert.equal(s.backup.stale, true);
    assert.equal(s.backup.count, 1); // le fichier de résultat n'est pas compté comme une sauvegarde
    assert.deepEqual([s.restoreTest.ok, s.restoreTest.stale], [false, false]);
    assert.match(s.restoreTest.message, /users : 0 ligne/);

    await test(new Date(Date.now() - 9 * 24 * 3600 * 1000).toISOString(), true, 'restauration complète');
    s = await status();
    assert.deepEqual([s.restoreTest.ok, s.restoreTest.stale], [true, true]);

    await writeFile(`${backupDir}/restore-test.json`, '{ illisible');
    assert.equal((await status()).restoreTest, null);
  });

  await t.test('rattrapage au démarrage : seulement si le dernier lancement date de plus d\'une période', async () => {
    assert.equal(await catchUpPriceJob(12), false); // lancé à l'instant
    await pool.query("UPDATE job_status SET last_started_at = NOW() - INTERVAL '13 hours' WHERE name = 'price-job'");
    assert.equal(await catchUpPriceJob(24), false);
    assert.equal(await catchUpPriceJob(12), true); // collection vide : le job tourne sans appeler Scryfall
    while (jobState()['price-job'].running) await new Promise((r) => { setTimeout(r, 5); }); // eslint-disable-line no-await-in-loop
    assert.equal(await catchUpPriceJob(12), false); // un seul essai : le lancement vient d'être enregistré
    await pool.query("DELETE FROM job_status WHERE name = 'price-job'");
    assert.equal(await catchUpPriceJob(12), false); // aucun lancement enregistré : rien à rattraper
  });
});
