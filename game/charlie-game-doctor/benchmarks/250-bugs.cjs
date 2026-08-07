'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { performance } = require('node:perf_hooks');
const { create, VERSION } = require('../charlie-game-doctor.js');

const CONTEXTS = Object.freeze([
  { id: 'spa-race', label: 'Spa / course sèche', circuit: 'Spa-Francorchamps', session: 'course' },
  { id: 'spa-rain', label: 'Spa / pluie', circuit: 'Spa-Francorchamps', session: 'pluie' },
  { id: 'zandvoort-race', label: 'Zandvoort / course', circuit: 'Zandvoort', session: 'course' },
  { id: 'zandvoort-bank', label: 'Zandvoort / virage relevé', circuit: 'Zandvoort', session: 'virage relevé' },
  { id: 'monaco-race', label: 'Monaco / course', circuit: 'Monaco', session: 'course' },
  { id: 'monaco-tunnel', label: 'Monaco / tunnel', circuit: 'Monaco', session: 'tunnel' },
  { id: 'monza-qualifying', label: 'Monza / qualifications', circuit: 'Monza', session: 'qualifications' },
  { id: 'silverstone-race', label: 'Silverstone / course', circuit: 'Silverstone', session: 'course' },
  { id: 'garage', label: 'garage / changement de livrée', circuit: 'garage', session: 'garage' },
  { id: 'replay', label: 'replay / caméra TV', circuit: 'replay', session: 'replay' }
]);

const ARCHETYPES = Object.freeze([
  {
    id: 'player-car-null', title: 'Voiture joueur utilisée avant initialisation', family: 'JavaScript', area: 'cycle de course',
    category: 'runtime.exception', expected: 'js.null_reference',
    create: () => ({ playerCar: null }),
    message: (context) => `Cannot read properties of undefined (reading 'speed') dans ${context.label}`,
    fix: (state) => { state.playerCar = { active: true, speed: 0 }; },
    verify: (state) => Boolean(state.playerCar && state.playerCar.active && state.playerCar.speed === 0)
  },
  {
    id: 'physics-step-overwritten', title: 'Fonction de physique écrasée par une donnée', family: 'JavaScript', area: 'physique',
    category: 'runtime.exception', expected: 'js.not_function',
    create: () => ({ physicsStep: 'corrupted' }),
    message: (context) => `physicsStep is not a function pendant ${context.label}`,
    fix: (state) => { state.physicsStep = () => true; },
    verify: (state) => typeof state.physicsStep === 'function'
  },
  {
    id: 'ai-grid-promise', title: 'Initialisation asynchrone de la grille IA rejetée', family: 'Asynchrone', area: 'IA de course',
    category: 'runtime.unhandled_rejection', expected: 'promise.unhandled',
    create: () => ({ aiGridReady: false, aiMode: 'primary' }),
    message: (context) => `AI grid initialization rejected dans ${context.label}`,
    fix: (state) => { state.aiGridReady = true; state.aiMode = 'fallback'; },
    verify: (state) => state.aiGridReady === true && state.aiMode === 'fallback'
  },
  {
    id: 'circuit-glb-missing', title: 'Modèle GLB du circuit absent ou mal nommé', family: 'Assets', area: 'circuits 3D',
    category: 'asset.load_failed', expected: 'asset.load_failed',
    create: (context) => ({ requested: `./circuits/${context.id}.GLB`, loaded: false, fallback: null }),
    message: (context) => `Ressource impossible à charger : ./circuits/${context.id}.GLB`,
    fix: (state) => { state.fallback = state.requested.replace(/\.GLB$/, '.glb'); state.loaded = true; },
    verify: (state) => state.loaded === true && typeof state.fallback === 'string' && state.fallback.endsWith('.glb')
  },
  {
    id: 'texture-fetch-failed', title: 'Texture de piste indisponible sur le chemin demandé', family: 'Réseau / Assets', area: 'textures',
    category: 'network.fetch_failed', expected: 'asset.load_failed',
    create: () => ({ textureReady: false, textureSource: 'package-missing' }),
    message: (context) => `HTTP 404 pour ./textures/asphalt-${context.id}.webp`,
    fix: (state) => { state.textureReady = true; state.textureSource = 'local-cache'; },
    verify: (state) => state.textureReady === true && state.textureSource === 'local-cache'
  },
  {
    id: 'webgl-context-lost', title: 'Contexte WebGL perdu pendant le rendu', family: 'Rendu', area: 'WebGL',
    category: 'render.webgl_context_lost', expected: 'webgl.context_lost',
    create: () => ({ webgl: 'lost', resourcesRestored: false }),
    message: (context) => `Le contexte WebGL a été perdu dans ${context.label}`,
    fix: (state) => { state.webgl = 'restored'; state.resourcesRestored = true; },
    verify: (state) => state.webgl === 'restored' && state.resourcesRestored === true
  },
  {
    id: 'circuit-load-timeout', title: 'Chargement du circuit supérieur au délai', family: 'Chargement', area: 'streaming',
    category: 'performance.load_timeout', expected: 'performance.load_timeout',
    create: () => ({ loadMode: 'blocking', ready: false }),
    message: (context) => `Chargement terminé hors délai : circuit ${context.label}`,
    fix: (state) => { state.loadMode = 'chunked-cache'; state.ready = true; },
    verify: (state) => state.loadMode === 'chunked-cache' && state.ready === true
  },
  {
    id: 'main-thread-freeze', title: 'Thread principal bloqué par une tâche longue', family: 'Performance', area: 'boucle principale',
    category: 'performance.freeze', expected: 'performance.freeze',
    create: (_context, index) => ({ frameTimeMs: 1400 + index * 37, simulationMode: 'monolithic' }),
    message: (context) => `Frame bloquée pendant le traitement de ${context.label}`,
    fix: (state) => { state.frameTimeMs = 16.67; state.simulationMode = 'chunked-worker'; },
    verify: (state) => state.frameTimeMs < 20 && state.simulationMode === 'chunked-worker'
  },
  {
    id: 'sustained-low-fps', title: 'FPS durablement insuffisant', family: 'Performance', area: 'qualité graphique',
    category: 'performance.low_fps', expected: 'performance.low_fps',
    create: (_context, index) => ({ fps: 18 + index % 6, graphics: 'ultra' }),
    message: (context) => `FPS durablement bas dans ${context.label}`,
    fix: (state) => { state.fps = 60; state.graphics = 'adaptive'; },
    verify: (state) => state.fps >= 55 && state.graphics === 'adaptive'
  },
  {
    id: 'memory-pressure', title: 'Mémoire saturée après plusieurs changements de scène', family: 'Mémoire', area: 'ressources 3D',
    category: 'performance.memory_pressure', expected: 'memory.pressure',
    create: (_context, index) => ({ memoryRatio: 0.9 + index / 1000, oldScenes: 3 + index }),
    message: (context) => `Mémoire JavaScript utilisée au-dessus du budget dans ${context.label}`,
    fix: (state) => { state.memoryRatio = 0.52; state.oldScenes = 0; },
    verify: (state) => state.memoryRatio < 0.86 && state.oldScenes === 0
  },
  {
    id: 'save-quota', title: 'Quota de sauvegarde locale dépassé', family: 'Sauvegarde', area: 'progression et replays',
    category: 'save.failed', expected: 'storage.quota',
    create: (_context, index) => ({ replayFrames: 5000 + index * 500, saved: false, compacted: false }),
    message: (context) => `QuotaExceededError: storage saturé pendant ${context.label}`,
    fix: (state) => { state.replayFrames = 250; state.compacted = true; state.saved = true; },
    verify: (state) => state.saved === true && state.compacted === true && state.replayFrames === 250
  },
  {
    id: 'speed-nan', title: 'Vitesse NaN dans le moteur physique', family: 'Physique', area: 'cinématique',
    category: 'state.non_finite', expected: 'state.non_finite',
    create: () => ({ speed: Number.NaN, checkpointSpeed: 0 }),
    message: (context) => `Valeur de vitesse NaN détectée dans ${context.label}`,
    fix: (state) => { state.speed = state.checkpointSpeed; },
    verify: (state) => Number.isFinite(state.speed) && state.speed === 0
  },
  {
    id: 'position-infinity', title: 'Position Infinity après une collision', family: 'Physique', area: 'collisions',
    category: 'state.non_finite', expected: 'state.non_finite',
    create: (_context, index) => ({ position: { x: Infinity, y: 0, z: index }, checkpoint: { x: 0, y: 0, z: index } }),
    message: (context) => `Position Infinity détectée après collision dans ${context.label}`,
    fix: (state) => { state.position = { ...state.checkpoint }; },
    verify: (state) => Object.values(state.position).every(Number.isFinite)
  },
  {
    id: 'fuel-out-of-range', title: 'Carburant négatif ou hors capacité', family: 'Télémétrie', area: 'carburant',
    category: 'state.value_range', expected: 'state.value_range',
    create: (_context, index) => ({ fuel: index % 2 === 0 ? -5 - index : 125 + index }),
    message: (context) => `Carburant hors limites dans ${context.label}`,
    fix: (state) => { state.fuel = Math.max(0, Math.min(110, state.fuel)); },
    verify: (state) => state.fuel >= 0 && state.fuel <= 110
  },
  {
    id: 'brake-temperature', title: 'Température de frein physiquement impossible', family: 'Télémétrie', area: 'freins',
    category: 'state.value_range', expected: 'state.value_range',
    create: (_context, index) => ({ brakeTemp: 1800 + index * 90 }),
    message: (context) => `Température de frein hors limites dans ${context.label}`,
    fix: (state) => { state.brakeTemp = 900; },
    verify: (state) => state.brakeTemp >= 0 && state.brakeTemp <= 1400
  },
  {
    id: 'tyre-pressure', title: 'Pression de pneu impossible', family: 'Télémétrie', area: 'pneus',
    category: 'state.value_range', expected: 'state.value_range',
    create: (_context, index) => ({ tyrePressurePsi: index % 2 === 0 ? -2 : 60 }),
    message: (context) => `Pression de pneu hors limites dans ${context.label}`,
    fix: (state) => { state.tyrePressurePsi = 23; },
    verify: (state) => state.tyrePressurePsi >= 18 && state.tyrePressurePsi <= 30
  },
  {
    id: 'position-jump', title: 'Téléportation impossible de la voiture', family: 'Physique', area: 'position monde',
    category: 'state.value_jump', expected: 'state.value_range',
    create: (_context, index) => ({ positionX: 10000 + index * 1000, checkpointX: index * 10 }),
    message: (context) => `Variation impossible de position dans ${context.label}`,
    fix: (state) => { state.positionX = state.checkpointX; },
    verify: (state) => state.positionX === state.checkpointX
  },
  {
    id: 'lap-bounds', title: 'Numéro de tour supérieur à la longueur de course', family: 'Règles de course', area: 'comptage des tours',
    category: 'state.invariant', expected: 'state.invariant',
    create: (_context, index) => ({ lap: 70 + index, totalLaps: 44 + index % 3 }),
    message: (context) => `Invariant du nombre de tours violé dans ${context.label}`,
    fix: (state) => { state.lap = state.totalLaps; },
    verify: (state) => state.lap <= state.totalLaps + 1
  },
  {
    id: 'pit-stop-outside-lane', title: 'Pit-stop actif hors de la pit-lane', family: 'Règles de course', area: 'stands',
    category: 'state.invariant', expected: 'state.invariant',
    create: () => ({ pitStopActive: true, inPitLane: false, commandCancelled: false }),
    message: (context) => `Invariant pit-lane violé dans ${context.label}`,
    fix: (state) => { state.pitStopActive = false; state.commandCancelled = true; },
    verify: (state) => (!state.pitStopActive || state.inPitLane) && state.commandCancelled === true
  },
  {
    id: 'player-car-missing', title: 'Voiture joueur disparue de la scène', family: 'Scène 3D', area: 'graphe de scène',
    category: 'state.invariant', expected: 'state.invariant',
    create: () => ({ phase: 'race', playerCar: null, respawned: false }),
    message: (context) => `Invariant voiture joueur violé dans ${context.label}`,
    fix: (state) => { state.playerCar = { active: true }; state.respawned = true; },
    verify: (state) => Boolean(state.playerCar && state.playerCar.active && state.respawned)
  },
  {
    id: 'ai-stuck', title: 'Voiture IA bloquée sans progression', family: 'IA de course', area: 'navigation IA',
    category: 'state.invariant', expected: 'state.invariant',
    create: (_context, index) => ({ stuckSeconds: 8 + index, progressDelta: 0, reset: false }),
    message: (context) => `Invariant IA bloquée violé dans ${context.label}`,
    fix: (state) => { state.stuckSeconds = 0; state.progressDelta = 1; state.reset = true; },
    verify: (state) => state.stuckSeconds === 0 && state.progressDelta > 0 && state.reset === true
  },
  {
    id: 'subsystem-unhealthy', title: 'Sous-système interne en état défaillant', family: 'Sous-systèmes', area: 'services du jeu',
    category: 'subsystem.unhealthy', expected: 'subsystem.unhealthy',
    create: () => ({ healthy: false, isolated: false, restartCount: 0 }),
    message: (context) => `Sous-système défaillant pendant ${context.label}`,
    fix: (state) => { state.isolated = true; state.restartCount += 1; state.healthy = true; },
    verify: (state) => state.healthy === true && state.isolated === true && state.restartCount === 1
  },
  {
    id: 'shader-failed', title: 'Shader GPU invalide ou incompatible', family: 'Rendu', area: 'shaders',
    category: 'render.shader_compile_failed', expected: 'render.shader_failed',
    create: () => ({ shader: 'invalid', fallbackLoaded: false }),
    message: (context) => `Shader compile failed pour ${context.label}`,
    fix: (state) => { state.shader = 'fallback-compatible'; state.fallbackLoaded = true; },
    verify: (state) => state.shader === 'fallback-compatible' && state.fallbackLoaded === true
  },
  {
    id: 'worker-crashed', title: 'Worker de simulation arrêté', family: 'Workers / Electron', area: 'worker IA-physique',
    category: 'runtime.worker_crashed', expected: 'worker.crashed',
    create: () => ({ workerState: 'crashed', heartbeat: false, restarted: false }),
    message: (context) => `Race worker crashed pendant ${context.label}`,
    fix: (state) => { state.workerState = 'running'; state.heartbeat = true; state.restarted = true; },
    verify: (state) => state.workerState === 'running' && state.heartbeat === true && state.restarted === true
  },
  {
    id: 'audio-suspended', title: 'Contexte audio suspendu', family: 'Audio', area: 'moteur audio',
    category: 'audio.context_suspended', expected: 'audio.suspended',
    create: () => ({ audioState: 'suspended', nodesConnected: false }),
    message: (context) => `Audio context suspended pendant ${context.label}`,
    fix: (state) => { state.audioState = 'running'; state.nodesConnected = true; },
    verify: (state) => state.audioState === 'running' && state.nodesConnected === true
  }
]);

function rounded(value) {
  return Math.round(value * 1000) / 1000;
}

function percentile(values, ratio) {
  if (!values.length) return 0;
  const sorted = values.slice().sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil(sorted.length * ratio) - 1))];
}

function reportState(value) {
  return JSON.parse(JSON.stringify(value, (_key, item) => {
    if (typeof item === 'number' && !Number.isFinite(item)) return `[${String(item)}]`;
    if (typeof item === 'function') return '[Function]';
    return item;
  }));
}

function buildCases() {
  let sequence = 0;
  return ARCHETYPES.flatMap((archetype) => CONTEXTS.map((context, variantIndex) => {
    sequence += 1;
    const state = archetype.create(context, variantIndex);
    const id = `BUG-${String(sequence).padStart(3, '0')}`;
    return {
      id,
      key: `${archetype.id}:${context.id}`,
      archetypeId: archetype.id,
      recoveryCode: `benchmark.${archetype.id}`,
      name: `${archetype.title} — ${context.label}`,
      family: archetype.family,
      area: archetype.area,
      context,
      category: archetype.category,
      expectedDiagnosis: archetype.expected,
      message: archetype.message(context, variantIndex, state),
      state,
      fix: () => archetype.fix(state, context, variantIndex),
      verify: () => archetype.verify(state, context, variantIndex)
    };
  }));
}

function summarizeBy(results, key) {
  const groups = new Map();
  for (const result of results) {
    const name = result[key];
    const current = groups.get(name) || { name, total: 0, passed: 0, endToEnd: [], recovery: [] };
    current.total += 1;
    current.passed += result.passed ? 1 : 0;
    current.endToEnd.push(result.endToEndMs);
    current.recovery.push(result.recoveryExecutionMs);
    groups.set(name, current);
  }
  return Array.from(groups.values()).map((group) => ({
    name: group.name,
    total: group.total,
    passed: group.passed,
    averageEndToEndMs: rounded(group.endToEnd.reduce((sum, value) => sum + value, 0) / group.total),
    p95EndToEndMs: rounded(percentile(group.endToEnd, 0.95)),
    averageRecoveryExecutionMs: rounded(group.recovery.reduce((sum, value) => sum + value, 0) / group.total)
  }));
}

function buildMarkdown(report) {
  const lines = [
    '# Benchmark Charlie Game Doctor V4.2 — 250 bugs réparables',
    '',
    `Date : ${report.generatedAt}`,
    `Version : ${report.doctorVersion}`,
    '',
    '## Verdict',
    '',
    `**${report.summary.passed}/${report.summary.total} bugs ont été détectés, diagnostiqués, réparés et vérifiés.**`,
    '',
    `Le traitement complet des 250 pannes injectées dans une même session a pris **${report.timing.totalWallClockMs} ms** sur la machine de test. Le débit mesuré est de **${report.timing.throughputPerSecond} bugs/s**.`,
    '',
    '| Contrôle | Résultat |',
    '| --- | ---: |',
    `| Bugs distincts injectés | ${report.summary.total} |`,
    `| Incidents détectés | ${report.summary.detected} |`,
    `| Diagnostics corrects | ${report.summary.correctlyDiagnosed} |`,
    `| Corrections automatiques déclarées réussies | ${report.summary.automaticallyResolved} |`,
    `| Vérifications finales réussies | ${report.summary.stateFixed} |`,
    `| Bugs envoyés par erreur dans « À corriger » | ${report.summary.unresolved} |`,
    `| Pic de corrections simultanées | ${report.orchestrator.peakActive}/${report.orchestrator.globalConcurrencyLimit} |`,
    `| Pic dans la file | ${report.orchestrator.peakQueued} |`,
    '',
    '## Mesures de temps',
    '',
    '| Mesure | Temps |',
    '| --- | ---: |',
    `| Mur complet : première injection → dernière correction vérifiée | ${report.timing.totalWallClockMs} ms |`,
    `| Injection + détection + diagnostic des 250 | ${report.timing.injectionAndDiagnosisWallClockMs} ms |`,
    `| Vidage final de la file après la dernière injection | ${report.timing.queueDrainAfterLastInjectionMs} ms |`,
    `| Moyenne end-to-end par bug | ${report.timing.averageEndToEndMs} ms |`,
    `| Médiane end-to-end | ${report.timing.medianEndToEndMs} ms |`,
    `| P95 end-to-end | ${report.timing.p95EndToEndMs} ms |`,
    `| P99 end-to-end | ${report.timing.p99EndToEndMs} ms |`,
    `| Maximum end-to-end | ${report.timing.maximumEndToEndMs} ms |`,
    `| Exécution interne cumulée des correcteurs | ${report.timing.cumulativeRecoveryExecutionMs} ms |`,
    '',
    '## Répartition par famille',
    '',
    '| Famille | Réussis | Moyenne end-to-end | P95 |',
    '| --- | ---: | ---: | ---: |'
  ];
  for (const family of report.byFamily) {
    lines.push(`| ${family.name} | ${family.passed}/${family.total} | ${family.averageEndToEndMs} ms | ${family.p95EndToEndMs} ms |`);
  }
  lines.push(
    '',
    '## Les 25 types de panne testés',
    '',
    'Chaque type est décliné dans dix contextes différents, soit 250 états fautifs distincts.',
    '',
    '| Type | Zone | Diagnostic attendu | Réussis |',
    '| --- | --- | --- | ---: |'
  );
  for (const archetype of report.byArchetype) {
    const source = ARCHETYPES.find((item) => item.id === archetype.name);
    lines.push(`| ${source.title} | ${source.area} | \`${source.expected}\` | ${archetype.passed}/${archetype.total} |`);
  }
  lines.push(
    '',
    '## Catalogue complet des 250 injections',
    '',
    '| ID | Bug injecté | Famille | Diagnostic | End-to-end | Résultat |',
    '| --- | --- | --- | --- | ---: | --- |'
  );
  for (const result of report.results) {
    lines.push(`| ${result.id} | ${result.name} | ${result.family} | \`${result.diagnosisActual || 'aucun'}\` | ${result.endToEndMs} ms | ${result.passed ? 'Réussi' : 'Échec'} |`);
  }
  lines.push(
    '',
    '## Ce que ce temps signifie réellement',
    '',
    '- Les 250 correctifs sont des procédures sûres préenregistrées. Le test mesure le moteur de détection, le diagnostic, la file de réparations, l’exécution et la vérification finale.',
    '- Le chiffre ne signifie pas que 250 défauts inconnus dans le code source seraient compris et réécrits en quelques millisecondes.',
    '- Dans le jeu réel, une erreur événementielle peut être traitée immédiatement, mais un contrôle d’état attend jusqu’à 1 seconde, un FPS faible doit durer 7 secondes et un chargement n’est déclaré bloqué qu’après 10 secondes avec les réglages V52.2.',
    '- Le benchmark utilise volontairement un budget de 1 000 réparations/minute et 16 réparations concurrentes. La configuration de production doit rester plus prudente pour éviter qu’une tempête de bugs ne déstabilise la partie.',
    '',
    `Environnement : Node ${report.environment.node}, ${report.environment.platform}/${report.environment.architecture}, ${report.environment.cpuModel}.`
  );
  return `${lines.join('\n')}\n`;
}

async function runBenchmark() {
  const cases = buildCases();
  assert.equal(ARCHETYPES.length, 25, 'Le catalogue doit contenir exactement 25 archétypes');
  assert.equal(CONTEXTS.length, 10, 'Le catalogue doit contenir exactement 10 contextes');
  assert.equal(cases.length, 250, 'Le benchmark doit injecter exactement 250 bugs');
  assert.equal(new Set(cases.map((item) => item.id)).size, 250, 'Les IDs doivent être uniques');
  assert.equal(new Set(cases.map((item) => item.key)).size, 250, 'Les fixtures doivent être uniques');

  const fixtures = new Map(cases.map((spec) => [spec.key, spec]));
  const doctor = create({
    gameName: 'Charlie Grand Prix 26 — benchmark 250 bugs',
    build: '0.52.2-v4-benchmark-250',
    persist: false,
    overlay: false,
    maxIncidents: 500,
    maxBreadcrumbs: 300,
    maxRecoveryHistory: 500,
    maxKnowledgeEntries: 100,
    maxConcurrentRecoveries: 16,
    maxRecoveriesPerMinute: 1000,
    recoveryQueueTimeoutMs: 10000,
    crashLoopThreshold: 10000,
    learningEnabled: true
  });

  for (const archetype of ARCHETYPES) {
    const recoveryCode = `benchmark.${archetype.id}`;
    doctor.registerRecovery(recoveryCode, (incident) => {
      const spec = fixtures.get(incident.evidence.caseKey);
      if (!spec) return { success: false, reason: 'Fixture de benchmark introuvable' };
      spec.fix();
      return { success: true, caseId: spec.id };
    }, {
      automatic: true,
      risk: 'low',
      description: `Réparation contrôlée : ${archetype.title}`,
      precondition: (incident) => {
        const spec = fixtures.get(incident.evidence.caseKey);
        return {
          allowed: Boolean(spec && !spec.verify()),
          reason: spec ? 'L’état est déjà sain' : 'Fixture introuvable'
        };
      },
      verify: (incident) => {
        const spec = fixtures.get(incident.evidence.caseKey);
        return { success: Boolean(spec && spec.verify()), caseId: spec && spec.id };
      },
      timeoutMs: 5000,
      maxPerSession: CONTEXTS.length,
      maxConcurrent: 4,
      queueTimeoutMs: 10000,
      cooldownMs: 0,
      failureThreshold: CONTEXTS.length + 1
    });
  }

  const captured = [];
  const wallStartedAt = performance.now();
  for (const spec of cases) {
    const caseStartedAt = performance.now();
    const before = reportState(spec.state);
    const incident = doctor.capture(spec.category, spec.message, {
      recoveryCode: spec.recoveryCode,
      includeState: false,
      stack: `Error\n at inject_${spec.archetypeId.replace(/-/g, '_')} (benchmark/${spec.context.id}.js:42:7)`,
      evidence: {
        caseId: spec.id,
        caseKey: spec.key,
        context: spec.context,
        area: spec.area,
        before
      }
    });
    const detectedAt = performance.now();
    captured.push({ spec, incident, caseStartedAt, detectedAt, finishedAt: null });
  }
  const injectionFinishedAt = performance.now();

  assert.equal(doctor.store.items.length, 250, 'Une déduplication inattendue a fusionné des bugs distincts');
  await Promise.all(captured.map(async (item) => {
    await doctor.waitForIncident(item.incident);
    item.finishedAt = performance.now();
  }));
  const wallFinishedAt = performance.now();

  const results = captured.map(({ spec, incident, caseStartedAt, detectedAt, finishedAt }) => {
    const diagnosisCorrect = Boolean(incident && incident.diagnosis && incident.diagnosis.code === spec.expectedDiagnosis);
    const recoveryReportedSuccess = Boolean(incident && incident.recovery && incident.recovery.success);
    const verificationReportedSuccess = Boolean(incident && incident.recovery && incident.recovery.verified === true);
    const stateFixed = spec.verify();
    const automaticallyResolved = Boolean(incident && incident.status === 'resolved'
      && incident.resolution && incident.resolution.mode === 'automatic');
    return {
      id: spec.id,
      key: spec.key,
      name: spec.name,
      archetypeId: spec.archetypeId,
      family: spec.family,
      area: spec.area,
      context: spec.context.label,
      category: spec.category,
      diagnosisExpected: spec.expectedDiagnosis,
      diagnosisActual: incident && incident.diagnosis ? incident.diagnosis.code : null,
      detected: Boolean(incident),
      diagnosisCorrect,
      recoveryReportedSuccess,
      verificationReportedSuccess,
      automaticallyResolved,
      stateFixed,
      queueWaitMs: rounded(incident && incident.recovery && incident.recovery.queueWaitMs || 0),
      recoveryExecutionMs: rounded(incident && incident.recovery && incident.recovery.durationMs || 0),
      detectionAndDiagnosisMs: rounded(detectedAt - caseStartedAt),
      postDetectionPipelineMs: rounded(finishedAt - detectedAt),
      endToEndMs: rounded(finishedAt - caseStartedAt),
      passed: Boolean(incident) && diagnosisCorrect && recoveryReportedSuccess
        && verificationReportedSuccess && automaticallyResolved && stateFixed
    };
  });

  const endToEnd = results.map((item) => item.endToEndMs);
  const recoveryExecution = results.map((item) => item.recoveryExecutionMs);
  const unresolved = doctor.getUnresolvedIssues().length;
  const queueMetrics = { ...doctor.metrics.recoveryQueue };
  const totalWallClockMs = rounded(wallFinishedAt - wallStartedAt);
  const report = {
    schema: 'charlie-game-doctor-benchmark/v4-250',
    generatedAt: new Date().toISOString(),
    doctorVersion: VERSION,
    design: {
      bugs: cases.length,
      archetypes: ARCHETYPES.length,
      contextsPerArchetype: CONTEXTS.length,
      singleGameDoctorSession: true,
      allInjectedBeforeAwaitingCompletion: true,
      knownSafeRecoveries: true
    },
    environment: {
      node: process.version,
      platform: process.platform,
      architecture: process.arch,
      cpuCount: os.cpus().length,
      cpuModel: os.cpus()[0] && os.cpus()[0].model || null
    },
    summary: {
      total: results.length,
      detected: results.filter((item) => item.detected).length,
      correctlyDiagnosed: results.filter((item) => item.diagnosisCorrect).length,
      recoveryReportedSuccess: results.filter((item) => item.recoveryReportedSuccess).length,
      verificationReportedSuccess: results.filter((item) => item.verificationReportedSuccess).length,
      automaticallyResolved: results.filter((item) => item.automaticallyResolved).length,
      stateFixed: results.filter((item) => item.stateFixed).length,
      passed: results.filter((item) => item.passed).length,
      unresolved
    },
    timing: {
      totalWallClockMs,
      injectionAndDiagnosisWallClockMs: rounded(injectionFinishedAt - wallStartedAt),
      queueDrainAfterLastInjectionMs: rounded(wallFinishedAt - injectionFinishedAt),
      throughputPerSecond: rounded(results.length / Math.max(totalWallClockMs, 0.001) * 1000),
      cumulativeDetectionAndDiagnosisMs: rounded(results.reduce((sum, item) => sum + item.detectionAndDiagnosisMs, 0)),
      cumulativeRecoveryExecutionMs: rounded(recoveryExecution.reduce((sum, value) => sum + value, 0)),
      averageRecoveryExecutionMs: rounded(recoveryExecution.reduce((sum, value) => sum + value, 0) / recoveryExecution.length),
      averageEndToEndMs: rounded(endToEnd.reduce((sum, value) => sum + value, 0) / endToEnd.length),
      medianEndToEndMs: rounded(percentile(endToEnd, 0.5)),
      p95EndToEndMs: rounded(percentile(endToEnd, 0.95)),
      p99EndToEndMs: rounded(percentile(endToEnd, 0.99)),
      maximumEndToEndMs: rounded(Math.max(...endToEnd))
    },
    orchestrator: {
      globalConcurrencyLimit: doctor.config.maxConcurrentRecoveries,
      perRecoveryConcurrencyLimit: 4,
      rateLimitPerMinute: doctor.config.maxRecoveriesPerMinute,
      peakActive: queueMetrics.peakActive,
      peakQueued: queueMetrics.peakQueued,
      queueTimeouts: queueMetrics.queueTimeouts,
      rateLimited: queueMetrics.rateLimited,
      remainingActive: queueMetrics.active,
      remainingQueued: queueMetrics.queued
    },
    expectedRuntimeDetectionWindow: {
      eventDrivenErrors: 'Même tour de boucle événementielle',
      polledStateAnomaliesMs: { minimum: 0, maximum: 1000 },
      sustainedLowFpsMs: 7000,
      loadTimeoutMs: 10000
    },
    byFamily: summarizeBy(results, 'family'),
    byArchetype: summarizeBy(results, 'archetypeId'),
    results
  };

  doctor.stop();

  assert.equal(report.summary.detected, 250, 'Tous les bugs doivent être détectés');
  assert.equal(report.summary.correctlyDiagnosed, 250, 'Tous les diagnostics doivent être corrects');
  assert.equal(report.summary.automaticallyResolved, 250, 'Toutes les corrections doivent être automatiques');
  assert.equal(report.summary.stateFixed, 250, 'Tous les états doivent être réellement réparés');
  assert.equal(report.summary.passed, 250, 'Le benchmark complet doit réussir');
  assert.equal(report.summary.unresolved, 0, 'Aucun cas connu ne doit arriver dans la boîte manuelle');
  assert.equal(report.orchestrator.queueTimeouts, 0, 'La file ne doit perdre aucun correctif');
  assert.equal(report.orchestrator.rateLimited, 0, 'Le benchmark ne doit pas atteindre le rate limit');

  fs.writeFileSync(path.join(__dirname, 'benchmark-250-results.json'), `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  fs.writeFileSync(path.join(__dirname, 'BENCHMARK_250_BUGS.md'), buildMarkdown(report), 'utf8');
  return report;
}

async function main() {
  const report = await runBenchmark();
  process.stdout.write(`${JSON.stringify({
    version: report.doctorVersion,
    summary: report.summary,
    timing: report.timing,
    orchestrator: report.orchestrator
  }, null, 2)}\n`);
}

if (require.main === module) {
  main().catch((error) => {
    process.stderr.write(`${error.stack || error}\n`);
    process.exitCode = 1;
  });
}

module.exports = { ARCHETYPES, CONTEXTS, buildCases, runBenchmark };
