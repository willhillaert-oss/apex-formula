'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { create, VERSION } = require('../charlie-game-doctor.js');

function buildMarkdown(report) {
  return [
    '# Campagne de chaos Charlie Game Doctor V4.2',
    '',
    `Date : ${report.generatedAt}`,
    `Version : ${VERSION}`,
    `Graine : ${report.seed}`,
    '',
    `Résultat : **${report.summary.passed}/${report.summary.total} scénarios réussis**`,
    '',
    `- Pannes récupérables corrigées et vérifiées : ${report.benchmark.resolved}/${report.benchmark.expectedResolved}`,
    `- Pannes non réparables routées vers la boîte spéciale : ${report.benchmark.unresolved}/${report.benchmark.expectedUnresolved}`,
    `- Durée totale : ${report.summary.durationMs} ms`,
    `- Campagne déterministe rejouée avec la même graine : ${report.benchmark.deterministicReplay ? 'oui' : 'non'}`,
    '',
    'Les injections sont synthétiques et ne modifient pas le code source. La campagne valide le chemin détection → diagnostic → réparation sûre vérifiée ou fiche de résolution.'
  ].join('\n') + '\n';
}

function createScenarios(state, recoverableCount, unresolvedCount) {
  const scenarios = [];
  for (let index = 0; index < recoverableCount; index += 1) {
    const key = `recoverable-${index}`;
    state.set(key, 'broken');
    scenarios.push({
      id: `safe-recovery-${String(index + 1).padStart(2, '0')}`,
      expectedStatus: 'resolved',
      expectedDiagnosis: 'unknown',
      inject: ({ doctor, random }) => doctor.capture(`chaos.recoverable.${index}`, `Panne synthétique sûre ${index + 1}`, {
        severity: random() > 0.75 ? 'high' : 'medium',
        recoveryCode: 'chaos.safe-recovery',
        evidence: { key },
        includeState: false
      }),
      verify: () => ({ success: state.get(key) === 'fixed', key })
    });
  }
  for (let index = 0; index < unresolvedCount; index += 1) {
    scenarios.push({
      id: `unresolved-routing-${String(index + 1).padStart(2, '0')}`,
      expectedStatus: 'unresolved',
      expectedDiagnosis: 'asset.load_failed',
      inject: ({ doctor }) => doctor.capture('asset.load_failed', `Asset de chaos sans repli ${index + 1}.glb`, {
        severity: 'high',
        stack: `Error\n at loadChaosAsset${String.fromCharCode(65 + index)} (chaos-assets.js:${index + 10}:4)`,
        evidence: { status: 404, chaosIndex: index },
        includeState: false
      }),
      verify: ({ doctor, incident }) => ({
        success: Boolean(incident && incident.issue
          && incident.issue.whatItMeans.explanation
          && incident.issue.howToFix.length
          && doctor.getUnresolvedIssues().some((issue) => issue.incidentId === incident.id))
      })
    });
  }
  return scenarios;
}

async function runOnce(seed) {
  const state = new Map();
  const doctor = create({
    gameName: 'Charlie Game Doctor — laboratoire de chaos',
    build: `${VERSION}-chaos-benchmark`,
    overlay: false,
    persist: false,
    allowChaosTesting: true,
    maxChaosScenarios: 50,
    maxRecoveriesPerMinute: 100,
    maxConcurrentRecoveries: 4,
    crashLoopThreshold: 10000
  });
  doctor.registerRecovery('chaos.safe-recovery', (incident) => {
    state.set(incident.evidence.key, 'fixed');
    return { success: true, key: incident.evidence.key };
  }, {
    automatic: true,
    risk: 'low',
    verify: (incident) => state.get(incident.evidence.key) === 'fixed',
    cooldownMs: 0,
    maxPerSession: 40,
    maxConcurrent: 2,
    failureThreshold: 5
  });
  const report = await doctor.runChaosCampaign(createScenarios(state, 32, 8), { seed });
  const resolved = doctor.getResolvedIncidents().length;
  const unresolved = doctor.getUnresolvedIssues().length;
  doctor.stop();
  return { report, resolved, unresolved };
}

async function main() {
  const seed = 'charlie-v4-certified-chaos';
  const first = await runOnce(seed);
  const replay = await runOnce(seed);
  const firstSignature = first.report.results.map((result) => [result.id, result.passed, result.status, result.diagnosis]);
  const replaySignature = replay.report.results.map((result) => [result.id, result.passed, result.status, result.diagnosis]);
  const deterministicReplay = JSON.stringify(firstSignature) === JSON.stringify(replaySignature);
  assert.equal(first.report.summary.total, 40);
  assert.equal(first.report.summary.passed, 40);
  assert.equal(first.report.summary.failed, 0);
  assert.equal(first.resolved, 32);
  assert.equal(first.unresolved, 8);
  assert.equal(deterministicReplay, true);
  const output = Object.assign({}, first.report, {
    doctorVersion: VERSION,
    benchmark: {
      expectedResolved: 32,
      resolved: first.resolved,
      expectedUnresolved: 8,
      unresolved: first.unresolved,
      deterministicReplay
    }
  });
  fs.writeFileSync(path.join(__dirname, 'chaos-results.json'), `${JSON.stringify(output, null, 2)}\n`, 'utf8');
  fs.writeFileSync(path.join(__dirname, 'CHAOS_V4.md'), buildMarkdown(output), 'utf8');
  process.stdout.write(`${JSON.stringify(output, null, 2)}\n`);
}

main().catch((error) => {
  process.stderr.write(`${error.stack || error}\n`);
  process.exitCode = 1;
});
