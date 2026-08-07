'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  TRAINING_COUNTS,
  HOLDOUT_COUNTS,
  POLICIES,
  alphaToken
} = require('../benchmarks/adaptive-training-v4.1.cjs');

test('le curriculum adaptatif garde 1 000 entraînements et 250 cas inédits', () => {
  assert.equal(Object.values(TRAINING_COUNTS).reduce((sum, value) => sum + value, 0), 1000);
  assert.equal(Object.values(HOLDOUT_COUNTS).reduce((sum, value) => sum + value, 0), 250);
  assert.equal(Object.keys(TRAINING_COUNTS).length, 10);
  assert.deepEqual(Object.keys(TRAINING_COUNTS), Object.keys(HOLDOUT_COUNTS));
  assert.equal(new Set(Object.values(POLICIES).map((policy) => policy.label)).size, 10);
  assert.equal(new Set(Array.from({ length: 1250 }, (_item, index) => alphaToken(index))).size, 1250);
});
