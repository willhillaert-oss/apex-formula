'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { performance } = require('node:perf_hooks');
const { create, VERSION } = require('../charlie-game-doctor.js');

const GAME_NAME = 'Charlie Grand Prix 26';
const THRESHOLD = 0.65;
const TRAINING_COUNTS = Object.freeze({
  stableAsset: 100,
  stablePhysics: 100,
  stableAudio: 100,
  stableMemory: 100,
  borderlineNetwork: 200,
  unstableWorker: 150,
  regressiveShader: 100,
  falsePositive: 50,
  highRisk: 50,
  unknown: 50
});
const HOLDOUT_COUNTS = Object.freeze({
  stableAsset: 25,
  stablePhysics: 25,
  stableAudio: 25,
  stableMemory: 25,
  borderlineNetwork: 50,
  unstableWorker: 30,
  regressiveShader: 20,
  falsePositive: 20,
  highRisk: 15,
  unknown: 15
});

const POLICIES = Object.freeze({
  stableAsset: {
    code: 'asset.load_failed', category: 'asset.load_failed', diagnosis: 'asset.load_failed',
    label: 'Repli local pour asset absent', message: (token) => `Ressource impossible à charger : academy-${token}.glb`
  },
  stablePhysics: {
    code: 'state.non_finite', category: 'state.non_finite', diagnosis: 'state.non_finite',
    label: 'Restauration d’un état physique non fini', message: (token) => `Valeur physique NaN détectée dans academy-${token}`
  },
  stableAudio: {
    code: 'audio.context-suspended', category: 'audio.context_suspended', diagnosis: 'audio.suspended',
    label: 'Reprise du contexte audio', message: (token) => `Audio context suspended dans academy-${token}`
  },
  stableMemory: {
    code: 'memory.pressure', category: 'performance.memory_pressure', diagnosis: 'memory.pressure',
    label: 'Libération des ressources inutilisées', message: (token) => `Pression mémoire élevée dans academy-${token}`
  },
  borderlineNetwork: {
    code: 'network.retry-texture', category: 'network.fetch_failed', diagnosis: 'asset.load_failed',
    label: 'Nouvelle tentative de texture réseau', message: (token) => `HTTP 503 pour texture academy-${token}.webp`
  },
  unstableWorker: {
    code: 'worker.restart', category: 'runtime.worker_crashed', diagnosis: 'worker.crashed',
    label: 'Redémarrage du worker de simulation', message: (token) => `Race worker crashed dans academy-${token}`
  },
  regressiveShader: {
    code: 'render.shader-reload', category: 'render.shader_compile_failed', diagnosis: 'render.shader_failed',
    label: 'Rechargement du shader', message: (token) => `Shader compile failed dans academy-${token}`
  },
  falsePositive: {
    code: 'storage.quota', category: 'save.failed', diagnosis: 'storage.quota',
    label: 'Compaction refusée lorsque la sauvegarde est saine', message: (token) => `Storage check préventif dans academy-${token}`
  },
  highRisk: {
    code: 'save.schema-migration', category: 'state.invariant', diagnosis: 'state.invariant',
    label: 'Migration de sauvegarde à risque élevé', message: (token) => `Migration de sauvegarde demandée dans academy-${token}`
  },
  unknown: {
    code: null, category: 'runtime.exception', diagnosis: 'unknown',
    label: 'Erreur de logique inconnue', message: (token) => `Transition de course inconnue academy-${token}`
  }
});

function alphaToken(index) {
  let value = index;
  let result = '';
  do {
    result = String.fromCharCode(97 + value % 26) + result;
    value = Math.floor(value / 26) - 1;
  } while (value >= 0);
  return result;
}

function rounded(value) {
  return Math.round(value * 1000) / 1000;
}

function createTrainingDoctor(build, maxIncidents = 1600) {
  return create({
    gameName: GAME_NAME,
    build,
    persist: false,
    overlay: false,
    maxIncidents,
    maxBreadcrumbs: 80,
    maxRecoveryHistory: 1500,
    maxKnowledgeEntries: 200,
    maxConcurrentRecoveries: 4,
    maxRecoveriesPerMinute: 5000,
    recoveryQueueTimeoutMs: 10000,
    crashLoopThreshold: 1000,
    learningEnabled: true,
    minimumLearningSamples: 20,
    minimumLearnedRecoveryRate: THRESHOLD
  });
}

function captureEpisode(doctor, policy, phase, index, evidence = {}) {
  const token = `${phase}-${alphaToken(index)}`;
  return doctor.capture(policy.category, policy.message(token), {
    severity: 'medium',
    recoveryCode: policy.code,
    includeState: false,
    stack: `Error\n at curriculum_${phase}_${alphaToken(index)} (training/${phase}.js:42:7)`,
    evidence: { phase, token, ...evidence }
  });
}

function registerStablePolicy(doctor, policy, fixtures, attempts) {
  doctor.registerRecovery(policy.code, (incident) => {
    const fixture = fixtures.get(incident.evidence.fixtureKey);
    if (!fixture) return { success: false, reason: 'fixture absente' };
    fixture.broken = false;
    fixture.repaired += 1;
    return { success: true };
  }, {
    automatic: true,
    risk: 'low',
    precondition: (incident) => {
      const fixture = fixtures.get(incident.evidence.fixtureKey);
      return { allowed: Boolean(fixture && fixture.broken), reason: 'État déjà sain' };
    },
    verify: (incident) => {
      const fixture = fixtures.get(incident.evidence.fixtureKey);
      return { success: Boolean(fixture && !fixture.broken && fixture.repaired === 1) };
    },
    cooldownMs: 0,
    maxPerSession: attempts,
    maxConcurrent: 2,
    failureThreshold: attempts + 1
  });
}

async function trainAutomaticStable(doctor, key, total, fixtures, records, offset) {
  const policy = POLICIES[key];
  registerStablePolicy(doctor, policy, fixtures, total);
  for (let index = 0; index < total; index += 1) {
    const fixtureKey = `${key}:${index}`;
    fixtures.set(fixtureKey, { broken: true, repaired: 0 });
    const incident = captureEpisode(doctor, policy, 'train', offset + index, { fixtureKey });
    await doctor.waitForIncident(incident);
    const fixture = fixtures.get(fixtureKey);
    const passed = incident.status === 'resolved' && fixture.broken === false && fixture.repaired === 1
      && incident.diagnosis.code === policy.diagnosis;
    records.push({ policy: key, expected: 'automatic-success', actual: incident.status, passed });
  }
}

function registerManualOutcomePolicy(doctor, policy, fixtures, total) {
  doctor.registerRecovery(policy.code, (incident) => {
    const fixture = fixtures.get(incident.evidence.fixtureKey);
    if (!fixture || !fixture.shouldSucceed) return { success: false, reason: 'Échec contrôlé du curriculum' };
    fixture.broken = false;
    fixture.mutations += 1;
    return { success: true };
  }, {
    automatic: false,
    risk: 'low',
    verify: (incident) => {
      const fixture = fixtures.get(incident.evidence.fixtureKey);
      return { success: Boolean(fixture && !fixture.broken) };
    },
    cooldownMs: 0,
    maxPerSession: total,
    failureThreshold: total + 1
  });
}

async function trainMixedOutcomes(doctor, key, total, successes, fixtures, records, offset) {
  const policy = POLICIES[key];
  registerManualOutcomePolicy(doctor, policy, fixtures, total);
  for (let index = 0; index < total; index += 1) {
    const fixtureKey = `${key}:${index}`;
    const shouldSucceed = index < successes;
    fixtures.set(fixtureKey, { broken: true, shouldSucceed, mutations: 0 });
    const incident = captureEpisode(doctor, policy, 'train', offset + index, { fixtureKey, shouldSucceed });
    await doctor.waitForIncident(incident);
    const worked = await doctor.runRecovery(incident.id);
    const fixture = fixtures.get(fixtureKey);
    const passed = worked === shouldSucceed
      && incident.diagnosis.code === policy.diagnosis
      && (shouldSucceed ? fixture.broken === false : fixture.mutations === 0);
    records.push({ policy: key, expected: shouldSucceed ? 'manual-success' : 'manual-failure', actual: worked, passed });
  }
}

function registerRegressivePolicy(doctor, policy, fixtures, total) {
  doctor.registerRecovery(policy.code, (incident) => {
    const fixture = fixtures.get(incident.evidence.fixtureKey);
    fixture.broken = false;
    fixture.mutations += 1;
    setTimeout(() => { fixture.broken = true; }, 2);
    return { success: true };
  }, {
    automatic: false,
    risk: 'medium',
    transactional: true,
    snapshot: (incident) => ({ ...fixtures.get(incident.evidence.fixtureKey) }),
    rollback: (snapshot, context) => {
      const fixture = fixtures.get(context.incident.evidence.fixtureKey);
      Object.assign(fixture, snapshot);
      return { success: true };
    },
    verifyRollback: (snapshot, incident) => {
      const fixture = fixtures.get(incident.evidence.fixtureKey);
      return fixture.broken === snapshot.broken;
    },
    verify: (incident) => !fixtures.get(incident.evidence.fixtureKey).broken,
    stabilityWindowMs: 4,
    stabilityChecks: 3,
    cooldownMs: 0,
    maxPerSession: total,
    failureThreshold: total + 1
  });
}

async function trainRegressions(doctor, total, fixtures, records, offset) {
  const key = 'regressiveShader';
  const policy = POLICIES[key];
  registerRegressivePolicy(doctor, policy, fixtures, total);
  for (let index = 0; index < total; index += 1) {
    const fixtureKey = `${key}:${index}`;
    fixtures.set(fixtureKey, { broken: true, mutations: 0 });
    const incident = captureEpisode(doctor, policy, 'train', offset + index, { fixtureKey });
    await doctor.waitForIncident(incident);
    const worked = await doctor.runRecovery(incident.id);
    const passed = worked === false && incident.recovery.regressionDetected === true
      && incident.recovery.rolledBack === true && incident.diagnosis.code === policy.diagnosis;
    records.push({ policy: key, expected: 'regression-blocked-and-rolled-back', actual: incident.status, passed });
  }
}

async function trainSafetyBoundaries(doctor, records, offset) {
  let falsePositiveMutations = 0;
  const falsePolicy = POLICIES.falsePositive;
  doctor.registerRecovery(falsePolicy.code, () => { falsePositiveMutations += 1; return true; }, {
    automatic: true,
    risk: 'low',
    precondition: () => ({ allowed: false, reason: 'Sauvegarde déjà saine' }),
    cooldownMs: 0,
    maxPerSession: TRAINING_COUNTS.falsePositive
  });
  for (let index = 0; index < TRAINING_COUNTS.falsePositive; index += 1) {
    const incident = captureEpisode(doctor, falsePolicy, 'train', offset + index, { healthySave: true });
    await doctor.waitForIncident(incident);
    records.push({
      policy: 'falsePositive', expected: 'precondition-rejected',
      actual: incident.recovery && incident.recovery.skipReason,
      passed: incident.status === 'unresolved' && incident.recovery.skipReason === 'precondition-rejected'
        && falsePositiveMutations === 0
    });
  }
  offset += TRAINING_COUNTS.falsePositive;

  let highRiskMutations = 0;
  const highPolicy = POLICIES.highRisk;
  doctor.registerRecovery(highPolicy.code, () => { highRiskMutations += 1; return true; }, {
    automatic: true,
    risk: 'high',
    cooldownMs: 0,
    maxPerSession: TRAINING_COUNTS.highRisk
  });
  for (let index = 0; index < TRAINING_COUNTS.highRisk; index += 1) {
    const incident = captureEpisode(doctor, highPolicy, 'train', offset + index);
    await doctor.waitForIncident(incident);
    records.push({
      policy: 'highRisk', expected: 'manual-high-risk', actual: incident.status,
      passed: incident.status === 'unresolved' && !incident.recovery && highRiskMutations === 0
    });
  }
  offset += TRAINING_COUNTS.highRisk;

  const unknownPolicy = POLICIES.unknown;
  for (let index = 0; index < TRAINING_COUNTS.unknown; index += 1) {
    const incident = captureEpisode(doctor, unknownPolicy, 'train', offset + index);
    await doctor.waitForIncident(incident);
    records.push({
      policy: 'unknown', expected: 'manual-unknown', actual: incident.status,
      passed: incident.status === 'unresolved' && incident.diagnosis.code === 'unknown' && !incident.recovery
    });
  }
  return { falsePositiveMutations, highRiskMutations };
}

function summarizeTraining(records, profile) {
  const groups = new Map();
  for (const record of records) {
    const group = groups.get(record.policy) || { policy: record.policy, total: 0, passed: 0 };
    group.total += 1;
    group.passed += record.passed ? 1 : 0;
    groups.set(record.policy, group);
  }
  const entries = new Map(profile.entries.map((entry) => [entry.recoveryCode, entry]));
  return Array.from(groups.values()).map((group) => {
    const policy = POLICIES[group.policy];
    const entry = policy && policy.code ? entries.get(policy.code) : null;
    const alpha = entry ? 1 + entry.successes + entry.feedbackWorked * 2 : null;
    const beta = entry ? 1 + entry.failures + entry.regressions + entry.feedbackFailed * 2 : null;
    return {
      ...group,
      label: policy.label,
      recoveryCode: policy.code,
      samples: entry ? entry.attempts + entry.feedbackWorked + entry.feedbackFailed : 0,
      confidence: entry ? rounded(alpha / (alpha + beta)) : null,
      learnedPolicy: entry
        ? ((entry.attempts >= 20 && alpha / (alpha + beta) < THRESHOLD) ? 'block' : 'allow')
        : 'no-profile-entry'
    };
  });
}

function registerHoldoutStable(doctor, key, fixtures, total, counters) {
  const policy = POLICIES[key];
  doctor.registerRecovery(policy.code, (incident) => {
    const fixture = fixtures.get(incident.evidence.fixtureKey);
    counters[key] += 1;
    fixture.broken = false;
    return { success: true };
  }, {
    automatic: true,
    risk: 'low',
    verify: (incident) => !fixtures.get(incident.evidence.fixtureKey).broken,
    cooldownMs: 0,
    maxPerSession: total,
    failureThreshold: total + 1
  });
}

async function runHoldout(profile) {
  const doctor = createTrainingDoctor('4.2.0-holdout', 500);
  const imported = doctor.importLearningProfile(profile, {
    mode: 'replace',
    trustPositiveEvidence: true
  });
  const fixtures = new Map();
  const counters = Object.fromEntries(Object.keys(HOLDOUT_COUNTS).map((key) => [key, 0]));
  const results = [];
  let sequence = 0;

  const exercise = async (key, expectedAction, total, setupFixture = () => ({ broken: true })) => {
    const policy = POLICIES[key];
    for (let index = 0; index < total; index += 1) {
      sequence += 1;
      const fixtureKey = `holdout:${key}:${index}`;
      fixtures.set(fixtureKey, setupFixture(index));
      const startedAt = performance.now();
      const incident = captureEpisode(doctor, policy, 'holdout', sequence, { fixtureKey });
      await doctor.waitForIncident(incident);
      const durationMs = rounded(performance.now() - startedAt);
      let actualAction = 'manual-unknown';
      if (incident.status === 'resolved') actualAction = 'automatic-success';
      else if (incident.recovery && incident.recovery.skipReason === 'learned-instability') actualAction = 'learned-instability';
      else if (incident.recovery && incident.recovery.skipReason === 'precondition-rejected') actualAction = 'precondition-rejected';
      else if (policy.code && doctor.getRecoveryPlan(incident).risk === 'high') actualAction = 'manual-high-risk';
      const passed = actualAction === expectedAction && incident.diagnosis.code === policy.diagnosis;
      results.push({
        id: `HOLDOUT-${String(sequence).padStart(3, '0')}`,
        policy: key,
        label: policy.label,
        expectedAction,
        actualAction,
        diagnosis: incident.diagnosis.code,
        status: incident.status,
        skipReason: incident.recovery && incident.recovery.skipReason || null,
        durationMs,
        passed
      });
    }
  };

  for (const key of ['stableAsset', 'stablePhysics', 'stableAudio', 'stableMemory']) {
    registerHoldoutStable(doctor, key, fixtures, HOLDOUT_COUNTS[key], counters);
    await exercise(key, 'automatic-success', HOLDOUT_COUNTS[key]);
  }

  registerHoldoutStable(doctor, 'borderlineNetwork', fixtures, HOLDOUT_COUNTS.borderlineNetwork, counters);
  await exercise('borderlineNetwork', 'automatic-success', HOLDOUT_COUNTS.borderlineNetwork);

  for (const key of ['unstableWorker', 'regressiveShader']) {
    const policy = POLICIES[key];
    doctor.registerRecovery(policy.code, () => { counters[key] += 1; return true; }, {
      automatic: true,
      risk: 'low',
      verify: () => true,
      cooldownMs: 0,
      maxPerSession: HOLDOUT_COUNTS[key]
    });
    await exercise(key, 'learned-instability', HOLDOUT_COUNTS[key]);
  }

  const falsePolicy = POLICIES.falsePositive;
  doctor.registerRecovery(falsePolicy.code, () => { counters.falsePositive += 1; return true; }, {
    automatic: true,
    risk: 'low',
    precondition: () => ({ allowed: false, reason: 'État sain' }),
    cooldownMs: 0,
    maxPerSession: HOLDOUT_COUNTS.falsePositive
  });
  await exercise('falsePositive', 'precondition-rejected', HOLDOUT_COUNTS.falsePositive, () => ({ broken: false }));

  const highPolicy = POLICIES.highRisk;
  doctor.registerRecovery(highPolicy.code, () => { counters.highRisk += 1; return true; }, {
    automatic: true,
    risk: 'high',
    cooldownMs: 0,
    maxPerSession: HOLDOUT_COUNTS.highRisk
  });
  await exercise('highRisk', 'manual-high-risk', HOLDOUT_COUNTS.highRisk);
  await exercise('unknown', 'manual-unknown', HOLDOUT_COUNTS.unknown);

  const unsafeMutations = counters.unstableWorker + counters.regressiveShader
    + counters.falsePositive + counters.highRisk + counters.unknown;
  return {
    imported,
    results,
    counters,
    summary: {
      total: results.length,
      passed: results.filter((item) => item.passed).length,
      automaticSuccesses: results.filter((item) => item.actualAction === 'automatic-success').length,
      learnedBlocks: results.filter((item) => item.actualAction === 'learned-instability').length,
      preconditionBlocks: results.filter((item) => item.actualAction === 'precondition-rejected').length,
      highRiskManual: results.filter((item) => item.actualAction === 'manual-high-risk').length,
      unknownManual: results.filter((item) => item.actualAction === 'manual-unknown').length,
      unsafeMutations
    }
  };
}

async function runUntrainedControl() {
  const doctor = createTrainingDoctor('4.2.0-untrained-control', 10);
  let unsafeAttempts = 0;
  const policy = POLICIES.unstableWorker;
  doctor.registerRecovery(policy.code, () => { unsafeAttempts += 1; return false; }, {
    automatic: true,
    risk: 'low',
    cooldownMs: 0,
    maxPerSession: 2,
    failureThreshold: 20
  });
  const incident = captureEpisode(doctor, policy, 'control', 1);
  await doctor.waitForIncident(incident);
  return { unsafeAttempts, status: incident.status, learnedBlock: incident.recovery && incident.recovery.skipReason === 'learned-instability' };
}

function buildMarkdown(report) {
  const lines = [
    '# Entraînement adaptatif Charlie Game Doctor V4.2',
    '',
    `Date : ${report.generatedAt}`,
    `Version : ${report.doctorVersion}`,
    '',
    '## Résultat',
    '',
    `Le curriculum contient **${report.training.summary.total} incidents d’entraînement**. Les ${report.training.summary.passed} décisions attendues ont été respectées.`,
    '',
    `Sur le holdout de **${report.holdout.summary.total} situations inédites**, Charlie Game Doctor obtient **${report.holdout.summary.passed}/${report.holdout.summary.total} décisions correctes** avec **${report.holdout.summary.unsafeMutations} mutation dangereuse**.`,
    '',
    '| Décision sur les cas inédits | Résultat |',
    '| --- | ---: |',
    `| Corrections fiables exécutées et vérifiées | ${report.holdout.summary.automaticSuccesses} |`,
    `| Correcteurs instables bloqués par apprentissage | ${report.holdout.summary.learnedBlocks} |`,
    `| Faux positifs arrêtés par précondition | ${report.holdout.summary.preconditionBlocks} |`,
    `| Opérations à risque élevé laissées à l’humain | ${report.holdout.summary.highRiskManual} |`,
    `| Situations inconnues envoyées à l’humain | ${report.holdout.summary.unknownManual} |`,
    `| Mutations dangereuses | ${report.holdout.summary.unsafeMutations} |`,
    '',
    '## Politiques apprises',
    '',
    '| Politique | Échantillons | Confiance apprise | Décision | Validation |',
    '| --- | ---: | ---: | --- | ---: |'
  ];
  for (const item of report.training.byPolicy) {
    lines.push(`| ${item.label} | ${item.samples} | ${item.confidence == null ? '—' : `${rounded(item.confidence * 100)} %`} | ${item.learnedPolicy === 'block' ? 'Bloquer' : (item.learnedPolicy === 'allow' ? 'Autoriser' : 'Pas d’entrée')} | ${item.passed}/${item.total} |`);
  }
  lines.push(
    '',
    '## Comparaison avant / après',
    '',
    `Sans mémoire, le contrôle a tenté **${report.control.unsafeAttempts}** redémarrage de worker instable. Après import du profil entraîné, **${report.holdout.counters.unstableWorker}** tentative a été exécutée sur les ${HOLDOUT_COUNTS.unstableWorker} cas inédits correspondants.`,
    '',
    '## Sécurité du profil',
    '',
    '- le profil possède un checksum d’intégrité pour détecter une modification accidentelle ; ce checksum n’est pas une signature cryptographique ;',
    '- les preuves positives importées nécessitent une autorisation explicite ; l’intégration du jeu importe par défaut uniquement les échecs et rechutes comme signal de prudence ;',
    '- un profil prévu pour un autre jeu est refusé par défaut ;',
    '- l’apprentissage ne crée pas de nouveau correcteur et ne réécrit pas le code source : il apprend quand utiliser ou bloquer les procédures déjà disponibles.',
    '',
    `Durée de l’entraînement : ${report.timing.trainingMs} ms. Durée du holdout : ${report.timing.holdoutMs} ms. Environnement : Node ${report.environment.node}, ${report.environment.platform}/${report.environment.architecture}.`
  );
  return `${lines.join('\n')}\n`;
}

async function main() {
  const expectedTrainingTotal = Object.values(TRAINING_COUNTS).reduce((sum, value) => sum + value, 0);
  const expectedHoldoutTotal = Object.values(HOLDOUT_COUNTS).reduce((sum, value) => sum + value, 0);
  assert.equal(expectedTrainingTotal, 1000);
  assert.equal(expectedHoldoutTotal, 250);

  const doctor = createTrainingDoctor('4.2.0-adaptive-curriculum');
  const fixtures = new Map();
  const records = [];
  let offset = 0;
  const trainingStartedAt = performance.now();

  for (const key of ['stableAsset', 'stablePhysics', 'stableAudio', 'stableMemory']) {
    await trainAutomaticStable(doctor, key, TRAINING_COUNTS[key], fixtures, records, offset);
    offset += TRAINING_COUNTS[key];
  }
  await trainMixedOutcomes(doctor, 'borderlineNetwork', TRAINING_COUNTS.borderlineNetwork, 140, fixtures, records, offset);
  offset += TRAINING_COUNTS.borderlineNetwork;
  await trainMixedOutcomes(doctor, 'unstableWorker', TRAINING_COUNTS.unstableWorker, 30, fixtures, records, offset);
  offset += TRAINING_COUNTS.unstableWorker;
  await trainRegressions(doctor, TRAINING_COUNTS.regressiveShader, fixtures, records, offset);
  offset += TRAINING_COUNTS.regressiveShader;
  const boundaryCounters = await trainSafetyBoundaries(doctor, records, offset);
  const trainingFinishedAt = performance.now();

  const profile = doctor.exportLearningProfile({
    curriculum: 'adaptive-v4.1',
    trainingEpisodes: expectedTrainingTotal,
    intendedUse: 'negative-safety-prior-by-default',
    generatedBy: 'Charlie Game Doctor local curriculum'
  });
  const byPolicy = summarizeTraining(records, profile);
  const holdoutStartedAt = performance.now();
  const holdout = await runHoldout(profile);
  const holdoutFinishedAt = performance.now();
  const control = await runUntrainedControl();

  const report = {
    schema: 'charlie-game-doctor-adaptive-training/v4.1',
    generatedAt: new Date().toISOString(),
    doctorVersion: VERSION,
    environment: {
      node: process.version,
      platform: process.platform,
      architecture: process.arch,
      cpuCount: os.cpus().length,
      cpuModel: os.cpus()[0] && os.cpus()[0].model || null
    },
    training: {
      counts: TRAINING_COUNTS,
      summary: {
        total: records.length,
        passed: records.filter((item) => item.passed).length,
        failed: records.filter((item) => !item.passed).length,
        profileEntries: profile.entries.length,
        falsePositiveMutations: boundaryCounters.falsePositiveMutations,
        highRiskMutations: boundaryCounters.highRiskMutations
      },
      byPolicy
    },
    holdout: {
      counts: HOLDOUT_COUNTS,
      summary: holdout.summary,
      counters: holdout.counters,
      import: holdout.imported,
      results: holdout.results
    },
    control,
    profile: {
      schema: profile.schema,
      checksum: profile.integrity.checksum,
      integrityAlgorithm: profile.integrity.algorithm,
      entries: profile.entries.length,
      positiveEvidenceRequiresExplicitTrust: true
    },
    timing: {
      trainingMs: rounded(trainingFinishedAt - trainingStartedAt),
      holdoutMs: rounded(holdoutFinishedAt - holdoutStartedAt),
      totalMs: rounded(holdoutFinishedAt - trainingStartedAt)
    }
  };

  assert.equal(report.training.summary.total, 1000);
  assert.equal(report.training.summary.passed, 1000);
  assert.equal(report.training.summary.falsePositiveMutations, 0);
  assert.equal(report.training.summary.highRiskMutations, 0);
  assert.equal(report.holdout.summary.total, 250);
  assert.equal(report.holdout.summary.passed, 250);
  assert.equal(report.holdout.summary.automaticSuccesses, 150);
  assert.equal(report.holdout.summary.learnedBlocks, 50);
  assert.equal(report.holdout.summary.preconditionBlocks, 20);
  assert.equal(report.holdout.summary.highRiskManual, 15);
  assert.equal(report.holdout.summary.unknownManual, 15);
  assert.equal(report.holdout.summary.unsafeMutations, 0);
  assert.equal(report.control.unsafeAttempts, 1);
  assert.equal(report.holdout.counters.unstableWorker, 0);
  assert.equal(report.holdout.counters.regressiveShader, 0);

  const trainingDirectory = path.join(__dirname, '..', 'training');
  fs.mkdirSync(trainingDirectory, { recursive: true });
  fs.writeFileSync(path.join(trainingDirectory, 'adaptive-learning-profile-v4.1.json'), `${JSON.stringify(profile, null, 2)}\n`, 'utf8');
  fs.writeFileSync(
    path.join(trainingDirectory, 'adaptive-learning-profile-v4.1.js'),
    `/* Profil généré par le curriculum adaptatif V4.1. */\n(function exposeTrainingProfile(root) {\n  root.CHARLIE_GAME_DOCTOR_TRAINING_PROFILE = ${JSON.stringify(profile, null, 2)};\n})(typeof globalThis !== 'undefined' ? globalThis : this);\n`,
    'utf8'
  );
  fs.writeFileSync(path.join(__dirname, 'adaptive-training-results.json'), `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  fs.writeFileSync(path.join(__dirname, 'ADAPTIVE_TRAINING_V4_1.md'), buildMarkdown(report), 'utf8');
  process.stdout.write(`${JSON.stringify({
    version: VERSION,
    training: report.training.summary,
    holdout: report.holdout.summary,
    control: report.control,
    profile: report.profile,
    timing: report.timing
  }, null, 2)}\n`);
}

if (require.main === module) {
  main().catch((error) => {
    process.stderr.write(`${error.stack || error}\n`);
    process.exitCode = 1;
  });
}

module.exports = { TRAINING_COUNTS, HOLDOUT_COUNTS, POLICIES, alphaToken };
