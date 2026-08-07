'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { ARCHETYPES, CONTEXTS, buildCases } = require('../benchmarks/250-bugs.cjs');

test('le benchmark 250 contient 25 archétypes et 10 contextes réellement distincts', () => {
  const cases = buildCases();
  assert.equal(ARCHETYPES.length, 25);
  assert.equal(CONTEXTS.length, 10);
  assert.equal(cases.length, 250);
  assert.equal(new Set(cases.map((item) => item.id)).size, 250);
  assert.equal(new Set(cases.map((item) => item.key)).size, 250);
  assert.equal(new Set(cases.map((item) => item.name)).size, 250);
  assert.equal(new Set(cases.map((item) => item.archetypeId)).size, 25);
});

test('chaque bug du benchmark possède un état fautif, une réparation et une preuve finale', () => {
  for (const spec of buildCases()) {
    assert.equal(spec.verify(), false, `${spec.id} doit commencer en panne`);
    spec.fix();
    assert.equal(spec.verify(), true, `${spec.id} doit être réellement réparé`);
  }
});
