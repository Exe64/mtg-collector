import { DECK_GROUPS, deckGroup } from '../commanders/logic.js';

// Formats (clés des légalités Scryfall, même liste que le backend).
export const FORMATS = [
  ['commander', 'Commander'], ['standard', 'Standard'], ['pioneer', 'Pioneer'], ['modern', 'Modern'],
  ['legacy', 'Legacy'], ['vintage', 'Vintage'], ['pauper', 'Pauper'], ['paupercommander', 'Pauper Commander'],
  ['oathbreaker', 'Oathbreaker'], ['brawl', 'Brawl'], ['standardbrawl', 'Standard Brawl'],
  ['historic', 'Historic'], ['timeless', 'Timeless'], ['premodern', 'Premodern'], ['predh', 'PreDH'],
  ['oldschool', 'Old School'], ['penny', 'Penny Dreadful'], ['duel', 'Duel Commander'], ['casual', 'Libre (aucun contrôle)'],
];
// Formats à 100 cartes menés par un commandant (même liste que le backend).
export const COMMANDER_FORMATS = new Set(['commander', 'duel', 'predh', 'paupercommander']);
export const formatLabel = (f) => FORMATS.find(([v]) => v === f)?.[1] || f;

/** Decks groupés par format (libellés alphabétiques), ordre reçu conservé → [[format, decks]]. */
export function groupByFormat(decks) {
  const map = new Map();
  for (const d of decks) {
    if (!map.has(d.format)) map.set(d.format, []);
    map.get(d.format).push(d);
  }
  return [...map].sort(([a], [b]) => formatLabel(a).localeCompare(formatLabel(b), 'fr'));
}

// Zones d'un deck, dans l'ordre d'affichage ; `header` = en-tête de la liste texte.
export const ZONES = [
  ['commander', 'Commandant', 'Commander'], ['main', 'Principal', 'Deck'],
  ['side', 'Réserve', 'Sideboard'], ['maybe', 'Peut-être', 'Maybeboard'],
];
const COUNTED = new Set(['commander', 'main']);
const GROUP_ORDER = [...DECK_GROUPS.map(([, label]) => label), 'Autres'];

/** Cartes groupées par type (ordre Moxfield), triées par nom → [[libellé, cartes]]. */
export function groupByType(cards) {
  const map = new Map();
  for (const c of cards) {
    const g = deckGroup(c.type_line);
    if (!map.has(g)) map.set(g, []);
    map.get(g).push(c);
  }
  return GROUP_ORDER.filter((g) => map.has(g))
    .map((g) => [g, map.get(g).sort((a, b) => a.name.localeCompare(b.name))]);
}

export const isLand = (c) => /\bLand\b/.test(String(c.type_line || '').split(' // ')[0]);
const WUBRG = [...'WUBRG'];

/**
 * Statistiques des zones comptées : courbe de mana (hors terrains, 7 = 7+), coût moyen,
 * cartes par couleur (incolores à part), exemplaires par type, terrains face au repère du
 * format (36 en Commander, 24 sinon : celui du pack de lands), et par couleur les symboles
 * des coûts face aux terrains qui la produisent.
 * Un terrain produit les couleurs de son identité ; `any_color` (Command Tower, Evolving
 * Wilds…) vaut pour chaque couleur demandée. Un symbole hybride compte pour ses deux couleurs.
 * `gameChangers` : noms concernés, en Commander seulement (null ailleurs).
 */
export function deckStats(cards, format) {
  const counted = cards.filter((c) => COUNTED.has(c.zone));
  const curve = Array(8).fill(0);
  const colors = { W: 0, U: 0, B: 0, R: 0, G: 0, C: 0 };
  const symbols = { W: 0, U: 0, B: 0, R: 0, G: 0 };
  const sources = { W: 0, U: 0, B: 0, R: 0, G: 0 };
  let [spells, cmc, lands, anyColor] = [0, 0, 0, 0];
  for (const c of counted) {
    if (isLand(c)) {
      lands += c.qty;
      if (c.any_color) anyColor += c.qty;
      else for (const k of c.color_identity || []) if (k in sources) sources[k] += c.qty;
      continue;
    }
    spells += c.qty;
    cmc += (c.cmc || 0) * c.qty;
    curve[Math.min(7, Math.floor(c.cmc || 0))] += c.qty;
    const cs = c.colors?.length ? c.colors : ['C'];
    for (const k of cs) if (k in colors) colors[k] += c.qty;
    for (const sym of String(c.mana_cost || '').match(/\{[^}]+\}/g) || []) {
      for (const k of WUBRG) if (sym.includes(k)) symbols[k] += c.qty;
    }
  }
  for (const k of WUBRG) if (symbols[k]) sources[k] += anyColor;
  const share = (map, k) => {
    const total = WUBRG.reduce((s, x) => s + map[x], 0);
    return total ? Math.round((100 * map[k]) / total) : 0;
  };
  const mana = WUBRG.filter((k) => symbols[k] || sources[k]).map((k) => ({
    color: k, symbols: symbols[k], symbolPct: share(symbols, k), sources: sources[k], sourcePct: share(sources, k),
  }));
  const types = groupByType(counted).map(([label, list]) => [label, list.reduce((s, c) => s + c.qty, 0)]);
  return {
    curve,
    colors,
    types,
    avgCmc: spells ? cmc / spells : null,
    lands,
    landTarget: COMMANDER_FORMATS.has(format) ? 36 : 24,
    mana,
    gameChangers: format === 'commander'
      ? [...new Set(counted.filter((c) => c.game_changer).map((c) => c.name))].sort((a, b) => a.localeCompare(b))
      : null,
  };
}

/**
 * Bibliothèque mélangée, pour tirer une main : un élément par exemplaire de la zone Principal
 * (commandants, réserve et « peut-être » n'en font pas partie).
 * @param {() => number} random source d'aléa dans [0, 1[, remplaçable dans les tests
 */
export function shuffledLibrary(cards, random = Math.random) {
  const library = cards.filter((c) => c.zone === 'main').flatMap((c) => Array(c.qty).fill(c));
  for (let i = library.length - 1; i > 0; i -= 1) { // Fisher-Yates
    const j = Math.floor(random() * (i + 1));
    [library[i], library[j]] = [library[j], library[i]];
  }
  return library;
}

// Premier mulligan gratuit : parties à plusieurs et Brawl (règle 103.5c) ; Duel Commander se joue à deux.
const FREE_MULLIGAN = new Set(['commander', 'predh', 'paupercommander', 'oathbreaker', 'brawl', 'standardbrawl']);

/** Mulligan de Londres : cartes à remettre sous la bibliothèque après `mulligans` mulligans (main de 7 repiochée). */
export const mulliganBottom = (mulligans, format) => Math.max(0, mulligans - (FREE_MULLIGAN.has(format) ? 1 : 0));

const FINISH_TAGS = { foil: '*F*', etched: '*E*' };

/** Liste texte par sections (Moxfield / MTGO), relisible par l'import (édition, numéro et finition compris). */
export function savedDeckText(cards) {
  return ZONES.map(([zone, , header]) => {
    const lines = cards.filter((c) => c.zone === zone).sort((a, b) => a.name.localeCompare(b.name))
      .map((c) => [
        `${c.qty} ${c.name}`,
        c.set_code && c.collector_number && `(${c.set_code.toUpperCase()}) ${c.collector_number}`,
        FINISH_TAGS[c.finish],
      ].filter(Boolean).join(' '));
    return lines.length ? [header, ...lines].join('\n') : null;
  }).filter(Boolean).join('\n\n');
}

/** Cartes manquantes en liste texte (« 2 Lightning Bolt »), une ligne par nom, hors terrains de base. */
export function missingText(cards) {
  const wanted = new Map(cards.filter((c) => c.missing > 0 && !c.basic).map((c) => [c.name, c.missing]));
  return [...wanted].sort(([a], [b]) => a.localeCompare(b)).map(([name, q]) => `${q} ${name}`).join('\n');
}

/**
 * Requêtes faisant varier un terrain de base de `delta` exemplaires.
 * @param {object[]} lines lignes du deck portant ce nom dans la zone Principal
 * @returns {[string, object][]} [suffixe de /decks/:id/cards, options de requête]
 */
export function basicLandOps(lines, name, delta) {
  // Ajout sur la ligne existante (même impression) ; sinon par nom : impression possédée ou la moins chère.
  if (delta > 0) return [['', { method: 'POST', body: { ...(lines[0] ? { scryfall_id: lines[0].scryfall_id } : { name }), quantity: delta, zone: 'main' } }]];
  const ops = [];
  let left = -delta;
  for (const l of [...lines].reverse()) {
    const take = Math.min(l.qty, left);
    left -= take;
    if (take) ops.push([`/${l.id}`, take === l.qty ? { method: 'DELETE' } : { method: 'PATCH', body: { quantity: l.qty - take } }]);
  }
  return ops;
}
