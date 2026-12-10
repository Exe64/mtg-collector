import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

// Changement de mot de passe et commande de secours (#64).
// Mêmes prérequis que api.test.js : RUN_DB_TESTS=1 + Postgres/Redis migrés.
const RUN = process.env.RUN_DB_TESTS === '1';

test('intégration mot de passe : changement et secours', { skip: RUN ? false : 'RUN_DB_TESTS!=1' }, async (t) => {
  process.env.JWT_SECRET ||= 'integration-secret-integration-secret-xx';
  process.env.JWT_REFRESH_SECRET ||= 'integration-refresh-integration-refresh-x';
  process.env.COOKIE_SECURE = 'false';
  process.env.TRUST_PROXY = '0';

  const request = (await import('supertest')).default;
  const { pool } = await import('../../src/config/db.js');
  const { redis } = await import('../../src/config/redis.js');
  const { default: app } = await import('../../src/app.js');
  const { generate } = await import('otplib');

  t.after(async () => {
    await pool.end().catch(() => {});
    await redis.quit().catch(() => {});
  });

  await pool.query('TRUNCATE collection_entries, collection_log, refresh_tokens, users RESTART IDENTITY CASCADE');
  const EMAIL = 'pass@test.io';
  const login = (password, code) => request(app).post('/api/auth/login').send({ email: EMAIL, password, code });
  const cookieOf = (res) => res.headers['set-cookie'].find((c) => c.startsWith('refresh_token=')).split(';')[0];
  const refresh = (cookie) => request(app).post('/api/auth/refresh').set('Cookie', cookie);

  const reg = await request(app).post('/api/auth/register').send({ email: EMAIL, password: 'Password1', display_name: 'Pass' });
  assert.equal(reg.status, 201);
  const auth = { Authorization: `Bearer ${reg.body.accessToken}` };
  const change = (body) => request(app).post('/api/auth/password').set(auth).send(body);
  const sessions = async () => (await pool.query('SELECT COUNT(*)::int AS n FROM refresh_tokens')).rows[0].n;

  await t.test('refus : sans session, mauvais mot de passe actuel, nouveau trop faible ou identique', async () => {
    assert.equal((await request(app).post('/api/auth/password').send({ currentPassword: 'Password1', newPassword: 'Password2' })).status, 401);
    const wrong = await change({ currentPassword: 'Nope12345', newPassword: 'Password2' });
    assert.deepEqual([wrong.status, wrong.body.error], [400, 'Mot de passe actuel incorrect']);
    assert.equal((await change({ currentPassword: 'Password1', newPassword: 'court' })).status, 400);
    assert.equal((await change({ currentPassword: 'Password1', newPassword: ['Password2'] })).status, 400);
    assert.equal((await change({ currentPassword: 'Password1', newPassword: 'Password1' })).status, 400);
    assert.equal((await login('Password1')).status, 200); // rien n'a changé
  });

  await t.test('changement : l\'autre appareil est déconnecté, celui qui demande garde sa session', async () => {
    const other = cookieOf(await login('Password1'));
    assert.ok(await sessions() >= 2);
    const res = await change({ currentPassword: 'Password1', newPassword: 'Password2' });
    assert.equal(res.status, 204);
    assert.equal(await sessions(), 1);
    assert.equal((await refresh(other)).status, 401);
    assert.equal((await refresh(cookieOf(res))).status, 200);
    assert.equal((await login('Password1')).status, 401);
    assert.equal((await login('Password2')).status, 200);
  });

  await t.test('double authentification active : code exigé, un code de secours ne sert qu\'une fois', async () => {
    const { secret } = (await request(app).post('/api/auth/mfa/setup').set(auth)).body;
    const enabled = await request(app).post('/api/auth/mfa/enable').set(auth).send({ code: await generate({ secret }) });
    assert.equal(enabled.status, 200);
    const [backup] = enabled.body.backupCodes;

    const missing = await change({ currentPassword: 'Password2', newPassword: 'Password3' });
    assert.deepEqual([missing.status, missing.body.error], [400, 'Code de vérification requis']);
    assert.equal((await change({ currentPassword: 'Password2', newPassword: 'Password3', code: '000000' })).status, 400);
    assert.equal((await change({ currentPassword: 'Password2', newPassword: 'Password3', code: await generate({ secret }) })).status, 204);
    assert.equal((await change({ currentPassword: 'Password3', newPassword: 'Password4', code: backup })).status, 204);
    const reused = await change({ currentPassword: 'Password4', newPassword: 'Password5', code: backup });
    assert.deepEqual([reused.status, reused.body.error], [400, 'Code de vérification invalide']);
    assert.equal((await request(app).get('/api/auth/mfa').set(auth)).body.backupCodesRemaining, 9);
  });

  await t.test('commande de secours : mot de passe provisoire, double authentification retirée, sessions fermées', async () => {
    const run = (...args) => promisify(execFile)(process.execPath, ['src/scripts/resetPassword.js', ...args], { env: process.env });
    await assert.rejects(run('inconnu@test.io'), /aucun compte pour inconnu@test.io/);
    await assert.rejects(run(), /usage/);
    assert.equal((await login('Password4')).body.mfaRequired, true);

    const { stdout } = await run('Pass@Test.io');
    const temp = stdout.match(/Mot de passe provisoire : (\S+)/)[1];
    assert.equal(await sessions(), 0);
    assert.equal((await login('Password4')).status, 401);
    const back = await login(temp);
    assert.equal(back.status, 200); // plus de second facteur demandé
    assert.ok(back.body.accessToken);
    assert.match(temp, /^(?=.*[A-Z])(?=.*[0-9]).{12,}$/); // respecte les règles de mot de passe
  });

  await t.test('limite : au-delà de 10 essais en 15 minutes, le changement est refusé', async () => {
    // Dix essais ont été comptés par les sous-tests précédents (4 + 1 + 5).
    const res = await change({ currentPassword: 'Password4', newPassword: 'Password9' });
    assert.equal(res.status, 429);
  });
});
