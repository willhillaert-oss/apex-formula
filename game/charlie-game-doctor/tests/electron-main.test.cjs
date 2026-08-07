'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { EventEmitter } = require('node:events');
const { installGameDoctorMain } = require('../electron/game-doctor-main.cjs');

function fakeElectron(userData) {
  const app = new EventEmitter();
  app.getPath = () => userData;
  const handlers = new Map();
  const ipcMain = {
    removeHandler: (name) => handlers.delete(name),
    handle: (name, handler) => handlers.set(name, handler)
  };
  const shell = { openPath: async () => '' };
  return { electron: { app, ipcMain, shell }, handlers };
}

test('Electron écrit une fiche JSON et Markdown dans le dossier spécial', async () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'charlie-game-doctor-'));
  let installed;
  try {
    const { electron, handlers } = fakeElectron(directory);
    installed = installGameDoctorMain(electron);
    const issue = {
      schema: 'charlie-game-doctor-issue/v4',
      issueId: 'BUG-test-electron',
      occurrences: 2,
      lastSeenAt: new Date().toISOString(),
      bug: { title: 'IA bloquée', message: 'Quatre voitures ne progressent plus https://game.test/?token=private-value <script>alert(1)</script>', category: 'state.invariant', severity: 'high' },
      whatItMeans: { explanation: 'Le worker IA ne répond plus.', likelyCauses: ['Worker arrêté'] },
      howToFix: ['Redémarrer le worker', 'Ajouter un test de non-régression'],
      location: { source: 'ai-worker.js:42' },
      rootCause: { message: 'Worker IA arrêté', reason: 'Premier incident de la cascade', confidence: 0.91 },
      automaticRecovery: { attempted: true },
      quarantine: { subsystem: 'race-ai', applied: true },
      evidence: { authorization: 'Bearer private.secret.value', apiKey: 'sk-abcdefghijklmnop' },
      reproduction: { instruction: 'Importer le pack reproduction-test.json.' }
    };
    const result = await handlers.get('game-doctor:save-unresolved')(null, { filename: 'BUG-test-electron.json', issue });
    assert.equal(result.ok, true);
    assert.equal(fs.existsSync(result.paths.json), true);
    assert.equal(fs.existsSync(result.paths.markdown), true);
    const markdown = fs.readFileSync(result.paths.markdown, 'utf8');
    assert.match(markdown, /Cause racine probable/);
    assert.match(markdown, /Sous-système isolé : race-ai \(oui\)/);
    assert.match(markdown, /Importer le pack reproduction-test\.json/);
    assert.doesNotMatch(markdown, /<script>/);
    assert.doesNotMatch(markdown, /private-value/);
    assert.doesNotMatch(fs.readFileSync(result.paths.json, 'utf8'), /private\.secret\.value|abcdefghijklmnop|private-value/);
    assert.equal(fs.statSync(result.paths.json).mode & 0o777, 0o600);
    const opened = await handlers.get('game-doctor:open-unresolved-folder')();
    assert.deepEqual(opened, { ok: true, path: installed.unresolvedDir });
  } finally {
    if (installed) installed.dispose();
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test('Electron transforme un renderer disparu en bug critique exploitable', () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'charlie-game-doctor-'));
  let installed;
  try {
    const { electron } = fakeElectron(directory);
    installed = installGameDoctorMain(electron);
    electron.app.emit('render-process-gone', null, { getURL: () => 'file:///game/index.html' }, { reason: 'crashed', exitCode: 139 });
    const files = fs.readdirSync(installed.unresolvedDir);
    assert.equal(files.filter((name) => name.endsWith('.json')).length, 1);
    assert.equal(files.filter((name) => name.endsWith('.md')).length, 1);
    const issue = JSON.parse(fs.readFileSync(path.join(installed.unresolvedDir, files.find((name) => name.endsWith('.json'))), 'utf8'));
    assert.equal(issue.bug.severity, 'critical');
    assert.match(issue.bug.message, /crashed/);
  } finally {
    if (installed) installed.dispose();
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test('Electron limite la taille et applique la rétention des fiches', async () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'charlie-game-doctor-'));
  let installed;
  try {
    const { electron, handlers } = fakeElectron(directory);
    installed = installGameDoctorMain(electron, { maxReportBytes: 800, maxUnresolvedIssues: 1 });
    const oversized = await handlers.get('game-doctor:save-report')(null, {
      filename: 'huge.json',
      report: { payload: 'x'.repeat(2000) }
    });
    assert.equal(oversized.ok, false);
    assert.match(oversized.error, /supérieur/);

    const issue = (id) => ({
      schema: 'charlie-game-doctor-issue/v4',
      issueId: id,
      bug: { title: 'Bug', message: 'Panne', category: 'test', severity: 'high' },
      whatItMeans: { explanation: 'Explication', likelyCauses: [] },
      howToFix: ['Corriger'],
      location: {}
    });
    await handlers.get('game-doctor:save-unresolved')(null, { filename: 'first.json', issue: issue('first') });
    await new Promise((resolve) => setTimeout(resolve, 5));
    await handlers.get('game-doctor:save-unresolved')(null, { filename: 'second.json', issue: issue('second') });
    assert.equal(fs.readdirSync(installed.unresolvedDir).length, 2);
    assert.equal(installed.retention.maxUnresolvedFiles, 2);
  } finally {
    if (installed) installed.dispose();
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test('Electron autorise les artefacts CI et bloque les extensions dangereuses', async () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'charlie-game-doctor-'));
  let installed;
  try {
    const { electron, handlers } = fakeElectron(directory);
    installed = installGameDoctorMain(electron);
    const event = { senderFrame: { url: 'file:///game/index.html' } };
    const sarif = await handlers.get('game-doctor:save-artifact')(event, {
      filename: 'runtime.sarif',
      content: '{"version":"2.1.0"}',
      mimeType: 'application/sarif+json'
    });
    assert.equal(sarif.ok, true);
    assert.equal(fs.readFileSync(sarif.path, 'utf8'), '{"version":"2.1.0"}');
    const dangerous = await handlers.get('game-doctor:save-artifact')(event, {
      filename: 'payload.exe',
      content: 'MZ'
    });
    assert.equal(dangerous.ok, false);
    assert.match(dangerous.error, /extension/i);
  } finally {
    if (installed) installed.dispose();
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test('Electron refuse un renderer distant et limite les écritures IPC', async () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'charlie-game-doctor-'));
  let installed;
  try {
    const { electron, handlers } = fakeElectron(directory);
    installed = installGameDoctorMain(electron, { maxIpcWritesPerMinute: 1 });
    const remoteEvent = { senderFrame: { url: 'https://evil.example/game' } };
    const rejected = await handlers.get('game-doctor:save-report')(remoteEvent, {
      filename: 'remote.json',
      report: { ok: true }
    });
    assert.equal(rejected.ok, false);
    assert.match(rejected.error, /non autorisé/i);

    const localEvent = { senderFrame: { url: 'file:///game/index.html' } };
    const accepted = await handlers.get('game-doctor:save-report')(localEvent, {
      filename: 'first.json',
      report: { ok: true }
    });
    const limited = await handlers.get('game-doctor:save-report')(localEvent, {
      filename: 'second.json',
      report: { ok: true }
    });
    assert.equal(accepted.ok, true);
    assert.equal(limited.ok, false);
    assert.match(limited.error, /écritures par minute/i);
    assert.equal(installed.stats.rejectedSender, 1);
    assert.equal(installed.stats.rateLimited, 1);
  } finally {
    if (installed) installed.dispose();
    fs.rmSync(directory, { recursive: true, force: true });
  }
});
