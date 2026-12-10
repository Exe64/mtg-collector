import { Router } from 'express';
import { z } from 'zod';

import { query } from '../config/db.js';
import { requireAuth } from '../middleware/auth.js';
import { validateBody, intParam } from '../middleware/validate.js';
import { ensureCard } from '../services/cards.js';
import { HIST_EUR_ANY, CARD_EUR_ANY } from '../services/pricing.js';

const router = Router();
router.param('id', intParam);
router.use(requireAuth);

const addSchema = z.object({
  scryfall_id: z.guid({ message: 'scryfall_id invalide' }),
  note: z.string().max(2000).nullish(),
});

const editSchema = z.object({
  quantity: z.number().int().min(1).max(999).optional(),
  target_eur: z.number().positive().max(99999999).nullable().optional(),
  note: z.string().max(2000).nullable().optional(),
});

// GET /api/wishlist
router.get('/', async (req, res, next) => {
  try {
    const { rows } = await query(
      `SELECT w.id, w.note, w.added_at, w.quantity, w.target_eur,
              COALESCE(${CARD_EUR_ANY} <= w.target_eur, FALSE) AS target_reached,
              c.scryfall_id, c.name, c.set_code, c.set_name, c.image_uri_small, c.rarity,
              ${CARD_EUR_ANY} AS eur,
              (c.prices_eur IS NULL AND ${CARD_EUR_ANY} IS NOT NULL) AS foil_price
       FROM wishlist w JOIN cards c ON c.id = w.card_id
       WHERE w.user_id = $1
       ORDER BY ${CARD_EUR_ANY} DESC NULLS LAST`,
      [req.user.id],
    );
    const totalEur = rows.reduce((s, r) => s + (Number(r.eur) || 0) * r.quantity, 0);
    res.json({ items: rows, totalEur: Number(totalEur.toFixed(2)) });
  } catch (err) {
    next(err);
  }
});

// GET /api/wishlist/movers?days=7  → variations de prix des cartes de la wishlist
// (baisses en tête = signaux d'achat) sur les `days` derniers jours.
router.get('/movers', async (req, res, next) => {
  try {
    const days = Math.min(Math.max(Number(req.query.days) || 7, 1), 365);
    const { rows } = await query(
      `WITH wished AS (
         SELECT DISTINCT c.id AS card_id, c.scryfall_id, c.name, c.set_code, c.image_uri_small
         FROM cards c JOIN wishlist w ON w.card_id = c.id
         WHERE w.user_id = $1
       )
       SELECT o.scryfall_id, o.name, o.set_code, o.image_uri_small,
              l.eur AS current_eur, r.eur AS past_eur,
              (l.eur - r.eur)::numeric(10,2) AS diff_eur,
              round(((l.eur - r.eur) / NULLIF(r.eur, 0)) * 100, 1) AS pct
       FROM wished o
       CROSS JOIN LATERAL (
         SELECT h.snapshot_date, (${HIST_EUR_ANY}) AS eur
         FROM card_price_history h WHERE h.card_id = o.card_id
         ORDER BY h.snapshot_date DESC LIMIT 1
       ) l
       CROSS JOIN LATERAL (
         SELECT (${HIST_EUR_ANY}) AS eur
         FROM card_price_history h
         WHERE h.card_id = o.card_id AND h.snapshot_date <= l.snapshot_date - $2::int
         ORDER BY h.snapshot_date DESC LIMIT 1
       ) r
       WHERE r.eur > 0 AND l.eur IS NOT NULL AND l.eur <> r.eur
       ORDER BY pct ASC
       LIMIT 50`,
      [req.user.id, days],
    );
    res.json({ movers: rows });
  } catch (err) {
    next(err);
  }
});

// POST /api/wishlist  { scryfall_id, note? }
router.post('/', validateBody(addSchema), async (req, res, next) => {
  try {
    const card = await ensureCard(req.body.scryfall_id);
    if (!card) return res.status(404).json({ error: 'Carte introuvable' });
    const { rows } = await query(
      `INSERT INTO wishlist (user_id, card_id, note) VALUES ($1, $2, $3)
       ON CONFLICT (user_id, card_id) DO UPDATE SET note = EXCLUDED.note
       RETURNING id`,
      [req.user.id, card.id, req.body.note ?? null],
    );
    res.status(201).json({ id: rows[0].id });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/wishlist/:id  { quantity?, target_eur?, note? }
// Un prix cible modifié réarme son signal (la notification « cible atteinte » ne part qu'une fois).
router.patch('/:id', validateBody(editSchema), async (req, res, next) => {
  try {
    const fields = ['quantity', 'target_eur', 'note'].filter((k) => req.body[k] !== undefined);
    if (!fields.length) return res.status(400).json({ error: 'Rien à modifier' });
    const sets = fields.map((k, i) => `${k} = $${i + 3}`);
    const target = fields.indexOf('target_eur');
    if (target >= 0) {
      sets.push(`target_notified_at = CASE WHEN target_eur IS DISTINCT FROM $${target + 3}::numeric THEN NULL ELSE target_notified_at END`);
    }
    const { rowCount } = await query(
      `UPDATE wishlist SET ${sets.join(', ')} WHERE id = $1 AND user_id = $2`,
      [req.params.id, req.user.id, ...fields.map((k) => req.body[k])],
    );
    if (!rowCount) return res.status(404).json({ error: 'Introuvable' });
    return res.status(204).end();
  } catch (err) {
    return next(err);
  }
});

// DELETE /api/wishlist/:id
router.delete('/:id', async (req, res, next) => {
  try {
    const { rowCount } = await query(
      'DELETE FROM wishlist WHERE id = $1 AND user_id = $2',
      [req.params.id, req.user.id],
    );
    if (!rowCount) return res.status(404).json({ error: 'Introuvable' });
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});

export default router;
