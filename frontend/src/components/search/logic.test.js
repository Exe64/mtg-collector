import test from 'node:test';
import assert from 'node:assert/strict';

import { EMPTY_CRITERIA, buildScryfallQuery } from './logic.js';

const q = (over) => buildScryfallQuery({ ...EMPTY_CRITERIA, ...over });

test('buildScryfallQuery : aucun critère → requête vide', () => {
  assert.equal(q({}), '');
  assert.equal(q({ name: '  ', keywords: ' , ', mv: ' ' }), '');
});

test('buildScryfallQuery : créature elfe volante au texte cité', () => {
  assert.equal(
    q({ type: 'creature', subtype: 'Elf', keywords: 'Flying, First strike', text: 'draw a card' }),
    't:creature t:Elf kw:Flying kw:"First strike" o:"draw a card"',
  );
  assert.equal(q({ subtype: 'Time Lord' }), 't:"Time Lord"');
  assert.equal(q({ text: 'named "Bob"' }), 'o:"named Bob"');
});

test('buildScryfallQuery : couleurs, identité, incolore', () => {
  assert.equal(q({ colors: ['R', 'G'] }), 'c>=rg');
  assert.equal(q({ colors: ['U'], colorField: 'id', colorOp: '<=' }), 'id<=u');
  assert.equal(q({ colors: ['C', 'R'], colorField: 'id' }), 'id:c');
});

test('buildScryfallQuery : coût, rareté, édition, format, nom et syntaxe brute', () => {
  assert.equal(q({ mv: '0', mvOp: '<=' }), 'mv<=0');
  assert.equal(
    q({ name: 'llanowar', mv: '3', rarity: 'rare', set: 'dom', format: 'commander', raw: 'pow>tou' }),
    'llanowar mv=3 r:rare s:dom f:commander pow>tou',
  );
});
