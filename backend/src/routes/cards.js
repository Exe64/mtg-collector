import { Router } from 'express';

import { query } from '../config/db.js';
import { requireAuth } from '../middleware/auth.js';
import { cached } from '../services/cache.js';
import * as scryfall from '../services/scryfall.js';
import { toClientCard, dbCardToClient, ensureCard, nameMatchFirst } from '../services/cards.js';
import { realSet } from '../services/sets.js';

const router = Router();

// GET /api/cards/search?q=&set=&page=   (live Scryfall, cache Redis 1h)
router.get('/search', requireAuth, async (req, res, next) => {
  try {
    const { q = '', set, page = 1 } = req.query;
    let scryQuery = String(q).trim();
    if (set) scryQuery += ` set:${realSet(set)}`;
    scryQuery = scryQuery.trim();
    if (!scryQuery) return res.json({ cards: [], total: 0, page: 1, hasMore: false });

    // unique=cards (défaut) pour l'autocomplete ; unique=prints pour afficher
    // toutes les versions/éditions correspondantes (récentes d'abord).
    const unique = req.query.unique === 'prints' ? 'prints' : 'cards';
    const order = unique === 'prints' ? 'released' : 'name';
    const dir = unique === 'prints' ? 'desc' : 'auto';
    const key = `scry:search:${unique}:${scryQuery}:${page}`;
    const data = await cached(key, 3600, () => scryfall.searchCards(scryQuery, page, { unique, order, dir }));
    if (!data) return res.json({ cards: [], total: 0, page: Number(page), hasMore: false });

    let cards = (unique === 'cards' ? nameMatchFirst(data.data, scryQuery) : data.data).map(toClientCard);
    if (unique === 'prints') {
      // Impressions étrangères de Revised = Foreign White Border (Cardmarket) ; on garde leur visuel
      const foreign3ed = new Map();
      for (const c of cards) {
        if (c.set === '3ed' && c.lang !== 'en' && (!foreign3ed.has(c.collector_number) || c.lang === 'fr')) {
          foreign3ed.set(c.collector_number, c);
        }
      }
      // include_multilingual renvoie chaque langue comme une impression distincte :
      // une seule ligne par (set, n° de collecteur), anglais préféré.
      const seen = new Map();
      for (const c of cards) {
        const k = `${c.set}:${c.collector_number}`;
        const prev = seen.get(k);
        if (!prev || (prev.lang !== 'en' && c.lang === 'en')) seen.set(k, c);
      }
      cards = [...seen.values()].flatMap((c) => {
        if (c.set !== '3ed') return [c];
        // Foreign White Border (Cardmarket) : même carte que Revised, listée comme édition à part
        // Même carte que Revised (prix compris) ; les exemplaires non anglais comptent pour FWB
        const img = foreign3ed.get(c.collector_number);
        const fwb = {
          ...c, set: 'fwb', set_name: 'Foreign White Border', fwb: true,
          image_small: img?.image_small || c.image_small, image: img?.image || c.image,
        };
        return String(set).toLowerCase() === 'fwb' ? [fwb] : [c, fwb];
      });
    }

    res.json({
      cards,
      total: data.total_cards,
      page: Number(page),
      hasMore: Boolean(data.has_more),
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/cards/advanced?q=&owned=all|owned|missing&page=
// Recherche avancée sur toutes les cartes Scryfall (une ligne par carte), chacune avec le
// nombre d'exemplaires possédés, toutes éditions confondues (même oracle_id).
// Possédées / Manquantes : on enchaîne les pages Scryfall jusqu'à ADV_ENOUGH cartes retenues,
// au plus ADV_MAX_PAGES par appel ; `nextPage` dit où reprendre.
const ADV_MAX_PAGES = 5;
const ADV_ENOUGH = 50;
const oracleOf = (raw) => raw.oracle_id || raw.card_faces?.[0]?.oracle_id || null;

router.get('/advanced', requireAuth, async (req, res, next) => {
  try {
    const q = String(req.query.q || '').trim().slice(0, 1000);
    const owned = ['owned', 'missing'].includes(req.query.owned) ? req.query.owned : 'all';
    const start = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    if (!q) return res.json({ cards: [], total: 0, nextPage: null, scanned: 0 });

    const cards = [];
    let total = 0;
    let page = start;
    let nextPage = null;
    do {
      const p = page;
      // Même clé que /search (unique=cards, ordre par nom) : le cache est partagé.
      // eslint-disable-next-line no-await-in-loop
      const data = await cached(`scry:search:cards:${q}:${p}`, 3600, () => scryfall.searchCards(q, p));
      if (!data) break;
      total = data.total_cards;
      const ids = [...new Set(data.data.map(oracleOf).filter(Boolean))];
      // eslint-disable-next-line no-await-in-loop
      const { rows } = await query(
        `SELECT c.oracle_id, SUM(e.quantity)::int AS n
           FROM collection_entries e JOIN cards c ON c.id = e.card_id
          WHERE e.user_id = $1 AND c.oracle_id = ANY($2::uuid[])
          GROUP BY c.oracle_id`,
        [req.user.id, ids],
      );
      const counts = new Map(rows.map((r) => [r.oracle_id, r.n]));
      for (const raw of data.data) {
        const n = counts.get(oracleOf(raw)) || 0;
        if (owned === 'all' || (owned === 'owned') === (n > 0)) {
          cards.push({ ...toClientCard(raw), oracle_id: oracleOf(raw), type_line: raw.type_line, owned: n });
        }
      }
      nextPage = data.has_more ? p + 1 : null;
      page += 1;
    } while (owned !== 'all' && nextPage && cards.length < ADV_ENOUGH && page < start + ADV_MAX_PAGES);

    res.json({ cards, total, nextPage, scanned: page - start });
  } catch (err) {
    if (err.status === 400) return res.status(400).json({ error: 'Recherche invalide : vérifie la syntaxe Scryfall.' });
    next(err);
  }
});

// GET /api/cards/creature-types   (catalogue Scryfall, cache Redis 24 h)
router.get('/creature-types', requireAuth, async (req, res, next) => {
  try {
    const data = await cached('scry:catalog:creature-types', 86400, () => scryfall.getCatalog('creature-types'));
    res.json({ types: data?.data || [] });
  } catch (err) {
    next(err);
  }
});

// GET /api/cards/prints?name=...   (toutes les éditions d'une carte)
router.get('/prints', requireAuth, async (req, res, next) => {
  try {
    const name = String(req.query.name || '').trim();
    if (!name) return res.json({ cards: [] });
    const key = `scry:prints:${name.toLowerCase()}`;
    const data = await cached(key, 21600, () => scryfall.searchPrints(name));
    res.json({ cards: (data?.data || []).map(toClientCard) });
  } catch (err) {
    next(err);
  }
});

// GET /api/cards/:scryfallId/rulings   (rulings officiels via Scryfall, cache 24h)
router.get('/:scryfallId/rulings', requireAuth, async (req, res, next) => {
  try {
    const id = req.params.scryfallId;
    const data = await cached(`scry:rulings:${id}`, 86400, () => scryfall.getRulings(id));
    const rulings = (data?.data || []).map((r) => ({
      published_at: r.published_at,
      comment: r.comment,
      source: r.source,
    }));
    res.json({ rulings });
  } catch (err) {
    next(err);
  }
});

// GET /api/cards/:scryfallId/price-history   (courbe de prix par carte)
router.get('/:scryfallId/price-history', requireAuth, async (req, res, next) => {
  try {
    const { rows } = await query(
      `SELECT h.snapshot_date, h.eur, h.eur_foil, h.usd
       FROM card_price_history h JOIN cards c ON c.id = h.card_id
       WHERE c.scryfall_id = $1
       ORDER BY h.snapshot_date`,
      [req.params.scryfallId],
    );
    res.json({ history: rows });
  } catch (err) {
    next(err);
  }
});

// GET /api/cards/:scryfallId   (détail, DB-first + lazy upsert)
router.get('/:scryfallId', requireAuth, async (req, res, next) => {
  try {
    const row = await ensureCard(req.params.scryfallId);
    if (!row) return res.status(404).json({ error: 'Carte introuvable' });
    res.json({ card: dbCardToClient(row) });
  } catch (err) {
    next(err);
  }
});

export default router;
