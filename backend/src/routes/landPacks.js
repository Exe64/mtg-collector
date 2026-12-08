import { Router } from 'express';

import { requireAuth } from '../middleware/auth.js';
import { searchLimiter } from '../middleware/limiters.js';
import { validateBody, intParam } from '../middleware/validate.js';
import { landPackSchema, DECK_FORMATS } from '../validation/schemas.js';
import {
  listPacks, getPack, savePack, deletePack, suggestPack,
} from '../services/landPacks.js';

const router = Router();
router.use(requireAuth);
router.param('id', intParam);

// GET /api/land-packs  → { packs }
router.get('/', async (req, res, next) => {
  try {
    res.json({ packs: await listPacks(req.user.id) });
  } catch (err) {
    next(err);
  }
});

// GET /api/land-packs/suggest?colors=UBR&cycles=shockland,fetchland&format=commander  → { cards }
router.get('/suggest', searchLimiter, async (req, res, next) => {
  try {
    const colors = String(req.query.colors || '').toUpperCase();
    const cycles = String(req.query.cycles || '').split(',');
    const format = DECK_FORMATS.includes(req.query.format) ? req.query.format : 'commander';
    res.json({ cards: await suggestPack({ colors, cycles, format }) });
  } catch (err) {
    next(err);
  }
});

// GET /api/land-packs/:id  → pack
router.get('/:id', async (req, res, next) => {
  try {
    const pack = await getPack(req.user.id, req.params.id);
    return pack ? res.json(pack) : res.status(404).json({ error: 'Pack introuvable' });
  } catch (err) {
    return next(err);
  }
});

// POST /api/land-packs  { name, cards: [{ name, quantity }] }  → { pack, unknown, skipped }
router.post('/', validateBody(landPackSchema), async (req, res, next) => {
  try {
    res.status(201).json(await savePack(req.user.id, null, req.body));
  } catch (err) {
    next(err);
  }
});

// PUT /api/land-packs/:id  { name, cards }  → { pack, unknown, skipped }
router.put('/:id', validateBody(landPackSchema), async (req, res, next) => {
  try {
    const r = await savePack(req.user.id, req.params.id, req.body);
    return r ? res.json(r) : res.status(404).json({ error: 'Pack introuvable' });
  } catch (err) {
    return next(err);
  }
});

// DELETE /api/land-packs/:id
router.delete('/:id', async (req, res, next) => {
  try {
    return (await deletePack(req.user.id, req.params.id)) ? res.status(204).end() : res.status(404).json({ error: 'Pack introuvable' });
  } catch (err) {
    return next(err);
  }
});

export default router;
