import test from 'node:test';
import assert from 'node:assert/strict';

import { redis } from '../src/config/redis.js';
import { fetchFits } from '../src/services/landPacks.js';
import { parseDeckText, frontKey } from '../src/services/deckCheck.js';
import { legalityIssues, buildLandPack, diffVersion } from '../src/services/decks.js';

test.after(() => redis.disconnect());

test('parseDeckText : sections Commander, Sideboard, Maybeboard, Tokens', () => {
  const list = parseDeckText([
    'Commander', '1 Atraxa, Praetors\' Voice (2X2) 190',
    '', 'Deck', '1 Sol Ring', '2x Fire // Ice *F*',
    'SIDEBOARD:', '1 Pyroblast',
    '// Maybeboard', '1 Rhystic Study',
    'Tokens', '1 Treasure',
  ].join('\n'));
  assert.deepEqual(list, [
    { name: 'Atraxa, Praetors\' Voice', quantity: 1, zone: 'commander', set: '2x2', number: '190' },
    { name: 'Sol Ring', quantity: 1, zone: 'main' },
    { name: 'Fire // Ice', quantity: 2, zone: 'main', finish: 'foil' },
    { name: 'Pyroblast', quantity: 1, zone: 'side' },
    { name: 'Rhystic Study', quantity: 1, zone: 'maybe' },
  ]);
  // Sans en-tête : tout en principal ; commentaires ignorés
  assert.deepEqual(parseDeckText('// mon deck\n4 Lightning Bolt'), [{ name: 'Lightning Bolt', quantity: 4, zone: 'main' }]);
});

test('parseDeckText : édition, numéro et finition conservés', () => {
  assert.deepEqual(parseDeckText([
    '1 Phyrexian Metamorph (PLST) NPH-42', '1 Enduring Vitality (PDSK) 176p',
    '1 Etali, Primal Conqueror / Etali, Primal Sickness (MOM) 298',
    '1 Lightning Bolt (PF19) 1 *F*', '1 Sol Ring (CMR) 472 *E*', '1 Island (DSK)',
  ].join('\n')), [
    { name: 'Phyrexian Metamorph', quantity: 1, zone: 'main', set: 'plst', number: 'NPH-42' },
    { name: 'Enduring Vitality', quantity: 1, zone: 'main', set: 'pdsk', number: '176p' },
    { name: 'Etali, Primal Conqueror / Etali, Primal Sickness', quantity: 1, zone: 'main', set: 'mom', number: '298' },
    { name: 'Lightning Bolt', quantity: 1, zone: 'main', set: 'pf19', number: '1', finish: 'foil' },
    { name: 'Sol Ring', quantity: 1, zone: 'main', set: 'cmr', number: '472', finish: 'etched' },
    { name: 'Island', quantity: 1, zone: 'main' },
  ]);
});

test('frontKey : faces séparées par « // » ou « / »', () => {
  assert.equal(frontKey('Etali, Primal Conqueror / Etali, Primal Sickness'), 'etali, primal conqueror');
  assert.equal(frontKey('Fire // Ice'), 'fire');
  assert.equal(frontKey('Fire//Ice'), 'fire');
  assert.equal(frontKey(' Sol Ring '), 'sol ring');
});

const line = (name, o = {}) => ({
  name, zone: 'main', qty: 1, color_identity: [], type_line: 'Instant', oracle_text: '',
  legalities: { commander: 'legal', modern: 'legal', vintage: 'legal' }, ...o,
});

test('legalityIssues : Commander (taille, singleton, identité, commandant)', () => {
  const cmd = line('Krenko, Mob Boss', { zone: 'commander', color_identity: ['R'], type_line: 'Legendary Creature — Goblin' });
  const filler = Array.from({ length: 95 }, (_, i) => line(`Card ${i}`));
  const deck = [
    cmd, ...filler,
    line('Mountain', { qty: 2, type_line: 'Basic Land — Mountain' }),
    line('Relentless Rats', { qty: 2, oracle_text: 'A deck can have any number of cards named Relentless Rats.' }),
  ];
  assert.deepEqual(legalityIssues('commander', deck), []);

  const bad = [
    { ...cmd },
    ...filler,
    line('Sol Ring', { qty: 2 }),
    line('Counterspell', { color_identity: ['U'] }),
    line('Mana Crypt', { legalities: { commander: 'banned' } }),
    line('Maybe Card', { zone: 'maybe', legalities: { commander: 'not_legal' } }),
  ];
  const msgs = Object.fromEntries(legalityIssues('commander', bad).map((i) => [i.message, i.cards]));
  assert.deepEqual(msgs['Cartes bannies dans ce format'], ['Mana Crypt']);
  assert.deepEqual(msgs['Exemplaire unique : cartes en plusieurs exemplaires'], ['Sol Ring']);
  assert.deepEqual(msgs["Hors de l'identité couleur du commandant"], ['Counterspell']);
  assert.ok(!Object.keys(msgs).some((m) => /sur 100/.test(m))); // 100 cartes, « peut-être » exclu
  const small = legalityIssues('commander', [cmd, ...filler]);
  assert.deepEqual(small.map((i) => [i.level, i.message]), [['warn', '96 cartes sur 100']]);
  const big = legalityIssues('commander', [cmd, ...filler, line('Plains', { qty: 10, type_line: 'Basic Land' })]);
  assert.ok(big.some((i) => i.level === 'error' && i.message === '106 cartes sur 100'));

  const noCmd = legalityIssues('commander', [line('Sol Ring', { zone: 'commander', type_line: 'Artifact' })]);
  assert.ok(noCmd.some((i) => i.message === 'Ne peut pas être commandant'));
  assert.ok(legalityIssues('commander', []).some((i) => i.message === 'Aucun commandant désigné'));
  // Duel Commander : mêmes règles de construction
  assert.ok(legalityIssues('duel', [cmd, ...filler]).some((i) => i.message === '96 cartes sur 100'));
});

test('legalityIssues : autres formats, restreintes, légalité inconnue, casual', () => {
  const deck = [
    line('Black Lotus', { legalities: { vintage: 'restricted' } }),
    line('Black Lotus', { zone: 'side', legalities: { vintage: 'restricted' } }),
    line('Unsynced', { legalities: null }),
  ];
  const v = legalityIssues('vintage', deck);
  assert.deepEqual(v.find((i) => i.level === 'error').cards, ['Black Lotus']);
  assert.ok(v.some((i) => i.level === 'warn' && /inconnue pour 1/.test(i.message)));
  // Pas de règle Commander hors Commander
  assert.ok(!v.some((i) => /sur 100|commandant/.test(i.message)));
  assert.deepEqual(legalityIssues('modern', [line('Bolt', { qty: 4 }), line('Mountain', { qty: 56 })]), []);
  assert.deepEqual(legalityIssues('casual', deck), []);
});

test('legalityIssues : formats construits (60 au principal, 15 en réserve, 4 exemplaires)', () => {
  const sixty = [
    ...Array.from({ length: 10 }, (_, i) => line(`Spell ${i}`, { qty: 4 })),
    line('Mountain', { qty: 16, type_line: 'Basic Land — Mountain' }),
    line('Relentless Rats', { qty: 4, oracle_text: 'A deck can have any number of cards named Relentless Rats.' }),
  ];
  assert.deepEqual(legalityIssues('modern', sixty), []);
  // Plus de 60 cartes, terrains de base et cartes à nombre libre au-delà de 4 : rien à signaler
  const big = [...sixty, line('Mountain', { qty: 8 }), line('Relentless Rats', { qty: 20, oracle_text: 'A deck can have any number of cards named Relentless Rats.' })];
  assert.deepEqual(legalityIssues('standard', big.map((l) => ({ ...l, legalities: { standard: 'legal' } }))), []);

  const bad = [
    ...sixty.slice(1),                                   // 56 au principal
    line('Spell 1', { zone: 'side', qty: 1 }),           // 5e exemplaire, en réserve
    line('Side Card', { zone: 'side', qty: 15 }),        // réserve à 16, 15 exemplaires d'une carte
    line('Maybe Card', { zone: 'maybe', qty: 9 }),       // « peut-être » ignoré
  ];
  const msgs = Object.fromEntries(legalityIssues('modern', bad).map((i) => [i.message, [i.level, i.cards]]));
  assert.deepEqual(msgs['56 cartes au principal sur 60 minimum'], ['warn', []]);
  assert.deepEqual(msgs['16 cartes en réserve sur 15 maximum'], ['error', []]);
  assert.deepEqual(msgs['Plus de 4 exemplaires (principal et réserve)'], ['error', ['Side Card', 'Spell 1']]);
  // Brawl et Oathbreaker : contrôle carte par carte seulement
  assert.deepEqual(legalityIssues('brawl', [line('Bolt', { qty: 9, legalities: { brawl: 'legal' } })]), []);
  assert.deepEqual(legalityIssues('oathbreaker', [line('Bolt', { qty: 9, legalities: { oathbreaker: 'legal' } })]), []);
});

test('buildLandPack : pack sans doublons, plafond, basiques équilibrés avec l\'existant', () => {
  const land = (name, o = {}) => ({ name, zone: 'main', qty: 1, type_line: 'Land', ...o });
  const pack = Array.from({ length: 12 }, (_, i) => ({ name: `Dual ${i}`, quantity: 1 }));
  // Grixis en Commander, deck vide : 12 du pack + 24 basiques (8/8/8)
  const grixis = buildLandPack({ format: 'commander', colors: ['U', 'B', 'R'], lines: [], pack });
  assert.equal(grixis.length, 15);
  assert.deepEqual(grixis.slice(12), [
    { name: 'Island', quantity: 8 }, { name: 'Swamp', quantity: 8 }, { name: 'Mountain', quantity: 8 },
  ]);
  // Doublon sauté, total 36, basiques complétés vers l'équilibre : 6 Island déjà là
  const lines = [land('Dual 0'), land('Island', { qty: 6 }), land('Sol Ring', { type_line: 'Artifact' }), land('Bayou', { zone: 'maybe' })];
  const ug = buildLandPack({ format: 'commander', colors: ['U', 'G'], lines, pack });
  assert.equal(ug[0].name, 'Dual 1');
  assert.equal(ug.reduce((n, e) => n + e.quantity, 0), 36 - 7);
  // 36 - 7 - 11 du pack = 18 basiques : Forest monte à 12, Island de 6 à 12
  assert.deepEqual(ug.slice(11), [{ name: 'Island', quantity: 6 }, { name: 'Forest', quantity: 12 }]);
  // Hors Commander : 24 terrains, quantités du pack plafonnées à la place restante
  const modern = buildLandPack({ format: 'modern', colors: ['U', 'R'], lines: [], pack: [{ name: 'Steam Vents', quantity: 4 }, { name: 'Spirebluff Canal', quantity: 30 }] });
  assert.deepEqual(modern, [{ name: 'Steam Vents', quantity: 4 }, { name: 'Spirebluff Canal', quantity: 20 }]);
  // Commander : exemplaire unique même si le pack en prévoit plus
  assert.deepEqual(buildLandPack({ format: 'commander', colors: ['U', 'R'], lines: [], pack: [{ name: 'Steam Vents', quantity: 2 }] })[0], { name: 'Steam Vents', quantity: 1 });
  // Incolore → Wastes ; deck déjà plein → rien
  assert.deepEqual(buildLandPack({ format: 'commander', colors: [], lines: [], pack: [] }), [{ name: 'Wastes', quantity: 36 }]);
  assert.deepEqual(buildLandPack({ format: 'modern', colors: ['R'], lines: [land('Mountain', { qty: 24 })], pack }), []);
});

test('fetchFits : fetchland retenue si elle cherche au moins une des couleurs', () => {
  const delta = '{T}, Pay 1 life, Sacrifice Polluted Delta: Search your library for an Island or Swamp card, put it onto the battlefield, then shuffle.';
  assert.equal(fetchFits(delta, ['U', 'B', 'R']), true);
  assert.equal(fetchFits(delta, ['W', 'U']), true);
  assert.equal(fetchFits(delta, ['R', 'G']), false);
  assert.equal(fetchFits('Search your library for a basic land card', ['U', 'B']), false);
});

test('diffVersion : écart par nom sur les zones comptées, coût aux impressions choisies', () => {
  const l = (name, qty, eur, zone = 'main') => ({ name, qty, eur, zone });
  const then = [l('Sol Ring', 1, '2.00'), l('Fire // Ice', 2, 1), l('Krenko', 1, 5, 'commander'), l('Pyroblast', 3, 4, 'side')];
  const now = [
    l('Sol Ring', 1, 30),            // même carte, impression plus chère : ni ajoutée ni retirée, mais comptée dans le coût
    l('fire', 1, 1),                 // un exemplaire de moins, même nom à la face avant
    l('Krenko', 1, 5, 'commander'),
    l('Mountain', 2, null),          // sans prix
    l('Pyroblast', 3, 4, 'maybe'),   // réserve et « peut-être » hors comparaison
  ];
  assert.deepEqual(diffVersion(then, now), {
    added: [{ name: 'Mountain', quantity: 2, eur: 0 }],
    removed: [{ name: 'Fire // Ice', quantity: 1, eur: 1 }],
    costDiff: 27,
  });
  assert.deepEqual(diffVersion([], []), { added: [], removed: [], costDiff: 0 });
});
