import { query } from '../config/db.js';
import { logger } from '../config/logger.js';
import { getPriceMovers } from './collection.js';
import { pushNotifications } from './discord.js';

const euros = (v) => `${Math.abs(Number(v)).toFixed(2).replace('.', ',')} €`;
const signed = (v) => `${Number(v) > 0 ? '+' : Number(v) < 0 ? '−' : ''}${euros(v)}`;
const mover = (m) => `${m.name}${m.quantity > 1 ? ` ×${m.quantity}` : ''} (${signed(m.impact_eur)})`;

/**
 * Texte du rapport d'un compte, ou null si sa collection est vide ou n'a encore aucun relevé
 * de valeur (job de prix jamais passé). Le rapport dit la fraîcheur de ce qu'il résume : si le dernier
 * relevé a plus d'un jour, les prix ne sont plus mis à jour et aucune variation n'est donnée,
 * plutôt qu'une variation nulle qui passerait pour une semaine calme.
 */
export async function weeklyMessage(userId) {
  const { rows: [last] } = await query(
    `SELECT total_value_eur, to_char(snapshot_date, 'DD/MM/YYYY') AS day,
            CURRENT_DATE - snapshot_date AS age
     FROM collection_snapshots
     -- Une collection vidée garde son dernier relevé pour toujours : sans carte, pas de rapport.
     WHERE user_id = $1 AND EXISTS (SELECT 1 FROM collection_entries WHERE user_id = $1)
     ORDER BY snapshot_date DESC LIMIT 1`,
    [userId],
  );
  if (!last) return null;
  const head = `Rapport de la semaine : collection à ${euros(last.total_value_eur)}`;
  if (last.age > 1) {
    return `${head} au ${last.day}. Les prix n'ont pas été mis à jour depuis cette date : pas de variation calculée cette semaine.`;
  }

  // Relevé de référence : le plus récent d'au moins 7 jours. Sa date est dite, il peut être plus ancien.
  const { rows: [ref] } = await query(
    `SELECT total_value_eur, to_char(snapshot_date, 'DD/MM/YYYY') AS day
     FROM collection_snapshots
     WHERE user_id = $1
       AND snapshot_date <= (SELECT MAX(snapshot_date) FROM collection_snapshots WHERE user_id = $1) - 7
     ORDER BY snapshot_date DESC LIMIT 1`,
    [userId],
  );
  // Sans une semaine de relevés, rien n'a été comparé : ni variation ni effet marché à annoncer.
  if (!ref) return `${head}. Pas encore une semaine d'historique pour mesurer la variation.`;

  const delta = Number(last.total_value_eur) - Number(ref.total_value_eur);
  // Pas de pourcentage depuis une valeur nulle.
  const pct = Number(ref.total_value_eur) > 0
    ? `, ${delta < 0 ? '−' : '+'}${Math.abs((delta / Number(ref.total_value_eur)) * 100).toFixed(1).replace('.', ',')} %`
    : '';
  const parts = [`${head} (${signed(delta)}${pct} depuis le ${ref.day}).`];

  const { marketEffect, gainers, losers } = await getPriceMovers(userId, 7, 20, 1, 'impact');
  if (marketEffect.cards === 0) {
    parts.push('Aucune variation de prix mesurée sur 7 jours.');
  } else {
    parts.push(`Effet marché sur 7 jours : ${signed(marketEffect.eur)} (${marketEffect.cards} carte${marketEffect.cards > 1 ? 's' : ''}).`);
    if (gainers[0]) parts.push(`Plus forte hausse : ${mover(gainers[0])}.`);
    if (losers[0]) parts.push(`Plus forte baisse : ${mover(losers[0])}.`);
  }
  return parts.join(' ');
}

/** Écrit le rapport d'un compte dans sa cloche et l'envoie sur son Discord. Renvoie le texte, ou null. */
export async function sendWeeklyReport(userId) {
  const message = await weeklyMessage(userId);
  if (!message) return null;
  await query("INSERT INTO notifications (user_id, type, message) VALUES ($1, 'weekly_report', $2)", [userId, message]);
  await pushNotifications([{ user_id: userId, message }]);
  return message;
}

/**
 * Job du lundi : un rapport par compte qui ne l'a pas coupé. Renvoie { reports }.
 * Un compte en erreur n'empêche pas les suivants ; le job échoue ensuite, pour que ça se voie.
 */
export async function runWeeklyReport() {
  const { rows } = await query('SELECT id FROM users WHERE weekly_report ORDER BY id');
  let reports = 0;
  let failed = 0;
  for (const { id } of rows) {
    try {
      // Un compte à la fois : un message Discord après l'autre, sans rafale.
      // eslint-disable-next-line no-await-in-loop
      if (await sendWeeklyReport(id)) reports += 1;
    } catch (err) {
      failed += 1;
      logger.warn({ err: err.message, userId: id }, 'rapport hebdomadaire : compte en erreur');
    }
  }
  logger.info(`rapport hebdomadaire : ${reports} envoyé(s) pour ${rows.length} compte(s)`);
  if (failed) throw new Error(`rapport hebdomadaire : ${failed} compte(s) en erreur, ${reports} rapport(s) envoyé(s)`);
  return { reports };
}
