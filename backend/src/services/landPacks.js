import { query } from '../config/db.js';
import { cached } from './cache.js';
import * as scryfall from './scryfall.js';
import { BASIC_LANDS, frontKey } from './deckCheck.js';
import { WUBRG, isLand, resolveIds } from './decks.js';

/**
 * Personal land packs: named lists of non-basic lands ([{ name, quantity }]).
 * Colors are derived from the lands; basics are added when a pack is applied to a deck.
 */

const toPack = (r) => ({ id: r.id, name: r.name, colors: r.colors, cards: r.cards, updated_at: r.updated_at });

export async function listPacks(userId) {
  const { rows } = await query('SELECT * FROM land_packs WHERE user_id = $1 ORDER BY lower(name)', [userId]);
  return rows.map(toPack);
}

export async function getPack(userId, id) {
  const { rows: [r] } = await query('SELECT * FROM land_packs WHERE id = $1 AND user_id = $2', [id, userId]);
  return r ? toPack(r) : null;
}

/**
 * Checks a list: real card names, merged quantities. Basics and non-lands are set aside.
 * → { cards, colors, unknown: [names], skipped: [names] }
 */
export async function resolvePack(userId, entries) {
  const merged = new Map();
  for (const e of entries) {
    const k = frontKey(e.name);
    merged.set(k, { name: merged.get(k)?.name || e.name, quantity: (merged.get(k)?.quantity || 0) + e.quantity });
  }
  const list = [...merged.values()];
  const ids = await resolveIds(userId, list.map((e) => e.name));
  const { rows } = await query(
    'SELECT id, name, type_line, color_identity FROM cards WHERE id = ANY($1::int[])',
    [[...new Set(ids.values())]],
  );
  const byId = new Map(rows.map((r) => [r.id, r]));
  const out = { cards: [], unknown: [], skipped: [] };
  const identity = new Set();
  for (const e of list) {
    const card = byId.get(ids.get(frontKey(e.name)));
    if (!card) out.unknown.push(e.name);
    else if (BASIC_LANDS.has(frontKey(card.name)) || !isLand(card)) out.skipped.push(card.name);
    else {
      out.cards.push({ name: card.name, quantity: e.quantity });
      (card.color_identity || []).forEach((c) => identity.add(c));
    }
  }
  return { ...out, colors: [...WUBRG].filter((c) => identity.has(c)).join('') };
}

/** Creates (id null) or updates a pack. → { pack, unknown, skipped } | null if not found */
export async function savePack(userId, id, { name, cards }) {
  const { cards: kept, colors, unknown, skipped } = await resolvePack(userId, cards);
  const params = [userId, name, colors, JSON.stringify(kept)];
  const { rows: [r] } = id
    ? await query(
      `UPDATE land_packs SET name = $2, colors = $3, cards = $4, updated_at = now()
       WHERE user_id = $1 AND id = $5 RETURNING *`,
      [...params, id],
    )
    : await query('INSERT INTO land_packs (user_id, name, colors, cards) VALUES ($1, $2, $3, $4) RETURNING *', params);
  return r ? { pack: toPack(r), unknown, skipped } : null;
}

export async function deletePack(userId, id) {
  const { rowCount } = await query('DELETE FROM land_packs WHERE id = $1 AND user_id = $2', [id, userId]);
  return rowCount > 0;
}

// Land cycles offered as starting points (Scryfall `is:` keywords), plus two named lists.
const COLORED_CYCLES = [
  'dual', 'shockland', 'triome', 'fastland', 'canopyland', 'pathway', 'bondland',
  'checkland', 'painland', 'filterland', 'slowland', 'battleland', 'surveilland', 'snarl',
  'gainland', 'scryland', 'bounceland', 'triland', 'bikeland',
];
const NAMED = {
  utility: ['Command Tower', 'Exotic Orchard', 'Path of Ancestry', 'City of Brass', 'Mana Confluence', 'Reflecting Pool', 'Forbidden Orchard'],
  colorless: ["Reliquary Tower", "Rogue's Passage", 'Myriad Landscape', 'War Room', 'Ancient Tomb', 'Field of the Dead', "Urza's Saga"],
};
export const LAND_CYCLES = new Set([...COLORED_CYCLES, 'fetchland', ...Object.keys(NAMED)]);

const FETCH = /Search your library for an? (Plains|Island|Swamp|Mountain|Forest) or (Plains|Island|Swamp|Mountain|Forest) card/;
const BASIC_TYPE = { Plains: 'W', Island: 'U', Swamp: 'B', Mountain: 'R', Forest: 'G' };
/** Fetchland that finds at least one of `colors` (Polluted Delta: Island or Swamp → U or B). */
export function fetchFits(oracle, colors) {
  const m = String(oracle || '').match(FETCH);
  return Boolean(m) && [m[1], m[2]].some((t) => colors.includes(BASIC_TYPE[t]));
}

const named = (names) => names.map((n) => `!"${n}"`).join(' or ');

/**
 * Starting point for a pack: every land of the chosen cycles that fits `colors`
 * (identity within the colors, 2 colors or more; fetchlands finding at least one of the colors),
 * legal in `format`, most played first. → [{ name, quantity }]
 */
export async function suggestPack({ colors, cycles, format }) {
  const ids = [...WUBRG].filter((c) => colors.includes(c));
  const chosen = cycles.filter((c) => LAND_CYCLES.has(c));
  const multi = ids.length >= 2;
  const parts = [];
  const colored = chosen.filter((c) => COLORED_CYCLES.includes(c));
  if (multi && colored.length) parts.push(`(${colored.map((c) => `is:${c}`).join(' or ')}) id<=${ids.join('')} id>1`);
  if (multi && chosen.includes('fetchland')) parts.push('is:fetchland');
  if (multi && chosen.includes('utility')) parts.push(named(NAMED.utility));
  if (chosen.includes('colorless')) parts.push(named(NAMED.colorless));
  if (!parts.length) return [];
  let q = `t:land (${parts.map((x) => `(${x})`).join(' or ')})`;
  if (format !== 'casual') q += ` legal:${format}`;
  const data = await cached(`scry:landpack:${q}`, 86400, () => scryfall.searchCards(q, 1, { order: 'edhrec' }));
  return (data?.data || [])
    .filter((c) => !FETCH.test(c.oracle_text || '') || fetchFits(c.oracle_text, ids))
    .map((c) => ({ name: c.name, quantity: 1 }));
}
