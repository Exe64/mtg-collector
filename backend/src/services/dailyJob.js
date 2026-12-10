import cron from 'node-cron';

import { logger } from '../config/logger.js';
import { query } from '../config/db.js';
import { syncCollectionPrices } from './priceSync.js';
import { syncBulk, syncFrenchNames } from './bulkData.js';
import { runSnapshots } from './snapshots.js';
import { evaluateAlerts } from './alerts.js';
import { getSettings } from './settings.js';
import { startJob, lastStartedAt } from './jobRunner.js';
import { refreshCommanderCache } from './edhrec.js';
import { checkForUpdates } from './updates.js';
import { runWeeklyReport } from './weeklyReport.js';

// Dead-man's-switch : ping un check externe (succès / échec). No-op si HEALTHCHECK_PRICE_URL absent.
async function pingHealthcheck(suffix = '') {
  const base = process.env.HEALTHCHECK_PRICE_URL;
  if (!base) return;
  try {
    await fetch(`${base.replace(/\/$/, '')}${suffix}`, { signal: AbortSignal.timeout(10000) });
  } catch { /* best-effort */ }
}

/**
 * Job quotidien : MAJ prix des cartes possédées + snapshots + alertes + purge des refresh tokens.
 * Renvoie le compte rendu affiché dans l'Administration : { updated, failed, notFound, alertsFired }.
 */
export async function runDailyJob() {
  const t0 = Date.now();
  logger.info('job quotidien : démarrage');
  try {
    const prices = await syncCollectionPrices();
    await runSnapshots();
    const alertsFired = await evaluateAlerts();
    const { rowCount } = await query('DELETE FROM refresh_tokens WHERE expires_at < NOW()');
    logger.info(`job quotidien terminé : ${prices.updated} prix MAJ, ${prices.failed} carte(s) non mise(s) à jour, ${prices.notFound} introuvable(s) chez Scryfall, snapshots écrits, ${alertsFired} alerte(s) déclenchée(s), ${rowCount} tokens expirés purgés (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
    await pingHealthcheck();
    return { ...prices, alertsFired };
  } catch (err) {
    await pingHealthcheck('/fail');
    throw err;
  }
}

const clampHours = (h) => Math.min(Math.max(Number(h) || 12, 1), 24);
const priceExpr = (h) => (clampHours(h) >= 24 ? '0 0 * * *' : `0 */${clampHours(h)} * * *`);

let priceTask = null;

/** (Re)planifie le job prix selon la périodicité (heures). Appelable à chaud. */
export function applyPriceSchedule(hours) {
  if (priceTask) priceTask.stop();
  // Même nom que le lancement admin : un run manuel en cours bloque le run planifié (et inversement).
  priceTask = cron.schedule(priceExpr(hours), () => {
    if (!startJob('price-job', runDailyJob)) logger.warn('job prix planifié ignoré : un run est déjà en cours');
  }, { timezone: 'UTC' });
  logger.info(`job prix planifié toutes les ${clampHours(hours)}h (UTC)`);
}

/**
 * Passage manqué pendant un arrêt (#64) : si le dernier lancement enregistré du job de prix
 * date de plus d'une période, il est relancé une fois. Un seul essai par démarrage (pas de
 * boucle si Scryfall est en panne) ; rien sans lancement enregistré (première installation).
 * Renvoie true si le job a été relancé.
 */
export async function catchUpPriceJob(hours) {
  const last = await lastStartedAt('price-job');
  if (!last || Date.now() - new Date(last).getTime() <= clampHours(hours) * 3600 * 1000) return false;
  logger.info({ last }, 'job prix en retard : rattrapage au démarrage');
  return startJob('price-job', runDailyJob);
}

/** Planifie les jobs au boot : prix (périodicité réglable) + bulk-data hebdo (dim. 04:00 UTC). */
export async function scheduleDailyJob() {
  let hours = 12;
  try { hours = (await getSettings()).price_job_hours; } catch { /* défauts */ }
  applyPriceSchedule(hours);
  await catchUpPriceJob(hours).catch((err) => logger.warn({ err: err.message }, 'rattrapage du job prix : non vérifié'));

  cron.schedule('0 4 * * 0', () => {
    const started = startJob('sync-bulk', async () => {
      logger.info('sync bulk-data hebdomadaire : démarrage');
      const bulk = await syncBulk();
      logger.info(`sync bulk-data hebdo terminé : ${bulk.count} cartes`);
      // Noms FR après le bulk anglais : ils s'appuient sur les lignes canoniques.
      const fr = await syncFrenchNames();
      logger.info(`sync noms FR hebdo terminé : ${fr.matched} appariées, ${fr.propagated} propagées`);
      return { count: bulk.count, ...fr };
    });
    if (!started) logger.warn('sync bulk-data hebdo ignoré : un run est déjà en cours');
  }, { timezone: 'UTC' });
  logger.info('sync bulk-data hebdomadaire planifié (dimanche 04:00 UTC)');

  // Cache EDHREC / Spellbook : chaque nuit, seules les entrées périmées (> 7 j) sont rafraîchies.
  cron.schedule('30 5 * * *', () => {
    startJob('commander-cache', refreshCommanderCache);
  }, { timezone: 'UTC' });
  logger.info('cache commandants planifié (chaque jour 05:30 UTC)');

  // Rapport hebdomadaire de valeur (#65) : le lundi, après le job de prix de minuit UTC.
  // ponytail: un lundi passé à l'arrêt n'est pas rattrapé ; « Recevoir maintenant » sur la page Alertes y supplée.
  cron.schedule('0 7 * * 1', () => {
    startJob('weekly-report', runWeeklyReport);
  }, { timezone: 'UTC' });
  logger.info('rapport hebdomadaire planifié (lundi 07:00 UTC)');

  // Nouvelle version publiée ? (GitHub Releases ; résultat mis en cache pour l'admin)
  cron.schedule('15 6 * * *', () => {
    startJob('update-check', checkForUpdates);
  }, { timezone: 'UTC' });
  logger.info('vérification des mises à jour planifiée (chaque jour 06:15 UTC)');
}
