import { Router } from 'express';
import { z } from 'zod';

import { requireAuth } from '../middleware/auth.js';
import { validateBody, intParam } from '../middleware/validate.js';
import {
  listAlerts, createAlert, rearmAlert, deleteAlert,
  listNotifications, markNotificationsRead,
} from '../services/alerts.js';
import { DISCORD_WEBHOOK, getWebhook, setWebhook, sendDiscord } from '../services/discord.js';
import { sendWeeklyReport } from '../services/weeklyReport.js';
import { query } from '../config/db.js';

const router = Router();
router.use(requireAuth);
router.param('id', intParam);

// Bornes : la colonne est un NUMERIC(10,2) strictement positif (0,004 s'y arrondirait à 0).
const threshold = z.coerce.number().min(0.01, 'seuil > 0').max(99999999, 'seuil trop élevé');
const alertSchema = z.object({
  scryfall_id: z.guid({ message: 'scryfall_id invalide' }),
  direction: z.enum(['below', 'above']),
  threshold_eur: threshold,
});
const rearmSchema = z.object({ threshold_eur: threshold.optional() });

const webhookSchema = z.object({
  url: z.string().regex(DISCORD_WEBHOOK, 'Adresse de webhook Discord attendue (https://discord.com/api/webhooks/…)').nullable(),
});

// GET /api/alerts/discord  → { configured } (l'adresse, qui vaut droit d'écriture, n'est jamais renvoyée)
router.get('/discord', async (req, res, next) => {
  try {
    res.json({ configured: Boolean(await getWebhook(req.user.id)) });
  } catch (err) {
    next(err);
  }
});

// PUT /api/alerts/discord  { url | null }  → enregistre ou retire le webhook du compte
router.put('/discord', validateBody(webhookSchema), async (req, res, next) => {
  try {
    await setWebhook(req.user.id, req.body.url);
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});

// POST /api/alerts/discord/test  → envoie un message de test au webhook du compte
router.post('/discord/test', async (req, res, next) => {
  try {
    const url = await getWebhook(req.user.id);
    if (!url) return res.status(400).json({ error: 'Aucun webhook Discord enregistré' });
    if (!(await sendDiscord(url, 'MTG Collector : envoi de test réussi.'))) {
      return res.status(502).json({ error: 'Discord a refusé le message. Vérifie l\'adresse du webhook.' });
    }
    return res.status(204).end();
  } catch (err) {
    return next(err);
  }
});

// GET /api/alerts/report  → { enabled } : rapport hebdomadaire du lundi pour ce compte
router.get('/report', async (req, res, next) => {
  try {
    const { rows } = await query('SELECT weekly_report FROM users WHERE id = $1', [req.user.id]);
    res.json({ enabled: rows[0]?.weekly_report === true });
  } catch (err) {
    next(err);
  }
});

// PUT /api/alerts/report  { enabled }
router.put('/report', validateBody(z.object({ enabled: z.boolean() })), async (req, res, next) => {
  try {
    await query('UPDATE users SET weekly_report = $2 WHERE id = $1', [req.user.id, req.body.enabled]);
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});

// POST /api/alerts/report/send  → { message } : rapport écrit dans la cloche et envoyé sur Discord
// tout de suite ; message null tant que la collection n'a aucun relevé de valeur.
router.post('/report/send', async (req, res, next) => {
  try {
    res.json({ message: await sendWeeklyReport(req.user.id) });
  } catch (err) {
    next(err);
  }
});

// GET /api/alerts  → alertes de prix de l'utilisateur
router.get('/', async (req, res, next) => {
  try {
    res.json({ alerts: await listAlerts(req.user.id) });
  } catch (err) {
    next(err);
  }
});

// POST /api/alerts  { scryfall_id, direction, threshold_eur }
router.post('/', validateBody(alertSchema), async (req, res, next) => {
  try {
    const { scryfall_id, direction, threshold_eur } = req.body;
    const row = await createAlert(req.user.id, scryfall_id, direction, threshold_eur);
    res.status(201).json({ id: row.id });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/alerts/:id  { threshold_eur? }  → réarme l'alerte, avec un nouveau seuil s'il est donné
router.patch('/:id', validateBody(rearmSchema), async (req, res, next) => {
  try {
    const ok = await rearmAlert(req.user.id, Number(req.params.id), req.body.threshold_eur ?? null);
    if (!ok) return res.status(404).json({ error: 'Alerte introuvable' });
    return res.status(204).end();
  } catch (err) {
    return next(err);
  }
});

// DELETE /api/alerts/:id
router.delete('/:id', async (req, res, next) => {
  try {
    const ok = await deleteAlert(req.user.id, Number(req.params.id));
    if (!ok) return res.status(404).json({ error: 'Alerte introuvable' });
    return res.status(204).end();
  } catch (err) {
    return next(err);
  }
});

// GET /api/alerts/notifications  → cloche in-app (+ compteur non lues)
router.get('/notifications', async (req, res, next) => {
  try {
    res.json(await listNotifications(req.user.id));
  } catch (err) {
    next(err);
  }
});

// POST /api/alerts/notifications/read  { id? }  → marque lue(s)
router.post('/notifications/read', async (req, res, next) => {
  try {
    await markNotificationsRead(req.user.id, req.body?.id ? Number(req.body.id) : null);
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});

export default router;
