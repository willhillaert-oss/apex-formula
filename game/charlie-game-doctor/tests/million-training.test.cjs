'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { VERSION } = require('../charlie-game-doctor.js');
const {
  EPISODE_COUNT,
  POLICY_COUNT,
  EPISODES_PER_POLICY,
  STREAMING_HOLDOUT_COUNT,
  FULL_ENGINE_HOLDOUT_COUNT,
  TIME_BUDGET_MS,
  DOMAINS,
  FAULTS,
  buildPolicies,
  executeStreamingEpisodes
} = require('../benchmarks/million-bugs-training-v4.2.cjs');

test('le curriculum million contient 100 politiques et exactement 1 000 000 épisodes', () => {
  const policies = buildPolicies();
  assert.equal(EPISODE_COUNT, 1_000_000);
  assert.equal(POLICY_COUNT, 100);
  assert.equal(EPISODES_PER_POLICY, 10_000);
  assert.equal(DOMAINS.length, 10);
  assert.equal(FAULTS.length, 10);
  assert.equal(policies.length, POLICY_COUNT);
  assert.equal(new Set(policies.map((policy) => policy.signature)).size, POLICY_COUNT);
  assert.equal(new Set(policies.map((policy) => policy.recoveryCode)).size, POLICY_COUNT);
});

test('un échantillon streaming exécute réellement détection, réparation et vérification', () => {
  const sample = executeStreamingEpisodes(buildPolicies(), 10_000, 7_000_000);
  assert.equal(sample.summary.injected, 10_000);
  assert.equal(sample.summary.detected, 10_000);
  assert.equal(sample.summary.diagnosed, 10_000);
  assert.equal(sample.summary.repaired, 10_000);
  assert.equal(sample.summary.verified, 10_000);
  assert.equal(sample.summary.failed, 0);
  assert.match(sample.summary.digest, /^[0-9a-f]{8}$/);
});

test('le rapport certifié respecte le budget minute et les deux holdouts', () => {
  const reportPath = path.join(__dirname, '..', 'benchmarks', 'million-training-results.json');
  const profilePath = path.join(__dirname, '..', 'training', 'million-learning-profile-v4.2.json');
  assert.equal(fs.existsSync(reportPath), true);
  assert.equal(fs.existsSync(profilePath), true);
  const report = JSON.parse(fs.readFileSync(reportPath, 'utf8'));
  assert.equal(report.doctorVersion, VERSION);
  assert.equal(report.training.summary.injected, EPISODE_COUNT);
  assert.equal(report.training.summary.verified, EPISODE_COUNT);
  assert.equal(report.training.summary.failed, 0);
  assert.equal(report.streamingHoldout.count, STREAMING_HOLDOUT_COUNT);
  assert.equal(report.streamingHoldout.summary.verified, STREAMING_HOLDOUT_COUNT);
  assert.equal(report.fullEngineHoldout.summary.total, FULL_ENGINE_HOLDOUT_COUNT);
  assert.equal(report.fullEngineHoldout.summary.passed, FULL_ENGINE_HOLDOUT_COUNT);
  assert.equal(report.fullEngineHoldout.summary.unsafeMutations, 0);
  assert.equal(report.budget.limitMs, TIME_BUDGET_MS);
  assert.equal(report.budget.passed, true);
  assert.ok(report.timing.millionPipelineMs < TIME_BUDGET_MS);
});
