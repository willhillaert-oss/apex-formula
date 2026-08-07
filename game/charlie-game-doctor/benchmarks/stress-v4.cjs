'use strict'; // Stress suite V4.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { performance } = require('node:perf_hooks');
const { create, VERSION } = require('../charlie-game-doctor.js');

function rounded(value) {
  return Math.round(value * 1000) / 1000;
}

async function incidentStorm() {
  const doctor = create({
    overlay: false,
    persist: false,
    maxIncidents: 150,
    maxBreadcrumbs: 300,
    crashLoopThreshold: 10000
  });
  const count = 5000;
  const startedAt = performance.now();
  for (let index = 0; index < count; index += 1) {
    doctor.capture(`doctor.stress.${index.toString(36)}`, 'Échantillon de télémétrie', {
      severity: 'info',
      route: false,
      includeState: false
    });
  }
  const durationMs = performance.now() - startedAt;
  assert.equal(doctor.store.items.length, 150);
  assert.equal(doctor.breadcrumbs.length, 300);
  return {
    scenario: 'Tempête d’incidents bornée',
    operations: count,
    durationMs: rounded(durationMs),
    operationsPerSecond: rounded(count / Math.max(durationMs, 0.001) * 1000),
    assertion: '150 incidents et 300 breadcrumbs maximum',
    passed: true
  };
}

async function recoveryBurst() {
  const doctor = create({
    overlay: false,
    persist: false,
    maxIncidents: 400,
    crashLoopThreshold: 10000,
    maxConcurrentRecoveries: 64,
    maxRecoveriesPerMinute: 1000
  });
  const total = 250;
  const broken = new Set(Array.from({ length: total }, (_item, index) => `fault-${index}`));
  doctor.registerRecovery('stress.safe-fix', (incident) => {
    broken.delete(incident.evidence.key);
    return { success: !broken.has(incident.evidence.key) };
  }, {
    automatic: true,
    verify: (_incident, result) => result.success === true,
    cooldownMs: 0,
    maxPerSession: total,
    maxConcurrent: 64,
    failureThreshold: 3
  });
  const startedAt = performance.now();
  const incidents = [];
  for (let index = 0; index < total; index += 1) {
    incidents.push(doctor.capture(`stress.recovery.${index.toString(36)}`, 'Panne récupérable', {
      severity: 'medium',
      recoveryCode: 'stress.safe-fix',
      evidence: { key: `fault-${index}` },
      includeState: false
    }));
  }
  await Promise.all(incidents.map((incident) => doctor.waitForIncident(incident)));
  const durationMs = performance.now() - startedAt;
  const resolved = incidents.filter((incident) => incident.status === 'resolved').length;
  assert.equal(resolved, total);
  assert.equal(broken.size, 0);
  assert.equal(doctor.getUnresolvedIssues().length, 0);
  return {
    scenario: 'Rafale de récupérations vérifiées',
    operations: total,
    durationMs: rounded(durationMs),
    operationsPerSecond: rounded(total / Math.max(durationMs, 0.001) * 1000),
    assertion: `${total}/${total} corrections validées`,
    passed: true
  };
}

async function snapshotPressure() {
  let tick = 0;
  const doctor = create({
    overlay: false,
    persist: false,
    maxSnapshots: 30,
    maxBreadcrumbs: 300,
    crashLoopThreshold: 10000,
    getReplayState: () => ({ tick: tick += 1, accessToken: 'must-not-leak' }),
    getSeed: () => 522
  });
  const startedAt = performance.now();
  for (let index = 0; index < 1000; index += 1) {
    doctor.breadcrumb('stress.input', { index, authorization: 'Bearer stress.secret.token' });
    if (index % 5 === 0) doctor.recordStateSnapshot('stress');
  }
  const incident = doctor.capture('runtime.exception', 'Panne de reproduction', {
    severity: 'high',
    includeState: false
  });
  await doctor.waitForIncident(incident);
  const bundle = doctor.buildReproductionBundle(incident.id);
  const durationMs = performance.now() - startedAt;
  assert.equal(doctor.stateSnapshots.length, 30);
  assert.equal(doctor.breadcrumbs.length, 300);
  assert.equal(doctor.verifyReproductionBundle(bundle).valid, true);
  assert.doesNotMatch(JSON.stringify(bundle), /must-not-leak|stress\.secret\.token/);
  return {
    scenario: 'Pression snapshots et confidentialité',
    operations: 1201,
    durationMs: rounded(durationMs),
    operationsPerSecond: rounded(1201 / Math.max(durationMs, 0.001) * 1000),
    assertion: 'Historique borné, secret masqué, checksum valide',
    passed: true
  };
}

async function regressionGauntlet() {
  const total = 60;
  const states = new Map(Array.from({ length: total }, (_item, index) => [`fault-${index}`, 'broken']));
  const doctor = create({
    overlay: false,
    persist: false,
    maxIncidents: 100,
    crashLoopThreshold: 10000,
    maxRecoveryHistory: 100,
    maxConcurrentRecoveries: 64,
    maxRecoveriesPerMinute: 1000
  });
  doctor.registerRecovery('stress.regression-fix', (incident) => {
    const key = incident.evidence.key;
    states.set(key, 'fixed');
    if (incident.evidence.mustRegress) setTimeout(() => states.set(key, 'broken'), 5);
    return true;
  }, {
    automatic: true,
    verify: (incident) => states.get(incident.evidence.key) === 'fixed',
    stabilityWindowMs: 20,
    stabilityChecks: 3,
    timeoutMs: 100,
    cooldownMs: 0,
    maxPerSession: total,
    maxConcurrent: total,
    failureThreshold: total + 1
  });
  const startedAt = performance.now();
  const incidents = [];
  for (let index = 0; index < total; index += 1) {
    incidents.push(doctor.capture(`stress.regression.${index.toString(36)}`, 'Correction sous observation', {
      severity: 'medium',
      recoveryCode: 'stress.regression-fix',
      evidence: { key: `fault-${index}`, mustRegress: index % 3 === 0 },
      includeState: false
    }));
  }
  await Promise.all(incidents.map((incident) => doctor.waitForIncident(incident)));
  const durationMs = performance.now() - startedAt;
  const expectedRegressions = Math.ceil(total / 3);
  const regressions = incidents.filter((incident) => incident.recovery && incident.recovery.regressionDetected).length;
  const resolved = incidents.filter((incident) => incident.status === 'resolved').length;
  assert.equal(regressions, expectedRegressions);
  assert.equal(doctor.metrics.regressions, expectedRegressions);
  assert.equal(resolved, total - expectedRegressions);
  assert.equal(doctor.getUnresolvedIssues().length, expectedRegressions);
  assert.equal(doctor.evaluateReleaseGate().passed, false);
  return {
    scenario: 'Gauntlet de régressions différées',
    operations: total,
    durationMs: rounded(durationMs),
    operationsPerSecond: rounded(total / Math.max(durationMs, 0.001) * 1000),
    assertion: `${expectedRegressions} rechutes détectées, ${resolved} corrections stables`,
    passed: true
  };
}

async function recoverySchedulerStorm() {
  const total = 120;
  const recoveryCodes = ['stress.queue.a', 'stress.queue.b', 'stress.queue.c', 'stress.queue.d'];
  const localActive = new Map(recoveryCodes.map((code) => [code, 0]));
  const localPeak = new Map(recoveryCodes.map((code) => [code, 0]));
  let globalActive = 0;
  let globalPeak = 0;
  const doctor = create({
    overlay: false,
    persist: false,
    maxIncidents: 150,
    crashLoopThreshold: 10000,
    maxConcurrentRecoveries: 8,
    maxRecoveriesPerMinute: 1000,
    recoveryQueueTimeoutMs: 5000
  });
  for (const code of recoveryCodes) {
    doctor.registerRecovery(code, async () => {
      localActive.set(code, localActive.get(code) + 1);
      localPeak.set(code, Math.max(localPeak.get(code), localActive.get(code)));
      globalActive += 1;
      globalPeak = Math.max(globalPeak, globalActive);
      await new Promise((resolve) => setTimeout(resolve, 5));
      globalActive -= 1;
      localActive.set(code, localActive.get(code) - 1);
      return true;
    }, {
      automatic: true,
      verify: () => true,
      cooldownMs: 0,
      maxPerSession: total,
      maxConcurrent: 3,
      queueTimeoutMs: 5000,
      failureThreshold: total + 1
    });
  }
  const startedAt = performance.now();
  const incidents = Array.from({ length: total }, (_item, index) => doctor.capture(`stress.queue.${index}`, 'Correction concurrente', {
    severity: 'medium',
    recoveryCode: recoveryCodes[index % recoveryCodes.length],
    includeState: false
  }));
  await Promise.all(incidents.map((incident) => doctor.waitForIncident(incident)));
  const durationMs = performance.now() - startedAt;
  const resolved = incidents.filter((incident) => incident.status === 'resolved').length;
  assert.equal(resolved, total);
  assert.ok(globalPeak <= 8, `pic global inattendu : ${globalPeak}`);
  assert.ok(Math.max(...localPeak.values()) <= 3, `pic local inattendu : ${Math.max(...localPeak.values())}`);
  assert.equal(doctor.metrics.recoveryQueue.queueTimeouts, 0);
  assert.equal(doctor.metrics.recoveryQueue.rateLimited, 0);
  assert.equal(doctor.metrics.recoveryQueue.active, 0);
  assert.equal(doctor.metrics.recoveryQueue.queued, 0);
  return {
    scenario: 'Orchestrateur sous tempête concurrente',
    operations: total,
    durationMs: rounded(durationMs),
    operationsPerSecond: rounded(total / Math.max(durationMs, 0.001) * 1000),
    assertion: `${total}/${total}, pic global ${globalPeak}/8, pic local ${Math.max(...localPeak.values())}/3, aucun timeout`,
    passed: true
  };
}

function toMarkdown(report) {
  const lines = [
    '# Stress test Charlie Game Doctor V4.2',
    '',
    `Date : ${report.generatedAt}`,
    `Version : ${report.doctorVersion}`,
    '',
    `Résultat : **${report.summary.passed}/${report.summary.total} scénarios réussis**`,
    '',
    '| Scénario | Opérations | Durée | Débit mesuré | Contrôle |',
    '| --- | ---: | ---: | ---: | --- |'
  ];
  for (const result of report.results) {
    lines.push(`| ${result.scenario} | ${result.operations} | ${result.durationMs} ms | ${result.operationsPerSecond}/s | ${result.assertion} |`);
  }
  lines.push(
    '',
    'Les durées sont des mesures locales synthétiques, pas une garantie pour tous les PC. Les critères de réussite portent sur la correction, les limites mémoire, la confidentialité, l’intégrité et les plafonds de concurrence.'
  );
  return `${lines.join('\n')}\n`;
}

async function main() {
  const results = [];
  results.push(await incidentStorm());
  results.push(await recoveryBurst());
  results.push(await snapshotPressure());
  results.push(await regressionGauntlet());
  results.push(await recoverySchedulerStorm());
  const report = {
    schema: 'charlie-game-doctor-stress/v4',
    generatedAt: new Date().toISOString(),
    doctorVersion: VERSION,
    environment: { node: process.version, platform: process.platform, architecture: process.arch },
    summary: {
      total: results.length,
      passed: results.filter((result) => result.passed).length,
      totalOperations: results.reduce((sum, result) => sum + result.operations, 0),
      totalDurationMs: rounded(results.reduce((sum, result) => sum + result.durationMs, 0))
    },
    results
  };
  fs.writeFileSync(path.join(__dirname, 'stress-results.json'), `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  fs.writeFileSync(path.join(__dirname, 'STRESS_V4.md'), toMarkdown(report), 'utf8');
  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  if (report.summary.passed !== report.summary.total) process.exitCode = 1;
}

main().catch((error) => {
  process.stderr.write(`${error.stack || error}\n`);
  process.exitCode = 1;
});
