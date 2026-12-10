import test from 'node:test';
import assert from 'node:assert/strict';

import {
  basicLandOps, deckStats, savedDeckText, groupByType, formatLabel, groupByFormat, missingText, mulliganBottom, shuffledLibrary,
} from './logic.js';

const card = (name, o = {}) => ({ name, zone: 'main', qty: 1, cmc: 2, colors: ['R'], type_line: 'Instant', ...o });

test('deckStats : courbe hors terrains et peut-être, couleurs, types', () => {
  const s = deckStats([
    card('Krenko', { zone: 'commander', cmc: 4, type_line: 'Legendary Creature — Goblin' }),
    card('Bolt', { qty: 4, cmc: 1 }),
    card('Emrakul', { cmc: 15, colors: [], type_line: 'Creature — Eldrazi' }),
    card('Mountain', { qty: 30, cmc: 0, colors: [], type_line: 'Basic Land — Mountain' }),
    card('Maybe', { zone: 'maybe', cmc: 3 }),
    card('Side', { zone: 'side', cmc: 3 }),
  ]);
  assert.deepEqual(s.curve, [0, 4, 0, 0, 1, 0, 0, 1]);
  assert.deepEqual(s.colors, { W: 0, U: 0, B: 0, R: 5, G: 0, C: 1 });
  assert.deepEqual(s.types, [['Créatures', 2], ['Terrains', 30], ['Éphémères', 4]]);
});

test('deckStats : coût moyen, terrains face au repère, symboles face aux sources, Game Changers', () => {
  const land = (name, identity, o = {}) => card(name, { cmc: 0, colors: [], mana_cost: '', color_identity: identity, type_line: 'Land', ...o });
  const deck = [
    card('Krenko', { zone: 'commander', cmc: 4, mana_cost: '{2}{R}{R}', type_line: 'Legendary Creature — Goblin' }),
    card('Bolt', { qty: 2, cmc: 1, mana_cost: '{R}' }),
    card('Fire // Ice', { cmc: 4, mana_cost: '{1}{R} // {1}{U}', colors: ['R', 'U'] }),
    card('Boros Charm', { cmc: 2, mana_cost: '{R/W}{R/W}', colors: ['R', 'W'], game_changer: true }),
    card('Sol Ring', { cmc: 1, mana_cost: '{1}', colors: [], type_line: 'Artifact', game_changer: true }),
    land('Mountain', ['R'], { qty: 6, type_line: 'Basic Land — Mountain' }),
    land('Steam Vents', ['U', 'R']),
    land('Command Tower', [], { any_color: true }),
    land('Reliquary Tower', []),                                    // incolore : source d'aucune couleur
    card('Side', { zone: 'side', mana_cost: '{G}', game_changer: true }),
  ];
  const s = deckStats(deck, 'commander');
  assert.equal(s.avgCmc, 13 / 6); // (4 + 2×1 + 4 + 2 + 1) / 6 sorts
  assert.deepEqual([s.lands, s.landTarget], [9, 36]);
  // R : 2 + 2 + 1 + 2 = 7 symboles ; U : 1 ; W : 2 (hybride). Sources : R 6 + 1 + tour, U 1 + tour, W tour seule.
  assert.deepEqual(s.mana, [
    { color: 'W', symbols: 2, symbolPct: 20, sources: 1, sourcePct: 9 },
    { color: 'U', symbols: 1, symbolPct: 10, sources: 2, sourcePct: 18 },
    { color: 'R', symbols: 7, symbolPct: 70, sources: 8, sourcePct: 73 },
  ]);
  assert.deepEqual(s.gameChangers, ['Boros Charm', 'Sol Ring']);

  const other = deckStats(deck, 'modern');
  assert.deepEqual([other.landTarget, other.gameChangers], [24, null]);
  const empty = deckStats([], 'commander');
  assert.deepEqual([empty.avgCmc, empty.lands, empty.mana, empty.gameChangers], [null, 0, [], []]);
});

test('mulliganBottom : une carte de moins par mulligan, le premier gratuit à plusieurs', () => {
  assert.deepEqual([0, 1, 2, 3].map((n) => mulliganBottom(n, 'modern')), [0, 1, 2, 3]);
  assert.deepEqual([0, 1, 2, 3].map((n) => mulliganBottom(n, 'commander')), [0, 0, 1, 2]);
  assert.deepEqual([mulliganBottom(1, 'brawl'), mulliganBottom(1, 'duel'), mulliganBottom(1, 'casual')], [0, 1, 1]);
});

test('savedDeckText : sections dans l\'ordre, zones vides omises', () => {
  const text = savedDeckText([card('Sol Ring'), card('Krenko', { zone: 'commander' }), card('Pyro', { zone: 'side', qty: 2 })]);
  assert.equal(text, 'Commander\n1 Krenko\n\nDeck\n1 Sol Ring\n\nSideboard\n2 Pyro');
});

test('savedDeckText : édition, numéro et finition', () => {
  const text = savedDeckText([
    card('Lightning Bolt', { set_code: 'pf19', collector_number: '1', finish: 'foil' }),
    card('Sol Ring', { set_code: 'cmr', collector_number: '472', finish: 'nonfoil' }),
  ]);
  assert.equal(text, 'Deck\n1 Lightning Bolt (PF19) 1 *F*\n1 Sol Ring (CMR) 472');
});

test('missingText : une ligne par nom manquant, terrains de base et cartes possédées écartés', () => {
  assert.equal(missingText([
    card('Sol Ring', { missing: 1 }),
    card('Lightning Bolt', { missing: 3 }), card('Lightning Bolt', { missing: 3, set_code: 'm11' }), // deux impressions, même manque par nom
    card('Mountain', { missing: 5, basic: true }),
    card('Owned', { missing: 0 }),
  ]), '3 Lightning Bolt\n1 Sol Ring');
  assert.equal(missingText([]), '');
});

test('groupByType et formatLabel', () => {
  assert.deepEqual(groupByType([card('B'), card('A')]).map(([g, l]) => [g, l.map((c) => c.name)]), [['Éphémères', ['A', 'B']]]);
  assert.equal(formatLabel('paupercommander'), 'Pauper Commander');
  assert.equal(formatLabel('inconnu'), 'inconnu');
});

test('groupByFormat : formats par libellé alphabétique, ordre reçu conservé', () => {
  const decks = [
    { id: 1, format: 'modern' }, { id: 2, format: 'commander' }, { id: 3, format: 'modern' },
    { id: 4, format: 'paupercommander' }, { id: 5, format: 'casual' },
  ];
  assert.deepEqual(groupByFormat(decks).map(([f, l]) => [f, l.map((d) => d.id)]), [
    ['commander', [2]], ['casual', [5]], ['modern', [1, 3]], ['paupercommander', [4]],
  ]);
  assert.deepEqual(groupByFormat([]), []);
});

test('basicLandOps : ajout sur la ligne existante, retrait depuis la dernière ligne', () => {
  const lines = [{ id: 1, qty: 3, scryfall_id: 'a' }, { id: 2, qty: 2, scryfall_id: 'b' }];
  assert.deepEqual(basicLandOps([], 'Mountain', 8), [['', { method: 'POST', body: { name: 'Mountain', quantity: 8, zone: 'main' } }]]);
  assert.deepEqual(basicLandOps(lines, 'Mountain', 2), [['', { method: 'POST', body: { scryfall_id: 'a', quantity: 2, zone: 'main' } }]]);
  assert.deepEqual(basicLandOps(lines, 'Mountain', -1), [['/2', { method: 'PATCH', body: { quantity: 1 } }]]);
  assert.deepEqual(basicLandOps(lines, 'Mountain', -4), [['/2', { method: 'DELETE' }], ['/1', { method: 'PATCH', body: { quantity: 1 } }]]);
  assert.deepEqual(basicLandOps(lines, 'Mountain', -9), [['/2', { method: 'DELETE' }], ['/1', { method: 'DELETE' }]]);
  assert.deepEqual(basicLandOps(lines, 'Mountain', 0), []);
});

test('shuffledLibrary : un élément par exemplaire du principal, mélange de Fisher-Yates', () => {
  const deck = [
    card('Krenko', { zone: 'commander' }), card('A'), card('B', { qty: 2 }),
    card('Side', { zone: 'side' }), card('Maybe', { zone: 'maybe' }),
  ];
  const names = (random) => shuffledLibrary(deck, random).map((c) => c.name);
  assert.deepEqual(names(() => 0.999), ['A', 'B', 'B']); // chaque carte échangée avec elle-même
  assert.deepEqual(names(() => 0), ['B', 'B', 'A']);      // toujours échangée avec la première
  assert.deepEqual(names().sort(), ['A', 'B', 'B']);      // aléa réel : mêmes exemplaires
  assert.deepEqual(shuffledLibrary([]), []);
});
