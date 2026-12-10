// Commande de secours (#64) : mot de passe perdu, ou double authentification inaccessible.
//   docker compose exec backend npm run user:reset-password -- <email>
// Affiche un mot de passe provisoire, désactive la double authentification et ferme toutes
// les sessions du compte. Le mot de passe est à changer ensuite sur la page Sécurité.
// Qui peut lancer cette commande a déjà la main sur le serveur et sur la base.
import crypto from 'node:crypto';

import { pool, withTransaction } from '../config/db.js';
import { hashPassword } from '../utils/password.js';

const email = String(process.argv[2] || '').trim().toLowerCase();

try {
  if (!email) throw new Error('usage : npm run user:reset-password -- <email>');
  // 12 caractères aléatoires, plus de quoi satisfaire la règle « une majuscule, un chiffre ».
  const password = `${crypto.randomBytes(9).toString('base64url')}A1`;
  const hash = await hashPassword(password);
  const found = await withTransaction(async (client) => {
    const { rows } = await client.query(
      `UPDATE users
       SET password_hash = $2, mfa_enabled = FALSE, mfa_secret = NULL, mfa_backup_codes = '[]'::jsonb
       WHERE email = $1 RETURNING id`,
      [email, hash],
    );
    if (rows[0]) await client.query('DELETE FROM refresh_tokens WHERE user_id = $1', [rows[0].id]);
    return Boolean(rows[0]);
  });
  if (!found) throw new Error(`aucun compte pour ${email}`);
  console.log(`Compte ${email} : double authentification désactivée, sessions fermées.`);
  console.log(`Mot de passe provisoire : ${password}`);
  console.log('À changer après connexion, page Sécurité.');
} catch (err) {
  console.error(`[reset-password] ${err.message}`);
  process.exitCode = 1;
} finally {
  await pool.end();
}
