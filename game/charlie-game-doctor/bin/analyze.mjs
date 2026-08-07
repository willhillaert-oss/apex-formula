#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const SOURCE_EXTENSIONS = new Set(['.js', '.mjs', '.cjs', '.jsx', '.ts', '.tsx', '.html', '.htm', '.css']);
const JSON_EXTENSIONS = new Set(['.json', '.jsonc']);
const ASSET_EXTENSIONS = new Set(['.glb', '.gltf', '.bin', '.png', '.jpg', '.jpeg', '.webp', '.ktx2', '.hdr', '.mp3', '.wav', '.ogg']);
const IGNORED_DIRECTORIES = new Set(['node_modules', '.git', 'dist', 'build', 'release', 'coverage']);
const TOOLKIT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function parseArgs(argv) {
  const args = { target: '.', output: '.game-doctor/static-report.json', strict: false, sarif: null, junit: null, baseline: null, errors: [] };
  const values = argv.slice(2);
  if (values[0] && !values[0].startsWith('-')) args.target = values.shift();
  for (let index = 0; index < values.length; index += 1) {
    const readValue = (flag) => {
      const value = values[index + 1];
      if (!value || value.startsWith('-')) {
        args.errors.push(`Valeur manquante pour ${flag}`);
        return null;
      }
      index += 1;
      return value;
    };
    if (values[index] === '--output') args.output = readValue('--output') || args.output;
    else if (values[index] === '--sarif') args.sarif = readValue('--sarif');
    else if (values[index] === '--junit') args.junit = readValue('--junit');
    else if (values[index] === '--baseline') args.baseline = readValue('--baseline');
    else if (values[index] === '--strict') args.strict = true;
    else if (values[index] === '--help' || values[index] === '-h') args.help = true;
    else args.errors.push(`Option inconnue : ${values[index]}`);
  }
  return args;
}

function stableHash(value) {
  const text = String(value || '');
  let result = 2166136261;
  for (let index = 0; index < text.length; index += 1) {
    result ^= text.charCodeAt(index);
    result = Math.imul(result, 16777619);
  }
  return (result >>> 0).toString(16).padStart(8, '0');
}

function findingFingerprint(finding) {
  const normalizedEvidence = String(finding.evidence || '').replace(/\b\d+(?:\.\d+)?\b/g, '#');
  // La ligne est volontairement exclue : insérer du code plus haut ne doit pas
  // transformer une dette connue en nouveau défaut dans la baseline.
  return stableHash(`${finding.rule}|${finding.file}|${normalizedEvidence}`);
}

function walk(root) {
  const files = [];
  const pending = [root];
  while (pending.length) {
    const current = pending.pop();
    let entries;
    try { entries = fs.readdirSync(current, { withFileTypes: true }); } catch { continue; }
    for (const entry of entries) {
      if (entry.name.startsWith('.') && entry.name !== '.env.example') continue;
      const fullPath = path.join(current, entry.name);
      if (entry.isDirectory()) {
        if (!IGNORED_DIRECTORIES.has(entry.name)) pending.push(fullPath);
      } else if (entry.isFile()) files.push(fullPath);
    }
  }
  return files;
}

function lineNumber(text, index) {
  return text.slice(0, index).split('\n').length;
}

function addRegexFindings(findings, file, text, rule) {
  rule.regex.lastIndex = 0;
  let match;
  while ((match = rule.regex.exec(text))) {
    findings.push({
      rule: rule.id,
      severity: rule.severity,
      file,
      line: lineNumber(text, match.index),
      message: rule.message,
      evidence: String(match[0]).replace(/\s+/g, ' ').slice(0, 180)
    });
    if (!rule.regex.global) break;
  }
}

const RULES = [
  {
    id: 'unsafe-eval', severity: 'high',
    regex: /\beval\s*\(|\bnew\s+Function\s*\(/g,
    message: 'Exécution dynamique détectée : risque de crash, injection et comportement impossible à analyser statiquement.'
  },
  {
    id: 'empty-catch', severity: 'high',
    regex: /catch\s*\([^)]*\)\s*\{\s*\}/g,
    message: 'Erreur avalée par un catch vide : la cause réelle sera invisible.'
  },
  {
    id: 'non-deterministic-random', severity: 'low',
    regex: /\bMath\.random\s*\(/g,
    message: 'Math.random rend la reproduction exacte d’une course difficile. Prévoir une graine en mode diagnostic.'
  },
  {
    id: 'sync-storage-write', severity: 'medium',
    regex: /\blocalStorage\.setItem\s*\(/g,
    message: 'Écriture localStorage synchrone : entourer la sauvegarde d’un contrôle de quota et éviter la boucle de rendu.'
  },
  {
    id: 'blocking-infinite-loop', severity: 'high',
    regex: /\bwhile\s*\(\s*true\s*\)|\bfor\s*\(\s*;\s*;\s*\)/g,
    message: 'Boucle potentiellement infinie détectée : ajouter une condition d’arrêt et un budget par frame.'
  },
  {
    id: 'unsafe-html-write', severity: 'high',
    regex: /\bdocument\.write\s*\(|\.innerHTML\s*=\s*(?!`\s*<style>)/g,
    message: 'Écriture HTML directe détectée : risque d’injection ou de destruction involontaire du DOM.'
  },
  {
    id: 'insecure-http', severity: 'medium',
    regex: /["'`]http:\/\/[^\s"'`]+/g,
    message: 'Ressource HTTP non chiffrée détectée : utiliser HTTPS ou un asset local empaqueté.'
  },
  {
    id: 'hardcoded-secret', severity: 'high',
    regex: /\b(?:apiKey|api_key|accessToken|access_token|clientSecret|client_secret)\s*[:=]\s*["'][^"']{12,}["']/g,
    message: 'Secret probablement codé en dur : le retirer du renderer et le faire tourner immédiatement.'
  },
  {
    id: 'electron-node-integration', severity: 'critical',
    regex: /\bnodeIntegration\s*:\s*true\b/g,
    message: 'nodeIntegration activé dans un renderer Electron : exposition directe des API Node en cas de contenu compromis.'
  },
  {
    id: 'electron-context-isolation-disabled', severity: 'high',
    regex: /\bcontextIsolation\s*:\s*false\b/g,
    message: 'contextIsolation désactivé : le preload et la page partagent un contexte JavaScript trop puissant.'
  },
  {
    id: 'electron-web-security-disabled', severity: 'critical',
    regex: /\b(?:webSecurity\s*:\s*false|allowRunningInsecureContent\s*:\s*true)\b/g,
    message: 'Protection web Electron désactivée : réactiver l’isolation réseau et le contrôle d’origine.'
  },
  {
    id: 'wildcard-postmessage', severity: 'high',
    regex: /\.postMessage\s*\([^,]+,\s*["'`]\*["'`]\s*\)/g,
    message: 'postMessage utilise une origine joker : définir explicitement l’origine destinataire.'
  },
  {
    id: 'shell-command-interpolation', severity: 'high',
    regex: /\bexec(?:Sync)?\s*\(\s*`[^`]*\$\{/g,
    message: 'Commande shell construite par interpolation : utiliser spawn/execFile avec des arguments séparés et validés.'
  },
  {
    id: 'unbounded-delta-time', severity: 'medium',
    regex: /(?:delta|dt|deltaTime)\s*=\s*(?:clock\.)?(?:getDelta\s*\(\)|[^;\n]+performance\.now[^;\n]+)/gi,
    message: 'Delta time détecté : vérifier qu’il est borné avant la simulation physique.'
  },
  {
    id: 'debug-marker', severity: 'info',
    regex: /\b(?:TODO|FIXME|HACK|BUG)\b[^\n]*/g,
    message: 'Marqueur de dette technique présent.'
  }
];

function analyzeSyntax(file, relative) {
  const extension = path.extname(file).toLowerCase();
  if (!['.js', '.mjs', '.cjs'].includes(extension)) return null;
  const result = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' });
  if (result.status === 0) return null;
  return {
    rule: 'javascript-syntax',
    severity: 'critical',
    file: relative,
    line: null,
    message: 'Le fichier JavaScript ne passe pas la vérification de syntaxe Node.',
    evidence: `${result.stderr || result.stdout}`.trim().slice(0, 1200)
  };
}

function analyzeJson(file, relative) {
  if (path.extname(file).toLowerCase() !== '.json') return null;
  try {
    JSON.parse(fs.readFileSync(file, 'utf8'));
    return null;
  } catch (error) {
    return {
      rule: 'json-syntax',
      severity: 'high',
      file: relative,
      line: null,
      message: 'Le fichier JSON est invalide et peut casser le build ou le chargement.',
      evidence: String(error && error.message || error).slice(0, 500)
    };
  }
}

function analyzeAssetReferences(file, relative, text, root, exactPaths, lowerPaths) {
  const findings = [];
  const regex = /["'`]([^"'`\r\n]+?\.(?:glb|gltf|bin|png|jpe?g|webp|ktx2|hdr|mp3|wav|ogg)(?:[?#][^"'`\r\n]*)?)["'`]/gi;
  let match;
  while ((match = regex.exec(text))) {
    const reference = match[1];
    if (/^(?:data|blob|https?|file):/i.test(reference) || reference.includes('${')) continue;
    const clean = reference.split(/[?#]/, 1)[0].replaceAll('\\', '/');
    const target = clean.startsWith('/')
      ? path.resolve(root, `.${clean}`)
      : path.resolve(path.dirname(file), clean);
    if (exactPaths.has(target)) continue;
    const caseMatch = lowerPaths.get(target.toLowerCase());
    findings.push({
      rule: caseMatch ? 'asset-case-mismatch' : 'asset-reference-missing',
      severity: caseMatch ? 'high' : 'medium',
      file: relative,
      line: lineNumber(text, match.index),
      message: caseMatch
        ? 'La casse de la référence asset diffère du fichier réel et peut casser le package.'
        : 'La référence pointe vers un asset local absent du dossier analysé.',
      evidence: caseMatch ? `${reference} → ${path.relative(root, caseMatch).replaceAll(path.sep, '/')}` : reference
    });
  }
  return findings;
}

function buildSarif(findings) {
  const ruleIds = Array.from(new Set(findings.map((finding) => finding.rule))).sort();
  const ruleIndex = new Map(ruleIds.map((id, index) => [id, index]));
  const firstByRule = new Map();
  for (const finding of findings) if (!firstByRule.has(finding.rule)) firstByRule.set(finding.rule, finding);
  const level = { critical: 'error', high: 'error', medium: 'warning', low: 'note', info: 'note' };
  return {
    version: '2.1.0',
    $schema: 'https://json.schemastore.org/sarif-2.1.0.json',
    runs: [{
      tool: {
        driver: {
          name: 'Charlie Game Doctor',
          version: '4.2.0',
          rules: ruleIds.map((id) => ({
            id,
            shortDescription: { text: firstByRule.get(id).message },
            defaultConfiguration: { level: level[firstByRule.get(id).severity] || 'warning' }
          }))
        }
      },
      results: findings.map((finding) => ({
        ruleId: finding.rule,
        ruleIndex: ruleIndex.get(finding.rule),
        level: level[finding.severity] || 'warning',
        message: { text: `${finding.message}${finding.evidence ? ` — ${finding.evidence}` : ''}` },
        partialFingerprints: { primaryLocationLineHash: finding.fingerprint },
        baselineState: finding.isNew ? 'new' : 'unchanged',
        locations: [{
          physicalLocation: {
            artifactLocation: { uri: finding.file },
            region: finding.line ? { startLine: finding.line } : undefined
          }
        }],
        properties: { severity: finding.severity, isNew: finding.isNew !== false }
      }))
    }]
  };
}

function escapeXml(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function buildJunit(findings, target) {
  const failures = findings.filter((finding) => ['critical', 'high'].includes(finding.severity)).length;
  const skipped = findings.length - failures;
  const cases = findings.map((finding) => {
    const name = escapeXml(`${finding.rule}: ${finding.file}${finding.line ? `:${finding.line}` : ''}`);
    if (['critical', 'high'].includes(finding.severity)) {
      return `    <testcase classname="${escapeXml(finding.rule)}" name="${name}"><failure type="${escapeXml(finding.severity)}" message="${escapeXml(finding.message)}">${escapeXml(finding.evidence || '')}</failure></testcase>`;
    }
    return `    <testcase classname="${escapeXml(finding.rule)}" name="${name}"><skipped message="${escapeXml(finding.severity)}: ${escapeXml(finding.message)}"/></testcase>`;
  });
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<testsuites tests="${findings.length}" failures="${failures}" skipped="${skipped}">`,
    `  <testsuite name="Charlie Game Doctor Static — ${escapeXml(target)}" tests="${findings.length}" failures="${failures}" skipped="${skipped}">`,
    ...cases,
    '  </testsuite>',
    '</testsuites>',
    ''
  ].join('\n');
}

function main() {
  const args = parseArgs(process.argv);
  if (args.help) {
    process.stdout.write('Usage: charlie-game-doctor [dossier] [--output rapport.json] [--sarif rapport.sarif] [--junit rapport.xml] [--baseline ancien.json] [--strict]\n');
    return 0;
  }
  if (args.errors.length) {
    process.stderr.write(`${args.errors.join('\n')}\n`);
    return 1;
  }
  const root = path.resolve(args.target);
  if (!fs.existsSync(root) || !fs.statSync(root).isDirectory()) {
    process.stderr.write(`Dossier introuvable : ${root}\n`);
    return 1;
  }

  const output = path.resolve(args.output);
  const sarifOutput = args.sarif ? path.resolve(args.sarif) : null;
  const junitOutput = args.junit ? path.resolve(args.junit) : null;
  const baselinePath = args.baseline ? path.resolve(args.baseline) : null;
  const generatedArtifacts = new Set([output, sarifOutput, junitOutput, baselinePath].filter(Boolean));
  const findings = [];
  const inventory = { files: 0, sourceFiles: 0, jsonFiles: 0, assetFiles: 0, totalBytes: 0, largeAssets: [] };
  const basenames = new Map();
  const toolkitIsInsideTarget = root !== TOOLKIT_ROOT
    && !path.relative(root, TOOLKIT_ROOT).startsWith('..')
    && !path.isAbsolute(path.relative(root, TOOLKIT_ROOT));
  const files = walk(root).filter((file) => {
    const resolved = path.resolve(file);
    if (generatedArtifacts.has(resolved)) return false;
    return !(toolkitIsInsideTarget
      && !path.relative(TOOLKIT_ROOT, file).startsWith('..')
      && !path.isAbsolute(path.relative(TOOLKIT_ROOT, file)));
  });
  const exactPaths = new Set(files.map((file) => path.resolve(file)));
  const lowerPaths = new Map(files.map((file) => [path.resolve(file).toLowerCase(), path.resolve(file)]));
  inventory.files = files.length;

  for (const file of files) {
    const stat = fs.statSync(file);
    const relative = path.relative(root, file).replaceAll(path.sep, '/');
    const extension = path.extname(file).toLowerCase();
    inventory.totalBytes += stat.size;
    const normalizedBase = path.basename(file).toLowerCase();
    if (!basenames.has(normalizedBase)) basenames.set(normalizedBase, []);
    basenames.get(normalizedBase).push(relative);

    if (SOURCE_EXTENSIONS.has(extension)) {
      inventory.sourceFiles += 1;
      const syntaxFinding = analyzeSyntax(file, relative);
      if (syntaxFinding) findings.push(syntaxFinding);
      if (stat.size <= 8 * 1024 * 1024) {
        const text = fs.readFileSync(file, 'utf8');
        for (const rule of RULES) addRegexFindings(findings, relative, text, rule);
        findings.push(...analyzeAssetReferences(file, relative, text, root, exactPaths, lowerPaths));
      } else {
        findings.push({
          rule: 'oversized-source', severity: 'medium', file: relative, line: null,
          message: 'Fichier source supérieur à 8 Mio : maintenance, parsing et démarrage plus fragiles.',
          evidence: `${Math.round(stat.size / 1024 / 1024)} Mio`
        });
      }
    }

    if (JSON_EXTENSIONS.has(extension)) {
      inventory.jsonFiles += 1;
      const jsonFinding = analyzeJson(file, relative);
      if (jsonFinding) findings.push(jsonFinding);
    }

    if (ASSET_EXTENSIONS.has(extension)) {
      inventory.assetFiles += 1;
      if (stat.size >= 25 * 1024 * 1024) {
        inventory.largeAssets.push({ file: relative, bytes: stat.size, mib: Math.round(stat.size / 1024 / 1024 * 10) / 10 });
        findings.push({
          rule: 'large-asset',
          severity: stat.size >= 100 * 1024 * 1024 ? 'high' : 'medium',
          file: relative,
          line: null,
          message: 'Asset lourd susceptible d’allonger le chargement ou de saturer la mémoire.',
          evidence: `${Math.round(stat.size / 1024 / 1024 * 10) / 10} Mio`
        });
      }
    }
  }

  for (const [basename, paths] of basenames.entries()) {
    if (paths.length <= 1) continue;
    const exactNames = new Set(paths.map((item) => path.basename(item)));
    if (exactNames.size > 1) {
      findings.push({
        rule: 'case-collision', severity: 'high', file: paths[0], line: null,
        message: 'Plusieurs fichiers ne diffèrent que par la casse, ce qui peut casser le build selon le système.',
        evidence: `${basename}: ${paths.join(', ')}`
      });
    }
  }

  const severityOrder = { critical: 0, high: 1, medium: 2, low: 3, info: 4 };
  findings.sort((a, b) => severityOrder[a.severity] - severityOrder[b.severity] || a.file.localeCompare(b.file));
  let baselineFingerprints = null;
  if (args.baseline) {
    try {
      const baseline = JSON.parse(fs.readFileSync(baselinePath, 'utf8'));
      baselineFingerprints = new Set((Array.isArray(baseline.findings) ? baseline.findings : [])
        .map((finding) => finding.fingerprint || findingFingerprint(finding)));
    } catch (error) {
      process.stderr.write(`Baseline invalide : ${error.message}\n`);
      return 1;
    }
  }
  for (const finding of findings) {
    finding.fingerprint = findingFingerprint(finding);
    finding.isNew = baselineFingerprints ? !baselineFingerprints.has(finding.fingerprint) : true;
  }
  const currentFingerprints = new Set(findings.map((finding) => finding.fingerprint));
  const resolvedSinceBaseline = baselineFingerprints
    ? Array.from(baselineFingerprints).filter((fingerprint) => !currentFingerprints.has(fingerprint)).length
    : 0;
  const summary = {
    critical: findings.filter((item) => item.severity === 'critical').length,
    high: findings.filter((item) => item.severity === 'high').length,
    medium: findings.filter((item) => item.severity === 'medium').length,
    low: findings.filter((item) => item.severity === 'low').length,
    info: findings.filter((item) => item.severity === 'info').length,
    newFindings: findings.filter((item) => item.isNew).length,
    newCritical: findings.filter((item) => item.isNew && item.severity === 'critical').length,
    newHigh: findings.filter((item) => item.isNew && item.severity === 'high').length,
    resolvedSinceBaseline
  };
  const report = {
    schema: 'charlie-game-doctor-static/v4',
    analyzerVersion: '4.2.0',
    generatedAt: new Date().toISOString(),
    target: root,
    inventory,
    summary,
    baseline: args.baseline ? { path: baselinePath, knownFindings: baselineFingerprints.size } : null,
    findings
  };
  fs.mkdirSync(path.dirname(output), { recursive: true });
  fs.writeFileSync(output, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  if (sarifOutput) {
    fs.mkdirSync(path.dirname(sarifOutput), { recursive: true });
    fs.writeFileSync(sarifOutput, `${JSON.stringify(buildSarif(findings), null, 2)}\n`, 'utf8');
  }
  if (junitOutput) {
    fs.mkdirSync(path.dirname(junitOutput), { recursive: true });
    fs.writeFileSync(junitOutput, buildJunit(findings, root), 'utf8');
  }
  const blockingFindings = baselineFingerprints ? findings.filter((finding) => finding.isNew) : findings;
  const blockingCritical = blockingFindings.filter((finding) => finding.severity === 'critical').length;
  const blockingHigh = blockingFindings.filter((finding) => finding.severity === 'high').length;
  process.stdout.write(`Game Doctor : ${findings.length} signalement(s), ${summary.newFindings} nouveau(x), ${summary.resolvedSinceBaseline} résolu(s) — ${summary.critical} critique(s), ${summary.high} élevé(s).\nRapport : ${output}${sarifOutput ? `\nSARIF : ${sarifOutput}` : ''}${junitOutput ? `\nJUnit : ${junitOutput}` : ''}\n`);
  return blockingCritical > 0 || (args.strict && blockingHigh > 0) ? 2 : 0;
}

process.exitCode = main();
