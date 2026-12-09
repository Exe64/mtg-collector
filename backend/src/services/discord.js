import { query } from '../config/db.js';
import { logger } from '../config/logger.js';

// L'adresse est saisie par l'utilisateur et appelée par le serveur : seule cette forme
// est acceptée, à l'enregistrement comme à l'envoi (aucune requête vers une autre destination).
export const DISCORD_WEBHOOK = /^https:\/\/(?:discord|discordapp)\.com\/api\/webhooks\/\d+\/[\w-]+$/;

export async function getWebhook(userId) {
  const { rows } = await query('SELECT discord_webhook FROM users WHERE id = $1', [userId]);
  return rows[0]?.discord_webhook ?? null;
}

export async function setWebhook(userId, url) {
  await query('UPDATE users SET discord_webhook = $2 WHERE id = $1', [userId, url]);
}

/** Un message pour plusieurs notifications, sous la limite Discord de 2000 caractères. */
export function discordMessage(messages) {
  const lines = ['**MTG Collector**'];
  let size = lines[0].length;
  for (const [i, message] of messages.entries()) {
    const line = `• ${message}`;
    if (size + line.length + 1 > 1900) {
      lines.push(`… et ${messages.length - i} autre(s), à voir dans l'application`);
      break;
    }
    lines.push(line);
    size += line.length + 1;
  }
  return lines.join('\n');
}

/** Envoie un message au webhook. Renvoie true si Discord l'a accepté ; n'échoue jamais. */
export async function sendDiscord(url, content) {
  if (!DISCORD_WEBHOOK.test(url)) return false;
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      // allowed_mentions vide : un nom de carte ne peut pas mentionner @everyone.
      body: JSON.stringify({ content, allowed_mentions: { parse: [] } }),
      redirect: 'error',
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) logger.warn(`webhook Discord refusé (${res.status})`);
    return res.ok;
  } catch (err) {
    logger.warn(`webhook Discord injoignable : ${err.message}`);
    return false;
  }
}

/**
 * Relaie des notifications ({ user_id, message }) vers Discord : un message par compte
 * muni d'un webhook. Renvoie le nombre de messages acceptés.
 */
export async function pushNotifications(notifications) {
  if (!notifications.length) return 0;
  const { rows } = await query(
    'SELECT id, discord_webhook FROM users WHERE id = ANY($1::int[]) AND discord_webhook IS NOT NULL',
    [[...new Set(notifications.map((n) => n.user_id))]],
  );
  const accepted = await Promise.all(rows.map((user) => sendDiscord(
    user.discord_webhook,
    discordMessage(notifications.filter((n) => n.user_id === user.id).map((n) => n.message)),
  )));
  return accepted.filter(Boolean).length;
}
