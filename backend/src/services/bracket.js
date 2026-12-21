import { logger } from '../config/logger.js';
import { BASIC_LANDS, frontKey } from './deckCheck.js';
import { deckLines } from './decks.js';
import { deckBracketFlags } from './edhrec.js';

/**
 * Commander Brackets de Wizards (bêta), annonce du 14 décembre 2026.
 * Wizards décrit des attentes, pas des règles : le bracket rendu est une estimation.
 * À mettre à jour à chaque annonce (limites, liste du fast mana, dates).
 */
export const RULES = { date: '2026-12-14', nextReview: '2027-03-08' };

// `turns` : tours de mise en place avant de perdre, selon Wizards (aucun chiffre pour le 5).
export const BRACKETS = [
  { number: 1, name: 'Exhibition', turns: 9 },
  { number: 2, name: 'Battlecruiser', turns: 8 },
  { number: 3, name: 'Clash', turns: 7 },
  { number: 4, name: 'High-Power', turns: 5 },
  { number: 5, name: 'Unlimited', turns: null },
];

// Maximum par bracket (1 à 5) ; null = sans limite. Tours supplémentaires : « pas plus d'une carte »,
// le repère que Wizards donne pour « pas d'intention d'enchaîner les tours ».
export const LIMITS = {
  gameChangers: [0, 0, 3, 6, null],
  fastMana: [0, 0, 0, 3, null],
  twoCardCombos: [0, 0, 0, null, null],
  extraTurns: [1, 1, 1, null, null],
  massLandDenial: [0, 0, 0, 0, null],
};
export const CRITERIA = Object.keys(LIMITS);

// Game Changers de la catégorie « Permanent Fast Mana ». Sol Ring n'en fait pas partie.
export const FAST_MANA = new Set([
  'Ancient Tomb', 'Chrome Mox', "Gaea's Cradle", 'Gemstone Caverns', 'Grim Monolith', "Lion's Eye Diamond",
  'Mana Vault', "Mishra's Workshop", 'Mox Amber', 'Mox Diamond', 'Mox Opal', "Serra's Sanctum",
].map(frontKey));

/**
 * Bracket estimé à partir des compteurs du deck ({ critère: nombre | null }).
 * Un compteur `null` (source injoignable) ne fait rien dépasser : le bracket est alors un minimum.
 * Le bracket 1 a les mêmes limites que le 2 et se choisit sur l'intention : l'estimation part du 2.
 * `reasons` : critères qui dépassent la limite du bracket juste en dessous.
 */
export function bracketOf(counts) {
  const over = (c, i) => counts[c] !== null && LIMITS[c][i] !== null && counts[c] > LIMITS[c][i];
  const brackets = BRACKETS.map((b, i) => ({
    ...b,
    limits: Object.fromEntries(CRITERIA.map((c) => [c, LIMITS[c][i]])),
    fits: !CRITERIA.some((c) => over(c, i)),
  }));
  const bracket = Math.max(2, brackets.find((b) => b.fits).number);
  const below = bracket - 2;
  return {
    bracket,
    brackets,
    reasons: bracket > 2
      ? CRITERIA.filter((c) => over(c, below)).map((c) => ({
        criterion: c, count: counts[c], limit: LIMITS[c][below], bracket: bracket - 1,
      }))
      : [],
  };
}

/**
 * Bracket d'un deck Commander : Game Changers d'après la base, fast mana d'après la liste ci-dessus,
 * le reste d'après Commander Spellbook. Spellbook injoignable → `partial`, compteurs à null.
 */
export async function deckBracket(deck) {
  const lines = (await deckLines([deck.id]))
    .filter((l) => (l.zone === 'commander' || l.zone === 'main') && !BASIC_LANDS.has(frontKey(l.name)));
  const distinct = (pick) => [...new Set(lines.filter(pick).map((l) => l.name))].sort();
  const fastMana = distinct((l) => FAST_MANA.has(frontKey(l.name)));
  const gameChangers = distinct((l) => l.game_changer || FAST_MANA.has(frontKey(l.name)));

  // Liste triée et fusionnée par nom : l'empreinte du cache ne dépend ni des impressions ni de l'ordre.
  const list = (zone) => {
    const qty = new Map();
    for (const l of lines.filter((x) => x.zone === zone)) qty.set(l.name, (qty.get(l.name) || 0) + l.qty);
    return [...qty].sort(([a], [b]) => a.localeCompare(b)).map(([card, quantity]) => ({ card, quantity }));
  };
  let flags = null;
  if (lines.length) {
    try {
      flags = await deckBracketFlags(deck.id, { commanders: list('commander'), main: list('main') });
    } catch (e) {
      logger.warn({ err: e.message, deck: deck.id }, 'bracket : Commander Spellbook indisponible');
    }
  } else {
    flags = { extraTurns: [], massLandDenial: [], twoCardCombos: [], arguableCombos: [] };
  }

  // Tours supplémentaires : cartes, puis boucles (« A + B (en boucle) »). Une boucle prend plusieurs tours
  // par définition : elle dépasse à elle seule la limite d'une carte des brackets 1 à 3.
  const loops = (flags?.extraTurnLoops ?? []).map((l) => `${l.join(' + ')} (en boucle)`);
  const cards = {
    gameChangers,
    fastMana,
    twoCardCombos: flags?.twoCardCombos ?? null,
    extraTurns: flags ? [...flags.extraTurns, ...loops] : null,
    massLandDenial: flags?.massLandDenial ?? null,
  };
  const counts = Object.fromEntries(CRITERIA.map((c) => [c, cards[c] && cards[c].length]));
  if (loops.length) counts.extraTurns = Math.max(counts.extraTurns, 2);
  return {
    ...bracketOf(counts),
    partial: !flags,
    rules: RULES,
    counts,
    cards,
    arguableCombos: flags?.arguableCombos ?? [],
  };
}
