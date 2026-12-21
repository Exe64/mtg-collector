import test from 'node:test';
import assert from 'node:assert/strict';

import { redis } from '../src/config/redis.js';
import { frontKey } from '../src/services/deckCheck.js';
import { FAST_MANA, bracketOf } from '../src/services/bracket.js';

test.after(() => redis.disconnect());

const counts = (o = {}) => ({
  gameChangers: 0, fastMana: 0, twoCardCombos: 0, extraTurns: 0, massLandDenial: 0, ...o,
});
const fits = (r) => r.brackets.map((b) => b.fits);

test('bracketOf : un deck sans rien de notable est en bracket 2, le 1 se choisit sur l\'intention', () => {
  const r = bracketOf(counts());
  assert.equal(r.bracket, 2);
  assert.deepEqual(r.reasons, []);
  assert.deepEqual(fits(r), [true, true, true, true, true]);
  // Une seule carte de tour supplémentaire reste dans les limites des brackets 1 à 3.
  assert.equal(bracketOf(counts({ extraTurns: 1 })).bracket, 2);
});

test('bracketOf : Game Changers 0 / 0 / 3 / 6 / libre', () => {
  const three = bracketOf(counts({ gameChangers: 3 }));
  assert.equal(three.bracket, 3);
  assert.deepEqual(three.reasons, [{ criterion: 'gameChangers', count: 3, limit: 0, bracket: 2 }]);
  assert.equal(bracketOf(counts({ gameChangers: 4 })).bracket, 4);
  assert.equal(bracketOf(counts({ gameChangers: 6 })).bracket, 4);
  // Le cas de la capture : 9 Game Changers, plus que les 6 du bracket 4.
  const nine = bracketOf(counts({ gameChangers: 9 }));
  assert.equal(nine.bracket, 5);
  assert.deepEqual(nine.reasons, [{ criterion: 'gameChangers', count: 9, limit: 6, bracket: 4 }]);
  assert.deepEqual(fits(nine), [false, false, false, false, true]);
});

test('bracketOf : fast mana interdit en bracket 3, trois au plus en bracket 4', () => {
  const one = bracketOf(counts({ gameChangers: 1, fastMana: 1 }));
  assert.equal(one.bracket, 4);
  assert.deepEqual(one.reasons, [{ criterion: 'fastMana', count: 1, limit: 0, bracket: 3 }]);
  assert.equal(bracketOf(counts({ gameChangers: 3, fastMana: 3 })).bracket, 4);
  const four = bracketOf(counts({ gameChangers: 4, fastMana: 4 }));
  assert.equal(four.bracket, 5);
  assert.deepEqual(four.reasons, [{ criterion: 'fastMana', count: 4, limit: 3, bracket: 4 }]);
});

test('bracketOf : combos à deux cartes et tours supplémentaires mènent au 4, destruction de terrains au 5', () => {
  const combo = bracketOf(counts({ twoCardCombos: 1 }));
  assert.equal(combo.bracket, 4);
  assert.deepEqual(combo.reasons, [{ criterion: 'twoCardCombos', count: 1, limit: 0, bracket: 3 }]);
  const turns = bracketOf(counts({ extraTurns: 2 }));
  assert.equal(turns.bracket, 4);
  assert.deepEqual(turns.reasons, [{ criterion: 'extraTurns', count: 2, limit: 1, bracket: 3 }]);
  const mld = bracketOf(counts({ massLandDenial: 1, twoCardCombos: 2 }));
  assert.equal(mld.bracket, 5);
  // Seul ce qui dépasse le bracket juste en dessous est une raison : les combos passent en bracket 4.
  assert.deepEqual(mld.reasons, [{ criterion: 'massLandDenial', count: 1, limit: 0, bracket: 4 }]);
});

test('bracketOf : un critère inconnu (null) ne fait rien dépasser, le bracket est un minimum', () => {
  const r = bracketOf(counts({
    gameChangers: 2, twoCardCombos: null, extraTurns: null, massLandDenial: null,
  }));
  assert.equal(r.bracket, 3);
  assert.deepEqual(r.reasons, [{ criterion: 'gameChangers', count: 2, limit: 0, bracket: 2 }]);
});

test('bracketOf : limites rendues par bracket pour la checklist', () => {
  const { brackets } = bracketOf(counts());
  assert.deepEqual(brackets.map((b) => [b.number, b.name, b.turns]), [
    [1, 'Exhibition', 9], [2, 'Battlecruiser', 8], [3, 'Clash', 7], [4, 'High-Power', 5], [5, 'Unlimited', null],
  ]);
  assert.deepEqual(brackets[3].limits, {
    gameChangers: 6, fastMana: 3, twoCardCombos: null, extraTurns: null, massLandDenial: 0,
  });
  assert.deepEqual(brackets[4].limits, {
    gameChangers: null, fastMana: null, twoCardCombos: null, extraTurns: null, massLandDenial: null,
  });
});

test('FAST_MANA : les 12 cartes de la catégorie, sans Sol Ring', () => {
  assert.equal(FAST_MANA.size, 12);
  for (const name of ["Gaea's Cradle", 'Mox Opal', 'Mana Vault', "Serra's Sanctum"]) assert.ok(FAST_MANA.has(frontKey(name)), name);
  assert.equal(FAST_MANA.has(frontKey('Sol Ring')), false);
});
