'use strict';

const fs = require('node:fs');
const path = require('node:path');

function sanitizeFilename(value) {
  return String(value || 'game-doctor-report.json').replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 160);
}

function boundedInteger(value, fallback, minimum, maximum) {
  const candidate = typeof value === 'number' && Number.isFinite(value) ? value : fallback;
  return Math.floor(Math.min(maximum, Math.max(minimum, candidate)));
}

function redactText(value) {
  return String(value == null ? '' : value)
    .replace(/\bBearer\s+[A-Za-z0-9._~+\/-]+=*/gi, 'Bearer [REDACTED]')
    .replace(/\bsk-[A-Za-z0-9_-]{12,}\b/g, '[REDACTED_API_KEY]')
    .replace(/([?&](?:token|access[_-]?token|refresh[_-]?token|api[_-]?key|key|secret|password|authorization)=)[^&#\s]+/gi, '$1[REDACTED]');
}

function safeJson(value) {
  const seen = new WeakSet();
  try {
    return JSON.stringify(value, (key, current) => {
      if (/^(?:password|passphrase|secret|token|api[_-]?key|authorization|cookie|session)$/i.test(key)) return '[REDACTED]';
      if (typeof current === 'string') return redactText(current);
      if (typeof current === 'bigint') return `${current}n`;
      if (current && typeof current === 'object') {
        if (seen.has(current)) return '[Circular]';
        seen.add(current);
      }
      return current;
    }, 2);
  } catch { return JSON.stringify({ error: 'Rapport non sérialisable' }); }
}

function markdownText(value) {
  return redactText(value)
    .replace(/\\/g, '\\\\')
    .replace(/([\[\]()])/g, '\\$1')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function atomicWrite(target, content) {
  const temporary = `${target}.${process.pid}.${Date.now()}.tmp`;
  const backup = `${target}.${process.pid}.${Date.now()}.bak`;
  let descriptor = null;
  try {
    descriptor = fs.openSync(temporary, 'wx', 0o600);
    fs.writeFileSync(descriptor, content, 'utf8');
    fs.fsyncSync(descriptor);
    fs.closeSync(descriptor);
    descriptor = null;
    try {
      fs.renameSync(temporary, target);
    } catch (error) {
      if (!fs.existsSync(target)) throw error;
      fs.renameSync(target, backup);
      try {
        fs.renameSync(temporary, target);
        fs.unlinkSync(backup);
      } catch (replacementError) {
        try { if (!fs.existsSync(target) && fs.existsSync(backup)) fs.renameSync(backup, target); } catch { /* best effort */ }
        throw replacementError;
      }
    }
  } finally {
    try { if (descriptor != null) fs.closeSync(descriptor); } catch { /* best effort */ }
    try { if (fs.existsSync(temporary)) fs.unlinkSync(temporary); } catch { /* best effort */ }
    try { if (fs.existsSync(backup)) fs.unlinkSync(backup); } catch { /* best effort */ }
  }
}

function pruneDirectory(directory, maxFiles) {
  if (!Number.isFinite(maxFiles) || maxFiles <= 0) return 0;
  const files = fs.readdirSync(directory)
    .map((name) => {
      const target = path.join(directory, name);
      try { return { target, name, stat: fs.statSync(target) }; } catch { return null; }
    })
    .filter((entry) => entry && entry.stat.isFile() && !entry.name.endsWith('.tmp'))
    .sort((a, b) => b.stat.mtimeMs - a.stat.mtimeMs);
  let removed = 0;
  for (const entry of files.slice(maxFiles)) {
    try { fs.unlinkSync(entry.target); removed += 1; } catch { /* la rétention ne doit jamais casser le jeu */ }
  }
  return removed;
}

function pruneIssuePairs(directory, maxIssues) {
  if (!Number.isFinite(maxIssues) || maxIssues <= 0) return 0;
  const groups = new Map();
  for (const name of fs.readdirSync(directory)) {
    if (name.endsWith('.tmp')) continue;
    const target = path.join(directory, name);
    let stat;
    try { stat = fs.statSync(target); } catch { continue; }
    if (!stat.isFile()) continue;
    const base = name.replace(/\.(json|md)$/i, '');
    if (!groups.has(base)) groups.set(base, { base, files: [], mtimeMs: 0 });
    const group = groups.get(base);
    group.files.push(target);
    group.mtimeMs = Math.max(group.mtimeMs, stat.mtimeMs);
  }
  const sorted = Array.from(groups.values()).sort((a, b) => b.mtimeMs - a.mtimeMs);
  let removed = 0;
  for (const group of sorted.slice(maxIssues)) {
    for (const target of group.files) {
      try { fs.unlinkSync(target); removed += 1; } catch { /* best effort */ }
    }
  }
  return removed;
}

function issueToMarkdown(issue) {
  const bug = issue && issue.bug || {};
  const meaning = issue && issue.whatItMeans || {};
  const fixes = Array.isArray(issue && issue.howToFix) ? issue.howToFix : [];
  const causes = Array.isArray(meaning.likelyCauses) ? meaning.likelyCauses : [];
  const rootCause = issue && issue.rootCause || {};
  const recovery = issue && issue.automaticRecovery || {};
  const recoveryPlan = recovery.plan || {};
  const quarantine = issue && issue.quarantine || null;
  return [
    `# ${markdownText(issue && issue.issueId || 'Bug à corriger')} — ${markdownText(bug.title || 'Incident')}`,
    '',
    '## Quel est le bug ?',
    '',
    markdownText(bug.message || 'Message indisponible'),
    '',
    `Catégorie : ${markdownText(bug.category || 'inconnue')}`,
    `Gravité : ${markdownText(bug.severity || 'inconnue')}`,
    '',
    '## En quoi consiste-t-il ?',
    '',
    markdownText(meaning.explanation || 'Explication indisponible'),
    '',
    'Causes probables :',
    ...causes.map((cause) => `- ${markdownText(cause)}`),
    '',
    '## Cause racine probable',
    '',
    markdownText(rootCause.message || bug.message || 'Cause non déterminée'),
    rootCause.reason ? `Raison : ${markdownText(rootCause.reason)}` : '',
    typeof rootCause.confidence === 'number' ? `Confiance : ${Math.round(rootCause.confidence * 100)} %` : '',
    '',
    '## Comment le régler ?',
    '',
    ...fixes.map((fix, index) => `${index + 1}. ${markdownText(fix)}`),
    '',
    '## Emplacement et preuve',
    '',
    `Source : ${markdownText(issue && issue.location && issue.location.source || 'non déterminée')}`,
    `Occurrences : ${issue && issue.occurrences || 1}`,
    `Dernière détection : ${issue && issue.lastSeenAt || 'inconnue'}`,
    `Récupération automatique tentée : ${recovery.attempted ? 'oui' : 'non'}`,
    recoveryPlan.available ? `Confiance de la correction : ${Math.round((recoveryPlan.confidence || 0) * 100)} % (risque ${recoveryPlan.risk || 'inconnu'})` : '',
    issue && issue.regressions ? `Régressions observées : ${issue.regressions}` : '',
    quarantine ? `Sous-système isolé : ${quarantine.subsystem || 'inconnu'} (${quarantine.applied ? 'oui' : 'non'})` : '',
    '',
    '## Reproduction',
    '',
    markdownText(issue && issue.reproduction && issue.reproduction.instruction || 'Exporter le pack de reproduction depuis le panneau Game Doctor.'),
    ''
  ].filter((line) => line !== null && line !== undefined).join('\n');
}

function installGameDoctorMain(electron, options = {}) {
  if (!electron || !electron.app || !electron.ipcMain) throw new Error('Electron app et ipcMain sont requis');
  const { app, ipcMain, shell } = electron;
  const reportDir = options.reportDir || path.join(app.getPath('userData'), 'game-doctor-reports');
  const unresolvedDir = options.unresolvedDir || path.join(reportDir, 'bugs-a-corriger');
  const maxReportBytes = boundedInteger(options.maxReportBytes, 10 * 1024 * 1024, 1024, 100 * 1024 * 1024);
  const maxReports = boundedInteger(options.maxReports, 100, 1, 10000);
  const maxUnresolvedIssues = boundedInteger(options.maxUnresolvedIssues, 200, 1, 10000);
  const maxUnresolvedFiles = maxUnresolvedIssues * 2;
  const maxIpcWritesPerMinute = boundedInteger(options.maxIpcWritesPerMinute, 120, 1, 10000);
  const protocolInput = Array.isArray(options.allowedProtocols) ? options.allowedProtocols : ['file:', 'app:'];
  const allowedProtocols = new Set(protocolInput.filter((protocol) => typeof protocol === 'string' && /^[a-z][a-z0-9+.-]*:$/i.test(protocol)));
  const originInput = Array.isArray(options.allowedOrigins) ? options.allowedOrigins : null;
  const allowedOrigins = originInput ? new Set(originInput.flatMap((origin) => {
    try { return [new URL(origin).origin]; } catch { return []; }
  })) : null;
  const ipcWriteTimestamps = [];
  const stats = { writes: 0, rejectedSender: 0, rateLimited: 0, oversized: 0, invalidPayload: 0, prunedFiles: 0 };
  fs.mkdirSync(reportDir, { recursive: true, mode: 0o700 });
  fs.mkdirSync(unresolvedDir, { recursive: true, mode: 0o700 });
  try { fs.chmodSync(reportDir, 0o700); } catch { /* certaines plateformes ignorent les modes POSIX */ }
  try { fs.chmodSync(unresolvedDir, 0o700); } catch { /* best effort */ }

  const senderAllowed = (event) => {
    if (typeof options.validateSender === 'function') {
      try { return options.validateSender(event) === true; } catch { return false; }
    }
    const url = event && event.senderFrame && event.senderFrame.url
      || event && event.sender && typeof event.sender.getURL === 'function' && event.sender.getURL()
      || '';
    if (!url) return options.requireSenderUrl !== true;
    try {
      const parsed = new URL(url);
      if (allowedOrigins && allowedOrigins.has(parsed.origin)) return true;
      return allowedProtocols.has(parsed.protocol);
    } catch { return false; }
  };

  const authorize = (event, write = false) => {
    if (!senderAllowed(event)) {
      stats.rejectedSender += 1;
      return { ok: false, error: 'Émetteur IPC non autorisé' };
    }
    if (!write) return null;
    const current = Date.now();
    while (ipcWriteTimestamps.length && ipcWriteTimestamps[0] < current - 60000) ipcWriteTimestamps.shift();
    if (ipcWriteTimestamps.length >= maxIpcWritesPerMinute) {
      stats.rateLimited += 1;
      return { ok: false, error: `Limite de ${maxIpcWritesPerMinute} écritures par minute atteinte` };
    }
    ipcWriteTimestamps.push(current);
    return null;
  };

  const contentWithinLimit = (content) => {
    const accepted = Buffer.byteLength(content, 'utf8') <= maxReportBytes;
    if (!accepted) stats.oversized += 1;
    return accepted;
  };

  const writeIncident = (category, payload) => {
    const name = `${new Date().toISOString().replace(/[:.]/g, '-')}-${sanitizeFilename(category)}.json`;
    const target = path.join(reportDir, name);
    atomicWrite(target, safeJson({ category, occurredAt: new Date().toISOString(), payload }));
    stats.writes += 1;
    stats.prunedFiles += pruneDirectory(reportDir, maxReports) || 0;
    return target;
  };

  const writeUnresolvedSystemIssue = (category, message, payload) => {
    const stamp = new Date().toISOString();
    const issue = {
      schema: 'charlie-game-doctor-issue/v4',
      issueId: `BUG-${stamp.replace(/[^0-9]/g, '').slice(0, 17)}-${sanitizeFilename(category)}`,
      createdAt: stamp,
      lastSeenAt: stamp,
      occurrences: 1,
      status: 'to_fix',
      bug: { title: 'Crash Electron non récupéré', message, category, severity: 'critical' },
      whatItMeans: {
        explanation: 'Un processus Electron s’est arrêté. Game Doctor ne peut pas restaurer ce processus de manière sûre sans risquer de perdre ou corrompre la session.',
        likelyCauses: ['Exception non interceptée', 'Mémoire CPU/GPU saturée', 'Pilote graphique ou processus utilitaire arrêté'],
        confidence: 0.75
      },
      howToFix: [
        'Examiner la pile et le motif de fermeture dans le fichier JSON associé',
        'Reproduire le crash avec la même scène, le même circuit et les mêmes paramètres',
        'Corriger la première ligne applicative fautive puis ajouter un test de non-régression'
      ],
      location: { source: payload && (payload.url || payload.origin) || null, stack: payload && payload.stack || '' },
      evidence: payload
    };
    const base = sanitizeFilename(issue.issueId);
    const jsonTarget = path.join(unresolvedDir, `${base}.json`);
    const markdownTarget = path.join(unresolvedDir, `${base}.md`);
    atomicWrite(jsonTarget, safeJson(issue));
    atomicWrite(markdownTarget, issueToMarkdown(issue));
    stats.writes += 2;
    stats.prunedFiles += pruneIssuePairs(unresolvedDir, maxUnresolvedIssues);
    return { jsonTarget, markdownTarget };
  };

  const onUncaughtException = (error, origin) => {
    try { writeUnresolvedSystemIssue('electron-main-crash', error.message, { origin, name: error.name, message: error.message, stack: error.stack }); } catch { /* ne masque jamais le crash */ }
  };
  const onRenderProcessGone = (_event, webContents, details) => {
    try { writeUnresolvedSystemIssue('electron-renderer-gone', `Renderer arrêté : ${details && details.reason || 'raison inconnue'}`, { url: webContents && webContents.getURL(), details }); } catch { /* best effort */ }
  };
  const onChildProcessGone = (_event, details) => {
    try { writeUnresolvedSystemIssue('electron-child-gone', `Processus enfant arrêté : ${details && details.reason || 'raison inconnue'}`, details); } catch { /* best effort */ }
  };
  process.on('uncaughtExceptionMonitor', onUncaughtException);
  app.on('render-process-gone', onRenderProcessGone);
  app.on('child-process-gone', onChildProcessGone);

  ipcMain.removeHandler('game-doctor:save-report');
  ipcMain.handle('game-doctor:save-report', async (event, request) => {
    const denied = authorize(event, true);
    if (denied) return denied;
    const filename = sanitizeFilename(request && request.filename);
    const report = request && request.report;
    if (!report || typeof report !== 'object') {
      stats.invalidPayload += 1;
      return { ok: false, error: 'Rapport invalide' };
    }
    const target = path.join(reportDir, filename.endsWith('.json') ? filename : `${filename}.json`);
    const content = safeJson(report);
    if (!contentWithinLimit(content)) return { ok: false, error: `Rapport supérieur à ${maxReportBytes} octets` };
    atomicWrite(target, content);
    stats.writes += 1;
    stats.prunedFiles += pruneDirectory(reportDir, maxReports) || 0;
    return { ok: true, path: target };
  });

  ipcMain.removeHandler('game-doctor:save-artifact');
  ipcMain.handle('game-doctor:save-artifact', async (event, request) => {
    const denied = authorize(event, true);
    if (denied) return denied;
    const requestedFilename = request && request.filename;
    const filename = sanitizeFilename(requestedFilename);
    const content = request && request.content;
    const allowedExtensions = new Set(['.json', '.sarif', '.xml', '.ndjson', '.txt']);
    if (typeof requestedFilename !== 'string' || !requestedFilename.trim() || typeof content !== 'string'
      || !allowedExtensions.has(path.extname(filename).toLowerCase())) {
      stats.invalidPayload += 1;
      return { ok: false, error: 'Artefact ou extension non autorisé' };
    }
    if (!contentWithinLimit(content)) return { ok: false, error: `Artefact supérieur à ${maxReportBytes} octets` };
    const target = path.join(reportDir, filename);
    atomicWrite(target, content);
    stats.writes += 1;
    stats.prunedFiles += pruneDirectory(reportDir, maxReports) || 0;
    return { ok: true, path: target };
  });

  ipcMain.removeHandler('game-doctor:save-unresolved');
  ipcMain.handle('game-doctor:save-unresolved', async (event, request) => {
    const denied = authorize(event, true);
    if (denied) return denied;
    const filename = sanitizeFilename(request && request.filename);
    const issue = request && request.issue;
    if (!issue || typeof issue !== 'object' || !issue.bug || !Array.isArray(issue.howToFix)) {
      stats.invalidPayload += 1;
      return { ok: false, error: 'Fiche de bug invalide' };
    }
    const base = filename.replace(/\.json$/i, '');
    const jsonTarget = path.join(unresolvedDir, `${base}.json`);
    const markdownTarget = path.join(unresolvedDir, `${base}.md`);
    const json = safeJson(issue);
    if (!contentWithinLimit(json)) return { ok: false, error: `Fiche supérieure à ${maxReportBytes} octets` };
    atomicWrite(jsonTarget, json);
    atomicWrite(markdownTarget, issueToMarkdown(issue));
    stats.writes += 2;
    stats.prunedFiles += pruneIssuePairs(unresolvedDir, maxUnresolvedIssues);
    return { ok: true, path: markdownTarget, paths: { markdown: markdownTarget, json: jsonTarget } };
  });

  ipcMain.removeHandler('game-doctor:open-unresolved-folder');
  ipcMain.handle('game-doctor:open-unresolved-folder', async (event) => {
    const denied = authorize(event, false);
    if (denied) return denied;
    if (!shell || typeof shell.openPath !== 'function') return { ok: false, error: 'Electron shell indisponible' };
    const error = await shell.openPath(unresolvedDir);
    return error ? { ok: false, error } : { ok: true, path: unresolvedDir };
  });

  const dispose = () => {
    process.removeListener('uncaughtExceptionMonitor', onUncaughtException);
    if (typeof app.removeListener === 'function') {
      app.removeListener('render-process-gone', onRenderProcessGone);
      app.removeListener('child-process-gone', onChildProcessGone);
    }
    ipcMain.removeHandler('game-doctor:save-report');
    ipcMain.removeHandler('game-doctor:save-artifact');
    ipcMain.removeHandler('game-doctor:save-unresolved');
    ipcMain.removeHandler('game-doctor:open-unresolved-folder');
  };

  return {
    reportDir,
    unresolvedDir,
    writeIncident,
    writeUnresolvedSystemIssue,
    dispose,
    stats,
    retention: { maxReports, maxUnresolvedIssues, maxUnresolvedFiles, maxReportBytes, maxIpcWritesPerMinute }
  };
}

module.exports = { installGameDoctorMain, issueToMarkdown };
