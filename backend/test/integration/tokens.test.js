import test from 'node:test';
import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';

// Révocation des sessions face à une émission concurrente (#64) : un changement de mot de
// passe en cours ne laisse survivre ni un renouvellement, ni une connexion avec l'ancien.
// Mêmes prérequis que api.test.js : RUN_DB_TESTS=1 + Postgres migré.
const RUN = process.env.RUN_DB_TESTS === '1';

test('intégration jetons : émission et révocation concurrentes', { skip: RUN ? false : 'RUN_DB_TESTS!=1' }, async (t) => {
  process.env.JWT_REFRESH_SECRET ||= 'integration-refresh-integration-refresh-x';

  const { pool } = await import('../../src/config/db.js');
  const { issueRefreshToken, rotateRefreshToken } = await import('../../src/services/tokens.js');
  t.after(() => pool.end().catch(() => {}));

  await pool.query('TRUNCATE collection_entries, collection_log, refresh_tokens, users RESTART IDENTITY CASCADE');
  const { rows: [{ id }] } = await pool.query(
    "INSERT INTO users (email, password_hash) VALUES ('tok@test.io', 'ancienne-empreinte') RETURNING id",
  );
  const sessions = async () => (await pool.query('SELECT COUNT(*)::int AS n FROM refresh_tokens')).rows[0].n;

  // Le changement de mot de passe tel que la route le fait, arrêté juste avant sa validation.
  async function changingPassword(during) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query("UPDATE users SET password_hash = 'nouvelle-empreinte' WHERE id = $1", [id]);
      await client.query('DELETE FROM refresh_tokens WHERE user_id = $1', [id]);
      const pending = during();
      await sleep(200); // laisse l'émission concurrente avancer jusqu'à son point d'attente
      await client.query('COMMIT');
      return await pending;
    } finally {
      client.release();
    }
  }

  await t.test('rotation normale, puis rotation du même jeton dans la fenêtre de grâce', async () => {
    const first = await issueRefreshToken(id);
    const second = await rotateRefreshToken(first.token);
    assert.equal(second.userId, id);
    assert.equal(second.familyId, first.familyId);
    assert.ok(await rotateRefreshToken(first.token), 'onglet concurrent : encore accepté');
    assert.equal(await rotateRefreshToken('inconnu'), null);
  });

  await t.test('renouvellement lancé pendant le changement de mot de passe : refusé, aucune session ne survit', async () => {
    const { token } = await issueRefreshToken(id);
    assert.equal(await changingPassword(() => rotateRefreshToken(token)), null);
    assert.equal(await sessions(), 0);
  });

  await t.test('connexion vérifiée sur l\'ancien mot de passe pendant le changement : refusée', async () => {
    await pool.query("UPDATE users SET password_hash = 'ancienne-empreinte' WHERE id = $1", [id]);
    assert.equal(await changingPassword(() => issueRefreshToken(id, { passwordHash: 'ancienne-empreinte' })), null);
    assert.equal(await sessions(), 0);
    assert.ok(await issueRefreshToken(id, { passwordHash: 'nouvelle-empreinte' }), 'le nouveau mot de passe ouvre une session');
  });
});
