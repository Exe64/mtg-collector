import test from 'node:test';
import assert from 'node:assert/strict';

import { fold, isStale, searchCopy } from './offline.js';

const copy = {
  at: '2026-12-10T08:00:00.000Z',
  user: 7,
  collection: [
    ['Lightning Bolt', 'Foudre', 'm10', '146', 'nonfoil', 'en', 'NM', 3, 'Classeur A'],
    ['Lightning Bolt', 'Foudre', '2xm', '129', 'foil', 'fr', 'EX', 1, ''],
    ['Lightning Helix', 'Hélice de foudre', 'rav', '213', 'nonfoil', 'en', 'NM', 2, ''],
    ['Bolt Bend', null, 'war', '115', 'nonfoil', 'en', 'NM', 1, ''],
    ['Sol Ring', 'Anneau solaire', 'cmr', '472', 'nonfoil', 'en', 'NM', 1, 'Boîte 2'],
  ],
  wishlist: [
    ['Lightning Bolt', 'Foudre', 'a25', '141', 2, 1.5, 1.2],
    ['Éclair', 'Éclair', 'tst', '1', 1, null, null],
  ],
};

test('searchCopy : nom français ou anglais, sans accents ni casse', () => {
  assert.deepEqual(searchCopy(copy, 'FOUDRE').map((c) => c.name), ['Lightning Bolt', 'Lightning Helix']);
  assert.deepEqual(searchCopy(copy, 'helice').map((c) => c.name), ['Lightning Helix']);
  assert.deepEqual(searchCopy(copy, 'eclair').map((c) => [c.name, c.owned]), [['Éclair', 0]]);
  assert.deepEqual(searchCopy(copy, 'zzz'), []);
  assert.deepEqual(searchCopy(copy, 'l'), []); // une lettre : trop large
});

test('searchCopy : versions possédées regroupées par nom, wishlist jointe', () => {
  const [bolt] = searchCopy(copy, 'lightning bolt');
  assert.equal(bolt.owned, 4);
  assert.deepEqual(bolt.versions.map((v) => [v.set, v.finish, v.language, v.quantity, v.location]), [
    ['m10', 'nonfoil', 'en', 3, 'Classeur A'], ['2xm', 'foil', 'fr', 1, ''],
  ]);
  assert.deepEqual(bolt.wanted, [{ set: 'a25', number: '141', quantity: 2, target: 1.5, eur: 1.2 }]);
});

test('searchCopy : les noms qui commencent par la recherche d\'abord, résultat borné', () => {
  assert.deepEqual(searchCopy(copy, 'bolt').map((c) => c.name), ['Bolt Bend', 'Lightning Bolt']);
  assert.equal(searchCopy(copy, 'lightning', 1).length, 1);
});

test('isStale : copie absente, d\'un autre compte, ou de plus de 24 h', () => {
  const at = Date.parse(copy.at);
  assert.equal(isStale(null, 7), true);
  assert.equal(isStale(copy, 8, at), true);
  assert.equal(isStale(copy, 7, at + 23 * 3600e3), false);
  assert.equal(isStale(copy, 7, at + 25 * 3600e3), true);
  assert.equal(fold('Éthérée'), 'etheree');
});
