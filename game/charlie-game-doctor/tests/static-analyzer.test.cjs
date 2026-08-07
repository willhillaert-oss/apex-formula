'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const analyzer = path.resolve(__dirname, '../bin/analyze.mjs');

test('l’analyseur V4 trouve les défauts, produit SARIF/JUnit et accepte une baseline', () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'charlie-analyzer-'));
  const output = path.join(directory, 'report.json');
  const sarifOutput = path.join(directory, 'report.sarif');
  const junitOutput = path.join(directory, 'report.xml');
  try {
    fs.writeFileSync(path.join(directory, 'Track.glb'), 'fixture', 'utf8');
    fs.writeFileSync(path.join(directory, 'config.json'), '{ "broken": true, }', 'utf8');
    fs.writeFileSync(path.join(directory, 'game.js'), [
      "const accessToken = 'abcdefghijklmnop';",
      "const track = './track.glb';",
      'const webPreferences = { contextIsolation: false };',
      'while (true) { break; }',
      'void accessToken; void track; void webPreferences;'
    ].join('\n'), 'utf8');
    const result = spawnSync(process.execPath, [analyzer, directory, '--output', output, '--sarif', sarifOutput, '--junit', junitOutput], { encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr);
    const report = JSON.parse(fs.readFileSync(output, 'utf8'));
    const rules = new Set(report.findings.map((finding) => finding.rule));
    assert.equal(report.schema, 'charlie-game-doctor-static/v4');
    assert.equal(rules.has('json-syntax'), true);
    assert.equal(rules.has('hardcoded-secret'), true);
    assert.equal(rules.has('blocking-infinite-loop'), true);
    assert.equal(rules.has('asset-case-mismatch'), true);
    assert.equal(rules.has('electron-context-isolation-disabled'), true);
    assert.ok(report.findings.every((finding) => finding.fingerprint && finding.isNew === true));
    const sarif = JSON.parse(fs.readFileSync(sarifOutput, 'utf8'));
    assert.equal(sarif.version, '2.1.0');
    assert.equal(sarif.runs[0].results.length, report.findings.length);
    assert.match(fs.readFileSync(junitOutput, 'utf8'), /<testsuites/);
    const strict = spawnSync(process.execPath, [analyzer, directory, '--output', output, '--strict'], { encoding: 'utf8' });
    assert.equal(strict.status, 2);
    fs.writeFileSync(path.join(directory, 'game.js'), [
      '',
      'const accessToken = process.env.ACCESS_TOKEN;',
      "const track = './track.glb';",
      'const webPreferences = { contextIsolation: false };',
      'while (true) { break; }',
      'void accessToken; void track; void webPreferences;'
    ].join('\n'), 'utf8');
    const nextOutput = path.join(directory, 'report-next.json');
    const baseline = spawnSync(process.execPath, [analyzer, directory, '--output', nextOutput, '--baseline', output, '--strict'], { encoding: 'utf8' });
    assert.equal(baseline.status, 0, baseline.stderr);
    const nextReport = JSON.parse(fs.readFileSync(nextOutput, 'utf8'));
    assert.equal(nextReport.summary.newHigh, 0);
    assert.equal(nextReport.summary.resolvedSinceBaseline, 1);
    assert.equal(nextReport.inventory.jsonFiles, 1, 'les rapports générés et la baseline ne sont pas analysés comme fichiers du jeu');
    const unknown = spawnSync(process.execPath, [analyzer, directory, '--unknown-option'], { encoding: 'utf8' });
    assert.equal(unknown.status, 1);
    assert.match(unknown.stderr, /Option inconnue/);
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});
