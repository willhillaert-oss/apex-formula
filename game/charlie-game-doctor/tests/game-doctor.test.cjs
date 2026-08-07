'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { create, diagnose, compareReports, safeClone, VERSION } = require('../charlie-game-doctor.js');

test('expose une version et crée un docteur sans navigateur', () => {
  assert.equal(VERSION, '4.2.0');
  const doctor = create({ overlay: false, persist: false });
  assert.equal(doctor.started, false);
  assert.equal(doctor.start().started, true);
  doctor.stop();
});

test('borne les réglages invalides avant qu’ils puissent déstabiliser le jeu', () => {
  const malformed = create('configuration-invalide');
  assert.equal(malformed.config.gameName, 'Jeu');
  const malformedNested = create({ autoRecovery: 'non', metadata: ['non'] });
  assert.equal(malformedNested.config.autoRecovery.assetRetry, true);
  assert.deepEqual(malformedNested.config.metadata, {});
  const doctor = create({
    overlay: false,
    persist: false,
    maxIncidents: -50,
    maxStateNodes: Number.NaN,
    stateCheckMs: 0,
    maxMonitoringOverheadMs: -4,
    memoryPressureRatio: 12,
    minimumReleaseScore: 900,
    inboxMinSeverity: 'impossible'
  });
  assert.equal(doctor.config.maxIncidents, 1);
  assert.equal(doctor.config.maxStateNodes, 2500);
  assert.equal(doctor.config.stateCheckMs, 1);
  assert.equal(doctor.config.maxMonitoringOverheadMs, 0.1);
  assert.equal(doctor.config.memoryPressureRatio, 1);
  assert.equal(doctor.config.minimumReleaseScore, 100);
  assert.equal(doctor.config.inboxMinSeverity, 'medium');
  doctor.capture('doctor.first', 'Premier', { severity: 'info', route: false });
  doctor.capture('doctor.second', 'Second', { severity: 'info', route: false });
  assert.equal(doctor.store.items.length, 1);
  doctor.registerRecovery('invalid-options', () => true, {
    timeoutMs: Number.NaN,
    stabilityWindowMs: -1,
    stabilityChecks: 999,
    failureThreshold: 0,
    maxPerSession: -3
  });
  const recovery = doctor.recoveries.get('invalid-options');
  assert.equal(recovery.timeoutMs, 5000);
  assert.equal(recovery.stabilityWindowMs, 0);
  assert.equal(recovery.stabilityChecks, 20);
  assert.equal(recovery.failureThreshold, 1);
  assert.equal(recovery.maxPerSession, 1);
});

test('règle automatiquement un bug doté d’une récupération sûre', async () => {
  const state = { broken: true };
  const doctor = create({ overlay: false, persist: false, getState: () => state });
  doctor.registerRecovery('game.fixable', () => { state.broken = false; return true; }, {
    automatic: true,
    cooldownMs: 0,
    maxPerSession: 1
  });
  const incident = doctor.capture('game.fixable', 'Panne récupérable', { severity: 'high' });
  await doctor.waitForIncident(incident);
  assert.equal(state.broken, false);
  assert.equal(incident.status, 'resolved');
  assert.equal(incident.resolution.mode, 'automatic');
  assert.equal(doctor.getUnresolvedIssues().length, 0);
});

test('envoie un bug non récupérable dans la boîte spéciale avec explication et correction', async () => {
  const delivered = [];
  const doctor = create({
    overlay: false,
    persist: false,
    onUnresolved: (issue) => delivered.push(issue)
  });
  const incident = doctor.capture(
    'runtime.exception',
    "Cannot read properties of undefined (reading 'speed')",
    { severity: 'high', stack: 'TypeError\n at updateCar (race.js:42:9)' }
  );
  await doctor.waitForIncident(incident);
  const issues = doctor.getUnresolvedIssues();
  assert.equal(incident.status, 'unresolved');
  assert.equal(issues.length, 1);
  assert.match(issues[0].whatItMeans.explanation, /initialisation/i);
  assert.ok(issues[0].howToFix.length >= 1);
  assert.match(issues[0].location.source, /race\.js/);
  assert.equal(delivered.length, 1);
});

test('route une correction automatique échouée vers la boîte à corriger', async () => {
  const doctor = create({ overlay: false, persist: false });
  doctor.registerRecovery('game.failed-fix', () => { throw new Error('réparation refusée'); }, {
    automatic: true,
    cooldownMs: 0
  });
  const incident = doctor.capture('game.failed-fix', 'Bug avec récupération défaillante', { severity: 'high' });
  await doctor.waitForIncident(incident);
  assert.equal(incident.status, 'unresolved');
  assert.equal(incident.issue.automaticRecovery.attempted, true);
  assert.match(incident.issue.whatItMeans.explanation, /échoué/i);
});

test('traite un résultat structuré success false comme un échec réel', async () => {
  const doctor = create({ overlay: false, persist: false });
  doctor.registerRecovery('game.structured-failure', () => ({
    success: false,
    reason: 'Le serveur refuse la reprise de session'
  }), {
    automatic: true,
    cooldownMs: 0
  });
  const incident = doctor.capture('game.structured-failure', 'Reprise impossible', { severity: 'high' });
  await doctor.waitForIncident(incident);
  assert.equal(incident.status, 'unresolved');
  assert.equal(incident.recovery.success, false);
  assert.match(incident.recovery.error, /serveur refuse/i);
});

test('refuse de déclarer réglée une récupération dont la vérification échoue', async () => {
  const state = { value: -1 };
  const doctor = create({ overlay: false, persist: false });
  doctor.registerRecovery('game.unverified', () => { state.value = -2; return true; }, {
    automatic: true,
    verify: () => state.value >= 0,
    cooldownMs: 0
  });
  const incident = doctor.capture('game.unverified', 'Valeur invalide', { severity: 'high' });
  await doctor.waitForIncident(incident);
  assert.equal(incident.recovery.verified, false);
  assert.equal(incident.status, 'unresolved');
  assert.equal(doctor.getUnresolvedIssues().length, 1);
});

test('ne place pas une simple information dans la boîte des bugs', async () => {
  const doctor = create({ overlay: false, persist: false });
  const incident = doctor.capture('doctor.info', 'Information', { severity: 'info' });
  await doctor.waitForIncident(incident);
  assert.equal(incident.status, 'observed');
  assert.equal(doctor.getUnresolvedIssues().length, 0);
});

test('contrôle un watcher et un invariant dès le premier passage', () => {
  const state = { fuel: -4, lap: 9, totalLaps: 5 };
  const watcherDoctor = create({ overlay: false, persist: false, getState: () => state });
  watcherDoctor.watchValue('fuel', () => state.fuel, { min: 0, max: 110 });
  watcherDoctor.checkWatchers();
  assert.equal(watcherDoctor.store.items[0].category, 'state.value_range');

  const invariantDoctor = create({ overlay: false, persist: false, getState: () => state });
  invariantDoctor.addInvariant('lap', (current) => current.lap <= current.totalLaps || { lap: current.lap });
  invariantDoctor.checkInvariants();
  assert.equal(invariantDoctor.store.items[0].category, 'state.invariant');
});

test('déduplique les incidents identiques et incrémente le compteur', () => {
  const doctor = create({ overlay: false, persist: false, getState: () => ({ lap: 2 }) });
  const first = doctor.capture('runtime.exception', 'Boom', { stack: 'Error: Boom\n at race.js:10:2' });
  const second = doctor.capture('runtime.exception', 'Boom', { stack: 'Error: Boom\n at race.js:10:2' });
  assert.equal(first.id, second.id);
  assert.equal(second.count, 2);
  assert.equal(doctor.store.items.length, 1);
});

test('diagnostique une référence nulle', () => {
  const result = diagnose({ category: 'runtime.exception', message: 'Cannot read properties of undefined (reading speed)', severity: 'high' });
  assert.equal(result.code, 'js.null_reference');
  assert.ok(result.confidence > 0.9);
});

test('applique la gravité du diagnostic lorsqu’elle n’est pas fournie', () => {
  const doctor = create({ overlay: false, persist: false });
  const incident = doctor.capture('runtime.exception', 'Cannot read properties of undefined (reading speed)', { includeState: false });
  assert.equal(incident.severity, 'high');
});

test('détecte NaN dans un état imbriqué', () => {
  const state = { car: { physics: { speed: Number.NaN } } };
  const doctor = create({ overlay: false, persist: false, getState: () => state });
  doctor.checkState();
  assert.equal(doctor.store.items.length, 1);
  assert.equal(doctor.store.items[0].category, 'state.non_finite');
  assert.equal(doctor.store.items[0].evidence.anomalies[0].path, '$.car.physics.speed');
});

test('safeClone supporte les cycles et nombres non finis', () => {
  const value = { n: Infinity };
  value.self = value;
  const clone = safeClone(value);
  assert.equal(clone.n, '[Infinity]');
  assert.equal(clone.self, '[Circular]');
});

test('masque les secrets dans les preuves et les URL', () => {
  const clone = safeClone({
    password: 'ultra-secret',
    clientSecret: 'client-secret-value',
    nested: { apiKey: 'sk-abcdefghijklmnop' },
    request: 'Bearer abc.def.ghi',
    url: 'https://game.test/save?token=private-token&lap=4'
  });
  const serialized = JSON.stringify(clone);
  assert.equal(clone.password, '[REDACTED]');
  assert.equal(clone.clientSecret, '[REDACTED]');
  assert.equal(clone.nested.apiKey, '[REDACTED]');
  assert.doesNotMatch(serialized, /ultra-secret|client-secret-value|abcdefghijklmnop|abc\.def\.ghi|private-token/);
  assert.match(serialized, /REDACTED/);
});

test('annule une correction transactionnelle dont la vérification échoue', async () => {
  const state = { value: 4, sessionToken: 'secret-that-must-survive-rollback' };
  const doctor = create({ overlay: false, persist: false, crashLoopThreshold: 99 });
  doctor.registerRecovery('physics.transaction', () => {
    state.value = 999;
    state.sessionToken = 'mutated';
    return true;
  }, {
    automatic: true,
    transactional: true,
    snapshot: () => state,
    rollback: (snapshot) => { Object.assign(state, snapshot); return true; },
    verifyRollback: (snapshot) => state.value === snapshot.value && state.sessionToken === snapshot.sessionToken,
    verify: () => false,
    cooldownMs: 0
  });
  const incident = doctor.capture('physics.transaction', 'Correction invalide', { severity: 'high' });
  await doctor.waitForIncident(incident);
  assert.equal(incident.status, 'unresolved');
  assert.equal(incident.recovery.rolledBack, true);
  assert.deepEqual(state, { value: 4, sessionToken: 'secret-that-must-survive-rollback' });
});

test('ouvre le circuit breaker après deux récupérations défaillantes', async () => {
  let attempts = 0;
  const doctor = create({ overlay: false, persist: false, crashLoopThreshold: 99 });
  doctor.registerRecovery('unstable-recovery', () => { attempts += 1; return false; }, {
    automatic: true,
    maxPerSession: 5,
    cooldownMs: 0,
    failureThreshold: 2,
    circuitOpenMs: 60000
  });
  const first = doctor.capture('unstable-a', 'Première panne', { severity: 'high', recoveryCode: 'unstable-recovery' });
  await doctor.waitForIncident(first);
  const second = doctor.capture('unstable-b', 'Deuxième panne', { severity: 'high', recoveryCode: 'unstable-recovery' });
  await doctor.waitForIncident(second);
  const third = doctor.capture('unstable-c', 'Troisième panne', { severity: 'high', recoveryCode: 'unstable-recovery' });
  await doctor.waitForIncident(third);
  const health = doctor.getRecoveryHealth().find((item) => item.code === 'unstable-recovery');
  assert.equal(attempts, 2);
  assert.equal(health.circuitOpen, true);
  assert.equal(third.recovery.skipped, true);
  assert.match(third.recovery.error, /Circuit de sécurité ouvert/);
});

test('relie un symptôme à sa cause racine probable', async () => {
  const doctor = create({ overlay: false, persist: false, crashLoopThreshold: 99 });
  const root = doctor.capture('asset.load_failed', 'Texture piste absente', {
    severity: 'high',
    evidence: { asset: 'track.webp' }
  });
  await doctor.waitForIncident(root);
  const symptom = doctor.capture('runtime.exception', "Cannot read properties of undefined (reading 'texture')", {
    severity: 'high',
    stack: 'TypeError\n at renderTrack (renderer.js:44:3)'
  });
  await doctor.waitForIncident(symptom);
  assert.equal(symptom.correlation.rootCauseIncidentId, root.id);
  assert.equal(symptom.issue.rootCause.incidentId, root.id);
  assert.match(symptom.issue.rootCause.reason, /ressource/i);
});

test('produit et vérifie un pack de reproduction déterministe', async () => {
  const state = { lap: 7, car: { speed: 320 }, accessToken: 'never-export-me' };
  const doctor = create({
    gameName: 'F1',
    build: '0.52.2',
    overlay: false,
    persist: false,
    crashLoopThreshold: 99,
    getState: () => state,
    getReplayState: () => state,
    getSeed: () => 42052
  });
  doctor.recordStateSnapshot('avant-crash');
  doctor.breadcrumb('race.overtake', { opponent: 12, authorization: 'Bearer abc.def.ghi' });
  const incident = doctor.capture('runtime.exception', 'Crash après dépassement', { severity: 'high' });
  await doctor.waitForIncident(incident);
  const bundle = doctor.buildReproductionBundle(incident.id);
  assert.equal(bundle.schema, 'charlie-game-doctor-reproduction/v4');
  assert.equal(bundle.seed, 42052);
  assert.equal(bundle.snapshots.length, 1);
  assert.equal(doctor.verifyReproductionBundle(bundle).valid, true);
  assert.doesNotMatch(JSON.stringify(bundle), /never-export-me|abc\.def\.ghi/);
  bundle.game.build = 'altéré';
  assert.equal(doctor.verifyReproductionBundle(bundle).valid, false);
});

test('active le mode sans échec après une boucle de crashs', async () => {
  let entered = 0;
  const doctor = create({
    overlay: false,
    persist: false,
    crashLoopThreshold: 3,
    crashLoopWindowMs: 60000,
    enterSafeMode: () => { entered += 1; }
  });
  const incidents = [
    doctor.capture('crash-a', 'Crash Alpha', { severity: 'high' }),
    doctor.capture('crash-b', 'Crash Bravo', { severity: 'high' }),
    doctor.capture('crash-c', 'Crash Charlie', { severity: 'critical' })
  ];
  await Promise.all(incidents.map((incident) => doctor.waitForIncident(incident)));
  assert.equal(doctor.safeMode.active, true);
  assert.equal(entered, 1);
  assert.equal(doctor.metrics.safeModeEntries.length, 1);
  assert.equal(doctor.exitSafeMode(), true);
  assert.equal(doctor.safeMode.active, false);
});

test('interrompt une récupération asynchrone qui dépasse son délai', async () => {
  let aborted = false;
  const doctor = create({ overlay: false, persist: false, crashLoopThreshold: 99 });
  doctor.registerRecovery('slow-recovery', (_incident, context) => new Promise((_resolve, reject) => {
    context.signal.addEventListener('abort', () => {
      aborted = true;
      reject(new Error('opération annulée'));
    }, { once: true });
  }), {
    automatic: true,
    timeoutMs: 10,
    cooldownMs: 0
  });
  const incident = doctor.capture('slow-recovery', 'Correction trop lente', { severity: 'high' });
  await doctor.waitForIncident(incident);
  assert.equal(aborted, true);
  assert.equal(incident.status, 'unresolved');
  assert.match(incident.recovery.error, /délai de 10 ms dépassé/);
});

test('stop annule aussi une récupération active lorsque les capteurs ne sont pas démarrés', async () => {
  let started;
  const enteredHandler = new Promise((resolve) => { started = resolve; });
  let aborted = false;
  const doctor = create({ overlay: false, persist: false, crashLoopThreshold: 99 });
  doctor.registerRecovery('stop-aware', (_incident, context) => new Promise((_resolve, reject) => {
    started();
    context.signal.addEventListener('abort', () => {
      aborted = true;
      reject(new Error('arrêt demandé'));
    }, { once: true });
  }), {
    automatic: true,
    timeoutMs: 5000,
    cooldownMs: 0
  });
  doctor.loadingStart('stop-aware-load', { timeoutMs: 5000 });
  const incident = doctor.capture('stop-aware', 'Correction à interrompre', { severity: 'high' });
  await enteredHandler;
  doctor.stop();
  await doctor.waitForIncident(incident);
  assert.equal(aborted, true);
  assert.equal(incident.status, 'unresolved');
  assert.equal(doctor.metrics.recoveryQueue.active, 0);
  assert.equal(doctor.activeRecoveryControllers.size, 0);
  assert.equal(doctor.activeLoads.size, 0);
});

test('n’exécute jamais automatiquement une récupération à risque élevé', async () => {
  let calls = 0;
  const doctor = create({ overlay: false, persist: false });
  doctor.registerRecovery('dangerous-reset', () => { calls += 1; return true; }, {
    automatic: true,
    risk: 'high'
  });
  const incident = doctor.capture('save.corruption', 'Sauvegarde corrompue', {
    severity: 'high',
    recoveryCode: 'dangerous-reset'
  });
  await doctor.waitForIncident(incident);
  assert.equal(calls, 0);
  assert.equal(incident.status, 'unresolved');
  assert.equal(incident.issue.automaticRecovery.available, true);
});

test('isole un sous-système lorsque sa correction automatique échoue', async () => {
  let quarantined = false;
  const doctor = create({ overlay: false, persist: false, crashLoopThreshold: 99 });
  doctor.registerSubsystem('race-ai', () => ({ stuckCars: 4 }), {
    intervalMs: 0,
    recover: () => false,
    automatic: true,
    quarantine: () => { quarantined = true; return true; }
  });
  await doctor.checkSubsystems();
  const incident = doctor.store.items.find((item) => item.category === 'subsystem.unhealthy');
  await doctor.waitForIncident(incident);
  assert.equal(quarantined, true);
  assert.equal(incident.status, 'unresolved');
  assert.equal(incident.issue.quarantine.applied, true);
  assert.equal(incident.issue.quarantine.subsystem, 'race-ai');
});

test('détecte une rechute pendant la fenêtre de stabilité et restaure le snapshot', async () => {
  const state = { grip: 1 };
  const doctor = create({ overlay: false, persist: false, crashLoopThreshold: 99 });
  doctor.registerRecovery('physics.unstable-fix', () => {
    state.grip = 2;
    setTimeout(() => { state.grip = -1; }, 8);
    return true;
  }, {
    automatic: true,
    transactional: true,
    snapshot: () => state,
    rollback: (snapshot) => { Object.assign(state, snapshot); return true; },
    verifyRollback: (snapshot) => state.grip === snapshot.grip,
    verify: () => state.grip === 2,
    stabilityWindowMs: 30,
    stabilityChecks: 4,
    timeoutMs: 100,
    cooldownMs: 0
  });
  const incident = doctor.capture('physics.unstable-fix', 'Adhérence instable', { severity: 'high' });
  await doctor.waitForIncident(incident);
  assert.equal(incident.status, 'unresolved');
  assert.equal(incident.recovery.regressionDetected, true);
  assert.equal(incident.recovery.rolledBack, true);
  assert.equal(incident.recovery.verificationChecks.some((check) => !check.passed), true);
  assert.equal(state.grip, 1);
  assert.equal(doctor.metrics.regressions, 1);
});

test('bloque une correction lorsque sa précondition de sécurité la refuse', async () => {
  let calls = 0;
  const doctor = create({ overlay: false, persist: false });
  doctor.registerRecovery('network.reconnect', () => { calls += 1; return true; }, {
    automatic: true,
    precondition: () => ({ allowed: false, reason: 'course multijoueur active' })
  });
  const incident = doctor.capture('network.reconnect', 'Connexion instable', { severity: 'high' });
  await doctor.waitForIncident(incident);
  assert.equal(calls, 0);
  assert.equal(incident.recovery.skipped, true);
  assert.equal(incident.recovery.skipReason, 'precondition-rejected');
  assert.match(incident.issue.whatItMeans.explanation, /course multijoueur active/);
});

test('rouvre et classe comme régression un bug revenu après correction', async () => {
  let healthy = false;
  const doctor = create({ overlay: false, persist: false, crashLoopThreshold: 99, regressionWindowMs: 60000 });
  doctor.registerRecovery('game.recurring', () => { healthy = true; return true; }, {
    automatic: true,
    verify: () => healthy,
    maxPerSession: 3,
    cooldownMs: 0,
    failureThreshold: 1
  });
  const first = doctor.capture('game.recurring', 'Panne récurrente', { severity: 'high' });
  await doctor.waitForIncident(first);
  assert.equal(first.status, 'resolved');
  healthy = false;
  const repeated = doctor.capture('game.recurring', 'Panne récurrente', { severity: 'high' });
  await doctor.waitForIncident(repeated);
  assert.equal(repeated.id, first.id);
  assert.equal(repeated.status, 'unresolved');
  assert.equal(repeated.regressionCount, 1);
  assert.equal(repeated.recovery.skipReason, 'circuit-open');
  assert.equal(doctor.getRecoveryHealth()[0].regressionCount, 1);
  assert.match(doctor.evaluateReleaseGate().blockers.join(' '), /régression/i);
});

test('calcule un score de fiabilité et bloque une release risquée', async () => {
  const clean = create({ overlay: false, persist: false });
  assert.equal(clean.getReliabilitySummary().score, 100);
  assert.equal(clean.evaluateReleaseGate().passed, true);

  const doctor = create({ overlay: false, persist: false, crashLoopThreshold: 99 });
  const incident = doctor.capture('runtime.exception', 'Crash critique avant release', { severity: 'critical' });
  await doctor.waitForIncident(incident);
  const reliability = doctor.getReliabilitySummary();
  const gate = doctor.evaluateReleaseGate();
  assert.ok(reliability.score < 100);
  assert.equal(gate.passed, false);
  assert.equal(gate.unresolvedCritical, 1);
  assert.match(gate.blockers.join(' '), /critique/i);
});

test('compare deux rapports et identifie nouveautés, régressions et corrections', () => {
  const previous = {
    session: { build: '0.52.2' },
    reliability: { score: 92 },
    incidents: [
      { fingerprint: 'a', category: 'physics', message: 'A', severity: 'medium', count: 1, status: 'unresolved' },
      { fingerprint: 'b', category: 'asset', message: 'B', severity: 'high', count: 1, status: 'unresolved' },
      { fingerprint: 'd', category: 'audio', message: 'D', severity: 'low', count: 1, status: 'resolved' }
    ]
  };
  const current = {
    session: { build: '0.52.3' },
    reliability: { score: 81 },
    incidents: [
      { fingerprint: 'a', category: 'physics', message: 'A', severity: 'high', count: 3, status: 'unresolved' },
      { fingerprint: 'c', category: 'worker', message: 'C', severity: 'critical', count: 1, status: 'unresolved' },
      { fingerprint: 'd', category: 'audio', message: 'D', severity: 'low', count: 2, status: 'unresolved' }
    ]
  };
  const comparison = compareReports(previous, current);
  assert.equal(comparison.schema, 'charlie-game-doctor-comparison/v4');
  assert.equal(comparison.summary.newIncidents, 1);
  assert.equal(comparison.summary.regressions, 2);
  assert.equal(comparison.summary.resolved, 1);
  assert.equal(comparison.summary.reliabilityScoreDelta, -11);
});

test('regroupe les écritures persistantes pour ne pas bloquer la boucle du jeu', async () => {
  const previousStorage = global.localStorage;
  const writes = [];
  global.localStorage = {
    getItem: () => null,
    setItem: (key, value) => writes.push({ key, value }),
    removeItem: () => {}
  };
  try {
    const doctor = create({ overlay: false, persist: true, persistDebounceMs: 20 });
    for (let index = 0; index < 25; index += 1) {
      doctor.capture(`doctor.persist.${index}`, 'Mesure', { severity: 'info', route: false, includeState: false });
    }
    assert.equal(writes.length, 0);
    await new Promise((resolve) => setTimeout(resolve, 35));
    assert.equal(writes.length, 1);
    assert.equal(doctor.store.writeCount, 1);
    doctor.stop();
  } finally {
    if (previousStorage === undefined) delete global.localStorage;
    else global.localStorage = previousStorage;
  }
});

test('ignore les entrées persistées corrompues au lieu de casser le diagnostic', () => {
  const previousStorage = global.localStorage;
  global.localStorage = {
    getItem: () => JSON.stringify([
      null,
      'entrée invalide',
      { fingerprint: '', category: 'bad', message: 'bad' },
      { fingerprint: 'valid', category: 'runtime.exception', message: 'Erreur conservée', count: -4, severity: 'invalid', status: 'invalid' }
    ]),
    setItem: () => {},
    removeItem: () => {}
  };
  try {
    const doctor = create({ overlay: false, persist: true });
    assert.equal(doctor.store.items.length, 1);
    assert.equal(doctor.store.items[0].count, 1);
    assert.equal(doctor.store.items[0].severity, 'medium');
    assert.equal(doctor.store.items[0].status, 'unresolved');
    assert.equal(doctor.getUnresolvedIssues().length, 1);
    assert.doesNotThrow(() => doctor.exportReport());
  } finally {
    if (previousStorage === undefined) delete global.localStorage;
    else global.localStorage = previousStorage;
  }
});

test('met les contrôles coûteux en retrait quand le budget de surveillance est dépassé', async () => {
  const doctor = create({
    overlay: false,
    persist: false,
    stateCheckMs: 2,
    snapshotIntervalMs: 60000,
    maxMonitoringOverheadMs: 0.1,
    monitoringBackoffMs: 30,
    getState: () => {
      const until = performance.now() + 2;
      while (performance.now() < until) { /* coût de lecture simulé */ }
      return { healthy: true };
    }
  });
  try {
    doctor.start();
    await new Promise((resolve) => setTimeout(resolve, 20));
    assert.ok(doctor.metrics.monitoring.samples >= 1);
    assert.ok(doctor.metrics.monitoring.overBudget >= 1);
    assert.ok(doctor.metrics.monitoring.skippedTicks >= 1);
  } finally {
    doctor.stop();
  }
});

test('sérialise une récupération exclusive sans dépasser le budget global', async () => {
  let active = 0;
  let peak = 0;
  const doctor = create({
    overlay: false,
    persist: false,
    crashLoopThreshold: 99,
    maxConcurrentRecoveries: 2,
    maxRecoveriesPerMinute: 100
  });
  doctor.registerRecovery('scheduler.exclusive', async () => {
    active += 1;
    peak = Math.max(peak, active);
    await new Promise((resolve) => setTimeout(resolve, 6));
    active -= 1;
    return true;
  }, {
    automatic: true,
    cooldownMs: 0,
    maxPerSession: 4,
    maxConcurrent: 1,
    queueTimeoutMs: 200
  });
  const incidents = Array.from({ length: 4 }, (_item, index) => doctor.capture(`scheduler.${index}`, 'Panne planifiée', {
    severity: 'medium',
    recoveryCode: 'scheduler.exclusive'
  }));
  await Promise.all(incidents.map((incident) => doctor.waitForIncident(incident)));
  assert.equal(peak, 1);
  assert.equal(incidents.every((incident) => incident.status === 'resolved'), true);
  assert.ok(doctor.metrics.recoveryQueue.peakQueued >= 2);
  assert.equal(doctor.metrics.recoveryQueue.active, 0);
});

test('coupe une tempête de corrections et passe en mode sans échec', async () => {
  const doctor = create({
    overlay: false,
    persist: false,
    crashLoopThreshold: 99,
    maxConcurrentRecoveries: 4,
    maxRecoveriesPerMinute: 2
  });
  doctor.registerRecovery('storm.fix', async () => {
    await new Promise((resolve) => setTimeout(resolve, 5));
    return true;
  }, {
    automatic: true,
    cooldownMs: 0,
    maxPerSession: 5,
    maxConcurrent: 4
  });
  const incidents = Array.from({ length: 3 }, (_item, index) => doctor.capture(`storm.${index}`, 'Tempête', {
    severity: 'medium',
    recoveryCode: 'storm.fix'
  }));
  await Promise.all(incidents.map((incident) => doctor.waitForIncident(incident)));
  assert.equal(incidents.filter((incident) => incident.status === 'resolved').length, 2);
  const blocked = incidents.find((incident) => incident.status === 'unresolved');
  assert.equal(blocked.recovery.skipReason, 'global-rate-limit');
  assert.equal(doctor.safeMode.active, true);
  assert.equal(doctor.metrics.recoveryQueue.rateLimited, 1);
});

test('entre en mode sûr lorsqu’un rollback appliqué ne peut pas être vérifié', async () => {
  const state = { value: 1 };
  const doctor = create({ overlay: false, persist: false, crashLoopThreshold: 99 });
  doctor.registerRecovery('rollback.untrusted', () => {
    state.value = 2;
    return false;
  }, {
    automatic: true,
    transactional: true,
    snapshot: () => ({ ...state }),
    rollback: (snapshot) => { Object.assign(state, snapshot); return true; },
    verifyRollback: () => false,
    cooldownMs: 0
  });
  const incident = doctor.capture('rollback.untrusted', 'Mutation refusée', { severity: 'high' });
  await doctor.waitForIncident(incident);
  assert.equal(state.value, 1);
  assert.equal(incident.recovery.rollback.applied, true);
  assert.equal(incident.recovery.rollback.verified, false);
  assert.equal(incident.recovery.rolledBack, false);
  assert.equal(doctor.safeMode.active, true);
});

test('refuse de certifier un rollback sans vérificateur dédié', async () => {
  const state = { value: 7 };
  const doctor = create({ overlay: false, persist: false, crashLoopThreshold: 99 });
  doctor.registerRecovery('rollback.missing-verifier', () => {
    state.value = 99;
    return false;
  }, {
    automatic: true,
    transactional: true,
    snapshot: () => ({ ...state }),
    rollback: (snapshot) => { Object.assign(state, snapshot); return true; },
    cooldownMs: 0
  });
  const incident = doctor.capture('rollback.missing-verifier', 'Rollback sans preuve', { severity: 'high' });
  await doctor.waitForIncident(incident);
  assert.equal(state.value, 7);
  assert.equal(incident.recovery.rollback.applied, true);
  assert.equal(incident.recovery.rollback.verified, false);
  assert.equal(incident.recovery.rolledBack, false);
  assert.match(incident.recovery.rollback.error, /verifyRollback/);
  assert.equal(doctor.safeMode.active, true);
});

test('désactive automatiquement une procédure devenue historiquement instable', async () => {
  let calls = 0;
  const doctor = create({
    overlay: false,
    persist: false,
    crashLoopThreshold: 99,
    minimumLearningSamples: 2,
    minimumLearnedRecoveryRate: 0.6,
    maxRecoveriesPerMinute: 20
  });
  doctor.registerRecovery('learning.unstable', () => {
    calls += 1;
    return false;
  }, {
    automatic: true,
    cooldownMs: 0,
    maxPerSession: 10,
    failureThreshold: 100
  });
  for (let index = 0; index < 2; index += 1) {
    const incident = doctor.capture(`learning.failure.${index}`, `Échec ${index}`, {
      severity: 'medium',
      recoveryCode: 'learning.unstable'
    });
    await doctor.waitForIncident(incident);
  }
  const blocked = doctor.capture('learning.failure.2', 'Échec 2', {
    severity: 'medium',
    recoveryCode: 'learning.unstable'
  });
  await doctor.waitForIncident(blocked);
  assert.equal(calls, 2);
  assert.equal(blocked.recovery.skipReason, 'learned-instability');
  assert.equal(doctor.getLearnedGuidance(blocked).policyBlocked, true);
  assert.equal(doctor.knowledgeStore.summary().unstableEntries, 1);
});

test('intègre le retour humain dans la mémoire de résolution', async () => {
  const doctor = create({
    overlay: false,
    persist: false,
    minimumLearningSamples: 2,
    minimumLearnedRecoveryRate: 0.6
  });
  doctor.registerRecovery('feedback.fix', () => true, { automatic: true, cooldownMs: 0, maxPerSession: 2 });
  const incident = doctor.capture('feedback.case', 'Correction à confirmer', {
    severity: 'medium',
    recoveryCode: 'feedback.fix'
  });
  await doctor.waitForIncident(incident);
  const result = doctor.recordResolutionFeedback(incident.id, {
    worked: false,
    rootCause: 'État serveur non restauré',
    notes: 'Bearer secret.token.value',
    tags: ['serveur', 'session']
  });
  assert.equal(result.feedback.worked, false);
  assert.doesNotMatch(JSON.stringify(result.feedback), /secret\.token\.value/);
  assert.equal(result.guidance.policyBlocked, true);
});

test('calcule les SLO de récupération et peut les utiliser dans la release gate', async () => {
  const doctor = create({ overlay: false, persist: false, crashLoopThreshold: 99 });
  doctor.registerRecovery('slo.fix', async () => {
    await new Promise((resolve) => setTimeout(resolve, 4));
    return true;
  }, { automatic: true, cooldownMs: 0 });
  const resolved = doctor.capture('slo.recovered', 'Panne courte', {
    severity: 'medium',
    recoveryCode: 'slo.fix'
  });
  await doctor.waitForIncident(resolved);
  const slo = doctor.getServiceLevelSummary({ targetAutoRecoveryMs: 100, minimumAutoRecoveryRate: 90 });
  assert.equal(slo.passed, true);
  assert.equal(slo.automaticallyResolved, 1);
  assert.ok(slo.p95AutoRecoveryMs >= 0);
  const unresolved = doctor.capture('slo.unknown', 'Panne sans récupération', { severity: 'medium' });
  await doctor.waitForIncident(unresolved);
  const gate = doctor.evaluateReleaseGate({ minimumScore: 0, minimumAutoRecoveryRate: 90, maxHigh: 10 });
  assert.equal(gate.passed, false);
  assert.match(gate.blockers.join(' '), /auto-récupération/i);
});

test('exporte les incidents runtime en SARIF, JUnit et NDJSON', async () => {
  const doctor = create({ overlay: false, persist: false });
  const incident = doctor.capture('runtime.exception', 'Erreur <critique> & visible', {
    severity: 'high',
    stack: 'Error\n at race.js:12:2'
  });
  await doctor.waitForIncident(incident);
  const sarif = doctor.buildRuntimeSarif();
  const junit = doctor.buildJUnitReport();
  const ndjson = doctor.buildIncidentNDJSON();
  assert.equal(sarif.version, '2.1.0');
  assert.equal(sarif.runs[0].results.length, 1);
  assert.match(junit, /<failure/);
  assert.match(junit, /&lt;critique&gt; &amp; visible/);
  const event = JSON.parse(ndjson.split('\n')[0]);
  assert.equal(event.schema, 'charlie-game-doctor-event/v4');
});

test('exécute une campagne de chaos déterministe uniquement après autorisation', async () => {
  const blockedDoctor = create({ overlay: false, persist: false });
  await assert.rejects(() => blockedDoctor.runChaosCampaign([{ id: 'blocked', inject: () => null }]), /désactivé/i);

  const doctor = create({ overlay: false, persist: false, allowChaosTesting: true });
  const valuesA = [];
  const valuesB = [];
  const scenarioA = [{
    id: 'seeded',
    inject: ({ random }) => { valuesA.push(random(), random()); return null; },
    verify: () => true
  }];
  const scenarioB = [{
    id: 'seeded',
    inject: ({ random }) => { valuesB.push(random(), random()); return null; },
    verify: () => true
  }];
  const first = await doctor.runChaosCampaign(scenarioA, { seed: 522 });
  const second = await doctor.runChaosCampaign(scenarioB, { seed: 522 });
  assert.deepEqual(valuesA, valuesB);
  assert.equal(first.schema, 'charlie-game-doctor-chaos/v4');
  assert.equal(first.summary.passed, 1);
  assert.equal(second.summary.failed, 0);
});

test('priorise criticité et fréquence', () => {
  const doctor = create({ overlay: false, persist: false });
  doctor.capture('low', 'mineur', { severity: 'low', includeState: false });
  doctor.capture('critical', 'grave', { severity: 'critical', includeState: false });
  const priorities = doctor.getPrioritizedIncidents();
  assert.equal(priorities[0].message, 'grave');
  assert.ok(priorities[0].priorityScore > priorities[1].priorityScore);
});

test('exporte un rapport structuré', () => {
  const doctor = create({ gameName: 'F1', build: '0.52.2', overlay: false, persist: false });
  doctor.capture('runtime.exception', 'Test', { severity: 'medium', includeState: false });
  const report = doctor.exportReport();
  assert.equal(report.schema, 'charlie-game-doctor-report/v4');
  assert.equal(report.session.build, '0.52.2');
  assert.equal(report.triage.totalUnique, 1);
  assert.equal(typeof report.reliability.score, 'number');
  assert.equal(typeof report.releaseGate.passed, 'boolean');
});
