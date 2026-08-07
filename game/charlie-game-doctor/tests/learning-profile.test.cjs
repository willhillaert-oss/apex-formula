'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { create } = require('../charlie-game-doctor.js');

const WORDS = ['alpha', 'bravo', 'charlie', 'delta', 'echo', 'foxtrot', 'golf', 'hotel'];

async function teachSuccessfulAudio(doctor, recoveryCode = 'training.audio-resume') {
  doctor.registerRecovery(recoveryCode, () => true, {
    automatic: true,
    verify: () => true,
    cooldownMs: 0,
    maxPerSession: WORDS.length,
    failureThreshold: 20
  });
  for (const word of WORDS) {
    const incident = doctor.capture('audio.context_suspended', `Audio context suspended ${word}`, {
      recoveryCode,
      includeState: false
    });
    await doctor.waitForIncident(incident);
    assert.equal(incident.status, 'resolved');
  }
}

test('exporte puis réimporte une mémoire entraînée avec contrôle d’intégrité', async () => {
  const trainer = create({
    gameName: 'Charlie Grand Prix 26',
    build: 'training',
    persist: false,
    overlay: false,
    minimumLearningSamples: 5,
    minimumLearnedRecoveryRate: 0.65
  });
  await teachSuccessfulAudio(trainer);
  const profile = trainer.exportLearningProfile({ curriculum: 'unit-test' });
  assert.equal(profile.schema, 'charlie-game-doctor-learning-profile/v4.1');
  assert.equal(profile.integrity.algorithm, 'fnv1a32-integrity-only');
  assert.equal(profile.entries.length, 1);

  const trained = create({
    gameName: 'Charlie Grand Prix 26',
    build: 'holdout',
    persist: false,
    overlay: false,
    minimumLearningSamples: 5,
    minimumLearnedRecoveryRate: 0.65
  });
  const imported = trained.importLearningProfile(profile, {
    mode: 'replace',
    trustPositiveEvidence: true
  });
  assert.equal(imported.accepted, 1);
  let attempts = 0;
  trained.registerRecovery('training.audio-resume', () => { attempts += 1; return true; }, {
    automatic: true,
    verify: () => true,
    cooldownMs: 0,
    maxPerSession: 2
  });
  const incident = trained.capture('audio.context_suspended', 'Audio context suspended holdout', {
    recoveryCode: 'training.audio-resume',
    includeState: false
  });
  await trained.waitForIncident(incident);
  assert.equal(attempts, 1);
  assert.equal(incident.status, 'resolved');
  assert.ok(trained.getLearnedGuidance(incident).learned.samples >= WORDS.length);
});

test('refuse un profil modifié après son export', async () => {
  const trainer = create({ gameName: 'Charlie Grand Prix 26', persist: false, overlay: false });
  await teachSuccessfulAudio(trainer);
  const profile = trainer.exportLearningProfile();
  profile.entries[0].successes = 999999;
  const target = create({ gameName: 'Charlie Grand Prix 26', persist: false, overlay: false });
  assert.throws(() => target.importLearningProfile(profile, { trustPositiveEvidence: true }), /Intégrité/i);
});

test('un import conservateur bloque une procédure entraînée comme instable', async () => {
  const trainer = create({
    gameName: 'Charlie Grand Prix 26',
    persist: false,
    overlay: false,
    minimumLearningSamples: 5,
    minimumLearnedRecoveryRate: 0.65,
    crashLoopThreshold: 1000
  });
  trainer.registerRecovery('training.worker-restart', () => false, {
    automatic: false,
    cooldownMs: 0,
    maxPerSession: WORDS.length,
    failureThreshold: 100
  });
  for (const word of WORDS) {
    const incident = trainer.capture('runtime.worker_crashed', `Race worker crashed ${word}`, {
      recoveryCode: 'training.worker-restart',
      includeState: false
    });
    await trainer.waitForIncident(incident);
    await trainer.runRecovery(incident.id);
  }
  const profile = trainer.exportLearningProfile();
  const target = create({
    gameName: 'Charlie Grand Prix 26',
    persist: false,
    overlay: false,
    minimumLearningSamples: 5,
    minimumLearnedRecoveryRate: 0.65,
    crashLoopThreshold: 1000
  });
  const firstImport = target.importLearningProfile(profile, { mode: 'replace' });
  const secondImport = target.importLearningProfile(profile);
  assert.equal(firstImport.accepted, 1);
  assert.equal(secondImport.accepted, 1);
  let attempts = 0;
  target.registerRecovery('training.worker-restart', () => { attempts += 1; return true; }, {
    automatic: true,
    cooldownMs: 0,
    maxPerSession: 2
  });
  const holdout = target.capture('runtime.worker_crashed', 'Race worker crashed unseen-holdout', {
    recoveryCode: 'training.worker-restart',
    includeState: false
  });
  await target.waitForIncident(holdout);
  assert.equal(attempts, 0);
  assert.equal(holdout.status, 'unresolved');
  assert.equal(holdout.recovery.skipReason, 'learned-instability');
  assert.equal(target.getLearnedGuidance(holdout).policyBlocked, true);
});

test('refuse par défaut un profil entraîné pour un autre jeu', () => {
  const source = create({ gameName: 'Un autre jeu', persist: false, overlay: false });
  const profile = source.exportLearningProfile();
  const target = create({ gameName: 'Charlie Grand Prix 26', persist: false, overlay: false });
  assert.throws(() => target.importLearningProfile(profile), /Profil prévu/i);
  assert.equal(target.importLearningProfile(profile, { allowGameMismatch: true }).accepted, 0);
});

test('désactive l’entraînement synthétique dans le jeu par défaut', () => {
  const doctor = create({ gameName: 'Charlie Grand Prix 26', persist: false, overlay: false });
  doctor.registerRecovery('training.safe', () => true, { verify: () => true });
  assert.throws(() => doctor.recordSyntheticTrainingBatch({
    diagnosisCode: 'state.invariant',
    category: 'state.invariant',
    recoveryCode: 'training.safe',
    provenance: 'controlled-simulation',
    verified: true,
    attempts: 10,
    successes: 10,
    failures: 0
  }, { trustPositiveEvidence: true }), /désactivé/i);
});

test('refuse les lots synthétiques non vérifiés ou sans confiance positive explicite', () => {
  const doctor = create({
    gameName: 'Charlie Grand Prix 26',
    persist: false,
    overlay: false,
    allowSyntheticTraining: true,
    maxSyntheticTrainingEpisodes: 100
  });
  doctor.registerRecovery('training.safe', () => true, { verify: () => true });
  const batch = {
    diagnosisCode: 'state.invariant',
    category: 'state.invariant',
    recoveryCode: 'training.safe',
    provenance: 'controlled-simulation',
    verified: true,
    attempts: 10,
    successes: 10,
    failures: 0
  };
  assert.throws(() => doctor.recordSyntheticTrainingBatch(batch), /confiance|trustPositiveEvidence/i);
  assert.throws(() => doctor.recordSyntheticTrainingBatch({ ...batch, verified: false }, {
    trustPositiveEvidence: true
  }), /vérifié/i);
});

test('plafonne le poids des répétitions synthétiques tout en conservant leur total brut', () => {
  const doctor = create({
    gameName: 'Charlie Grand Prix 26',
    persist: false,
    overlay: false,
    allowSyntheticTraining: true,
    maxSyntheticTrainingEpisodes: 1000,
    maxSyntheticEvidencePerBatch: 100
  });
  doctor.registerRecovery('training.safe', () => true, { verify: () => true });
  const result = doctor.recordSyntheticTrainingBatch({
    diagnosisCode: 'state.invariant',
    category: 'state.invariant',
    recoveryCode: 'training.safe',
    provenance: 'controlled-simulation',
    verified: true,
    attempts: 1000,
    successes: 999,
    failures: 1,
    regressions: 1,
    rollbacks: 1,
    totalDurationMs: 500
  }, { trustPositiveEvidence: true });
  assert.equal(result.rawEpisodes, 1000);
  assert.equal(result.effectiveSamples, 100);
  assert.equal(result.evidenceCapped, true);
  assert.equal(result.learned.attempts, 100);
  assert.equal(result.learned.successes, 99);
  assert.equal(result.learned.failures, 1);
  assert.equal(result.learned.regressions, 1);
  assert.deepEqual(doctor.getSyntheticTrainingSummary(), {
    episodes: 1000,
    batches: 1,
    effectiveSamples: 100,
    successes: 999,
    failures: 1,
    regressions: 1,
    rollbacks: 1,
    enabled: true,
    episodeBudget: 1000,
    evidenceCapPerBatch: 100
  });
  const profile = doctor.exportLearningProfile({ curriculum: 'unit-million' });
  assert.equal(profile.metadata.syntheticTraining.episodes, 1000);
});

test('interdit l’entraînement synthétique pendant la surveillance active', () => {
  const doctor = create({
    gameName: 'Charlie Grand Prix 26',
    persist: false,
    overlay: false,
    allowSyntheticTraining: true
  });
  doctor.registerRecovery('training.safe', () => true, { verify: () => true });
  doctor.start();
  assert.throws(() => doctor.recordSyntheticTrainingBatch({
    diagnosisCode: 'state.invariant',
    category: 'state.invariant',
    recoveryCode: 'training.safe',
    provenance: 'controlled-simulation',
    verified: true,
    attempts: 1,
    successes: 1,
    failures: 0
  }, { trustPositiveEvidence: true }), /surveillance active/i);
  doctor.stop();
});
