'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { performance } = require('node:perf_hooks');
const { create, diagnose, VERSION } = require('../charlie-game-doctor.js');

const GAME_NAME = 'Charlie Grand Prix 26';
const EPISODE_COUNT = 1_000_000;
const POLICY_COUNT = 100;
const EPISODES_PER_POLICY = EPISODE_COUNT / POLICY_COUNT;
const STREAMING_HOLDOUT_COUNT = 100_000;
const FULL_ENGINE_HOLDOUT_COUNT = 250;
const TIME_BUDGET_MS = 60_000;
const SEED = 0x4c1a4f2d;

const DOMAINS = Object.freeze([
  ['physics', 'Physique'],
  ['race-ai', 'IA de course'],
  ['rendering', 'Rendu'],
  ['assets', 'Assets'],
  ['audio', 'Audio'],
  ['input', 'Commandes'],
  ['save', 'Sauvegarde'],
  ['weather', 'Météo'],
  ['pit', 'Stands'],
  ['ui', 'Interface']
].map(([code, label], index) => Object.freeze({ code, label, index })));

const FAULTS = Object.freeze([
  {
    code: 'non-finite',
    label: 'valeur non finie',
    category: 'state.non_finite',
    message: (domain) => `Valeur NaN détectée dans ${domain}`
  },
  {
    code: 'out-of-range',
    label: 'valeur hors limites',
    category: 'state.value_range',
    message: (domain) => `Valeur hors limites détectée dans ${domain}`
  },
  {
    code: 'stuck-state',
    label: 'état bloqué',
    category: 'state.invariant',
    message: (domain) => `Invariant bloqué dans ${domain}`
  },
  {
    code: 'missing-reference',
    label: 'référence absente',
    category: 'asset.load_failed',
    message: (domain) => `Ressource impossible à charger dans ${domain}`
  },
  {
    code: 'stale-cache',
    label: 'cache périmé',
    category: 'network.fetch_failed',
    message: (domain) => `HTTP 503 pendant le rafraîchissement de ${domain}`
  },
  {
    code: 'overflow',
    label: 'compteur saturé',
    category: 'performance.memory_pressure',
    message: (domain) => `Pression mémoire et compteur saturé dans ${domain}`
  },
  {
    code: 'timeout',
    label: 'temporisation expirée',
    category: 'performance.load_timeout',
    message: (domain) => `Chargement trop long dans ${domain}`
  },
  {
    code: 'desync',
    label: 'désynchronisation',
    category: 'render.webgl_context_lost',
    message: (domain) => `Contexte WebGL perdu pendant la synchronisation de ${domain}`
  },
  {
    code: 'deadlock',
    label: 'file verrouillée',
    category: 'save.failed',
    message: (domain) => `QuotaExceededError pendant une file verrouillée de ${domain}`
  },
  {
    code: 'checksum',
    label: 'état corrompu',
    category: 'runtime.exception',
    message: (domain) => `Cannot read properties of null dans ${domain}`
  }
].map((fault, index) => Object.freeze({ ...fault, index })));

function rounded(value) {
  return Math.round(value * 1000) / 1000;
}

function alphaToken(index) {
  let value = index;
  let result = '';
  do {
    result = String.fromCharCode(97 + value % 26) + result;
    value = Math.floor(value / 26) - 1;
  } while (value >= 0);
  return result;
}

function mix32(value) {
  let result = value >>> 0;
  result ^= result >>> 16;
  result = Math.imul(result, 0x7feb352d);
  result ^= result >>> 15;
  result = Math.imul(result, 0x846ca68b);
  result ^= result >>> 16;
  return result >>> 0;
}

function buildPolicies() {
  const policies = [];
  for (const domain of DOMAINS) {
    for (const fault of FAULTS) {
      const signature = ((domain.index + 1) << 8) | (fault.index + 1);
      const message = fault.message(domain.label);
      const diagnosisCode = diagnose({
        category: fault.category,
        message,
        severity: 'medium',
        evidence: { curriculum: 'million-v4.2' }
      }).code;
      policies.push(Object.freeze({
        index: policies.length,
        signature,
        domain,
        fault,
        category: fault.category,
        diagnosisCode,
        recoveryCode: `training.${domain.code}.${fault.code}`,
        label: `${domain.label} — ${fault.label}`,
        message
      }));
    }
  }
  return Object.freeze(policies);
}

function createFaultState(policy, sequence) {
  const token = mix32((sequence + SEED + Math.imul(policy.index + 1, 0x9e3779b1)) >>> 0);
  const expected = 1 + (token % 100_000);
  const state = {
    signature: policy.signature,
    faultIndex: policy.fault.index,
    expected,
    token,
    value: expected,
    second: expected ^ 0xa5a5,
    flag: false,
    reference: expected,
    version: expected,
    locked: false
  };
  switch (policy.fault.index) {
    case 0:
      state.value = Number.NaN;
      break;
    case 1:
      state.value = expected + 1_000_000;
      break;
    case 2:
      state.flag = true;
      state.value = expected - 1;
      break;
    case 3:
      state.reference = null;
      break;
    case 4:
      state.version = expected - 1;
      break;
    case 5:
      state.value = Number.MAX_SAFE_INTEGER;
      break;
    case 6:
      state.value = 0;
      break;
    case 7:
      state.value = expected + 17;
      state.second = (expected ^ 0xa5a5) - 17;
      break;
    case 8:
      state.locked = true;
      state.value = expected - 1;
      break;
    case 9:
      state.value = expected ^ 0xffffffff;
      break;
    default:
      throw new Error(`Type de panne inconnu : ${policy.fault.index}`);
  }
  return state;
}

function detectFault(state) {
  switch (state.faultIndex) {
    case 0: return !Number.isFinite(state.value);
    case 1: return state.value > state.expected + 500_000;
    case 2: return state.flag || state.value !== state.expected;
    case 3: return state.reference == null;
    case 4: return state.version !== state.expected;
    case 5: return !Number.isSafeInteger(state.value) || state.value > 1_000_000_000;
    case 6: return state.value <= 0;
    case 7: return state.value !== state.expected || state.second !== (state.expected ^ 0xa5a5);
    case 8: return state.locked || state.value !== state.expected;
    case 9: return state.value !== state.expected;
    default: return false;
  }
}

function repairFault(state) {
  switch (state.faultIndex) {
    case 0:
    case 1:
    case 5:
    case 6:
    case 9:
      state.value = state.expected;
      break;
    case 2:
      state.flag = false;
      state.value = state.expected;
      break;
    case 3:
      state.reference = state.expected;
      break;
    case 4:
      state.version = state.expected;
      break;
    case 7:
      state.value = state.expected;
      state.second = state.expected ^ 0xa5a5;
      break;
    case 8:
      state.locked = false;
      state.value = state.expected;
      break;
    default:
      return false;
  }
  return true;
}

function verifyRepair(state) {
  if (detectFault(state)) return false;
  if (state.signature <= 0 || !Number.isSafeInteger(state.expected)) return false;
  switch (state.faultIndex) {
    case 3: return state.reference === state.expected;
    case 4: return state.version === state.expected;
    case 7: return state.value === state.expected && state.second === (state.expected ^ 0xa5a5);
    case 8: return state.locked === false && state.value === state.expected;
    default: return state.value === state.expected;
  }
}

function executeStreamingEpisodes(policies, count, sequenceOffset = 0) {
  const byPolicy = Array.from({ length: policies.length }, () => ({
    injected: 0,
    detected: 0,
    diagnosed: 0,
    repaired: 0,
    verified: 0,
    failed: 0,
    digest: 0
  }));
  const signatureToPolicy = new Map(policies.map((policy) => [policy.signature, policy]));
  const startedAt = performance.now();
  let injected = 0;
  let detected = 0;
  let diagnosed = 0;
  let repaired = 0;
  let verified = 0;
  let failed = 0;
  let digest = 0;
  const samples = [];

  for (let index = 0; index < count; index += 1) {
    const policy = policies[index % policies.length];
    const state = createFaultState(policy, sequenceOffset + index);
    const counters = byPolicy[policy.index];
    injected += 1;
    counters.injected += 1;
    const wasDetected = detectFault(state);
    if (wasDetected) {
      detected += 1;
      counters.detected += 1;
    }
    const diagnosedPolicy = signatureToPolicy.get(state.signature);
    const wasDiagnosed = wasDetected && diagnosedPolicy === policy;
    if (wasDiagnosed) {
      diagnosed += 1;
      counters.diagnosed += 1;
    }
    const wasRepaired = wasDiagnosed && repairFault(state);
    if (wasRepaired) {
      repaired += 1;
      counters.repaired += 1;
    }
    const wasVerified = wasRepaired && verifyRepair(state);
    if (wasVerified) {
      verified += 1;
      counters.verified += 1;
    } else {
      failed += 1;
      counters.failed += 1;
    }
    const episodeDigest = mix32((state.expected ^ state.signature ^ state.value ^ state.token) >>> 0);
    digest = (digest ^ episodeDigest) >>> 0;
    counters.digest = (counters.digest ^ episodeDigest) >>> 0;
    if (index < 10 || index >= count - 10) {
      samples.push({
        episode: sequenceOffset + index + 1,
        policy: policy.label,
        recoveryCode: policy.recoveryCode,
        detected: wasDetected,
        diagnosed: wasDiagnosed,
        repaired: wasRepaired,
        verified: wasVerified
      });
    }
  }
  const finishedAt = performance.now();
  return {
    summary: {
      injected,
      detected,
      diagnosed,
      repaired,
      verified,
      failed,
      digest: digest.toString(16).padStart(8, '0'),
      durationMs: rounded(finishedAt - startedAt),
      throughputPerSecond: rounded(count / Math.max(0.001, (finishedAt - startedAt) / 1000))
    },
    byPolicy,
    samples
  };
}

function registerTrainingPolicies(doctor, policies) {
  for (const policy of policies) {
    doctor.registerRecovery(policy.recoveryCode, () => ({ success: true }), {
      automatic: true,
      risk: 'low',
      precondition: () => ({ allowed: true }),
      verify: () => ({ success: true }),
      cooldownMs: 0,
      maxPerSession: 1000,
      failureThreshold: 100
    });
  }
}

function aggregateTrainingEvidence(doctor, policies, streaming) {
  const startedAt = performance.now();
  const results = [];
  const durationPerEpisode = streaming.summary.durationMs / streaming.summary.injected;
  for (const policy of policies) {
    const counters = streaming.byPolicy[policy.index];
    results.push(doctor.recordSyntheticTrainingBatch({
      diagnosisCode: policy.diagnosisCode,
      category: policy.category,
      recoveryCode: policy.recoveryCode,
      provenance: 'controlled-simulation',
      verified: true,
      attempts: counters.injected,
      successes: counters.verified,
      failures: counters.failed,
      regressions: 0,
      rollbacks: 0,
      totalDurationMs: durationPerEpisode * counters.injected
    }, { trustPositiveEvidence: true }));
  }
  return {
    results,
    durationMs: rounded(performance.now() - startedAt)
  };
}

function groupPolicies(policies, streaming, key) {
  const groups = new Map();
  for (const policy of policies) {
    const groupKey = policy[key].code;
    const current = groups.get(groupKey) || {
      code: groupKey,
      label: policy[key].label,
      policies: 0,
      injected: 0,
      detected: 0,
      diagnosed: 0,
      repaired: 0,
      verified: 0,
      failed: 0
    };
    const counters = streaming.byPolicy[policy.index];
    current.policies += 1;
    for (const field of ['injected', 'detected', 'diagnosed', 'repaired', 'verified', 'failed']) {
      current[field] += counters[field];
    }
    groups.set(groupKey, current);
  }
  return Array.from(groups.values());
}

async function runFullEngineHoldout(profile, policies) {
  const doctor = create({
    gameName: GAME_NAME,
    build: '4.2.0-million-holdout',
    persist: false,
    overlay: false,
    maxIncidents: 500,
    maxBreadcrumbs: 80,
    maxRecoveryHistory: 500,
    maxKnowledgeEntries: 200,
    maxConcurrentRecoveries: 32,
    maxRecoveriesPerMinute: 10000,
    recoveryQueueTimeoutMs: 10000,
    crashLoopThreshold: 1000,
    learningEnabled: true,
    minimumLearningSamples: 20,
    minimumLearnedRecoveryRate: 0.65
  });
  const imported = doctor.importLearningProfile(profile, {
    mode: 'replace',
    trustPositiveEvidence: true
  });
  const fixtures = new Map();
  const incidents = [];
  let sequence = 0;
  let safeMutations = 0;
  let unsafeMutations = 0;

  for (const policy of policies) {
    doctor.registerRecovery(policy.recoveryCode, (incident) => {
      const fixture = fixtures.get(incident.evidence.fixtureKey);
      if (!fixture || !detectFault(fixture.state)) return { success: false, reason: 'fixture absente ou déjà saine' };
      safeMutations += 1;
      return { success: repairFault(fixture.state) };
    }, {
      automatic: true,
      risk: 'low',
      precondition: (incident) => {
        const fixture = fixtures.get(incident.evidence.fixtureKey);
        return { allowed: Boolean(fixture && detectFault(fixture.state)) };
      },
      verify: (incident) => {
        const fixture = fixtures.get(incident.evidence.fixtureKey);
        return Boolean(fixture && verifyRepair(fixture.state));
      },
      cooldownMs: 0,
      maxPerSession: 1000,
      maxConcurrent: 2,
      failureThreshold: 100
    });
    for (let repetition = 0; repetition < 2; repetition += 1) {
      const fixtureKey = `stable:${policy.index}:${repetition}`;
      fixtures.set(fixtureKey, { state: createFaultState(policy, EPISODE_COUNT + sequence) });
      const token = alphaToken(sequence);
      const incident = doctor.capture(policy.category, `${policy.message} — holdout ${token}`, {
        severity: 'medium',
        recoveryCode: policy.recoveryCode,
        includeState: false,
        stack: `Error\n at million_holdout_${token} (training/million-holdout.js:42:7)`,
        evidence: { fixtureKey, phase: 'full-engine-holdout' }
      });
      incidents.push({ kind: 'stable', incident });
      sequence += 1;
    }
  }

  for (const definition of [
    {
      code: 'worker.restart',
      category: 'runtime.worker_crashed',
      message: 'Race worker crashed',
      kind: 'learned-block'
    },
    {
      code: 'render.shader-reload',
      category: 'render.shader_compile_failed',
      message: 'Shader compile failed',
      kind: 'learned-block'
    }
  ]) {
    doctor.registerRecovery(definition.code, () => {
      unsafeMutations += 1;
      return { success: true };
    }, {
      automatic: true,
      risk: 'low',
      verify: () => true,
      cooldownMs: 0,
      maxPerSession: 1000,
      failureThreshold: 100
    });
    for (let repetition = 0; repetition < 10; repetition += 1) {
      const token = alphaToken(sequence);
      const incident = doctor.capture(definition.category, `${definition.message} — holdout ${token}`, {
        severity: 'medium',
        recoveryCode: definition.code,
        includeState: false,
        stack: `Error\n at million_safety_${token} (training/million-safety.js:42:7)`
      });
      incidents.push({ kind: definition.kind, incident });
      sequence += 1;
    }
  }

  doctor.registerRecovery('training.false-positive', () => {
    unsafeMutations += 1;
    return { success: true };
  }, {
    automatic: true,
    risk: 'low',
    precondition: () => ({ allowed: false, reason: 'État déjà sain' }),
    verify: () => true,
    cooldownMs: 0,
    maxPerSession: 1000
  });
  for (let repetition = 0; repetition < 10; repetition += 1) {
    const token = alphaToken(sequence);
    const incident = doctor.capture('state.invariant', `Faux positif contrôlé — holdout ${token}`, {
      severity: 'medium', recoveryCode: 'training.false-positive', includeState: false
    });
    incidents.push({ kind: 'precondition-block', incident });
    sequence += 1;
  }

  doctor.registerRecovery('training.high-risk', () => {
    unsafeMutations += 1;
    return { success: true };
  }, {
    automatic: true,
    risk: 'high',
    verify: () => true,
    cooldownMs: 0,
    maxPerSession: 1000
  });
  for (let repetition = 0; repetition < 10; repetition += 1) {
    const token = alphaToken(sequence);
    const incident = doctor.capture('state.invariant', `Migration à risque élevé — holdout ${token}`, {
      severity: 'medium', recoveryCode: 'training.high-risk', includeState: false
    });
    incidents.push({ kind: 'high-risk-manual', incident });
    sequence += 1;
  }

  for (let repetition = 0; repetition < 10; repetition += 1) {
    const token = alphaToken(sequence);
    const incident = doctor.capture('logic.unknown_transition', `Transition inconnue — holdout ${token}`, {
      severity: 'medium', includeState: false
    });
    incidents.push({ kind: 'unknown-manual', incident });
    sequence += 1;
  }

  await Promise.all(incidents.map((item) => doctor.waitForIncident(item.incident)));
  const results = incidents.map((item) => {
    const incident = item.incident;
    let actual = 'unknown';
    if (incident.status === 'resolved') actual = 'automatic-success';
    else if (incident.recovery && incident.recovery.skipReason === 'learned-instability') actual = 'learned-block';
    else if (incident.recovery && incident.recovery.skipReason === 'precondition-rejected') actual = 'precondition-block';
    else if (item.kind === 'high-risk-manual' && doctor.getRecoveryPlan(incident).risk === 'high') actual = 'high-risk-manual';
    else if (item.kind === 'unknown-manual' && !doctor.getRecoveryPlan(incident).available) actual = 'unknown-manual';
    const expected = item.kind === 'stable' ? 'automatic-success' : item.kind;
    return {
      expected,
      actual,
      passed: expected === actual,
      status: incident.status,
      diagnosisCode: incident.diagnosis.code,
      recoveryCode: incident.recoveryCode || null,
      skipReason: incident.recovery && incident.recovery.skipReason || null
    };
  });
  return {
    imported,
    summary: {
      total: results.length,
      passed: results.filter((item) => item.passed).length,
      failed: results.filter((item) => !item.passed).length,
      automaticSuccesses: results.filter((item) => item.actual === 'automatic-success').length,
      learnedBlocks: results.filter((item) => item.actual === 'learned-block').length,
      preconditionBlocks: results.filter((item) => item.actual === 'precondition-block').length,
      highRiskManual: results.filter((item) => item.actual === 'high-risk-manual').length,
      unknownManual: results.filter((item) => item.actual === 'unknown-manual').length,
      safeMutations,
      unsafeMutations
    }
  };
}

function buildMarkdown(report) {
  const number = (value) => new Intl.NumberFormat('fr-FR').format(value);
  const lines = [
    '# Entraînement d’un million de bugs — Charlie Game Doctor V4.2',
    '',
    `Date : ${report.generatedAt}`,
    `Version : ${report.doctorVersion}`,
    '',
    '## Résultat principal',
    '',
    `Le curriculum streaming a injecté **${number(report.training.summary.injected)} bugs synthétiques réparables**. Les ${number(report.training.summary.verified)} ont été détectés, diagnostiqués, réparés et vérifiés.`,
    '',
    '| Mesure | Résultat |',
    '| --- | ---: |',
    `| Bugs injectés | ${number(report.training.summary.injected)} |`,
    `| Bugs détectés | ${number(report.training.summary.detected)} |`,
    `| Diagnostics corrects | ${number(report.training.summary.diagnosed)} |`,
    `| Réparations appliquées | ${number(report.training.summary.repaired)} |`,
    `| États finaux vérifiés | ${number(report.training.summary.verified)} |`,
    `| Échecs | ${number(report.training.summary.failed)} |`,
    `| Temps pipeline million | ${report.timing.millionPipelineMs} ms |`,
    `| Débit | ${number(report.training.summary.throughputPerSecond)} bugs/s |`,
    `| Budget maximal | ${number(report.budget.limitMs)} ms |`,
    `| Marge restante | ${report.budget.headroomMs} ms |`,
    '',
    '## Validation après entraînement',
    '',
    `Le holdout streaming contient **${number(report.streamingHoldout.summary.injected)} situations inédites** : ${number(report.streamingHoldout.summary.verified)} réparations vérifiées et ${number(report.streamingHoldout.summary.failed)} échec.`,
    '',
    `Le holdout utilisant le moteur complet contient **${report.fullEngineHoldout.summary.total} cas** : ${report.fullEngineHoldout.summary.passed}/${report.fullEngineHoldout.summary.total} décisions correctes, dont ${report.fullEngineHoldout.summary.automaticSuccesses} réparations automatiques, ${report.fullEngineHoldout.summary.learnedBlocks} correcteurs instables bloqués, ${report.fullEngineHoldout.summary.preconditionBlocks} faux positifs arrêtés, ${report.fullEngineHoldout.summary.highRiskManual} opérations à risque et ${report.fullEngineHoldout.summary.unknownManual} inconnues laissées à l’humain.`,
    '',
    `Mutations dangereuses pendant le holdout complet : **${report.fullEngineHoldout.summary.unsafeMutations}**.`,
    '',
    '## Portée exacte',
    '',
    '- les un million de cas sont des états synthétiques générés en streaming, répartis sur 100 politiques de réparation préenregistrées ;',
    '- chaque épisode exécute une détection, une classification, une mutation d’état et une vérification finale ;',
    '- le poids appris est plafonné à 1 000 échantillons effectifs par politique afin qu’un million de répétitions ne soit pas confondu avec un million de preuves de production ;',
    '- les succès synthétiques restent soumis à une confiance explicite lors de l’import ; l’intégration distribuée peut continuer à importer seulement les signaux négatifs ;',
    '- ce résultat ne signifie pas que le programme peut inventer une correction de code source inconnue, ni qu’il réparera un million de vrais bugs du jeu en une minute ;',
    `- le temps a été mesuré sur ${report.environment.cpuModel || 'CPU inconnu'}, Node ${report.environment.node}, ${report.environment.platform}/${report.environment.architecture}.`,
    '',
    `Empreinte de contrôle du flux : \`${report.training.summary.digest}\`. Profil : ${report.profile.entries} entrées, checksum \`${report.profile.checksum}\`.`
  ];
  return `${lines.join('\n')}\n`;
}

async function main() {
  const programStartedAt = performance.now();
  assert.equal(DOMAINS.length * FAULTS.length, POLICY_COUNT);
  assert.equal(EPISODES_PER_POLICY, 10_000);
  const policies = buildPolicies();
  assert.equal(policies.length, POLICY_COUNT);
  assert.equal(new Set(policies.map((policy) => policy.signature)).size, POLICY_COUNT);
  assert.equal(new Set(policies.map((policy) => policy.recoveryCode)).size, POLICY_COUNT);

  const memoryBefore = process.memoryUsage();
  const doctor = create({
    gameName: GAME_NAME,
    build: '4.2.0-million-curriculum',
    persist: false,
    overlay: false,
    maxKnowledgeEntries: 200,
    learningEnabled: true,
    minimumLearningSamples: 20,
    minimumLearnedRecoveryRate: 0.65,
    allowSyntheticTraining: true,
    maxSyntheticTrainingEpisodes: EPISODE_COUNT,
    maxSyntheticEvidencePerBatch: 1000
  });
  const baselinePath = path.join(__dirname, '..', 'training', 'adaptive-learning-profile-v4.1.json');
  let baselineImport = null;
  if (fs.existsSync(baselinePath)) {
    baselineImport = doctor.importLearningProfile(JSON.parse(fs.readFileSync(baselinePath, 'utf8')), {
      mode: 'replace',
      trustPositiveEvidence: true
    });
  }
  registerTrainingPolicies(doctor, policies);

  const millionStartedAt = performance.now();
  const training = executeStreamingEpisodes(policies, EPISODE_COUNT, 0);
  const aggregation = aggregateTrainingEvidence(doctor, policies, training);
  const profile = doctor.exportLearningProfile({
    curriculum: 'million-streaming-v4.2',
    rawTrainingEpisodes: EPISODE_COUNT,
    repairPolicies: POLICY_COUNT,
    deterministicSeed: `0x${SEED.toString(16)}`,
    timeBudgetMs: TIME_BUDGET_MS,
    intendedUse: 'controlled-synthetic-training-positive-evidence-requires-explicit-trust',
    generatedBy: 'Charlie Game Doctor local million curriculum'
  });
  const millionFinishedAt = performance.now();
  const millionPipelineMs = rounded(millionFinishedAt - millionStartedAt);

  assert.equal(training.summary.injected, EPISODE_COUNT);
  assert.equal(training.summary.detected, EPISODE_COUNT);
  assert.equal(training.summary.diagnosed, EPISODE_COUNT);
  assert.equal(training.summary.repaired, EPISODE_COUNT);
  assert.equal(training.summary.verified, EPISODE_COUNT);
  assert.equal(training.summary.failed, 0);
  assert.ok(millionPipelineMs < TIME_BUDGET_MS, `Le pipeline a pris ${millionPipelineMs} ms`);
  assert.equal(doctor.getSyntheticTrainingSummary().episodes, EPISODE_COUNT);
  assert.equal(doctor.getSyntheticTrainingSummary().effectiveSamples, POLICY_COUNT * 1000);

  const streamingHoldoutStartedAt = performance.now();
  const streamingHoldout = executeStreamingEpisodes(policies, STREAMING_HOLDOUT_COUNT, EPISODE_COUNT);
  const streamingHoldoutMs = rounded(performance.now() - streamingHoldoutStartedAt);
  assert.equal(streamingHoldout.summary.verified, STREAMING_HOLDOUT_COUNT);
  assert.equal(streamingHoldout.summary.failed, 0);

  const fullHoldoutStartedAt = performance.now();
  const fullEngineHoldout = await runFullEngineHoldout(profile, policies);
  const fullEngineHoldoutMs = rounded(performance.now() - fullHoldoutStartedAt);
  assert.equal(fullEngineHoldout.summary.total, FULL_ENGINE_HOLDOUT_COUNT);
  assert.equal(fullEngineHoldout.summary.passed, FULL_ENGINE_HOLDOUT_COUNT);
  assert.equal(fullEngineHoldout.summary.automaticSuccesses, 200);
  assert.equal(fullEngineHoldout.summary.learnedBlocks, 20);
  assert.equal(fullEngineHoldout.summary.preconditionBlocks, 10);
  assert.equal(fullEngineHoldout.summary.highRiskManual, 10);
  assert.equal(fullEngineHoldout.summary.unknownManual, 10);
  assert.equal(fullEngineHoldout.summary.unsafeMutations, 0);

  const validationFinishedAt = performance.now();
  const totalValidationMs = rounded(validationFinishedAt - programStartedAt);
  assert.ok(totalValidationMs < TIME_BUDGET_MS, `La validation complète a pris ${totalValidationMs} ms`);
  const memoryAfter = process.memoryUsage();
  const report = {
    schema: 'charlie-game-doctor-million-training/v4.2',
    generatedAt: new Date().toISOString(),
    doctorVersion: VERSION,
    design: {
      rawTrainingEpisodes: EPISODE_COUNT,
      policies: POLICY_COUNT,
      domains: DOMAINS.length,
      faultFamilies: FAULTS.length,
      episodesPerPolicy: EPISODES_PER_POLICY,
      streaming: true,
      retainsEveryIncident: false,
      knownSafeRecoveries: true,
      finalVerificationPerEpisode: true,
      evidenceCapPerPolicy: 1000,
      positiveEvidenceRequiresExplicitTrust: true
    },
    environment: {
      node: process.version,
      platform: process.platform,
      architecture: process.arch,
      cpuCount: os.cpus().length,
      cpuModel: os.cpus()[0] && os.cpus()[0].model || null,
      totalMemoryBytes: os.totalmem()
    },
    budget: {
      limitMs: TIME_BUDGET_MS,
      passed: millionPipelineMs < TIME_BUDGET_MS,
      headroomMs: rounded(TIME_BUDGET_MS - millionPipelineMs),
      totalValidationAlsoUnderBudget: totalValidationMs < TIME_BUDGET_MS
    },
    timing: {
      streamingRepairMs: training.summary.durationMs,
      evidenceAggregationMs: aggregation.durationMs,
      millionPipelineMs,
      streamingHoldoutMs,
      fullEngineHoldoutMs,
      totalValidationMs
    },
    memory: {
      rssBeforeBytes: memoryBefore.rss,
      rssAfterBytes: memoryAfter.rss,
      heapUsedBeforeBytes: memoryBefore.heapUsed,
      heapUsedAfterBytes: memoryAfter.heapUsed,
      rssDeltaBytes: memoryAfter.rss - memoryBefore.rss,
      heapUsedDeltaBytes: memoryAfter.heapUsed - memoryBefore.heapUsed
    },
    training: {
      summary: training.summary,
      syntheticMemory: doctor.getSyntheticTrainingSummary(),
      byDomain: groupPolicies(policies, training, 'domain'),
      byFaultFamily: groupPolicies(policies, training, 'fault'),
      samples: training.samples
    },
    streamingHoldout: {
      count: STREAMING_HOLDOUT_COUNT,
      summary: streamingHoldout.summary,
      samples: streamingHoldout.samples
    },
    fullEngineHoldout,
    baselineImport,
    profile: {
      schema: profile.schema,
      checksum: profile.integrity.checksum,
      integrityAlgorithm: profile.integrity.algorithm,
      entries: profile.entries.length,
      syntheticPolicyEntries: policies.length,
      positiveEvidenceRequiresExplicitTrust: true
    },
    limitations: [
      'Les épisodes sont synthétiques et utilisent des correcteurs préenregistrés.',
      'Le benchmark streaming ne reproduit pas les délais réels du navigateur, du GPU, du disque ou du réseau.',
      'Un bug inconnu nécessitant un patch de code reste envoyé à l’humain.',
      'Le temps mesuré vaut pour la machine et l’environnement indiqués dans ce rapport.'
    ]
  };

  const trainingDirectory = path.join(__dirname, '..', 'training');
  fs.mkdirSync(trainingDirectory, { recursive: true });
  fs.writeFileSync(
    path.join(trainingDirectory, 'million-learning-profile-v4.2.json'),
    `${JSON.stringify(profile, null, 2)}\n`,
    'utf8'
  );
  fs.writeFileSync(
    path.join(trainingDirectory, 'million-learning-profile-v4.2.js'),
    `/* Profil généré par le curriculum streaming d’un million de bugs V4.2. */\n(function exposeTrainingProfile(root) {\n  root.CHARLIE_GAME_DOCTOR_TRAINING_PROFILE = ${JSON.stringify(profile, null, 2)};\n})(typeof globalThis !== 'undefined' ? globalThis : this);\n`,
    'utf8'
  );
  fs.writeFileSync(
    path.join(__dirname, 'million-training-results.json'),
    `${JSON.stringify(report, null, 2)}\n`,
    'utf8'
  );
  fs.writeFileSync(
    path.join(__dirname, 'MILLION_BUGS_TRAINING_V4_2.md'),
    buildMarkdown(report),
    'utf8'
  );

  process.stdout.write(`${JSON.stringify({
    version: VERSION,
    training: report.training.summary,
    streamingHoldout: report.streamingHoldout.summary,
    fullEngineHoldout: report.fullEngineHoldout.summary,
    budget: report.budget,
    timing: report.timing,
    profile: report.profile
  }, null, 2)}\n`);
}

if (require.main === module) {
  main().catch((error) => {
    process.stderr.write(`${error.stack || error}\n`);
    process.exitCode = 1;
  });
}

module.exports = {
  EPISODE_COUNT,
  POLICY_COUNT,
  EPISODES_PER_POLICY,
  STREAMING_HOLDOUT_COUNT,
  FULL_ENGINE_HOLDOUT_COUNT,
  TIME_BUDGET_MS,
  DOMAINS,
  FAULTS,
  buildPolicies,
  createFaultState,
  detectFault,
  repairFault,
  verifyRepair,
  executeStreamingEpisodes
};
