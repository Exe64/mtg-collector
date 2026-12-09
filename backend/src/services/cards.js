import { query } from '../config/db.js';
import * as scryfall from './scryfall.js';
import { logger } from '../config/logger.js';

const num = (v) => (v === undefined || v === null || v === '' ? null : Number(v));

// Colonnes upsertées (ordre = ordre des paramètres). updated_at est ajouté à part.
const CARD_COLUMNS = [
  'scryfall_id', 'oracle_id', 'name', 'set_code', 'set_name', 'collector_number',
  'image_uri', 'image_uri_small', 'card_faces', 'colors', 'color_identity',
  'type_line', 'oracle_text', 'mana_cost', 'cmc', 'rarity', 'finishes',
  'prices_eur', 'prices_eur_foil', 'prices_eur_etched',
  'prices_usd', 'prices_usd_foil', 'prices_raw',
  'legal_commander', 'edhrec_rank', 'game_changer', 'keywords', 'legalities',
];
const JSONB_COLS = new Set(['card_faces', 'prices_raw', 'legalities']);

/** Normalise une carte Scryfall (brute) vers le schéma `cards`. */
export function mapScryfallCard(c) {
  const face0 = c.card_faces?.[0] || {};
  const img = c.image_uris || face0.image_uris || {};
  const prices = c.prices || {};
  return {
    scryfall_id: c.id,
    oracle_id: c.oracle_id || face0.oracle_id || null,
    name: c.name,
    set_code: c.set,
    set_name: c.set_name,
    collector_number: c.collector_number,
    image_uri: img.normal || img.large || null,
    image_uri_small: img.small || null,
    card_faces: c.card_faces ? JSON.stringify(c.card_faces) : null,
    colors: c.colors || face0.colors || null,
    color_identity: c.color_identity || null,
    type_line: c.type_line || c.card_faces?.map((f) => f.type_line).join(' // ') || null,
    oracle_text: c.oracle_text ?? face0.oracle_text ?? null,
    mana_cost: c.mana_cost ?? face0.mana_cost ?? null,
    cmc: c.cmc ?? null,
    rarity: c.rarity || null,
    finishes: c.finishes || null,
    prices_eur: num(prices.eur),
    prices_eur_foil: num(prices.eur_foil),
    prices_eur_etched: num(prices.eur_etched),
    prices_usd: num(prices.usd),
    prices_usd_foil: num(prices.usd_foil),
    prices_raw: JSON.stringify(prices),
    legal_commander: c.legalities?.commander === 'legal',
    edhrec_rank: c.edhrec_rank ?? null,
    game_changer: c.game_changer === true,
    keywords: c.keywords?.length ? c.keywords : null,
    legalities: c.legalities ? JSON.stringify(c.legalities) : null,
  };
}

const UPDATE_SET = CARD_COLUMNS
  .filter((c) => c !== 'scryfall_id')
  .map((c) => `${c} = EXCLUDED.${c}`)
  .concat('updated_at = NOW()')
  .join(', ');

/** Upsert d'une carte (lazy upsert) — crée un stub `sets` pour satisfaire la FK. */
export async function upsertCard(card) {
  if (card.set_code) {
    await query(
      'INSERT INTO sets (code, name) VALUES ($1, $2) ON CONFLICT (code) DO NOTHING',
      [card.set_code, card.set_name || card.set_code],
    );
  }
  const placeholders = CARD_COLUMNS.map(
    (c, i) => `$${i + 1}${JSONB_COLS.has(c) ? '::jsonb' : ''}`,
  );
  const params = CARD_COLUMNS.map((c) => card[c] ?? null);
  const { rows } = await query(
    `INSERT INTO cards (${CARD_COLUMNS.join(', ')}, updated_at)
     VALUES (${placeholders.join(', ')}, NOW())
     ON CONFLICT (scryfall_id) DO UPDATE SET ${UPDATE_SET}
     RETURNING *`,
    params,
  );
  return rows[0];
}

/** Upsert en lot (bulk-data) — un seul INSERT multi-lignes. Suppose les sets déjà présents. */
export async function upsertCardsBatch(cards) {
  if (!cards.length) return 0;
  const params = [];
  const rowsSql = cards.map((card) => {
    const ph = CARD_COLUMNS.map((c) => {
      params.push(card[c] ?? null);
      return `$${params.length}${JSONB_COLS.has(c) ? '::jsonb' : ''}`;
    });
    return `(${ph.join(', ')}, NOW())`;
  });
  await query(
    `INSERT INTO cards (${CARD_COLUMNS.join(', ')}, updated_at)
     VALUES ${rowsSql.join(', ')}
     ON CONFLICT (scryfall_id) DO UPDATE SET ${UPDATE_SET}`,
    params,
  );
  return cards.length;
}

// Upsert d'un lot tolérant aux pannes : si le lot atomique échoue (≥ 1 carte
// fautive — overflow numérique, donnée aberrante…), on rejoue carte par carte
// pour n'ignorer QUE la/les fautive(s). Le sync ne s'arrête plus sur une carte.
// Retourne le nombre de cartes réellement upsertées.
export async function upsertResilient(batch) {
  try {
    await upsertCardsBatch(batch);
    return batch.length;
  } catch {
    let ok = 0;
    for (const card of batch) {
      try {
        // eslint-disable-next-line no-await-in-loop
        await upsertCardsBatch([card]);
        ok += 1;
      } catch (e) {
        logger.warn({ scryfall_id: card.scryfall_id, name: card.name, err: e.message }, 'upsert en lot : carte ignorée');
      }
    }
    return ok;
  }
}

/**
 * Lazy upsert : renvoie la carte locale, en la récupérant depuis Scryfall si absente.
 * Primitive utilisée à l'ajout en collection (Sprint 3).
 */
export async function ensureCard(scryfallId) {
  const { rows } = await query('SELECT * FROM cards WHERE scryfall_id = $1', [scryfallId]);
  if (rows[0]) return rows[0];
  const raw = await scryfall.getCard(scryfallId);
  if (!raw) return null;
  return upsertCard(mapScryfallCard(raw));
}

// --- Mappers vers la forme client (unifiée pour Scryfall brut ET ligne DB) ---

export function toClientCard(raw) {
  const img = raw.image_uris || raw.card_faces?.[0]?.image_uris || {};
  const p = raw.prices || {};
  return {
    scryfall_id: raw.id,
    name: raw.name,
    lang: raw.lang,
    colors: raw.colors || raw.card_faces?.[0]?.colors || [],
    set: raw.set,
    set_name: raw.set_name,
    collector_number: raw.collector_number,
    rarity: raw.rarity,
    image: img.normal || img.large || null,
    image_small: img.small || null,
    color_identity: raw.color_identity || raw.card_faces?.[0]?.color_identity || [],
    finishes: raw.finishes || [],
    prices: {
      eur: num(p.eur), eur_foil: num(p.eur_foil), eur_etched: num(p.eur_etched),
      usd: num(p.usd), usd_foil: num(p.usd_foil),
    },
  };
}

/**
 * Scryfall trie par ordre alphabétique : « mountain » noie Mountain derrière Goblin Mountaineer.
 * Nom exact d'abord, puis noms commençant par le terme, puis le reste (tri stable).
 * @param {object[]} rawCards cartes Scryfall brutes
 * @param {string} query requête Scryfall ; ses filtres (id<=r, t:land, -t:basic…) sont ignorés
 */
export function nameMatchFirst(rawCards, query) {
  const term = String(query).split(/\s+/).filter((w) => !/^-|[:<>=]/.test(w)).join(' ')
    .replace(/["!]/g, '').toLowerCase();
  if (!term) return rawCards;
  const rank = (c) => {
    const names = [c.name, c.printed_name].filter(Boolean).map((n) => n.split(' // ')[0].toLowerCase());
    if (names.includes(term)) return 0;
    return names.some((n) => n.startsWith(term)) ? 1 : 2;
  };
  return [...rawCards].sort((a, b) => rank(a) - rank(b));
}

export function dbCardToClient(row) {
  return {
    scryfall_id: row.scryfall_id,
    name: row.name,
    name_fr: row.name_fr || null,
    set: row.set_code,
    set_name: row.set_name,
    collector_number: row.collector_number,
    rarity: row.rarity,
    image: row.image_uri,
    image_small: row.image_uri_small,
    type_line: row.type_line,
    cmc: row.cmc,
    oracle_text: row.oracle_text,
    mana_cost: row.mana_cost,
    card_faces: row.card_faces,
    colors: row.colors,
    color_identity: row.color_identity || [],
    finishes: row.finishes || [],
    prices: {
      eur: row.prices_eur, eur_foil: row.prices_eur_foil, eur_etched: row.prices_eur_etched,
      usd: row.prices_usd, usd_foil: row.prices_usd_foil,
    },
  };
}
