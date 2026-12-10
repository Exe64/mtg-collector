import { logger } from '../config/logger.js';
import { query } from '../config/db.js';
import { pushNotifications } from './discord.js';

// Runs en cours : en mémoire (instance backend unique, un run ne survit pas à un redémarrage).
// Dernière réussite et dernier échec : table job_status, pour les retrouver après un redémarrage (#64).
const jobs = {};

const LABELS = {
  'price-job': 'Mise à jour des prix',
  'sync-bulk': 'Sync bulk-data',
  'sync-fr': 'Sync noms FR',
  'commander-cache': 'Cache commandants',
  'update-check': 'Vérification des mises à jour',
  'weekly-report': 'Rapport hebdomadaire',
};

/** Runs en cours dans ce processus : { <name>: { running, startedAt } }. */
export function jobState() {
  return jobs;
}

/**
 * État affiché par l'Administration, par job :
 * { running, startedAt, lastOkAt, info, lastFailAt, error }.
 */
export async function jobHistory() {
  const { rows } = await query('SELECT * FROM job_status');
  const out = {};
  for (const r of rows) {
    out[r.name] = {
      running: false, startedAt: r.last_started_at, lastOkAt: r.last_ok_at, info: r.last_ok_info, lastFailAt: r.last_fail_at, error: r.last_error,
    };
  }
  for (const [name, job] of Object.entries(jobs)) {
    if (job.running) out[name] = { lastOkAt: null, info: null, lastFailAt: null, error: null, ...out[name], running: true, startedAt: job.startedAt };
  }
  return out;
}

/** Date du dernier lancement enregistré (réussi ou non), ou null. */
export async function lastStartedAt(name) {
  const { rows } = await query('SELECT last_started_at FROM job_status WHERE name = $1', [name]);
  return rows[0]?.last_started_at ?? null;
}

// Cloche des administrateurs et leur webhook Discord. Un seul signal par série d'échecs :
// un job qui échoue à chaque passage pendant une panne ne remplit pas la cloche.
async function alertAdmins(name, error) {
  const { rows } = await query(
    `INSERT INTO notifications (user_id, type, message)
     SELECT id, 'job_failed', $1 FROM users WHERE is_admin
     RETURNING user_id, message`,
    [`Le job « ${LABELS[name] || name} » a échoué : ${error}`.slice(0, 500)],
  );
  await pushNotifications(rows);
}

async function record(name, startedAt, ok, payload) {
  try {
    if (ok) {
      await query(
        `INSERT INTO job_status (name, last_started_at, last_ok_at, last_ok_info) VALUES ($1, $2, NOW(), $3)
         ON CONFLICT (name) DO UPDATE SET last_started_at = $2, last_ok_at = NOW(), last_ok_info = $3`,
        [name, startedAt, payload == null ? null : JSON.stringify(payload)],
      );
      return;
    }
    const { rows } = await query('SELECT last_ok_at, last_fail_at FROM job_status WHERE name = $1', [name]);
    const alreadyFailing = rows[0]?.last_fail_at && (!rows[0].last_ok_at || rows[0].last_fail_at > rows[0].last_ok_at);
    await query(
      `INSERT INTO job_status (name, last_started_at, last_fail_at, last_error) VALUES ($1, $2, NOW(), $3)
       ON CONFLICT (name) DO UPDATE SET last_started_at = $2, last_fail_at = NOW(), last_error = $3`,
      [name, startedAt, String(payload).slice(0, 500)],
    );
    if (!alreadyFailing) await alertAdmins(name, payload);
  } catch (e) {
    logger.error({ err: e.message, job: name }, 'job : état non enregistré');
  }
}

/**
 * Lance `fn` en arrière-plan sous le nom `name`. Refuse si déjà en cours.
 * Retourne true si démarré, false si un run est déjà actif.
 */
export function startJob(name, fn) {
  if (jobs[name]?.running) return false;
  const startedAt = new Date().toISOString();
  jobs[name] = { running: true, startedAt };
  Promise.resolve()
    .then(fn)
    .then(
      (info) => record(name, startedAt, true, info ?? null),
      (e) => {
        logger.error({ err: e.message, job: name }, 'job : échec');
        return record(name, startedAt, false, e.message);
      },
    )
    // Résultat écrit avant de libérer le nom : l'Administration ne lit jamais un état à moitié à jour.
    .finally(() => { jobs[name] = { running: false, startedAt }; });
  return true;
}
