import { query } from '../config/db.js';
import { cached } from './cache.js';
import * as scryfall from './scryfall.js';
import { BASIC_LANDS, frontKey } from './deckCheck.js';
import { COMMANDER_FORMATS, WUBRG, isLand, resolveIds } from './decks.js';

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

// Non-basic lands suggested per identity size (0 to 5 colors), Commander formats; halved elsewhere.
const NONBASICS = [0, 0, 8, 12, 15, 15];

/**
 * Starting point for a pack: most played non-basic lands (EDHREC order) whose identity has
 * at least 2 of `colors` and no other; Command Tower in Commander formats. tier 'eco': 1 EUR max.
 * → [{ name, quantity }]
 */
export async function suggestPack({ colors, tier, format }) {
  const ids = [...WUBRG].filter((c) => colors.includes(c));
  if (ids.length < 2) return [];
  const commanderFmt = COMMANDER_FORMATS.has(format);
  let q = `id<=${ids.join('')} id>1`;
  if (commanderFmt) q = `(${q}) or !"Command Tower"`;
  q = `t:land -t:basic (${q})`;
  if (format !== 'casual') q += ` legal:${format}`;
  if (tier === 'eco') q += ' eur<=1';
  const data = await cached(`scry:landpack:${q}`, 86400, () => scryfall.searchCards(q, 1, { order: 'edhrec' }));
  const max = commanderFmt ? NONBASICS[ids.length] : Math.floor(NONBASICS[ids.length] / 2);
  return (data?.data || []).slice(0, max).map((c) => ({ name: c.name, quantity: 1 }));
}
