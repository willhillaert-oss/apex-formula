/*
 * Charlie Game Doctor v4.2.0
 * Diagnostic local pour jeux HTML/JavaScript/Electron, sans dépendance.
 * Fonctionne comme script classique, module CommonJS et package Electron.
 */
(function universalModule(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.CharlieGameDoctor = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function buildGameDoctor() {
  'use strict';

  const VERSION = '4.2.0';
  const SEVERITY_WEIGHT = Object.freeze({ info: 1, low: 2, medium: 4, high: 7, critical: 10 });
  const DEFAULTS = Object.freeze({
    gameName: 'Jeu',
    build: 'dev',
    storageKey: '__charlie_game_doctor_v1__',
    maxIncidents: 150,
    maxInputEvents: 250,
    maxBreadcrumbs: 300,
    maxSnapshots: 30,
    maxRecoveryHistory: 100,
    maxKnowledgeEntries: 200,
    maxStateNodes: 2500,
    stateCheckMs: 1000,
    snapshotIntervalMs: 5000,
    persistDebounceMs: 250,
    maxMonitoringOverheadMs: 8,
    monitoringBackoffMs: 1000,
    maxConcurrentRecoveries: 4,
    maxRecoveriesPerMinute: 60,
    recoveryQueueTimeoutMs: 5000,
    recoveryStormSafeMode: true,
    learningEnabled: true,
    minimumLearningSamples: 5,
    minimumLearnedRecoveryRate: 0.6,
    allowSyntheticTraining: false,
    maxSyntheticTrainingEpisodes: 1000000,
    maxSyntheticEvidencePerBatch: 1000,
    sloAutoRecoveryTargetMs: 2000,
    allowChaosTesting: false,
    maxChaosScenarios: 100,
    correlationWindowMs: 8000,
    regressionWindowMs: 300000,
    crashLoopWindowMs: 120000,
    crashLoopThreshold: 3,
    freezeMs: 1200,
    lowFps: 28,
    lowFpsDurationMs: 7000,
    memoryPressureRatio: 0.86,
    loadTimeoutMs: 10000,
    captureConsole: true,
    captureFetch: true,
    captureInputs: true,
    persist: true,
    overlay: true,
    overlayShortcut: true,
    inboxMinSeverity: 'medium',
    minimumReleaseScore: 80,
    autoStart: false,
    getState: null,
    getCheckpoint: null,
    getReplayState: null,
    getSeed: null,
    restoreCheckpoint: null,
    setQuality: null,
    retryAsset: null,
    restoreWebGL: null,
    releaseUnusedResources: null,
    repairSave: null,
    enterSafeMode: null,
    exitSafeMode: null,
    onUnresolved: null,
    onResolved: null,
    advisor: null,
    metadata: {},
    recoveryVerifiers: {},
    recoveryStabilityMs: {},
    autoRecovery: {
      lowFpsQuality: true,
      invalidStateRollback: false,
      assetRetry: true,
      webglRestore: true,
      memoryCleanup: true,
      saveRepair: false
    }
  });

  function nowIso() {
    return new Date().toISOString();
  }

  function monotonicNow() {
    return typeof performance !== 'undefined' && typeof performance.now === 'function'
      ? performance.now()
      : Date.now();
  }

  function percentile(values, ratio) {
    const sorted = values.filter((value) => typeof value === 'number' && Number.isFinite(value)).slice().sort((a, b) => a - b);
    if (!sorted.length) return null;
    const index = Math.min(sorted.length - 1, Math.max(0, Math.ceil(ratio * sorted.length) - 1));
    return Math.round(sorted[index] * 1000) / 1000;
  }

  function escapeXml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');
  }

  function createSeededRandom(seed) {
    let state = Number.parseInt(hash(String(seed == null ? 'game-doctor-v4' : seed)), 16) || 0x9e3779b9;
    return () => {
      state ^= state << 13;
      state ^= state >>> 17;
      state ^= state << 5;
      return (state >>> 0) / 4294967296;
    };
  }

  function withTimeout(valueOrPromise, timeoutMs, label, onTimeout) {
    if (!timeoutMs || timeoutMs <= 0) return Promise.resolve(valueOrPromise);
    let timer;
    return Promise.race([
      Promise.resolve(valueOrPromise),
      new Promise((_resolve, reject) => {
        timer = setTimeout(() => {
          reject(new Error(`${label || 'Opération'} : délai de ${timeoutMs} ms dépassé`));
          try { if (typeof onTimeout === 'function') onTimeout(); } catch (_error) { /* best effort */ }
        }, timeoutMs);
      })
    ]).finally(() => clearTimeout(timer));
  }

  function waitForDelay(delayMs, signal) {
    if (!delayMs || delayMs <= 0) return Promise.resolve();
    return new Promise((resolve, reject) => {
      if (signal && signal.aborted) {
        reject(new Error('Opération annulée'));
        return;
      }
      let onAbort = null;
      const timer = setTimeout(() => {
        if (signal && onAbort) signal.removeEventListener('abort', onAbort);
        resolve();
      }, delayMs);
      if (signal && typeof signal.addEventListener === 'function') {
        onAbort = () => {
          clearTimeout(timer);
          reject(new Error('Opération annulée'));
        };
        signal.addEventListener('abort', onAbort, { once: true });
      }
    });
  }

  function verificationPassed(value) {
    return value === true || Boolean(value && (value.success === true || value.ok === true));
  }

  function operationSucceeded(value) {
    if (value === false) return false;
    if (!value || typeof value !== 'object') return true;
    if (Object.prototype.hasOwnProperty.call(value, 'success')) return value.success === true;
    if (Object.prototype.hasOwnProperty.call(value, 'ok')) return value.ok === true;
    return true;
  }

  function redactString(value) {
    return String(value)
      .replace(/\bBearer\s+[A-Za-z0-9._~+\/-]+=*/gi, 'Bearer [REDACTED]')
      .replace(/\bBasic\s+[A-Za-z0-9+/=]{8,}/gi, 'Basic [REDACTED]')
      .replace(/\bsk-[A-Za-z0-9_-]{12,}\b/g, '[REDACTED_API_KEY]')
      .replace(/\bgh[opusr]_[A-Za-z0-9_]{20,}\b/g, '[REDACTED_GITHUB_TOKEN]')
      .replace(/\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g, '[REDACTED_JWT]')
      .replace(/([?&](?:token|access[_-]?token|refresh[_-]?token|api[_-]?key|key|secret|password|authorization)=)[^&#\s]+/gi, '$1[REDACTED]');
  }

  function isSensitiveKey(key) {
    return /^(?:password|passwd|pwd|secret|client[_-]?secret|api[_-]?key|access[_-]?token|refresh[_-]?token|session[_-]?token|auth(?:orization)?|cookie|private[_-]?key)$/i.test(String(key));
  }

  function cloneRecoveryState(value) {
    if (typeof structuredClone === 'function') {
      try { return structuredClone(value); } catch (_error) { /* repli pour les checkpoints contenant des fonctions */ }
    }
    const seen = new Map();
    const clone = (current) => {
      if (current == null || typeof current !== 'object') return current;
      if (seen.has(current)) return seen.get(current);
      if (current instanceof Date) return new Date(current.getTime());
      if (current instanceof RegExp) return new RegExp(current.source, current.flags);
      if (typeof ArrayBuffer !== 'undefined' && current instanceof ArrayBuffer) return current.slice(0);
      if (typeof ArrayBuffer !== 'undefined' && ArrayBuffer.isView(current)) {
        try { return new current.constructor(current); } catch (_error) { return current; }
      }
      if (current instanceof Map) {
        const output = new Map();
        seen.set(current, output);
        for (const [key, item] of current) output.set(clone(key), clone(item));
        return output;
      }
      if (current instanceof Set) {
        const output = new Set();
        seen.set(current, output);
        for (const item of current) output.add(clone(item));
        return output;
      }
      const output = Array.isArray(current)
        ? []
        : Object.create(Object.getPrototypeOf(current) || Object.prototype);
      seen.set(current, output);
      for (const key of Reflect.ownKeys(current)) {
        const descriptor = Object.getOwnPropertyDescriptor(current, key);
        if (!descriptor) continue;
        if ('value' in descriptor) descriptor.value = clone(descriptor.value);
        try { Object.defineProperty(output, key, descriptor); } catch (_error) { /* propriété non clonable */ }
      }
      return output;
    };
    return clone(value);
  }

  function randomId(prefix) {
    const bytes = new Uint8Array(8);
    if (typeof crypto !== 'undefined' && crypto.getRandomValues) crypto.getRandomValues(bytes);
    else for (let i = 0; i < bytes.length; i += 1) bytes[i] = Math.floor(Math.random() * 256);
    return `${prefix}_${Array.from(bytes, (value) => value.toString(16).padStart(2, '0')).join('')}`;
  }

  function hash(value) {
    const text = String(value || '');
    let result = 2166136261;
    for (let index = 0; index < text.length; index += 1) {
      result ^= text.charCodeAt(index);
      result = Math.imul(result, 16777619);
    }
    return (result >>> 0).toString(16).padStart(8, '0');
  }

  function truncate(value, limit = 1200) {
    const text = String(value == null ? '' : value);
    return text.length <= limit ? text : `${text.slice(0, limit)}…`;
  }

  function normalizeError(error) {
    if (error instanceof Error) {
      return {
        name: truncate(error.name || 'Error', 120),
        message: truncate(error.message || String(error), 1600),
        stack: truncate(error.stack || '', 6000)
      };
    }
    if (error && typeof error === 'object') {
      return {
        name: truncate(error.name || 'Error', 120),
        message: truncate(error.message || safeStringify(error), 1600),
        stack: truncate(error.stack || '', 6000)
      };
    }
    return { name: 'Error', message: truncate(error, 1600), stack: '' };
  }

  function safeClone(value, options = {}) {
    const maxDepth = options.maxDepth || 6;
    const maxKeys = options.maxKeys || 80;
    const redact = options.redactSensitive !== false;
    const seen = new WeakSet();

    function visit(current, depth) {
      if (current == null || typeof current === 'boolean') return current;
      if (typeof current === 'string') return redact ? redactString(current) : current;
      if (typeof current === 'number') {
        if (Number.isNaN(current)) return '[NaN]';
        if (current === Infinity) return '[Infinity]';
        if (current === -Infinity) return '[-Infinity]';
        return current;
      }
      if (typeof current === 'bigint') return `${current}n`;
      if (typeof current === 'function') return `[Function ${current.name || 'anonymous'}]`;
      if (typeof current === 'symbol') return String(current);
      if (depth >= maxDepth) return '[MaxDepth]';
      if (current instanceof Error) return normalizeError(current);
      if (typeof Element !== 'undefined' && current instanceof Element) {
        return `[Element ${current.tagName.toLowerCase()}${current.id ? `#${current.id}` : ''}]`;
      }
      if (seen.has(current)) return '[Circular]';
      seen.add(current);
      if (Array.isArray(current)) return current.slice(0, maxKeys).map((item) => visit(item, depth + 1));

      const output = {};
      for (const key of Object.keys(current).slice(0, maxKeys)) {
        if (redact && isSensitiveKey(key)) {
          output[key] = '[REDACTED]';
          continue;
        }
        try {
          output[key] = visit(current[key], depth + 1);
        } catch (error) {
          output[key] = `[Unreadable: ${normalizeError(error).message}]`;
        }
      }
      return output;
    }

    return visit(value, 0);
  }

  function safeStringify(value) {
    try {
      return JSON.stringify(safeClone(value));
    } catch (_error) {
      return String(value);
    }
  }

  function canonicalStringify(value) {
    const seen = new WeakSet();
    const normalize = (current) => {
      if (current == null || typeof current === 'string' || typeof current === 'boolean') return current;
      if (typeof current === 'number') return Number.isFinite(current) ? current : `[${String(current)}]`;
      if (typeof current === 'bigint') return `${current}n`;
      if (typeof current === 'function' || typeof current === 'symbol' || typeof current === 'undefined') return null;
      if (seen.has(current)) throw new TypeError('Le profil d’apprentissage contient une référence circulaire');
      seen.add(current);
      if (Array.isArray(current)) return current.map((item) => normalize(item));
      const output = {};
      for (const key of Object.keys(current).sort()) output[key] = normalize(current[key]);
      return output;
    };
    return JSON.stringify(normalize(value));
  }

  function learningProfilePayload(source) {
    return {
      schema: source.schema,
      profileVersion: source.profileVersion,
      generatedAt: source.generatedAt,
      doctorVersion: source.doctorVersion,
      game: source.game,
      policy: source.policy,
      metadata: source.metadata || {},
      entries: source.entries
    };
  }

  function learningProfileChecksum(source) {
    return hash(canonicalStringify(learningProfilePayload(source)));
  }

  function boundedNumber(value, fallback, minimum, maximum, integer = false) {
    const candidate = typeof value === 'number' && Number.isFinite(value) ? value : fallback;
    const bounded = Math.min(maximum, Math.max(minimum, candidate));
    return integer ? Math.floor(bounded) : bounded;
  }

  function mergeConfig(input) {
    const objectOption = (value) => value && typeof value === 'object' && !Array.isArray(value) ? value : {};
    const source = objectOption(input);
    const config = Object.assign({}, DEFAULTS, source);
    config.autoRecovery = Object.assign({}, DEFAULTS.autoRecovery, objectOption(source.autoRecovery));
    config.metadata = Object.assign({}, DEFAULTS.metadata, objectOption(source.metadata));
    config.recoveryVerifiers = Object.assign({}, DEFAULTS.recoveryVerifiers, objectOption(source.recoveryVerifiers));
    config.recoveryStabilityMs = Object.assign({}, DEFAULTS.recoveryStabilityMs, objectOption(source.recoveryStabilityMs));
    config.gameName = truncate(config.gameName || DEFAULTS.gameName, 160);
    config.build = truncate(config.build || DEFAULTS.build, 160);
    config.storageKey = truncate(config.storageKey || DEFAULTS.storageKey, 240);
    config.maxIncidents = boundedNumber(config.maxIncidents, DEFAULTS.maxIncidents, 1, 5000, true);
    config.maxInputEvents = boundedNumber(config.maxInputEvents, DEFAULTS.maxInputEvents, 0, 5000, true);
    config.maxBreadcrumbs = boundedNumber(config.maxBreadcrumbs, DEFAULTS.maxBreadcrumbs, 1, 10000, true);
    config.maxSnapshots = boundedNumber(config.maxSnapshots, DEFAULTS.maxSnapshots, 0, 500, true);
    config.maxRecoveryHistory = boundedNumber(config.maxRecoveryHistory, DEFAULTS.maxRecoveryHistory, 1, 5000, true);
    config.maxKnowledgeEntries = boundedNumber(config.maxKnowledgeEntries, DEFAULTS.maxKnowledgeEntries, 1, 5000, true);
    config.maxStateNodes = boundedNumber(config.maxStateNodes, DEFAULTS.maxStateNodes, 10, 100000, true);
    config.stateCheckMs = boundedNumber(config.stateCheckMs, DEFAULTS.stateCheckMs, 1, 60000, true);
    config.snapshotIntervalMs = boundedNumber(config.snapshotIntervalMs, DEFAULTS.snapshotIntervalMs, 0, 3600000, true);
    config.persistDebounceMs = boundedNumber(config.persistDebounceMs, DEFAULTS.persistDebounceMs, 0, 60000, true);
    config.maxMonitoringOverheadMs = boundedNumber(config.maxMonitoringOverheadMs, DEFAULTS.maxMonitoringOverheadMs, 0.1, 1000);
    config.monitoringBackoffMs = boundedNumber(config.monitoringBackoffMs, DEFAULTS.monitoringBackoffMs, 0, 60000, true);
    config.maxConcurrentRecoveries = boundedNumber(config.maxConcurrentRecoveries, DEFAULTS.maxConcurrentRecoveries, 1, 64, true);
    config.maxRecoveriesPerMinute = boundedNumber(config.maxRecoveriesPerMinute, DEFAULTS.maxRecoveriesPerMinute, 1, 10000, true);
    config.recoveryQueueTimeoutMs = boundedNumber(config.recoveryQueueTimeoutMs, DEFAULTS.recoveryQueueTimeoutMs, 0, 600000, true);
    config.minimumLearningSamples = boundedNumber(config.minimumLearningSamples, DEFAULTS.minimumLearningSamples, 1, 1000, true);
    config.minimumLearnedRecoveryRate = boundedNumber(config.minimumLearnedRecoveryRate, DEFAULTS.minimumLearnedRecoveryRate, 0, 1);
    config.allowSyntheticTraining = config.allowSyntheticTraining === true;
    config.maxSyntheticTrainingEpisodes = boundedNumber(
      config.maxSyntheticTrainingEpisodes,
      DEFAULTS.maxSyntheticTrainingEpisodes,
      1,
      10000000,
      true
    );
    config.maxSyntheticEvidencePerBatch = boundedNumber(
      config.maxSyntheticEvidencePerBatch,
      DEFAULTS.maxSyntheticEvidencePerBatch,
      1,
      100000,
      true
    );
    config.sloAutoRecoveryTargetMs = boundedNumber(config.sloAutoRecoveryTargetMs, DEFAULTS.sloAutoRecoveryTargetMs, 1, 600000, true);
    config.maxChaosScenarios = boundedNumber(config.maxChaosScenarios, DEFAULTS.maxChaosScenarios, 1, 1000, true);
    config.recoveryStormSafeMode = config.recoveryStormSafeMode !== false;
    config.learningEnabled = config.learningEnabled !== false;
    config.allowChaosTesting = config.allowChaosTesting === true;
    config.correlationWindowMs = boundedNumber(config.correlationWindowMs, DEFAULTS.correlationWindowMs, 0, 86400000, true);
    config.regressionWindowMs = boundedNumber(config.regressionWindowMs, DEFAULTS.regressionWindowMs, 0, 86400000, true);
    config.crashLoopWindowMs = boundedNumber(config.crashLoopWindowMs, DEFAULTS.crashLoopWindowMs, 1000, 86400000, true);
    config.crashLoopThreshold = boundedNumber(config.crashLoopThreshold, DEFAULTS.crashLoopThreshold, 1, 1000, true);
    config.freezeMs = boundedNumber(config.freezeMs, DEFAULTS.freezeMs, 16, 60000, true);
    config.lowFps = boundedNumber(config.lowFps, DEFAULTS.lowFps, 1, 240);
    config.lowFpsDurationMs = boundedNumber(config.lowFpsDurationMs, DEFAULTS.lowFpsDurationMs, 0, 600000, true);
    config.memoryPressureRatio = boundedNumber(config.memoryPressureRatio, DEFAULTS.memoryPressureRatio, 0.1, 1);
    config.loadTimeoutMs = boundedNumber(config.loadTimeoutMs, DEFAULTS.loadTimeoutMs, 1, 600000, true);
    config.minimumReleaseScore = boundedNumber(config.minimumReleaseScore, DEFAULTS.minimumReleaseScore, 0, 100);
    if (!Object.prototype.hasOwnProperty.call(SEVERITY_WEIGHT, config.inboxMinSeverity)) {
      config.inboxMinSeverity = DEFAULTS.inboxMinSeverity;
    }
    return config;
  }

  function topStackLine(stack) {
    return String(stack || '')
      .split('\n')
      .map((line) => line.trim())
      .find((line) => /^at\s/.test(line) && !/charlie-game-doctor/i.test(line)) || '';
  }

  function detectEnvironment() {
    const nav = typeof navigator !== 'undefined' ? navigator : {};
    const perf = typeof performance !== 'undefined' ? performance : {};
    return {
      href: typeof location !== 'undefined' ? redactString(truncate(location.href, 500)) : null,
      userAgent: truncate(nav.userAgent || '', 500),
      language: nav.language || null,
      platform: nav.platform || null,
      online: typeof nav.onLine === 'boolean' ? nav.onLine : null,
      hardwareConcurrency: nav.hardwareConcurrency || null,
      deviceMemoryGb: nav.deviceMemory || null,
      viewport: typeof innerWidth === 'number' ? { width: innerWidth, height: innerHeight, dpr: devicePixelRatio || 1 } : null,
      memory: perf.memory ? {
        usedJsHeapSize: perf.memory.usedJSHeapSize,
        totalJsHeapSize: perf.memory.totalJSHeapSize,
        jsHeapSizeLimit: perf.memory.jsHeapSizeLimit
      } : null
    };
  }

  const DIAGNOSIS_RULES = [
    {
      id: 'state.non_finite',
      when: (incident) => incident.category === 'state.non_finite',
      title: 'Valeur numérique invalide dans l’état du jeu',
      severity: 'high',
      confidence: 0.98,
      causes: ['Division par zéro', 'Valeur physique non initialisée', 'Calcul recevant NaN ou Infinity'],
      fixes: ['Bloquer la première opération qui produit la valeur invalide', 'Valider les entrées du moteur physique', 'Restaurer le dernier checkpoint uniquement si le rollback est testé']
    },
    {
      id: 'state.invariant',
      when: (incident) => incident.category === 'state.invariant',
      title: 'Règle métier ou physique violée',
      severity: 'high',
      confidence: 0.96,
      causes: ['Transition d’état interdite', 'Ordre d’exécution incorrect', 'Données désynchronisées'],
      fixes: ['Reproduire avec la chronologie d’entrées jointe', 'Corriger la transition qui précède la violation', 'Ajouter un test de non-régression sur l’invariant']
    },
    {
      id: 'state.value_range',
      when: (incident) => incident.category === 'state.value_range' || incident.category === 'state.value_jump',
      title: 'Anomalie de télémétrie détectée',
      severity: 'medium',
      confidence: 0.92,
      causes: ['Delta time trop élevé', 'Téléportation ou collision instable', 'Unité ou échelle incohérente'],
      fixes: ['Borner le delta time de simulation', 'Vérifier les unités et transformations locales/monde', 'Tracer l’impulsion et la collision responsables']
    },
    {
      id: 'js.null_reference',
      when: (incident) => /cannot read (properties|property) of (undefined|null)|undefined is not an object/i.test(incident.message),
      title: 'Objet utilisé avant son initialisation',
      severity: 'high',
      confidence: 0.94,
      causes: ['Asset ou scène pas encore chargé', 'Sélecteur DOM absent', 'État détruit pendant une transition'],
      fixes: ['Corriger l’ordre d’initialisation à la première ligne applicative de la pile', 'Ajouter un état de chargement explicite', 'Éviter de masquer le problème par une simple valeur par défaut']
    },
    {
      id: 'js.not_function',
      when: (incident) => /is not a function/i.test(incident.message),
      title: 'Fonction absente ou écrasée',
      severity: 'high',
      confidence: 0.91,
      causes: ['API appelée avec une mauvaise version', 'Nom de méthode écrasé par une donnée', 'Module chargé dans le mauvais ordre'],
      fixes: ['Inspecter le type réel au point d’appel', 'Vérifier l’ordre des scripts et versions', 'Ajouter un test d’interface sur le module concerné']
    },
    {
      id: 'promise.unhandled',
      when: (incident) => incident.category === 'runtime.unhandled_rejection',
      title: 'Promesse rejetée sans traitement',
      severity: 'high',
      confidence: 0.97,
      causes: ['Erreur réseau ou asset non interceptée', 'Fonction async lancée sans await/catch', 'Erreur dans un callback asynchrone'],
      fixes: ['Traiter le rejet au niveau qui connaît l’action utilisateur', 'Conserver la cause originale', 'Prévoir un état de repli pour le chargement']
    },
    {
      id: 'asset.load_failed',
      when: (incident) => incident.category === 'asset.load_failed' || incident.category === 'network.fetch_failed',
      title: 'Ressource ou modèle introuvable',
      severity: 'high',
      confidence: 0.96,
      causes: ['Chemin incorrect après packaging Electron', 'Casse différente entre Windows et GitHub', 'Fichier non inclus dans le build'],
      fixes: ['Comparer le chemin demandé au manifeste du build', 'Normaliser les noms de fichiers et leur casse', 'Tester le package installé, pas seulement le mode développement']
    },
    {
      id: 'webgl.context_lost',
      when: (incident) => incident.category === 'render.webgl_context_lost',
      title: 'Contexte WebGL perdu',
      severity: 'critical',
      confidence: 0.99,
      causes: ['Mémoire GPU saturée', 'Textures ou géométrie trop lourdes', 'Pilote graphique ayant réinitialisé le contexte'],
      fixes: ['Libérer les scènes et textures qui ne sont plus utilisées', 'Compresser/segmenter les GLB et textures', 'Restaurer explicitement toutes les ressources après webglcontextrestored']
    },
    {
      id: 'performance.load_timeout',
      when: (incident) => incident.category === 'performance.load_timeout',
      title: 'Chargement supérieur à la limite',
      severity: 'high',
      confidence: 0.99,
      causes: ['GLB ou textures trop lourds', 'Promesse de chargement jamais résolue', 'Décompression ou parsing sur le thread principal'],
      fixes: ['Identifier l’étape exacte dans les marques de chargement', 'Charger le circuit par lots avec cache', 'Déplacer les calculs lourds hors du thread de rendu']
    },
    {
      id: 'performance.freeze',
      when: (incident) => incident.category === 'performance.freeze',
      title: 'Blocage du thread principal',
      severity: 'high',
      confidence: 0.95,
      causes: ['Boucle ou calcul synchrone trop long', 'Parsing d’un gros asset', 'Trop de créations/destructions dans une frame'],
      fixes: ['Découper la tâche en lots', 'Utiliser un Worker pour le calcul pur', 'Profiler la frame et supprimer les allocations répétitives']
    },
    {
      id: 'performance.low_fps',
      when: (incident) => incident.category === 'performance.low_fps',
      title: 'FPS durablement insuffisant',
      severity: 'medium',
      confidence: 0.93,
      causes: ['Trop de draw calls ou triangles', 'Effets et résolution trop élevés', 'Objets hors champ encore rendus'],
      fixes: ['Activer LOD, instancing et frustum culling', 'Réduire dynamiquement les effets', 'Comparer CPU frame et GPU frame avant de modifier les assets']
    },
    {
      id: 'memory.pressure',
      when: (incident) => incident.category === 'performance.memory_pressure',
      title: 'Pression mémoire élevée',
      severity: 'high',
      confidence: 0.9,
      causes: ['Assets conservés entre deux circuits', 'Listeners ou timers non nettoyés', 'Historique ou particules sans limite'],
      fixes: ['Comparer la mémoire avant/après changement de circuit', 'Disposer textures, buffers et listeners', 'Plafonner les pools et historiques']
    },
    {
      id: 'subsystem.unhealthy',
      when: (incident) => incident.category === 'subsystem.unhealthy' || incident.category === 'subsystem.health_check_failed',
      title: 'Sous-système du jeu défaillant',
      severity: 'high',
      confidence: 0.94,
      causes: ['Worker ou service interne arrêté', 'Dépendance du sous-système indisponible', 'État local incohérent après une transition'],
      fixes: ['Isoler le sous-système pour préserver le reste du jeu', 'Relancer uniquement ses ressources', 'Ajouter un health check et un test de reprise ciblé']
    },
    {
      id: 'render.shader_failed',
      when: (incident) => /shader|program link|gl_invalid/i.test(`${incident.category} ${incident.message}`),
      title: 'Shader ou programme GPU invalide',
      severity: 'high',
      confidence: 0.9,
      causes: ['Shader incompatible avec le GPU', 'Uniform ou attribut manquant', 'Extension WebGL non disponible'],
      fixes: ['Conserver le journal de compilation complet', 'Tester une variante de shader de repli', 'Vérifier les extensions et précisions supportées avant compilation']
    },
    {
      id: 'worker.crashed',
      when: (incident) => /worker|child-process|renderer-gone/i.test(`${incident.category} ${incident.message}`),
      title: 'Processus ou worker arrêté',
      severity: 'critical',
      confidence: 0.88,
      causes: ['Exception non interceptée dans le worker', 'Dépassement mémoire', 'Message ou donnée transférée invalide'],
      fixes: ['Inspecter le dernier message envoyé au worker', 'Redémarrer le worker avec un état minimal validé', 'Limiter la taille des transferts et ajouter un heartbeat']
    },
    {
      id: 'audio.suspended',
      when: (incident) => /audio.*(?:suspend|interrupted)|context.*audio/i.test(`${incident.category} ${incident.message}`),
      title: 'Contexte audio suspendu',
      severity: 'medium',
      confidence: 0.86,
      causes: ['Autoplay bloqué par le navigateur', 'Changement de périphérique audio', 'Application revenue de veille'],
      fixes: ['Reprendre le contexte après une interaction utilisateur', 'Recréer les nœuds déconnectés', 'Écouter les changements d’état et de périphérique']
    },
    {
      id: 'storage.quota',
      when: (incident) => /quota|storage/i.test(incident.message) || incident.category === 'save.failed',
      title: 'Échec de sauvegarde locale',
      severity: 'high',
      confidence: 0.88,
      causes: ['Quota localStorage dépassé', 'Donnée circulaire ou trop volumineuse', 'Sauvegarde incompatible après mise à jour'],
      fixes: ['Versionner et valider le schéma de sauvegarde', 'Ne pas stocker les assets dans localStorage', 'Conserver une copie précédente avant migration']
    }
  ];

  function diagnose(incident) {
    const match = DIAGNOSIS_RULES.find((rule) => {
      try { return rule.when(incident); } catch (_error) { return false; }
    });
    const fallback = {
      id: 'unknown',
      title: 'Incident à analyser',
      severity: incident.severity || 'medium',
      confidence: 0.45,
      causes: ['Cause non déterminée avec les preuves disponibles'],
      fixes: ['Reproduire avec le rapport exporté', 'Examiner la première ligne applicative de la pile', 'Ajouter un invariant ciblé autour du système concerné']
    };
    const diagnosis = match || fallback;
    return {
      code: diagnosis.id,
      title: diagnosis.title,
      severity: incident.severity || diagnosis.severity,
      confidence: diagnosis.confidence,
      likelyCauses: diagnosis.causes.slice(),
      recommendedFixes: diagnosis.fixes.slice()
    };
  }

  function compareReports(previousReport, currentReport) {
    const previousIncidents = Array.isArray(previousReport && previousReport.incidents) ? previousReport.incidents : [];
    const currentIncidents = Array.isArray(currentReport && currentReport.incidents) ? currentReport.incidents : [];
    const previousByFingerprint = new Map(previousIncidents.map((incident) => [incident.fingerprint, incident]));
    const currentByFingerprint = new Map(currentIncidents.map((incident) => [incident.fingerprint, incident]));
    const newIncidents = [];
    const regressions = [];
    const resolved = [];
    for (const incident of currentIncidents) {
      const previous = previousByFingerprint.get(incident.fingerprint);
      if (!previous) {
        newIncidents.push(incident);
        continue;
      }
      const severityIncrease = (SEVERITY_WEIGHT[incident.severity] || 0) > (SEVERITY_WEIGHT[previous.severity] || 0);
      const countIncrease = (incident.count || 1) > (previous.count || 1);
      const reopened = previous.status === 'resolved' && incident.status !== 'resolved';
      if (severityIncrease || countIncrease || reopened) {
        regressions.push({
          fingerprint: incident.fingerprint,
          category: incident.category,
          message: incident.message,
          previous: { severity: previous.severity, count: previous.count || 1, status: previous.status },
          current: { severity: incident.severity, count: incident.count || 1, status: incident.status },
          reasons: [
            severityIncrease ? 'gravité augmentée' : null,
            countIncrease ? 'fréquence augmentée' : null,
            reopened ? 'incident rouvert après résolution' : null
          ].filter(Boolean)
        });
      }
    }
    for (const incident of previousIncidents) {
      const current = currentByFingerprint.get(incident.fingerprint);
      if ((!current || current.status === 'resolved') && incident.status !== 'resolved') {
        resolved.push({
          fingerprint: incident.fingerprint,
          category: incident.category,
          message: incident.message
        });
      }
    }
    const previousScore = previousReport && previousReport.reliability && previousReport.reliability.score;
    const currentScore = currentReport && currentReport.reliability && currentReport.reliability.score;
    return {
      schema: 'charlie-game-doctor-comparison/v4',
      generatedAt: nowIso(),
      previousBuild: previousReport && previousReport.session && previousReport.session.build || null,
      currentBuild: currentReport && currentReport.session && currentReport.session.build || null,
      summary: {
        newIncidents: newIncidents.length,
        regressions: regressions.length,
        resolved: resolved.length,
        reliabilityScoreDelta: typeof previousScore === 'number' && typeof currentScore === 'number'
          ? currentScore - previousScore
          : null
      },
      newIncidents: safeClone(newIncidents, { maxDepth: 8, maxKeys: 150 }),
      regressions: safeClone(regressions, { maxDepth: 8, maxKeys: 150 }),
      resolved: safeClone(resolved)
    };
  }

  class IncidentStore {
    constructor(config) {
      this.config = config;
      this.items = [];
      this.byFingerprint = new Map();
      this.storageDisabled = false;
      this.saveTimer = null;
      this.pendingSave = false;
      this.writeCount = 0;
      this.load();
    }

    load() {
      if (!this.config.persist || typeof localStorage === 'undefined') return;
      try {
        const parsed = JSON.parse(localStorage.getItem(this.config.storageKey) || '[]');
        if (!Array.isArray(parsed)) return;
        this.items = parsed
          .filter((item) => item && typeof item === 'object' && !Array.isArray(item)
            && typeof item.fingerprint === 'string' && item.fingerprint.length > 0
            && typeof item.category === 'string' && typeof item.message === 'string')
          .slice(-this.config.maxIncidents)
          .map((item) => {
            const restoredAt = nowIso();
            item.id = typeof item.id === 'string' && item.id ? item.id : randomId('inc');
            item.count = boundedNumber(item.count, 1, 1, 1000000, true);
            if (!Object.prototype.hasOwnProperty.call(SEVERITY_WEIGHT, item.severity)) item.severity = 'medium';
            if (!['detected', 'observed', 'auto_fixing', 'resolved', 'unresolved'].includes(item.status)) item.status = 'unresolved';
            if (item.status === 'detected' || item.status === 'auto_fixing') {
              item.status = 'unresolved';
              item.restoredAfterInterruptedSession = true;
            }
            item.occurredAt = typeof item.occurredAt === 'string' ? item.occurredAt : restoredAt;
            item.lastSeenAt = typeof item.lastSeenAt === 'string' ? item.lastSeenAt : item.occurredAt;
            item.timeline = Array.isArray(item.timeline) ? item.timeline.slice(-20) : [item.lastSeenAt];
            if (!item.diagnosis || typeof item.diagnosis !== 'object') item.diagnosis = diagnose(item);
            return item;
          });
        for (const item of this.items) this.byFingerprint.set(item.fingerprint, item);
      } catch (_error) {
        this.items = [];
      }
    }

    save() {
      if (!this.config.persist || this.storageDisabled || typeof localStorage === 'undefined') return;
      this.pendingSave = true;
      if (this.config.persistDebounceMs <= 0) {
        this.flush();
        return;
      }
      if (this.saveTimer) return;
      this.saveTimer = setTimeout(() => this.flush(), this.config.persistDebounceMs);
    }

    flush() {
      if (this.saveTimer) {
        clearTimeout(this.saveTimer);
        this.saveTimer = null;
      }
      if (!this.pendingSave || !this.config.persist || this.storageDisabled || typeof localStorage === 'undefined') return false;
      try {
        localStorage.setItem(this.config.storageKey, JSON.stringify(this.items));
        this.pendingSave = false;
        this.writeCount += 1;
        return true;
      } catch (_error) {
        this.storageDisabled = true;
        return false;
      }
    }

    add(incident) {
      const existing = this.byFingerprint.get(incident.fingerprint);
      if (existing) {
        existing.count = (existing.count || 1) + 1;
        existing.lastSeenAt = incident.occurredAt;
        existing.lastEvidence = incident.evidence;
        existing.state = incident.state;
        existing.recentInputs = incident.recentInputs;
        existing.timeline = (existing.timeline || []).concat([incident.occurredAt]).slice(-20);
        this.save();
        return { incident: existing, duplicate: true };
      }
      this.items.push(incident);
      this.byFingerprint.set(incident.fingerprint, incident);
      while (this.items.length > this.config.maxIncidents) {
        const removed = this.items.shift();
        this.byFingerprint.delete(removed.fingerprint);
      }
      this.save();
      return { incident, duplicate: false };
    }

    clear() {
      if (this.saveTimer) clearTimeout(this.saveTimer);
      this.saveTimer = null;
      this.pendingSave = false;
      this.items = [];
      this.byFingerprint.clear();
      if (typeof localStorage !== 'undefined') {
        try { localStorage.removeItem(this.config.storageKey); } catch (_error) { /* sans effet */ }
      }
    }
  }

  class RecoveryKnowledgeStore {
    constructor(config) {
      this.config = config;
      this.storageKey = `${config.storageKey}:recovery-knowledge:v4`;
      this.items = [];
      this.byKey = new Map();
      this.saveTimer = null;
      this.pendingSave = false;
      this.storageDisabled = false;
      this.writeCount = 0;
      this.load();
    }

    load() {
      if (!this.config.persist || !this.config.learningEnabled || typeof localStorage === 'undefined') return;
      try {
        const parsed = JSON.parse(localStorage.getItem(this.storageKey) || '[]');
        if (!Array.isArray(parsed)) return;
        this.items = parsed
          .filter((entry) => entry && typeof entry === 'object' && typeof entry.key === 'string'
            && typeof entry.recoveryCode === 'string' && typeof entry.diagnosisCode === 'string')
          .slice(-this.config.maxKnowledgeEntries)
          .map((entry) => Object.assign(entry, {
            attempts: boundedNumber(entry.attempts, 0, 0, 1000000, true),
            successes: boundedNumber(entry.successes, 0, 0, 1000000, true),
            failures: boundedNumber(entry.failures, 0, 0, 1000000, true),
            regressions: boundedNumber(entry.regressions, 0, 0, 1000000, true),
            rollbacks: boundedNumber(entry.rollbacks, 0, 0, 1000000, true),
            feedbackWorked: boundedNumber(entry.feedbackWorked, 0, 0, 1000000, true),
            feedbackFailed: boundedNumber(entry.feedbackFailed, 0, 0, 1000000, true),
            totalDurationMs: boundedNumber(entry.totalDurationMs, 0, 0, Number.MAX_SAFE_INTEGER)
          }));
        for (const entry of this.items) this.byKey.set(entry.key, entry);
      } catch (_error) {
        this.items = [];
        this.byKey.clear();
      }
    }

    save() {
      if (!this.config.persist || !this.config.learningEnabled || this.storageDisabled || typeof localStorage === 'undefined') return;
      this.pendingSave = true;
      if (this.config.persistDebounceMs <= 0) return void this.flush();
      if (!this.saveTimer) this.saveTimer = setTimeout(() => this.flush(), this.config.persistDebounceMs);
    }

    flush() {
      if (this.saveTimer) clearTimeout(this.saveTimer);
      this.saveTimer = null;
      if (!this.pendingSave || !this.config.persist || !this.config.learningEnabled
        || this.storageDisabled || typeof localStorage === 'undefined') return false;
      try {
        localStorage.setItem(this.storageKey, JSON.stringify(this.items));
        this.pendingSave = false;
        this.writeCount += 1;
        return true;
      } catch (_error) {
        this.storageDisabled = true;
        return false;
      }
    }

    keyFor(incident, recoveryCode) {
      const diagnosisCode = incident && incident.diagnosis && incident.diagnosis.code || 'unknown';
      return `${diagnosisCode}|${recoveryCode || 'manual'}`;
    }

    ensure(incident, recoveryCode) {
      const key = this.keyFor(incident, recoveryCode);
      let entry = this.byKey.get(key);
      if (entry) return entry;
      entry = {
        key,
        diagnosisCode: incident && incident.diagnosis && incident.diagnosis.code || 'unknown',
        category: incident && incident.category || 'unknown',
        recoveryCode: recoveryCode || 'manual',
        attempts: 0,
        successes: 0,
        failures: 0,
        regressions: 0,
        rollbacks: 0,
        feedbackWorked: 0,
        feedbackFailed: 0,
        totalDurationMs: 0,
        averageDurationMs: 0,
        firstSeenAt: nowIso(),
        lastSeenAt: nowIso(),
        lastOutcome: null,
        lastFeedback: null
      };
      this.items.push(entry);
      this.byKey.set(key, entry);
      while (this.items.length > this.config.maxKnowledgeEntries) {
        const removed = this.items.shift();
        this.byKey.delete(removed.key);
      }
      return entry;
    }

    record(incident, recoveryCode, record) {
      if (!this.config.learningEnabled || !record || record.skipped) return null;
      const entry = this.ensure(incident, recoveryCode);
      entry.attempts += 1;
      if (record.success) entry.successes += 1;
      else entry.failures += 1;
      if (record.regressionDetected) entry.regressions += 1;
      if (record.rolledBack) entry.rollbacks += 1;
      entry.totalDurationMs += typeof record.durationMs === 'number' ? Math.max(0, record.durationMs) : 0;
      entry.averageDurationMs = entry.attempts
        ? Math.round(entry.totalDurationMs / entry.attempts * 1000) / 1000
        : 0;
      entry.lastOutcome = record.success ? 'success' : (record.regressionDetected ? 'regression' : 'failure');
      entry.lastSeenAt = nowIso();
      this.save();
      return this.describe(entry);
    }

    recordBatch(incident, recoveryCode, batch) {
      if (!this.config.learningEnabled || !batch) return null;
      const entry = this.ensure(incident, recoveryCode);
      entry.attempts += batch.attempts;
      entry.successes += batch.successes;
      entry.failures += batch.failures;
      entry.regressions += batch.regressions;
      entry.rollbacks += batch.rollbacks;
      entry.totalDurationMs += batch.totalDurationMs;
      entry.averageDurationMs = entry.attempts
        ? Math.round(entry.totalDurationMs / entry.attempts * 1000) / 1000
        : 0;
      entry.lastOutcome = batch.regressions
        ? 'regression'
        : (batch.failures ? 'failure' : 'success');
      entry.lastSeenAt = nowIso();
      this.save();
      return this.describe(entry);
    }

    recordRegression(incident, recoveryCode) {
      if (!this.config.learningEnabled) return null;
      const entry = this.ensure(incident, recoveryCode);
      entry.regressions += 1;
      entry.lastOutcome = 'regression';
      entry.lastSeenAt = nowIso();
      this.save();
      return this.describe(entry);
    }

    recordFeedback(incident, feedback) {
      if (!this.config.learningEnabled) return null;
      const recoveryCode = feedback.recoveryCode
        || incident && incident.resolution && incident.resolution.recoveryCode
        || incident && incident.recovery && incident.recovery.code
        || 'manual';
      const entry = this.ensure(incident, recoveryCode);
      if (feedback.worked === true) entry.feedbackWorked += 1;
      else entry.feedbackFailed += 1;
      entry.lastFeedback = {
        worked: feedback.worked === true,
        rootCause: feedback.rootCause ? redactString(truncate(feedback.rootCause, 500)) : null,
        notes: feedback.notes ? redactString(truncate(feedback.notes, 1000)) : null,
        tags: Array.isArray(feedback.tags) ? feedback.tags.slice(0, 12).map((tag) => truncate(tag, 80)) : [],
        recordedAt: nowIso()
      };
      entry.lastSeenAt = nowIso();
      this.save();
      return this.describe(entry);
    }

    describe(entry) {
      if (!entry) return { available: false, samples: 0, confidence: null };
      const alpha = 1 + entry.successes + entry.feedbackWorked * 2;
      const beta = 1 + entry.failures + entry.regressions + entry.feedbackFailed * 2;
      const confidence = Math.round(alpha / (alpha + beta) * 1000) / 1000;
      const samples = entry.attempts + entry.feedbackWorked + entry.feedbackFailed;
      return {
        available: true,
        key: entry.key,
        recoveryCode: entry.recoveryCode,
        samples,
        attempts: entry.attempts,
        successes: entry.successes,
        failures: entry.failures,
        regressions: entry.regressions,
        rollbacks: entry.rollbacks,
        feedbackWorked: entry.feedbackWorked,
        feedbackFailed: entry.feedbackFailed,
        confidence,
        averageDurationMs: entry.averageDurationMs,
        lastOutcome: entry.lastOutcome,
        lastSeenAt: entry.lastSeenAt,
        lastFeedback: safeClone(entry.lastFeedback)
      };
    }

    get(incident, recoveryCode) {
      return this.describe(this.byKey.get(this.keyFor(incident, recoveryCode)));
    }

    getByRecoveryCode(recoveryCode) {
      const matching = this.items.filter((entry) => entry.recoveryCode === recoveryCode);
      if (!matching.length) return { available: false, samples: 0, confidence: null };
      const aggregate = matching.reduce((result, entry) => {
        for (const key of ['attempts', 'successes', 'failures', 'regressions', 'rollbacks', 'feedbackWorked', 'feedbackFailed', 'totalDurationMs']) {
          result[key] += entry[key] || 0;
        }
        if (!result.lastSeenAt || entry.lastSeenAt > result.lastSeenAt) {
          result.lastSeenAt = entry.lastSeenAt;
          result.lastOutcome = entry.lastOutcome;
          result.lastFeedback = entry.lastFeedback;
        }
        return result;
      }, {
        key: `aggregate:${recoveryCode}`,
        recoveryCode,
        attempts: 0,
        successes: 0,
        failures: 0,
        regressions: 0,
        rollbacks: 0,
        feedbackWorked: 0,
        feedbackFailed: 0,
        totalDurationMs: 0,
        averageDurationMs: 0,
        lastSeenAt: null,
        lastOutcome: null,
        lastFeedback: null
      });
      aggregate.averageDurationMs = aggregate.attempts
        ? Math.round(aggregate.totalDurationMs / aggregate.attempts * 1000) / 1000
        : 0;
      return this.describe(aggregate);
    }

    summary() {
      const entries = this.items.map((entry) => this.describe(entry));
      return {
        enabled: this.config.learningEnabled,
        entries: entries.length,
        trustedEntries: entries.filter((entry) => entry.samples >= this.config.minimumLearningSamples).length,
        unstableEntries: entries.filter((entry) => entry.samples >= this.config.minimumLearningSamples
          && entry.confidence < this.config.minimumLearnedRecoveryRate).length,
        writes: this.writeCount,
        storageDisabled: this.storageDisabled,
        recoveries: safeClone(entries.sort((a, b) => b.samples - a.samples).slice(0, 25))
      };
    }

    exportEntries() {
      return safeClone(this.items.map((entry) => ({
        diagnosisCode: entry.diagnosisCode,
        category: entry.category,
        recoveryCode: entry.recoveryCode,
        attempts: entry.attempts,
        successes: entry.successes,
        failures: entry.failures,
        regressions: entry.regressions,
        rollbacks: entry.rollbacks,
        feedbackWorked: entry.feedbackWorked,
        feedbackFailed: entry.feedbackFailed,
        totalDurationMs: entry.totalDurationMs,
        averageDurationMs: entry.averageDurationMs,
        firstSeenAt: entry.firstSeenAt,
        lastSeenAt: entry.lastSeenAt,
        lastOutcome: entry.lastOutcome,
        lastFeedback: entry.lastFeedback
      })), { maxDepth: 8, maxKeys: this.config.maxKnowledgeEntries, redactSensitive: true });
    }

    importEntries(entries, options = {}) {
      if (!Array.isArray(entries)) throw new TypeError('Le profil d’apprentissage doit contenir un tableau entries');
      if (entries.length > this.config.maxKnowledgeEntries) {
        throw new RangeError(`Le profil dépasse la limite de ${this.config.maxKnowledgeEntries} entrées`);
      }
      const mode = options.mode === 'replace' ? 'replace' : 'merge';
      const trustPositiveEvidence = options.trustPositiveEvidence === true;
      if (mode === 'replace') {
        this.items = [];
        this.byKey.clear();
      }
      let accepted = 0;
      let rejected = 0;
      const count = (value) => boundedNumber(value, 0, 0, 1000000, true);
      const duration = (value) => boundedNumber(value, 0, 0, Number.MAX_SAFE_INTEGER);
      for (const candidate of entries) {
        if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)
          || typeof candidate.diagnosisCode !== 'string' || !candidate.diagnosisCode
          || typeof candidate.recoveryCode !== 'string' || !candidate.recoveryCode) {
          rejected += 1;
          continue;
        }
        const diagnosisCode = truncate(candidate.diagnosisCode, 200);
        const recoveryCode = truncate(candidate.recoveryCode, 200);
        const key = `${diagnosisCode}|${recoveryCode}`;
        const successes = trustPositiveEvidence ? count(candidate.successes) : 0;
        const feedbackWorked = trustPositiveEvidence ? count(candidate.feedbackWorked) : 0;
        const failures = count(candidate.failures);
        const regressions = count(candidate.regressions);
        const feedbackFailed = count(candidate.feedbackFailed);
        const attempts = trustPositiveEvidence
          ? Math.max(count(candidate.attempts), successes + failures, regressions)
          : Math.max(failures, regressions);
        const totalDurationMs = trustPositiveEvidence ? duration(candidate.totalDurationMs) : 0;
        const lastFeedback = candidate.lastFeedback && typeof candidate.lastFeedback === 'object'
          && (trustPositiveEvidence || candidate.lastFeedback.worked === false)
          ? safeClone(candidate.lastFeedback, { maxDepth: 5, maxKeys: 20, redactSensitive: true })
          : null;
        const incoming = {
          key,
          diagnosisCode,
          category: typeof candidate.category === 'string' ? truncate(candidate.category, 200) : 'unknown',
          recoveryCode,
          attempts,
          successes,
          failures,
          regressions,
          rollbacks: count(candidate.rollbacks),
          feedbackWorked,
          feedbackFailed,
          totalDurationMs,
          averageDurationMs: attempts ? Math.round(totalDurationMs / attempts * 1000) / 1000 : 0,
          firstSeenAt: typeof candidate.firstSeenAt === 'string' ? truncate(candidate.firstSeenAt, 80) : nowIso(),
          lastSeenAt: typeof candidate.lastSeenAt === 'string' ? truncate(candidate.lastSeenAt, 80) : nowIso(),
          lastOutcome: trustPositiveEvidence || candidate.lastOutcome !== 'success'
            ? (typeof candidate.lastOutcome === 'string' ? truncate(candidate.lastOutcome, 80) : null)
            : null,
          lastFeedback
        };
        const existing = this.byKey.get(key);
        if (existing) {
          for (const field of ['attempts', 'successes', 'failures', 'regressions', 'rollbacks', 'feedbackWorked', 'feedbackFailed', 'totalDurationMs']) {
            existing[field] = Math.max(existing[field] || 0, incoming[field] || 0);
          }
          existing.attempts = Math.max(existing.attempts, existing.successes + existing.failures, existing.regressions);
          existing.averageDurationMs = existing.attempts
            ? Math.round(existing.totalDurationMs / existing.attempts * 1000) / 1000
            : 0;
          if (incoming.lastSeenAt >= existing.lastSeenAt) {
            existing.lastSeenAt = incoming.lastSeenAt;
            existing.lastOutcome = incoming.lastOutcome;
            existing.lastFeedback = incoming.lastFeedback;
          }
          if (incoming.firstSeenAt < existing.firstSeenAt) existing.firstSeenAt = incoming.firstSeenAt;
        } else {
          this.items.push(incoming);
          this.byKey.set(key, incoming);
        }
        accepted += 1;
      }
      while (this.items.length > this.config.maxKnowledgeEntries) {
        const removed = this.items.shift();
        this.byKey.delete(removed.key);
      }
      this.save();
      return {
        accepted,
        rejected,
        entries: this.items.length,
        mode,
        trustPositiveEvidence
      };
    }

    clear() {
      if (this.saveTimer) clearTimeout(this.saveTimer);
      this.saveTimer = null;
      this.pendingSave = false;
      this.items = [];
      this.byKey.clear();
      if (typeof localStorage !== 'undefined') {
        try { localStorage.removeItem(this.storageKey); } catch (_error) { /* sans effet */ }
      }
    }
  }

  class GameDoctor {
    constructor(options) {
      this.config = mergeConfig(options);
      this.sessionId = randomId('session');
      this.startedAt = nowIso();
      this.started = false;
      this.store = new IncidentStore(this.config);
      this.knowledgeStore = new RecoveryKnowledgeStore(this.config);
      this.listeners = new Set();
      this.issueListeners = new Set();
      this.handlingPromises = new Map();
      this.cleanups = [];
      this.inputTimeline = [];
      this.breadcrumbs = [];
      this.stateSnapshots = [];
      this.subsystems = new Map();
      this.lastSnapshotAt = 0;
      this.safeMode = { active: false, reason: null, enteredAt: null };
      this.metrics = {
        fps: null,
        frameTimeMs: null,
        worstFrameMs: 0,
        memoryRatio: null,
        loading: {},
        recoveries: [],
        regressions: 0,
        recoveryQueue: {
          active: 0,
          queued: 0,
          peakActive: 0,
          peakQueued: 0,
          rateLimited: 0,
          queueTimeouts: 0,
          totalWaitMs: 0
        },
        safeModeEntries: [],
        causalLinks: 0,
        subsystemChecks: 0,
        monitoring: {
          samples: 0,
          lastMs: 0,
          averageMs: 0,
          maximumMs: 0,
          overBudget: 0,
          skippedTicks: 0,
          budgetMs: this.config.maxMonitoringOverheadMs
        }
      };
      this.frameSamples = [];
      this.lastFrameAt = 0;
      this.lowFpsSince = null;
      this.watchers = new Map();
      this.invariants = new Map();
      this.recoveries = new Map();
      this.recoveryQueue = [];
      this.activeRecoveryCount = 0;
      this.activeRecoveryCodes = new Map();
      this.activeRecoveryControllers = new Set();
      this.recoveryAttemptTimestamps = [];
      this.lastChaosCampaign = null;
      this.syntheticTraining = {
        episodes: 0,
        batches: 0,
        effectiveSamples: 0,
        successes: 0,
        failures: 0,
        regressions: 0,
        rollbacks: 0
      };
      this.activeLoads = new Map();
      this.lastCheckpoint = null;
      this.overlayHost = null;
      this.overlayVisible = false;
      this.overlayQuery = '';
      this.originalFetch = null;
      this.originalConsole = null;
      this.internalGuard = false;
      this.visibilityHiddenAt = null;
      this.monitoringBackoffUntil = 0;
      this.registerBuiltInRecoveries();
      for (const incident of this.store.items) {
        if (incident.status === 'unresolved' && !incident.issue) {
          incident.issue = this.buildIssueMessage(
            incident,
            incident.restoredAfterInterruptedSession
              ? 'La session précédente s’est arrêtée avant la fin du traitement.'
              : 'Incident restauré depuis le diagnostic local.'
          );
        }
      }
      this.evaluateCrashLoop();
      if (this.config.autoStart) this.start();
    }

    onIncident(listener) {
      if (typeof listener !== 'function') throw new TypeError('onIncident attend une fonction');
      this.listeners.add(listener);
      return () => this.listeners.delete(listener);
    }

    onIssue(listener) {
      if (typeof listener !== 'function') throw new TypeError('onIssue attend une fonction');
      this.issueListeners.add(listener);
      return () => this.issueListeners.delete(listener);
    }

    emit(incident) {
      for (const listener of this.listeners) {
        try { listener(incident); } catch (_error) { /* un observateur ne doit pas casser le jeu */ }
      }
      this.renderOverlay();
    }

    emitIssue(issue, incident) {
      for (const listener of this.issueListeners) {
        try { listener(issue, incident); } catch (_error) { /* isolation des observateurs */ }
      }
    }

    invokeExternalHook(hook, ...args) {
      const previousGuard = this.internalGuard;
      this.internalGuard = true;
      try {
        return hook(...args);
      } finally {
        this.internalGuard = previousGuard;
      }
    }

    breadcrumb(name, data = {}, level = 'info') {
      const item = {
        id: randomId('crumb'),
        at: nowIso(),
        t: Math.round(monotonicNow()),
        name: truncate(name, 180),
        level,
        data: safeClone(data, { maxDepth: 4, maxKeys: 40 })
      };
      this.breadcrumbs.push(item);
      while (this.breadcrumbs.length > this.config.maxBreadcrumbs) this.breadcrumbs.shift();
      return item;
    }

    recordStateSnapshot(label = 'periodic') {
      const getter = typeof this.config.getReplayState === 'function'
        ? this.config.getReplayState
        : this.config.getState;
      if (typeof getter !== 'function') return null;
      try {
        const snapshot = {
          id: randomId('snap'),
          label,
          at: nowIso(),
          t: Math.round(monotonicNow()),
          seed: typeof this.config.getSeed === 'function' ? safeClone(this.config.getSeed()) : null,
          state: safeClone(getter(), { maxDepth: 7, maxKeys: 120 })
        };
        this.stateSnapshots.push(snapshot);
        while (this.stateSnapshots.length > this.config.maxSnapshots) this.stateSnapshots.shift();
        this.lastSnapshotAt = monotonicNow();
        return snapshot;
      } catch (error) {
        this.breadcrumb('snapshot.failed', { label, error: normalizeError(error).message }, 'warning');
        return null;
      }
    }

    rootCauseScore(incident) {
      const category = String(incident && incident.category || '');
      if (/memory_pressure/.test(category)) return 12;
      if (/asset\.load_failed|network\.fetch_failed/.test(category)) return 11;
      if (/state\.non_finite|state\.invariant/.test(category)) return 10;
      if (/runtime\.exception|runtime\.unhandled|runtime\.guarded/.test(category)) return 8;
      if (/save\.failed/.test(category)) return 8;
      if (/webgl_context_lost/.test(category)) return 6;
      if (/load_timeout|freeze|low_fps|long_task/.test(category)) return 3;
      return 5;
    }

    correlationReason(rootIncident, symptom) {
      const root = String(rootIncident.category || '');
      const child = String(symptom.category || '');
      if (/asset|network/.test(root) && /runtime|state|load/.test(child)) return 'Une ressource a échoué juste avant le symptôme applicatif.';
      if (/memory_pressure/.test(root) && /webgl|low_fps|freeze/.test(child)) return 'La pression mémoire précède probablement la panne de rendu ou de performance.';
      if (/state\.non_finite/.test(root) && /state|runtime|physics/.test(child)) return 'La première valeur numérique invalide peut avoir contaminé les calculs suivants.';
      if (/save\.failed/.test(root) && /runtime|state/.test(child)) return 'L’état chargé ou migré peut être incomplet après l’échec de sauvegarde.';
      return 'Ces incidents sont proches dans le temps et partagent le même contexte de session.';
    }

    correlateIncident(incident) {
      const occurred = new Date(incident.occurredAt).getTime();
      const candidates = this.store.items.filter((item) => {
        if (item.id === incident.id) return false;
        const delta = occurred - new Date(item.lastSeenAt || item.occurredAt).getTime();
        return delta >= 0 && delta <= this.config.correlationWindowMs;
      });
      if (!candidates.length) return null;
      candidates.sort((a, b) => this.rootCauseScore(b) - this.rootCauseScore(a)
        || new Date(a.occurredAt).getTime() - new Date(b.occurredAt).getTime());
      const root = candidates[0];
      if (this.rootCauseScore(root) < this.rootCauseScore(incident) && incident.severity === 'critical') return null;
      incident.correlation = {
        rootCauseIncidentId: root.id,
        rootCauseFingerprint: root.fingerprint,
        confidence: Math.min(0.95, 0.55 + candidates.length * 0.08),
        reason: this.correlationReason(root, incident),
        relatedIncidentIds: candidates.slice(0, 8).map((item) => item.id)
      };
      root.cascadeSymptoms = Array.from(new Set([...(root.cascadeSymptoms || []), incident.id])).slice(-20);
      this.metrics.causalLinks += 1;
      this.store.save();
      return incident.correlation;
    }

    getRootCauseCandidates() {
      return this.getPrioritizedIncidents()
        .filter((incident) => (incident.cascadeSymptoms && incident.cascadeSymptoms.length) || !incident.correlation)
        .map((incident) => ({
          incidentId: incident.id,
          fingerprint: incident.fingerprint,
          category: incident.category,
          message: incident.message,
          severity: incident.severity,
          score: this.rootCauseScore(incident),
          symptomCount: (incident.cascadeSymptoms || []).length
        }))
        .sort((a, b) => b.symptomCount - a.symptomCount || b.score - a.score)
        .slice(0, 10);
    }

    evaluateCrashLoop(focusIncident = null) {
      const cutoff = Date.now() - this.config.crashLoopWindowMs;
      const relevant = this.store.items.filter((item) => {
        if (!['high', 'critical'].includes(item.severity)) return false;
        return (item.timeline || [item.lastSeenAt]).some((stamp) => new Date(stamp).getTime() >= cutoff);
      });
      const occurrences = relevant.reduce((sum, item) => sum + (item.timeline || [])
        .filter((stamp) => new Date(stamp).getTime() >= cutoff).length, 0);
      const repeated = focusIncident && (focusIncident.timeline || [])
        .filter((stamp) => new Date(stamp).getTime() >= cutoff).length;
      if (occurrences >= this.config.crashLoopThreshold || repeated >= this.config.crashLoopThreshold) {
        return this.enterSafeMode(repeated >= this.config.crashLoopThreshold
          ? `Incident répété ${focusIncident.fingerprint}`
          : `${occurrences} incidents graves en ${Math.round(this.config.crashLoopWindowMs / 1000)} s`);
      }
      return false;
    }

    enterSafeMode(reason = 'Protection automatique') {
      if (this.safeMode.active) return false;
      this.safeMode = { active: true, reason, enteredAt: nowIso() };
      this.metrics.safeModeEntries.push(safeClone(this.safeMode));
      this.breadcrumb('safe-mode.entered', this.safeMode, 'critical');
      try {
        if (typeof this.config.enterSafeMode === 'function') this.config.enterSafeMode(safeClone(this.safeMode));
        else if (typeof this.config.setQuality === 'function') this.config.setQuality('safe', { reason: 'game-doctor-safe-mode' });
      } catch (error) {
        this.safeMode.hookError = normalizeError(error).message;
      }
      this.renderOverlay();
      return true;
    }

    exitSafeMode() {
      if (!this.safeMode.active) return false;
      const previous = safeClone(this.safeMode);
      this.safeMode = { active: false, reason: null, enteredAt: null, exitedAt: nowIso() };
      this.breadcrumb('safe-mode.exited', previous, 'info');
      try {
        if (typeof this.config.exitSafeMode === 'function') this.config.exitSafeMode(previous);
      } catch (error) {
        this.safeMode.hookError = normalizeError(error).message;
      }
      this.renderOverlay();
      return true;
    }

    registerSubsystem(id, check, options = {}) {
      if (!id || typeof check !== 'function') throw new TypeError('Sous-système invalide');
      const recoveryCode = options.recoveryCode || `subsystem:${id}`;
      const subsystem = {
        id,
        check,
        recoveryCode,
        intervalMs: boundedNumber(options.intervalMs, 5000, 0, 3600000, true),
        lastCheckAt: 0,
        checking: false,
        severity: Object.prototype.hasOwnProperty.call(SEVERITY_WEIGHT, options.severity) ? options.severity : 'high',
        quarantine: typeof options.quarantine === 'function' ? options.quarantine : null,
        quarantined: false
      };
      this.subsystems.set(id, subsystem);
      if (typeof options.recover === 'function') {
        this.registerRecovery(recoveryCode, options.recover, {
          automatic: options.automatic !== false,
          description: options.description,
          precondition: options.precondition,
          verify: options.verify,
          risk: options.risk || 'low',
          timeoutMs: options.timeoutMs,
          stabilityWindowMs: options.stabilityWindowMs,
          stabilityChecks: options.stabilityChecks,
          failureThreshold: options.failureThreshold,
          circuitOpenMs: options.circuitOpenMs,
          cooldownMs: options.cooldownMs,
          maxPerSession: options.maxPerSession,
          transactional: options.transactional,
          snapshot: options.snapshot,
          rollback: options.rollback
        });
      }
      return () => this.subsystems.delete(id);
    }

    checkSubsystems() {
      const current = monotonicNow();
      const tasks = [];
      for (const subsystem of this.subsystems.values()) {
        if (subsystem.checking || (subsystem.lastCheckAt && current - subsystem.lastCheckAt < subsystem.intervalMs)) continue;
        subsystem.checking = true;
        subsystem.lastCheckAt = current;
        this.metrics.subsystemChecks += 1;
        const task = Promise.resolve()
          .then(() => subsystem.check())
          .then((result) => {
            if (result === true || result == null) return;
            this.capture('subsystem.unhealthy', `Sous-système défaillant : ${subsystem.id}`, {
              severity: subsystem.severity,
              recoveryCode: subsystem.recoveryCode,
              evidence: { subsystem: subsystem.id, detail: typeof result === 'object' ? result : { result } }
            });
          })
          .catch((error) => this.capture('subsystem.health_check_failed', `Contrôle impossible : ${subsystem.id}`, {
            error,
            severity: 'medium',
            evidence: { subsystem: subsystem.id }
          }))
          .finally(() => { subsystem.checking = false; });
        tasks.push(task);
      }
      return Promise.allSettled(tasks);
    }

    async trackAsset(name, loader, metadata = {}) {
      const operation = `asset:${name}`;
      this.loadingStart(operation, metadata);
      this.breadcrumb('asset.load.start', { name, metadata });
      try {
        const result = await (typeof loader === 'function' ? loader() : loader);
        this.loadingEnd(operation, metadata);
        this.breadcrumb('asset.load.complete', { name });
        return result;
      } catch (error) {
        this.loadingFail(operation, error, Object.assign({ asset: name }, metadata));
        this.breadcrumb('asset.load.failed', { name, error: normalizeError(error).message }, 'error');
        throw error;
      }
    }

    start() {
      if (this.started) return this;
      this.started = true;
      this.installRuntimeCapture();
      this.installPerformanceCapture();
      this.installStateChecks();
      this.installInputCapture();
      if (this.config.overlay) this.mountOverlay();
      this.breadcrumb('doctor.started', { version: VERSION, build: this.config.build });
      this.recordStateSnapshot('startup');
      this.capture('doctor.started', 'Game Doctor actif', {
        severity: 'info',
        evidence: { version: VERSION, build: this.config.build }
      });
      return this;
    }

    stop() {
      this.started = false;
      this.cancelRecoveryQueue('doctor-stopped');
      for (const controller of this.activeRecoveryControllers) {
        try { controller.abort('doctor-stopped'); } catch (_error) { /* best effort */ }
      }
      for (const load of this.activeLoads.values()) clearTimeout(load.timeout);
      this.activeLoads.clear();
      while (this.cleanups.length) {
        const cleanup = this.cleanups.pop();
        try { cleanup(); } catch (_error) { /* nettoyage best effort */ }
      }
      if (this.overlayHost) {
        this.overlayHost.remove();
        this.overlayHost = null;
      }
      this.store.flush();
      this.knowledgeStore.flush();
      return this;
    }

    capture(category, message, options = {}) {
      if (this.internalGuard && category !== 'doctor.internal') return null;
      const normalized = options.error ? normalizeError(options.error) : null;
      const finalMessage = redactString(truncate(message || (normalized && normalized.message) || category, 1800));
      const stack = redactString(truncate(options.stack || (normalized && normalized.stack) || '', 6000));
      const fingerprint = hash(`${category}|${finalMessage.replace(/\b\d+(?:\.\d+)?\b/g, '#')}|${topStackLine(stack)}`);
      const baseIncident = {
        id: randomId('inc'),
        sessionId: this.sessionId,
        fingerprint,
        category,
        severity: options.severity || null,
        message: finalMessage,
        errorName: normalized ? normalized.name : null,
        stack,
        source: options.source ? redactString(options.source) : topStackLine(stack) || null,
        occurredAt: nowIso(),
        detectedMonotonicMs: monotonicNow(),
        lastSeenAt: nowIso(),
        count: 1,
        timeline: [nowIso()],
        game: { name: this.config.gameName, build: this.config.build },
        evidence: safeClone(options.evidence || {}),
        state: options.includeState === false ? null : this.snapshotState(),
        recentInputs: this.inputTimeline.slice(-40),
        recentBreadcrumbs: this.breadcrumbs.slice(-60),
        nearestSnapshotId: this.stateSnapshots.length ? this.stateSnapshots[this.stateSnapshots.length - 1].id : null,
        metadata: safeClone(this.config.metadata),
        recoveryCode: options.recoveryCode || null,
        status: 'detected',
        resolution: null,
        issue: null
      };
      baseIncident.diagnosis = diagnose(baseIncident);
      baseIncident.severity = options.severity || baseIncident.diagnosis.severity || 'medium';
      const minimumWeight = SEVERITY_WEIGHT[this.config.inboxMinSeverity] || SEVERITY_WEIGHT.medium;
      baseIncident.routable = options.route !== false
        && !String(category).startsWith('doctor.')
        && (SEVERITY_WEIGHT[baseIncident.severity] || SEVERITY_WEIGHT.medium) >= minimumWeight;
      if (!baseIncident.routable) baseIncident.status = 'observed';

      const stored = this.store.add(baseIncident);
      if (!stored.duplicate) this.correlateIncident(stored.incident);
      const repeatedAfterResolution = stored.duplicate && stored.incident.status === 'resolved';
      if (repeatedAfterResolution) {
        const resolvedAt = stored.incident.resolution && stored.incident.resolution.resolvedAt;
        const withinRegressionWindow = resolvedAt
          && Date.now() - new Date(resolvedAt).getTime() <= this.config.regressionWindowMs;
        stored.incident.previousResolutions = (stored.incident.previousResolutions || [])
          .concat([safeClone(stored.incident.resolution)])
          .slice(-10);
        if (withinRegressionWindow) {
          stored.incident.regressionCount = (stored.incident.regressionCount || 0) + 1;
          const recovery = this.getRecoveryFor(stored.incident);
          if (recovery) {
            recovery.regressionCount += 1;
            recovery.consecutiveFailures += 1;
            this.knowledgeStore.recordRegression(stored.incident, recovery.code);
            if (recovery.consecutiveFailures >= recovery.failureThreshold) {
              recovery.circuitOpenUntil = Date.now() + recovery.circuitOpenMs;
            }
          }
          this.metrics.regressions += 1;
          this.breadcrumb('incident.regression', {
            incidentId: stored.incident.id,
            fingerprint: stored.incident.fingerprint,
            recoveryCode: stored.incident.resolution && stored.incident.resolution.recoveryCode
          }, 'error');
        }
      }
      this.breadcrumb('incident.detected', {
        id: stored.incident.id,
        category: stored.incident.category,
        severity: stored.incident.severity,
        fingerprint: stored.incident.fingerprint,
        duplicate: stored.duplicate
      }, ['critical', 'high'].includes(stored.incident.severity) ? 'error' : 'warning');
      if (['high', 'critical'].includes(stored.incident.severity)) this.evaluateCrashLoop(stored.incident);
      if (stored.incident.routable && (!stored.duplicate || repeatedAfterResolution)) {
        if (stored.duplicate) {
          stored.incident.status = 'detected';
          stored.incident.resolution = null;
        }
        this.queueIncidentHandling(stored.incident);
      }
      this.emit(stored.incident);
      return stored.incident;
    }

    getRecoveryFor(incident) {
      if (!incident) return null;
      return this.recoveries.get(incident.recoveryCode)
        || this.recoveries.get(incident.diagnosis && incident.diagnosis.code)
        || this.recoveries.get(incident.category)
        || null;
    }

    queueIncidentHandling(incident) {
      const promise = this.handleIncident(incident).catch(async (error) => {
        await this.markUnresolved(incident, `Le routeur interne a échoué : ${normalizeError(error).message}`);
        return incident;
      });
      this.handlingPromises.set(incident.id, promise);
      return promise;
    }

    waitForIncident(incidentOrId) {
      const id = typeof incidentOrId === 'string' ? incidentOrId : incidentOrId && incidentOrId.id;
      const incident = this.store.items.find((item) => item.id === id) || null;
      return this.handlingPromises.get(id) || Promise.resolve(incident);
    }

    async handleIncident(incident) {
      const recovery = this.getRecoveryFor(incident);
      const safeModeBlocksRecovery = this.safeMode.active && recovery && recovery.risk !== 'low';
      if (recovery && recovery.automatic && !safeModeBlocksRecovery) {
        incident.status = 'auto_fixing';
        incident.autoFix = { available: true, code: recovery.code, startedAt: nowIso() };
        this.store.save();
        this.emit(incident);
        const success = await this.tryAutomaticRecovery(incident);
        if (success) {
          this.markResolved(
            incident,
            recovery.code,
            incident.recovery && incident.recovery.verified === true
              ? (incident.recovery.stabilityWindowMs > 0
                ? `Correction automatique appliquée et stable pendant ${incident.recovery.stabilityWindowMs} ms.`
                : 'Correction automatique appliquée et état final vérifié.')
              : 'Correction automatique appliquée avec succès par la procédure enregistrée.'
          );
          return incident;
        }
        await this.markUnresolved(incident, incident.recovery && incident.recovery.error
          ? `La correction automatique a échoué : ${incident.recovery.error}`
          : 'La correction automatique n’a pas pu être appliquée ou sa limite de sécurité a été atteinte.');
        return incident;
      }
      await this.markUnresolved(incident, recovery
        ? (safeModeBlocksRecovery
          ? `Le mode sans échec bloque cette récupération de niveau ${recovery.risk}.`
          : 'Une procédure existe, mais elle n’est pas déclarée assez sûre pour être lancée automatiquement.')
        : 'Aucune procédure de récupération sûre n’est enregistrée pour cette panne.');
      return incident;
    }

    markResolved(incident, recoveryCode, detail, mode = 'automatic') {
      const resolvedAt = nowIso();
      const detectedAtMs = new Date(incident.occurredAt).getTime();
      const timeToResolutionMs = typeof incident.detectedMonotonicMs === 'number'
        ? Math.max(0, Math.round((monotonicNow() - incident.detectedMonotonicMs) * 1000) / 1000)
        : (Number.isFinite(detectedAtMs) ? Math.max(0, new Date(resolvedAt).getTime() - detectedAtMs) : null);
      incident.status = 'resolved';
      incident.issue = null;
      incident.resolution = {
        mode,
        recoveryCode,
        detail,
        confidence: incident.recovery && incident.recovery.confidence || null,
        verificationChecks: incident.recovery && incident.recovery.verificationChecks
          ? incident.recovery.verificationChecks.length
          : 0,
        stabilityWindowMs: incident.recovery && incident.recovery.stabilityWindowMs || 0,
        timeToResolutionMs,
        resolvedAt
      };
      if (incident.autoFix) incident.autoFix.finishedAt = nowIso();
      this.store.save();
      this.emit(incident);
      if (typeof this.config.onResolved === 'function') {
        try { Promise.resolve(this.invokeExternalHook(this.config.onResolved, safeClone(incident))).catch(() => {}); } catch (_error) { /* best effort */ }
      }
      return incident;
    }

    buildIssueMessage(incident, routingReason) {
      const diagnosis = incident.diagnosis || diagnose(incident);
      const correlatedRoot = incident.correlation
        ? this.store.items.find((item) => item.id === incident.correlation.rootCauseIncidentId)
        : null;
      const fixSteps = diagnosis.recommendedFixes.slice();
      if (correlatedRoot) {
        fixSteps.unshift(`Corriger d’abord la cause racine probable : ${correlatedRoot.message}`);
      }
      const recoveryPlan = this.getRecoveryPlan(incident);
      return {
        schema: 'charlie-game-doctor-issue/v4',
        issueId: `BUG-${incident.fingerprint}`,
        incidentId: incident.id,
        fingerprint: incident.fingerprint,
        createdAt: nowIso(),
        lastSeenAt: incident.lastSeenAt,
        occurrences: incident.count || 1,
        regressions: incident.regressionCount || 0,
        status: 'to_fix',
        bug: {
          title: diagnosis.title,
          message: incident.message,
          category: incident.category,
          severity: incident.severity
        },
        whatItMeans: {
          explanation: `${diagnosis.title}. ${routingReason}`,
          likelyCauses: diagnosis.likelyCauses.slice(),
          confidence: diagnosis.confidence
        },
        howToFix: fixSteps,
        location: {
          source: incident.source,
          stack: incident.stack
        },
        evidence: safeClone(incident.evidence),
        state: safeClone(incident.state),
        recentInputs: safeClone(incident.recentInputs),
        recentBreadcrumbs: safeClone(incident.recentBreadcrumbs),
        game: safeClone(incident.game),
        safeMode: safeClone(this.safeMode),
        rootCause: correlatedRoot ? {
          incidentId: correlatedRoot.id,
          message: correlatedRoot.message,
          category: correlatedRoot.category,
          reason: incident.correlation.reason,
          confidence: incident.correlation.confidence
        } : {
          incidentId: incident.id,
          message: incident.message,
          category: incident.category,
          reason: 'Cet incident est actuellement le premier candidat à la cause racine.',
          confidence: diagnosis.confidence
        },
        reproduction: {
          available: true,
          nearestSnapshotId: incident.nearestSnapshotId,
          instruction: `Utiliser buildReproductionBundle('${incident.id}') ou le bouton Pack reproduction.`
        },
        quarantine: safeClone(incident.quarantine || null),
        automaticRecovery: {
          available: Boolean(this.getRecoveryFor(incident)),
          attempted: Boolean(incident.recovery),
          plan: safeClone(recoveryPlan),
          learnedGuidance: safeClone(this.getLearnedGuidance(incident)),
          result: incident.recovery || null
        }
      };
    }

    async markUnresolved(incident, routingReason) {
      incident.status = 'unresolved';
      incident.unresolvedAt = nowIso();
      incident.resolution = null;
      const subsystemId = incident.evidence && incident.evidence.subsystem;
      const subsystem = subsystemId ? this.subsystems.get(subsystemId) : null;
      if (subsystem && subsystem.quarantine && !subsystem.quarantined) {
        try {
          const result = await subsystem.quarantine(incident);
          subsystem.quarantined = result !== false;
          incident.quarantine = {
            subsystem: subsystemId,
            applied: subsystem.quarantined,
            at: nowIso()
          };
        } catch (error) {
          incident.quarantine = {
            subsystem: subsystemId,
            applied: false,
            at: nowIso(),
            error: normalizeError(error).message
          };
        }
      }
      incident.issue = this.buildIssueMessage(incident, routingReason);
      this.store.save();
      this.emit(incident);
      this.emitIssue(incident.issue, incident);
      await this.dispatchUnresolvedIssue(incident.issue, incident);
      return incident;
    }

    async dispatchUnresolvedIssue(issue, incident) {
      issue.delivery = { localInbox: true, electronFile: false, callback: false };
      if (typeof this.config.onUnresolved === 'function') {
        try {
          await this.invokeExternalHook(this.config.onUnresolved, safeClone(issue), safeClone(incident));
          issue.delivery.callback = true;
        } catch (error) {
          issue.delivery.callbackError = normalizeError(error).message;
        }
      }
      if (typeof window !== 'undefined' && window.gameDoctorBridge && typeof window.gameDoctorBridge.saveUnresolvedBug === 'function') {
        try {
          const result = await window.gameDoctorBridge.saveUnresolvedBug(`${issue.issueId}.json`, issue);
          issue.delivery.electronFile = Boolean(result && result.ok);
          issue.delivery.path = result && result.path ? result.path : null;
        } catch (error) {
          issue.delivery.electronError = normalizeError(error).message;
        }
      }
      incident.issue = issue;
      this.store.save();
      this.emit(incident);
    }

    snapshotState() {
      if (typeof this.config.getState !== 'function') return null;
      try {
        return safeClone(this.config.getState(), { maxDepth: 5, maxKeys: 60 });
      } catch (error) {
        return { __snapshotError: normalizeError(error).message };
      }
    }

    checkpoint(label = 'automatic') {
      if (typeof this.config.getCheckpoint !== 'function') return null;
      try {
        this.lastCheckpoint = {
          label,
          createdAt: nowIso(),
          value: cloneRecoveryState(this.config.getCheckpoint())
        };
        return this.lastCheckpoint;
      } catch (error) {
        this.capture('checkpoint.failed', 'Impossible de créer le checkpoint', { error, severity: 'medium' });
        return null;
      }
    }

    addInvariant(id, check, options = {}) {
      if (!id || typeof check !== 'function') throw new TypeError('Invariant invalide');
      this.invariants.set(id, {
        id,
        check,
        message: options.message || `Invariant violé : ${id}`,
        severity: Object.prototype.hasOwnProperty.call(SEVERITY_WEIGHT, options.severity) ? options.severity : 'high',
        recoveryCode: options.recoveryCode || (typeof options.recovery === 'string' ? options.recovery : null),
        cooldownMs: boundedNumber(options.cooldownMs, 3000, 0, 3600000, true),
        lastCapturedAt: 0
      });
      return () => this.invariants.delete(id);
    }

    watchValue(name, getter, options = {}) {
      if (!name || typeof getter !== 'function') throw new TypeError('watchValue attend un nom et un getter');
      let minimum = typeof options.min === 'number' && Number.isFinite(options.min) ? options.min : null;
      let maximum = typeof options.max === 'number' && Number.isFinite(options.max) ? options.max : null;
      if (minimum != null && maximum != null && minimum > maximum) [minimum, maximum] = [maximum, minimum];
      this.watchers.set(name, {
        name,
        getter,
        min: minimum,
        max: maximum,
        maxDeltaPerSecond: typeof options.maxDeltaPerSecond === 'number' && Number.isFinite(options.maxDeltaPerSecond)
          ? Math.max(0, options.maxDeltaPerSecond)
          : null,
        severity: Object.prototype.hasOwnProperty.call(SEVERITY_WEIGHT, options.severity) ? options.severity : 'medium',
        recoveryCode: options.recoveryCode || null,
        lastValue: null,
        lastAt: null,
        cooldownMs: boundedNumber(options.cooldownMs, 3000, 0, 3600000, true),
        lastCapturedAt: 0
      });
      return () => this.watchers.delete(name);
    }

    calculateRecoveryConfidence(recovery) {
      let score = 0.45;
      if (recovery.risk === 'low') score += 0.15;
      else if (recovery.risk === 'medium') score += 0.05;
      else score -= 0.15;
      if (recovery.verify) score += 0.2;
      if (recovery.precondition) score += 0.05;
      if (recovery.transactional && (recovery.rollback || this.config.restoreCheckpoint)) score += 0.1;
      if (recovery.transactional && recovery.verifyRollback) score += 0.05;
      if (recovery.verify && recovery.stabilityWindowMs > 0) score += 0.05;
      return Math.max(0.05, Math.min(0.99, Math.round(score * 100) / 100));
    }

    registerRecovery(code, handler, options = {}) {
      if (!code || typeof handler !== 'function') throw new TypeError('Recovery invalide');
      const risk = options.risk == null
        ? 'low'
        : (['low', 'medium', 'high'].includes(options.risk) ? options.risk : 'high');
      const recovery = {
        code,
        handler,
        automatic: options.automatic === true && risk !== 'high',
        risk,
        description: options.description ? truncate(options.description, 500) : null,
        precondition: typeof options.precondition === 'function' ? options.precondition : null,
        verify: typeof options.verify === 'function' ? options.verify : null,
        transactional: options.transactional === true,
        snapshot: typeof options.snapshot === 'function' ? options.snapshot : null,
        rollback: typeof options.rollback === 'function' ? options.rollback : null,
        verifyRollback: typeof options.verifyRollback === 'function' ? options.verifyRollback : null,
        timeoutMs: boundedNumber(options.timeoutMs, 5000, 0, 600000, true),
        stabilityWindowMs: boundedNumber(options.stabilityWindowMs, 0, 0, 60000, true),
        stabilityChecks: boundedNumber(options.stabilityChecks, 3, 1, 20, true),
        failureThreshold: boundedNumber(options.failureThreshold, 2, 1, 100, true),
        circuitOpenMs: boundedNumber(options.circuitOpenMs, 300000, 0, 86400000, true),
        cooldownMs: boundedNumber(options.cooldownMs, 30000, 0, 86400000, true),
        maxPerSession: boundedNumber(options.maxPerSession, 1, 1, 1000, true),
        maxConcurrent: boundedNumber(options.maxConcurrent, 1, 1, 64, true),
        queueTimeoutMs: boundedNumber(options.queueTimeoutMs, this.config.recoveryQueueTimeoutMs, 0, 600000, true),
        attempts: 0,
        lastAttemptAt: 0,
        consecutiveFailures: 0,
        circuitOpenUntil: 0,
        regressionCount: 0,
        active: 0,
        queued: 0,
        confidence: 0
      };
      recovery.confidence = this.calculateRecoveryConfidence(recovery);
      this.recoveries.set(code, recovery);
      return () => this.recoveries.delete(code);
    }

    getRecoveryPlan(incidentOrId) {
      const incident = typeof incidentOrId === 'string'
        ? this.store.items.find((item) => item.id === incidentOrId)
        : incidentOrId;
      const recovery = this.getRecoveryFor(incident);
      if (!recovery) return {
        available: false,
        automatic: false,
        blockedReason: 'Aucune procédure enregistrée'
      };
      const now = Date.now();
      const knowledge = this.getKnowledgeDecision(incident, recovery);
      this.pruneRecoveryAttemptWindow(now);
      let blockedReason = null;
      if (recovery.risk === 'high') blockedReason = 'Risque élevé : validation manuelle obligatoire';
      else if (this.safeMode.active && recovery.risk !== 'low') blockedReason = 'Mode sans échec actif';
      else if (recovery.circuitOpenUntil > now) blockedReason = 'Circuit breaker ouvert';
      else if (recovery.attempts >= recovery.maxPerSession) blockedReason = 'Limite de session atteinte';
      else if (now - recovery.lastAttemptAt < recovery.cooldownMs) blockedReason = 'Cooldown actif';
      else if (knowledge.blocked) blockedReason = knowledge.reason;
      else if (this.recoveryAttemptTimestamps.length >= this.config.maxRecoveriesPerMinute) blockedReason = 'Budget global de corrections atteint';
      const effectiveConfidence = knowledge.learned.available
        ? Math.round((recovery.confidence * 0.4 + knowledge.learned.confidence * 0.6) * 100) / 100
        : recovery.confidence;
      return {
        available: true,
        code: recovery.code,
        description: recovery.description,
        automatic: recovery.automatic && !blockedReason,
        risk: recovery.risk,
        confidence: recovery.confidence,
        effectiveConfidence,
        learned: knowledge.learned,
        transactional: recovery.transactional,
        hasPrecondition: Boolean(recovery.precondition),
        hasVerification: Boolean(recovery.verify),
        hasRollbackVerification: Boolean(recovery.verifyRollback),
        stabilityWindowMs: recovery.stabilityWindowMs,
        stabilityChecks: recovery.verify && recovery.stabilityWindowMs > 0 ? recovery.stabilityChecks : 0,
        concurrency: {
          active: recovery.active,
          queued: recovery.queued,
          maxConcurrent: recovery.maxConcurrent,
          globalActive: this.activeRecoveryCount,
          globalLimit: this.config.maxConcurrentRecoveries
        },
        attemptsRemaining: Math.max(0, recovery.maxPerSession - recovery.attempts),
        blockedReason
      };
    }

    getRecoveryHealth() {
      return Array.from(this.recoveries.values()).map((recovery) => ({
        code: recovery.code,
        automatic: recovery.automatic,
        risk: recovery.risk,
        confidence: recovery.confidence,
        transactional: recovery.transactional,
        hasVerification: Boolean(recovery.verify),
        stabilityWindowMs: recovery.stabilityWindowMs,
        attempts: recovery.attempts,
        consecutiveFailures: recovery.consecutiveFailures,
        regressionCount: recovery.regressionCount,
        active: recovery.active,
        queued: recovery.queued,
        maxConcurrent: recovery.maxConcurrent,
        circuitOpen: recovery.circuitOpenUntil > Date.now(),
        circuitOpenUntil: recovery.circuitOpenUntil || null,
        learned: this.knowledgeStore.getByRecoveryCode(recovery.code)
      }));
    }

    getKnowledgeDecision(incident, recovery) {
      const learned = this.knowledgeStore.get(incident, recovery && recovery.code);
      const blocked = learned.available
        && learned.samples >= this.config.minimumLearningSamples
        && learned.confidence < this.config.minimumLearnedRecoveryRate;
      return {
        blocked,
        reason: blocked
          ? `Historique instable : confiance ${Math.round(learned.confidence * 100)} % sur ${learned.samples} observation(s)`
          : null,
        learned
      };
    }

    pruneRecoveryAttemptWindow(current = Date.now()) {
      const cutoff = current - 60000;
      this.recoveryAttemptTimestamps = this.recoveryAttemptTimestamps.filter((stamp) => stamp >= cutoff);
    }

    pumpRecoveryQueue() {
      this.pruneRecoveryAttemptWindow();
      while (this.recoveryQueue.length && this.activeRecoveryCount < this.config.maxConcurrentRecoveries) {
        if (this.recoveryAttemptTimestamps.length >= this.config.maxRecoveriesPerMinute) {
          const pending = this.recoveryQueue.splice(0);
          for (const item of pending) {
            if (item.timer) clearTimeout(item.timer);
            item.recovery.queued = Math.max(0, item.recovery.queued - 1);
            this.metrics.recoveryQueue.rateLimited += 1;
            item.resolve({ acquired: false, reason: 'global-rate-limit', waitedMs: Math.round(monotonicNow() - item.queuedAt) });
          }
          this.metrics.recoveryQueue.queued = 0;
          if (this.config.recoveryStormSafeMode) this.enterSafeMode('Trop de corrections automatiques en moins d’une minute');
          return;
        }
        const index = this.recoveryQueue.findIndex((item) => {
          const activeForCode = this.activeRecoveryCodes.get(item.recovery.code) || 0;
          return activeForCode < item.recovery.maxConcurrent;
        });
        if (index < 0) return;
        const [item] = this.recoveryQueue.splice(index, 1);
        if (item.timer) clearTimeout(item.timer);
        item.recovery.queued = Math.max(0, item.recovery.queued - 1);
        item.recovery.active += 1;
        this.activeRecoveryCount += 1;
        this.activeRecoveryCodes.set(item.recovery.code, (this.activeRecoveryCodes.get(item.recovery.code) || 0) + 1);
        this.recoveryAttemptTimestamps.push(Date.now());
        this.metrics.recoveryQueue.active = this.activeRecoveryCount;
        this.metrics.recoveryQueue.queued = this.recoveryQueue.length;
        this.metrics.recoveryQueue.peakActive = Math.max(this.metrics.recoveryQueue.peakActive, this.activeRecoveryCount);
        const waitedMs = Math.round((monotonicNow() - item.queuedAt) * 1000) / 1000;
        this.metrics.recoveryQueue.totalWaitMs += waitedMs;
        let released = false;
        item.resolve({
          acquired: true,
          waitedMs,
          release: () => {
            if (released) return;
            released = true;
            item.recovery.active = Math.max(0, item.recovery.active - 1);
            this.activeRecoveryCount = Math.max(0, this.activeRecoveryCount - 1);
            const remainingForCode = Math.max(0, (this.activeRecoveryCodes.get(item.recovery.code) || 1) - 1);
            if (remainingForCode) this.activeRecoveryCodes.set(item.recovery.code, remainingForCode);
            else this.activeRecoveryCodes.delete(item.recovery.code);
            this.metrics.recoveryQueue.active = this.activeRecoveryCount;
            this.pumpRecoveryQueue();
          }
        });
      }
      this.metrics.recoveryQueue.queued = this.recoveryQueue.length;
    }

    acquireRecoveryLease(recovery, incident) {
      return new Promise((resolve) => {
        const item = {
          recovery,
          incidentId: incident.id,
          queuedAt: monotonicNow(),
          resolve,
          timer: null
        };
        recovery.queued += 1;
        this.recoveryQueue.push(item);
        this.metrics.recoveryQueue.queued = this.recoveryQueue.length;
        this.metrics.recoveryQueue.peakQueued = Math.max(this.metrics.recoveryQueue.peakQueued, this.recoveryQueue.length);
        if (recovery.queueTimeoutMs > 0) {
          item.timer = setTimeout(() => {
            const index = this.recoveryQueue.indexOf(item);
            if (index < 0) return;
            this.recoveryQueue.splice(index, 1);
            recovery.queued = Math.max(0, recovery.queued - 1);
            this.metrics.recoveryQueue.queued = this.recoveryQueue.length;
            this.metrics.recoveryQueue.queueTimeouts += 1;
            resolve({ acquired: false, reason: 'queue-timeout', waitedMs: Math.round(monotonicNow() - item.queuedAt) });
          }, recovery.queueTimeoutMs);
        }
        this.pumpRecoveryQueue();
      });
    }

    cancelRecoveryQueue(reason = 'doctor-stopped') {
      const pending = this.recoveryQueue.splice(0);
      for (const item of pending) {
        if (item.timer) clearTimeout(item.timer);
        item.recovery.queued = Math.max(0, item.recovery.queued - 1);
        item.resolve({ acquired: false, reason, waitedMs: Math.round(monotonicNow() - item.queuedAt) });
      }
      this.metrics.recoveryQueue.queued = 0;
    }

    async executeRollback(recovery, snapshot, incident, reason) {
      const rollback = recovery.rollback || this.config.restoreCheckpoint;
      const outcome = {
        attempted: false,
        applied: false,
        verified: null,
        success: false,
        reason,
        evidence: null,
        error: null
      };
      if (typeof rollback !== 'function' || snapshot == null) {
        outcome.error = 'Aucun rollback exploitable pour cette transaction';
        this.enterSafeMode(`Rollback indisponible pour ${recovery.code}`);
        return outcome;
      }
      outcome.attempted = true;
      try {
        const result = await withTimeout(
          rollback(snapshot, { incident, reason }),
          recovery.timeoutMs,
          `Rollback ${recovery.code}`
        );
        outcome.applied = operationSucceeded(result);
        outcome.evidence = safeClone(result);
        if (outcome.applied) {
          if (recovery.verifyRollback) {
            const verification = await withTimeout(
              recovery.verifyRollback(snapshot, incident, { reason, rollbackResult: result }),
              recovery.timeoutMs,
              `Vérification rollback ${recovery.code}`
            );
            outcome.verified = verificationPassed(verification);
            outcome.verificationEvidence = verification && typeof verification === 'object' ? safeClone(verification) : null;
          } else {
            outcome.verified = false;
            outcome.error = 'Rollback appliqué mais invérifiable : verifyRollback est absent';
          }
        }
        outcome.success = outcome.applied && outcome.verified === true;
        if (!outcome.success) this.enterSafeMode(`Rollback non vérifié pour ${recovery.code}`);
      } catch (error) {
        outcome.error = normalizeError(error).message;
        this.enterSafeMode(`Rollback en échec pour ${recovery.code}`);
      }
      return outcome;
    }

    registerBuiltInRecoveries() {
      if (typeof this.config.setQuality === 'function') {
        this.registerRecovery('performance.low_fps', () => this.config.setQuality('low', {
          reason: 'game-doctor-low-fps'
        }), {
          automatic: this.config.autoRecovery.lowFpsQuality,
          risk: 'low',
          verify: this.config.recoveryVerifiers.lowFps,
          stabilityWindowMs: this.config.recoveryStabilityMs.lowFps,
          maxPerSession: 1,
          cooldownMs: 60000
        });
      }
      if (typeof this.config.restoreCheckpoint === 'function') {
        this.registerRecovery('state.non_finite', () => {
          if (!this.lastCheckpoint) throw new Error('Aucun checkpoint disponible');
          return this.config.restoreCheckpoint(this.lastCheckpoint.value, {
            reason: 'game-doctor-invalid-state',
            checkpoint: this.lastCheckpoint.label
          });
        }, {
          automatic: this.config.autoRecovery.invalidStateRollback,
          risk: 'medium',
          verify: this.config.recoveryVerifiers.invalidStateRollback,
          stabilityWindowMs: this.config.recoveryStabilityMs.invalidStateRollback,
          maxPerSession: 2,
          cooldownMs: 20000
        });
      }
      if (typeof this.config.retryAsset === 'function') {
        this.registerRecovery('asset.load_failed', (incident) => this.config.retryAsset(incident, {
          reason: 'game-doctor-asset-retry'
        }), {
          automatic: this.config.autoRecovery.assetRetry,
          risk: 'low',
          verify: this.config.recoveryVerifiers.assetRetry,
          stabilityWindowMs: this.config.recoveryStabilityMs.assetRetry,
          maxPerSession: 3,
          cooldownMs: 5000
        });
      }
      if (typeof this.config.restoreWebGL === 'function') {
        this.registerRecovery('webgl.context_lost', (incident) => this.config.restoreWebGL(incident, {
          reason: 'game-doctor-webgl-restore'
        }), {
          automatic: this.config.autoRecovery.webglRestore,
          risk: 'medium',
          verify: this.config.recoveryVerifiers.webglRestore,
          stabilityWindowMs: this.config.recoveryStabilityMs.webglRestore,
          maxPerSession: 2,
          cooldownMs: 10000
        });
      }
      if (typeof this.config.releaseUnusedResources === 'function') {
        this.registerRecovery('memory.pressure', (incident) => this.config.releaseUnusedResources(incident, {
          reason: 'game-doctor-memory-cleanup'
        }), {
          automatic: this.config.autoRecovery.memoryCleanup,
          risk: 'low',
          verify: this.config.recoveryVerifiers.memoryCleanup,
          stabilityWindowMs: this.config.recoveryStabilityMs.memoryCleanup,
          maxPerSession: 4,
          cooldownMs: 30000
        });
      }
      if (typeof this.config.repairSave === 'function') {
        this.registerRecovery('storage.quota', (incident) => this.config.repairSave(incident, {
          reason: 'game-doctor-save-repair'
        }), {
          automatic: this.config.autoRecovery.saveRepair,
          risk: 'medium',
          verify: this.config.recoveryVerifiers.saveRepair,
          stabilityWindowMs: this.config.recoveryStabilityMs.saveRepair,
          maxPerSession: 1,
          cooldownMs: 60000
        });
      }
    }

    skipRecovery(incident, recovery, skipReason, error, extra = {}) {
      incident.recovery = Object.assign({
        code: recovery.code,
        incidentId: incident.id,
        at: nowIso(),
        success: false,
        skipped: true,
        skipReason,
        confidence: recovery.confidence,
        error
      }, safeClone(extra));
      this.store.save();
      return false;
    }

    async tryAutomaticRecovery(incident, context = {}) {
      const recovery = this.getRecoveryFor(incident);
      if (!recovery || !recovery.automatic) return false;
      const current = Date.now();
      if (recovery.circuitOpenUntil > current) {
        return this.skipRecovery(incident, recovery, 'circuit-open',
          `Circuit de sécurité ouvert jusqu’au ${new Date(recovery.circuitOpenUntil).toISOString()}`);
      }
      if (recovery.attempts >= recovery.maxPerSession || current - recovery.lastAttemptAt < recovery.cooldownMs) {
        const sessionLimit = recovery.attempts >= recovery.maxPerSession;
        return this.skipRecovery(incident, recovery, sessionLimit ? 'session-limit' : 'cooldown', sessionLimit
            ? `Limite de ${recovery.maxPerSession} tentative(s) atteinte pour cette session`
            : `Récupération en cooldown pendant ${recovery.cooldownMs} ms`);
      }
      const knowledgeDecision = this.getKnowledgeDecision(incident, recovery);
      if (!context.manual && knowledgeDecision.blocked) {
        return this.skipRecovery(incident, recovery, 'learned-instability', knowledgeDecision.reason, {
          learned: knowledgeDecision.learned
        });
      }
      if (recovery.precondition) {
        try {
          const precondition = await withTimeout(
            recovery.precondition(incident, { safeMode: safeClone(this.safeMode) }),
            recovery.timeoutMs,
            `Précondition ${recovery.code}`
          );
          const allowed = precondition == null
            || precondition === true
            || Boolean(precondition && (precondition.allowed === true || precondition.success === true || precondition.ok === true));
          if (!allowed) {
            return this.skipRecovery(incident, recovery, 'precondition-rejected', precondition && precondition.reason
                ? `Précondition refusée : ${truncate(precondition.reason, 500)}`
                : 'La précondition de sécurité refuse cette correction.', { precondition: safeClone(precondition) });
          }
        } catch (error) {
          return this.skipRecovery(incident, recovery, 'precondition-error',
            `Contrôle préalable impossible : ${normalizeError(error).message}`);
        }
      }
      const lease = await this.acquireRecoveryLease(recovery, incident);
      if (!lease.acquired) {
        const error = lease.reason === 'global-rate-limit'
          ? `Budget global de ${this.config.maxRecoveriesPerMinute} correction(s) par minute atteint`
          : (lease.reason === 'queue-timeout'
            ? `Attente de correction supérieure à ${recovery.queueTimeoutMs} ms`
            : 'File de corrections arrêtée');
        return this.skipRecovery(incident, recovery, lease.reason, error, { queueWaitMs: lease.waitedMs });
      }
      const afterQueue = Date.now();
      const sessionLimitAfterQueue = recovery.attempts >= recovery.maxPerSession;
      const cooldownAfterQueue = afterQueue - recovery.lastAttemptAt < recovery.cooldownMs;
      const knowledgeAfterQueue = this.getKnowledgeDecision(incident, recovery);
      const safeModeAfterQueue = !context.manual && this.safeMode.active && recovery.risk !== 'low';
      if (sessionLimitAfterQueue || cooldownAfterQueue || safeModeAfterQueue || (!context.manual && knowledgeAfterQueue.blocked)) {
        lease.release();
        if (knowledgeAfterQueue.blocked && !context.manual) {
          return this.skipRecovery(incident, recovery, 'learned-instability', knowledgeAfterQueue.reason, {
            learned: knowledgeAfterQueue.learned,
            queueWaitMs: lease.waitedMs
          });
        }
        const skipReason = sessionLimitAfterQueue ? 'session-limit' : (cooldownAfterQueue ? 'cooldown' : 'safe-mode');
        return this.skipRecovery(incident, recovery, skipReason,
          sessionLimitAfterQueue
            ? `Limite de ${recovery.maxPerSession} tentative(s) atteinte pour cette session`
            : (cooldownAfterQueue
              ? `Récupération en cooldown pendant ${recovery.cooldownMs} ms`
              : 'Le mode sans échec bloque cette récupération.'), { queueWaitMs: lease.waitedMs });
      }
      recovery.attempts += 1;
      recovery.lastAttemptAt = afterQueue;
      const startedAt = monotonicNow();
      const abortController = typeof AbortController === 'function' ? new AbortController() : null;
      if (abortController) this.activeRecoveryControllers.add(abortController);
      let transactionSnapshot = null;
      let rolledBack = false;
      let rollbackOutcome = null;
      let regressionDetected = false;
      try {
        if (recovery.transactional) {
          const snapshotGetter = recovery.snapshot || this.config.getCheckpoint;
          if (typeof snapshotGetter !== 'function') throw new Error('Récupération transactionnelle sans fonction de snapshot');
          transactionSnapshot = cloneRecoveryState(await withTimeout(
            snapshotGetter(incident),
            recovery.timeoutMs,
            `Snapshot ${recovery.code}`
          ));
        }
        this.breadcrumb('recovery.started', { code: recovery.code, incidentId: incident.id, risk: recovery.risk });
        const result = await withTimeout(
          recovery.handler(incident, {
            snapshot: transactionSnapshot,
            safeMode: safeClone(this.safeMode),
            signal: abortController ? abortController.signal : null
          }),
          recovery.timeoutMs,
          `Récupération ${recovery.code}`,
          () => { if (abortController) abortController.abort('game-doctor-timeout'); }
        );
        let success = operationSucceeded(result);
        let verified = null;
        const verificationChecks = [];
        if (success && recovery.verify) {
          const checks = recovery.stabilityWindowMs > 0 ? recovery.stabilityChecks : 1;
          const intervalMs = checks > 1 ? recovery.stabilityWindowMs / (checks - 1) : 0;
          for (let index = 0; index < checks; index += 1) {
            if (index > 0) await waitForDelay(intervalMs, abortController && abortController.signal);
            const verification = await withTimeout(
              recovery.verify(incident, result, {
                check: index + 1,
                checks,
                elapsedMs: Math.round(index * intervalMs),
                signal: abortController ? abortController.signal : null
              }),
              recovery.timeoutMs,
              `Vérification ${recovery.code}`
            );
            const passed = verificationPassed(verification);
            verificationChecks.push({
              check: index + 1,
              at: nowIso(),
              elapsedMs: Math.round(index * intervalMs),
              passed,
              evidence: verification && typeof verification === 'object' ? safeClone(verification) : null
            });
            if (!passed) {
              regressionDetected = index > 0;
              break;
            }
          }
          verified = verificationChecks.length === checks && verificationChecks.every((check) => check.passed);
          success = verified;
        }
        if (!success && recovery.transactional && transactionSnapshot != null) {
          rollbackOutcome = await this.executeRollback(
            recovery,
            transactionSnapshot,
            incident,
            regressionDetected ? 'game-doctor-regression-detected' : 'game-doctor-recovery-failed'
          );
          rolledBack = rollbackOutcome.success;
        }
        recovery.consecutiveFailures = success ? 0 : recovery.consecutiveFailures + 1;
        if (regressionDetected) {
          recovery.regressionCount += 1;
          this.metrics.regressions += 1;
        }
        if (!success && recovery.consecutiveFailures >= recovery.failureThreshold) {
          recovery.circuitOpenUntil = Date.now() + recovery.circuitOpenMs;
        }
        const record = {
          code: recovery.code,
          incidentId: incident.id,
          at: nowIso(),
          success,
          verified,
          verificationChecks,
          stabilityWindowMs: recovery.stabilityWindowMs,
          regressionDetected,
          confidence: recovery.confidence,
          rolledBack,
          rollback: safeClone(rollbackOutcome),
          transactional: recovery.transactional,
          queueWaitMs: lease.waitedMs,
          durationMs: Math.round((monotonicNow() - startedAt) * 1000) / 1000,
          result: safeClone(result),
          consecutiveFailures: recovery.consecutiveFailures,
          circuitOpenUntil: recovery.circuitOpenUntil || null
        };
        if (!success && result && typeof result === 'object') {
          const failureDetail = result.reason || result.error || result.message;
          if (failureDetail) record.error = truncate(failureDetail, 500);
        }
        this.metrics.recoveries.push(record);
        while (this.metrics.recoveries.length > this.config.maxRecoveryHistory) this.metrics.recoveries.shift();
        incident.recovery = record;
        record.learned = this.knowledgeStore.record(incident, recovery.code, record);
        this.breadcrumb(success ? 'recovery.succeeded' : 'recovery.failed', record, success ? 'info' : 'error');
        this.store.save();
        return record.success;
      } catch (error) {
        if (recovery.transactional && transactionSnapshot != null) {
          rollbackOutcome = await this.executeRollback(recovery, transactionSnapshot, incident, 'game-doctor-recovery-error');
          rolledBack = rollbackOutcome.success;
        }
        recovery.consecutiveFailures += 1;
        if (recovery.consecutiveFailures >= recovery.failureThreshold) {
          recovery.circuitOpenUntil = Date.now() + recovery.circuitOpenMs;
        }
        const record = {
          code: recovery.code,
          incidentId: incident.id,
          at: nowIso(),
          success: false,
          confidence: recovery.confidence,
          rolledBack,
          rollback: safeClone(rollbackOutcome),
          transactional: recovery.transactional,
          queueWaitMs: lease.waitedMs,
          durationMs: Math.round((monotonicNow() - startedAt) * 1000) / 1000,
          consecutiveFailures: recovery.consecutiveFailures,
          circuitOpenUntil: recovery.circuitOpenUntil || null,
          error: normalizeError(error).message
        };
        this.metrics.recoveries.push(record);
        while (this.metrics.recoveries.length > this.config.maxRecoveryHistory) this.metrics.recoveries.shift();
        incident.recovery = record;
        record.learned = this.knowledgeStore.record(incident, recovery.code, record);
        this.breadcrumb('recovery.failed', record, 'error');
        this.store.save();
        return false;
      } finally {
        if (abortController) this.activeRecoveryControllers.delete(abortController);
        lease.release();
      }
    }

    async runRecovery(incidentId) {
      const incident = this.store.items.find((item) => item.id === incidentId);
      if (!incident) throw new Error('Incident introuvable');
      const recovery = this.getRecoveryFor(incident);
      if (!recovery) throw new Error('Aucune récupération sûre enregistrée pour cet incident');
      const previousAutomatic = recovery.automatic;
      recovery.automatic = true;
      recovery.attempts = Math.min(recovery.attempts, recovery.maxPerSession - 1);
      recovery.lastAttemptAt = 0;
      const success = await this.tryAutomaticRecovery(incident, { manual: true });
      recovery.automatic = previousAutomatic;
      if (success) this.markResolved(incident, recovery.code, 'Correction lancée manuellement et validée.', 'manual');
      else await this.markUnresolved(incident, 'La tentative de correction manuelle a échoué.');
      return success;
    }

    assert(condition, code, message, evidence) {
      if (condition) return true;
      this.capture(code || 'assertion.failed', message || 'Assertion échouée', {
        severity: 'high',
        evidence
      });
      return false;
    }

    guard(name, fn, context) {
      if (typeof fn !== 'function') throw new TypeError('guard attend une fonction');
      try {
        return fn();
      } catch (error) {
        this.capture('runtime.guarded_error', `${name}: ${normalizeError(error).message}`, {
          error,
          severity: 'high',
          evidence: context
        });
        throw error;
      }
    }

    async guardAsync(name, fn, context) {
      if (typeof fn !== 'function') throw new TypeError('guardAsync attend une fonction');
      try {
        return await fn();
      } catch (error) {
        this.capture('runtime.guarded_error', `${name}: ${normalizeError(error).message}`, {
          error,
          severity: 'high',
          evidence: context
        });
        throw error;
      }
    }

    loadingStart(name, details = {}) {
      if (!name) throw new TypeError('Nom de chargement requis');
      if (!details || typeof details !== 'object') details = {};
      const startedAt = monotonicNow();
      const timeoutMs = boundedNumber(details.timeoutMs, this.config.loadTimeoutMs, 1, 600000, true);
      const timeout = setTimeout(() => {
        if (!this.activeLoads.has(name)) return;
        this.capture('performance.load_timeout', `Chargement trop long : ${name}`, {
          severity: 'high',
          evidence: { name, timeoutMs, details }
        });
      }, timeoutMs);
      this.activeLoads.set(name, { name, startedAt, timeoutMs, timeout, details: safeClone(details) });
      this.metrics.loading[name] = { status: 'loading', startedAt: nowIso(), timeoutMs };
      this.breadcrumb('loading.start', { name, timeoutMs, details });
      return name;
    }

    loadingEnd(name, details = {}) {
      const load = this.activeLoads.get(name);
      if (!load) return null;
      clearTimeout(load.timeout);
      this.activeLoads.delete(name);
      const durationMs = Math.round(monotonicNow() - load.startedAt);
      this.metrics.loading[name] = { status: 'complete', durationMs, endedAt: nowIso(), details: safeClone(details) };
      this.breadcrumb('loading.complete', { name, durationMs, details });
      if (durationMs > load.timeoutMs) {
        this.capture('performance.load_timeout', `Chargement terminé hors délai : ${name}`, {
          severity: 'high',
          evidence: { name, durationMs, timeoutMs: load.timeoutMs, details }
        });
      }
      return durationMs;
    }

    loadingFail(name, error, details = {}) {
      const load = this.activeLoads.get(name);
      if (load) {
        clearTimeout(load.timeout);
        this.activeLoads.delete(name);
      }
      this.metrics.loading[name] = { status: 'failed', endedAt: nowIso(), details: safeClone(details) };
      this.breadcrumb('loading.failed', { name, error: normalizeError(error).message, details }, 'error');
      return this.capture('asset.load_failed', `Échec du chargement : ${name}`, {
        error,
        severity: 'high',
        evidence: { name, details }
      });
    }

    installRuntimeCapture() {
      if (typeof window === 'undefined') return;
      const onError = (event) => {
        if (event && event.target && event.target !== window) {
          const target = event.target;
          this.capture('asset.load_failed', `Ressource impossible à charger : ${target.src || target.href || target.tagName}`, {
            severity: 'high',
            evidence: { tag: target.tagName, src: target.src || null, href: target.href || null }
          });
          return;
        }
        this.capture('runtime.exception', event.message || 'Erreur JavaScript', {
          error: event.error,
          stack: event.error && event.error.stack,
          severity: 'high',
          evidence: { filename: event.filename, line: event.lineno, column: event.colno }
        });
      };
      const onUnhandled = (event) => {
        const error = event.reason instanceof Error ? event.reason : new Error(safeStringify(event.reason));
        this.capture('runtime.unhandled_rejection', error.message, { error, severity: 'high' });
      };
      const onWebGlLost = (event) => {
        this.capture('render.webgl_context_lost', 'Le contexte WebGL a été perdu', {
          severity: 'critical',
          evidence: { canvas: event.target && (event.target.id || event.target.className) }
        });
      };
      const onWebGlRestored = () => {
        this.capture('render.webgl_context_restored', 'Le contexte WebGL a été restauré', { severity: 'info' });
      };
      const onVisibility = () => {
        if (document.hidden) {
          this.visibilityHiddenAt = monotonicNow();
          this.store.flush();
          this.knowledgeStore.flush();
        }
        else {
          this.visibilityHiddenAt = null;
          this.lastFrameAt = monotonicNow();
          this.frameSamples = [];
        }
      };
      window.addEventListener('error', onError, true);
      window.addEventListener('unhandledrejection', onUnhandled);
      document.addEventListener('webglcontextlost', onWebGlLost, true);
      document.addEventListener('webglcontextrestored', onWebGlRestored, true);
      document.addEventListener('visibilitychange', onVisibility);
      this.cleanups.push(() => window.removeEventListener('error', onError, true));
      this.cleanups.push(() => window.removeEventListener('unhandledrejection', onUnhandled));
      this.cleanups.push(() => document.removeEventListener('webglcontextlost', onWebGlLost, true));
      this.cleanups.push(() => document.removeEventListener('webglcontextrestored', onWebGlRestored, true));
      this.cleanups.push(() => document.removeEventListener('visibilitychange', onVisibility));

      if (this.config.captureFetch && typeof window.fetch === 'function') this.patchFetch();
      if (this.config.captureConsole && typeof console !== 'undefined') this.patchConsole();
    }

    patchFetch() {
      this.originalFetch = window.fetch;
      const doctor = this;
      const wrappedFetch = async function monitoredFetch(input, init) {
        const url = typeof input === 'string' ? input : input && input.url;
        const startedAt = monotonicNow();
        try {
          const response = await doctor.originalFetch.call(this, input, init);
          if (!response.ok) {
            doctor.capture('network.fetch_failed', `HTTP ${response.status} pour ${url}`, {
              severity: response.status >= 500 ? 'high' : 'medium',
              evidence: { url: truncate(url, 500), status: response.status, durationMs: Math.round(monotonicNow() - startedAt) }
            });
          }
          return response;
        } catch (error) {
          doctor.capture('network.fetch_failed', `Requête impossible : ${url}`, {
            error,
            severity: 'high',
            evidence: { url: truncate(url, 500), durationMs: Math.round(monotonicNow() - startedAt) }
          });
          throw error;
        }
      };
      window.fetch = wrappedFetch;
      this.cleanups.push(() => {
        if (window.fetch === wrappedFetch) window.fetch = this.originalFetch;
      });
    }

    patchConsole() {
      this.originalConsole = { error: console.error, warn: console.warn };
      const doctor = this;
      const wrappedError = function monitoredConsoleError(...args) {
        doctor.originalConsole.error.apply(console, args);
        const error = args.find((arg) => arg instanceof Error);
        doctor.capture('console.error', args.map((arg) => arg instanceof Error ? arg.message : safeStringify(arg)).join(' '), {
          error,
          severity: 'medium',
          includeState: false
        });
      };
      const wrappedWarn = function monitoredConsoleWarn(...args) {
        doctor.originalConsole.warn.apply(console, args);
        const text = args.map((arg) => safeStringify(arg)).join(' ');
        if (/three|webgl|glb|gltf|physics|ammo|cannon|rapier|deprecated/i.test(text)) {
          doctor.capture('console.warning', text, { severity: 'low', includeState: false });
        }
      };
      console.error = wrappedError;
      console.warn = wrappedWarn;
      this.cleanups.push(() => {
        if (console.error === wrappedError) console.error = this.originalConsole.error;
        if (console.warn === wrappedWarn) console.warn = this.originalConsole.warn;
      });
    }

    installPerformanceCapture() {
      if (typeof window === 'undefined' || typeof requestAnimationFrame !== 'function') return;
      let rafId = null;
      const frame = (time) => {
        if (!this.started) return;
        if (this.lastFrameAt && !this.visibilityHiddenAt) {
          const delta = time - this.lastFrameAt;
          this.metrics.worstFrameMs = Math.max(this.metrics.worstFrameMs, Math.round(delta));
          if (delta > this.config.freezeMs) {
            this.capture('performance.freeze', `Frame bloquée pendant ${Math.round(delta)} ms`, {
              severity: 'high',
              evidence: { frameTimeMs: Math.round(delta), thresholdMs: this.config.freezeMs },
              includeState: false
            });
          }
          if (delta > 0 && delta < 1000) {
            this.frameSamples.push({ at: time, delta });
            const windowStart = time - 3000;
            while (this.frameSamples.length && this.frameSamples[0].at < windowStart) this.frameSamples.shift();
            if (this.frameSamples.length > 5) {
              const averageDelta = this.frameSamples.reduce((sum, sample) => sum + sample.delta, 0) / this.frameSamples.length;
              const fps = Math.min(240, 1000 / averageDelta);
              this.metrics.fps = Math.round(fps * 10) / 10;
              this.metrics.frameTimeMs = Math.round(averageDelta * 10) / 10;
              if (fps < this.config.lowFps) {
                if (!this.lowFpsSince) this.lowFpsSince = time;
                if (time - this.lowFpsSince >= this.config.lowFpsDurationMs) {
                  this.capture('performance.low_fps', `FPS durablement bas : ${this.metrics.fps}`, {
                    severity: 'medium',
                    evidence: { fps: this.metrics.fps, frameTimeMs: this.metrics.frameTimeMs, threshold: this.config.lowFps },
                    includeState: false
                  });
                  this.lowFpsSince = time + 30000;
                }
              } else {
                this.lowFpsSince = null;
              }
            }
          }
        }
        this.lastFrameAt = time;
        rafId = requestAnimationFrame(frame);
      };
      rafId = requestAnimationFrame(frame);
      this.cleanups.push(() => cancelAnimationFrame(rafId));

      if (typeof PerformanceObserver !== 'undefined') {
        try {
          const observer = new PerformanceObserver((list) => {
            for (const entry of list.getEntries()) {
              if (entry.duration >= this.config.freezeMs) {
                this.capture('performance.long_task', `Tâche longue : ${Math.round(entry.duration)} ms`, {
                  severity: 'medium',
                  evidence: { durationMs: Math.round(entry.duration), name: entry.name },
                  includeState: false
                });
              }
            }
          });
          observer.observe({ entryTypes: ['longtask'] });
          this.cleanups.push(() => observer.disconnect());
        } catch (_error) { /* API non supportée */ }
      }
    }

    installStateChecks() {
      const timer = setInterval(() => {
        if (!this.started || (typeof document !== 'undefined' && document.hidden)) return;
        const tickStartedAt = monotonicNow();
        if (tickStartedAt < this.monitoringBackoffUntil) {
          this.metrics.monitoring.skippedTicks += 1;
          return;
        }
        this.checkMemory();
        this.checkState();
        this.checkWatchers();
        this.checkInvariants();
        this.checkSubsystems();
        if (!this.lastSnapshotAt || monotonicNow() - this.lastSnapshotAt >= this.config.snapshotIntervalMs) {
          this.recordStateSnapshot('periodic');
        }
        const durationMs = Math.round((monotonicNow() - tickStartedAt) * 1000) / 1000;
        const monitoring = this.metrics.monitoring;
        monitoring.samples += 1;
        monitoring.lastMs = durationMs;
        monitoring.maximumMs = Math.max(monitoring.maximumMs, durationMs);
        monitoring.averageMs = Math.round(((monitoring.averageMs * (monitoring.samples - 1) + durationMs) / monitoring.samples) * 1000) / 1000;
        if (durationMs > this.config.maxMonitoringOverheadMs) {
          monitoring.overBudget += 1;
          this.monitoringBackoffUntil = monotonicNow() + this.config.monitoringBackoffMs;
          if (monitoring.overBudget <= 3) {
            this.breadcrumb('monitoring.budget-exceeded', {
              durationMs,
              budgetMs: this.config.maxMonitoringOverheadMs,
              backoffMs: this.config.monitoringBackoffMs
            }, 'warning');
          }
        }
      }, this.config.stateCheckMs);
      this.cleanups.push(() => clearInterval(timer));
    }

    checkMemory() {
      if (typeof performance === 'undefined' || !performance.memory || !performance.memory.jsHeapSizeLimit) return;
      const ratio = performance.memory.usedJSHeapSize / performance.memory.jsHeapSizeLimit;
      this.metrics.memoryRatio = Math.round(ratio * 1000) / 1000;
      if (ratio >= this.config.memoryPressureRatio) {
        this.capture('performance.memory_pressure', `Mémoire JavaScript utilisée à ${Math.round(ratio * 100)} %`, {
          severity: 'high',
          evidence: safeClone(performance.memory),
          includeState: false
        });
      }
    }

    checkState() {
      if (typeof this.config.getState !== 'function') return;
      let state;
      try { state = this.config.getState(); } catch (error) {
        this.capture('state.read_failed', 'Lecture de l’état impossible', { error, severity: 'high', includeState: false });
        return;
      }
      const anomalies = [];
      const seen = new WeakSet();
      let visited = 0;
      const walk = (value, path, depth) => {
        if (anomalies.length >= 10 || visited >= this.config.maxStateNodes || depth > 10) return;
        visited += 1;
        if (typeof value === 'number' && !Number.isFinite(value)) {
          anomalies.push({ path, value: String(value) });
          return;
        }
        if (!value || typeof value !== 'object' || seen.has(value)) return;
        seen.add(value);
        if (ArrayBuffer.isView(value) && value.length > 500) return;
        for (const key of Object.keys(value).slice(0, 150)) {
          try { walk(value[key], `${path}.${key}`, depth + 1); } catch (_error) { /* propriété hostile */ }
        }
      };
      walk(state, '$', 0);
      if (anomalies.length) {
        this.capture('state.non_finite', `${anomalies.length} valeur(s) NaN/Infinity détectée(s)`, {
          severity: 'high',
          evidence: { anomalies, visitedNodes: visited }
        });
      }
    }

    checkWatchers() {
      const current = monotonicNow();
      for (const watcher of this.watchers.values()) {
        let value;
        try { value = watcher.getter(); } catch (error) {
          if (!watcher.lastCapturedAt || current - watcher.lastCapturedAt >= watcher.cooldownMs) {
            watcher.lastCapturedAt = current;
            this.capture('state.watcher_failed', `Impossible de lire ${watcher.name}`, { error, severity: 'medium' });
          }
          continue;
        }
        if (value == null) continue;
        if (typeof value !== 'number' || !Number.isFinite(value)) {
          if (!watcher.lastCapturedAt || current - watcher.lastCapturedAt >= watcher.cooldownMs) {
            watcher.lastCapturedAt = current;
            this.capture('state.non_finite', `Valeur invalide : ${watcher.name}`, {
              severity: watcher.severity,
              recoveryCode: watcher.recoveryCode,
              evidence: { name: watcher.name, value: String(value) }
            });
          }
          continue;
        }
        if ((watcher.min != null && value < watcher.min) || (watcher.max != null && value > watcher.max)) {
          if (!watcher.lastCapturedAt || current - watcher.lastCapturedAt >= watcher.cooldownMs) {
            watcher.lastCapturedAt = current;
            this.capture('state.value_range', `${watcher.name} hors limites : ${value}`, {
              severity: watcher.severity,
              recoveryCode: watcher.recoveryCode,
              evidence: { name: watcher.name, value, min: watcher.min, max: watcher.max }
            });
          }
        }
        if (watcher.lastAt != null && watcher.maxDeltaPerSecond != null) {
          const elapsedSeconds = Math.max(0.001, (current - watcher.lastAt) / 1000);
          const speed = Math.abs(value - watcher.lastValue) / elapsedSeconds;
          if (speed > watcher.maxDeltaPerSecond && (!watcher.lastCapturedAt || current - watcher.lastCapturedAt >= watcher.cooldownMs)) {
            watcher.lastCapturedAt = current;
            this.capture('state.value_jump', `Variation impossible : ${watcher.name}`, {
              severity: watcher.severity,
              recoveryCode: watcher.recoveryCode,
              evidence: { name: watcher.name, previous: watcher.lastValue, current: value, deltaPerSecond: speed, limit: watcher.maxDeltaPerSecond }
            });
          }
        }
        watcher.lastValue = value;
        watcher.lastAt = current;
      }
    }

    checkInvariants() {
      if (typeof this.config.getState !== 'function') return;
      let state;
      try { state = this.config.getState(); } catch (_error) { return; }
      const current = monotonicNow();
      for (const invariant of this.invariants.values()) {
        try {
          const result = invariant.check(state);
          if (result === true || result == null) continue;
          if (invariant.lastCapturedAt && current - invariant.lastCapturedAt < invariant.cooldownMs) continue;
          invariant.lastCapturedAt = current;
          const evidence = typeof result === 'object' ? result : { result };
          const incident = this.capture('state.invariant', invariant.message, {
            severity: invariant.severity,
            recoveryCode: invariant.recoveryCode,
            evidence: { invariant: invariant.id, detail: evidence }
          });
        } catch (error) {
          if (invariant.lastCapturedAt && current - invariant.lastCapturedAt < invariant.cooldownMs) continue;
          invariant.lastCapturedAt = current;
          this.capture('state.invariant_check_failed', `Le contrôle ${invariant.id} a échoué`, {
            error,
            severity: 'medium',
            evidence: { invariant: invariant.id }
          });
        }
      }
    }

    installInputCapture() {
      if (!this.config.captureInputs || typeof window === 'undefined') return;
      const record = (event) => {
        const item = {
          t: Math.round(monotonicNow()),
          type: event.type,
          code: event.code || null,
          button: typeof event.button === 'number' ? event.button : null,
          x: typeof event.clientX === 'number' ? Math.round(event.clientX) : null,
          y: typeof event.clientY === 'number' ? Math.round(event.clientY) : null
        };
        this.inputTimeline.push(item);
        while (this.inputTimeline.length > this.config.maxInputEvents) this.inputTimeline.shift();
      };
      const types = ['keydown', 'keyup', 'pointerdown', 'pointerup', 'gamepadconnected', 'gamepaddisconnected'];
      for (const type of types) window.addEventListener(type, record, { capture: true, passive: true });
      this.cleanups.push(() => {
        for (const type of types) window.removeEventListener(type, record, true);
      });
    }

    getPrioritizedIncidents() {
      const current = Date.now();
      return this.store.items
        .map((incident) => {
          const ageHours = Math.max(0, (current - new Date(incident.lastSeenAt).getTime()) / 3600000);
          const recency = 1 / (1 + ageHours / 24);
          const severity = SEVERITY_WEIGHT[incident.severity] || 4;
          const frequency = Math.min(4, 1 + Math.log2(incident.count || 1));
          const score = Math.round(severity * frequency * recency * 10) / 10;
          return Object.assign({}, incident, { priorityScore: score });
        })
        .sort((a, b) => b.priorityScore - a.priorityScore);
    }

    getLearnedGuidance(incidentOrId) {
      const incident = typeof incidentOrId === 'string'
        ? this.store.items.find((item) => item.id === incidentOrId)
        : incidentOrId;
      if (!incident) return { available: false, reason: 'Incident introuvable', recommendations: [] };
      const recovery = this.getRecoveryFor(incident);
      if (!recovery) return { available: false, reason: 'Aucune récupération associée', recommendations: [] };
      const learned = this.knowledgeStore.get(incident, recovery.code);
      const recommendations = [];
      if (!learned.available) recommendations.push('Collecter plusieurs résultats vérifiés avant d’adapter la politique automatique.');
      else {
        if (learned.samples < this.config.minimumLearningSamples) {
          recommendations.push(`Accumuler encore ${this.config.minimumLearningSamples - learned.samples} observation(s) avant de faire confiance à l’historique.`);
        }
        if (learned.regressions) recommendations.push('Allonger la fenêtre de stabilité ou renforcer le vérificateur de cette correction.');
        if (learned.rollbacks) recommendations.push('Auditer la mutation et le snapshot utilisés par cette récupération.');
        if (learned.samples >= this.config.minimumLearningSamples
          && learned.confidence < this.config.minimumLearnedRecoveryRate) {
          recommendations.unshift('Désactiver la correction automatique jusqu’à obtention de nouvelles preuves positives.');
        }
      }
      return {
        available: learned.available,
        recoveryCode: recovery.code,
        policyBlocked: learned.available
          && learned.samples >= this.config.minimumLearningSamples
          && learned.confidence < this.config.minimumLearnedRecoveryRate,
        minimumSamples: this.config.minimumLearningSamples,
        minimumConfidence: this.config.minimumLearnedRecoveryRate,
        learned,
        recommendations
      };
    }

    recordResolutionFeedback(incidentId, feedback) {
      if (!feedback || typeof feedback !== 'object' || typeof feedback.worked !== 'boolean') {
        throw new TypeError('Le feedback attend au minimum { worked: boolean }');
      }
      const incident = this.store.items.find((item) => item.id === incidentId);
      if (!incident) throw new Error('Incident introuvable');
      const normalized = {
        worked: feedback.worked,
        recoveryCode: feedback.recoveryCode ? truncate(feedback.recoveryCode, 200) : null,
        rootCause: feedback.rootCause ? redactString(truncate(feedback.rootCause, 500)) : null,
        notes: feedback.notes ? redactString(truncate(feedback.notes, 1000)) : null,
        tags: Array.isArray(feedback.tags) ? feedback.tags.slice(0, 12).map((tag) => truncate(tag, 80)) : [],
        recordedAt: nowIso()
      };
      incident.feedback = normalized;
      const learned = this.knowledgeStore.recordFeedback(incident, normalized);
      this.store.save();
      return { feedback: safeClone(normalized), learned, guidance: this.getLearnedGuidance(incident) };
    }

    recordSyntheticTrainingBatch(batch, options = {}) {
      if (!this.config.allowSyntheticTraining) {
        throw new Error('Entraînement synthétique désactivé : activer allowSyntheticTraining dans un environnement de test isolé');
      }
      if (this.started) {
        throw new Error('L’entraînement synthétique est interdit pendant la surveillance active du jeu');
      }
      if (!batch || typeof batch !== 'object' || Array.isArray(batch)) {
        throw new TypeError('Lot d’entraînement synthétique invalide');
      }
      const diagnosisCode = typeof batch.diagnosisCode === 'string' ? truncate(batch.diagnosisCode, 200) : '';
      const category = typeof batch.category === 'string' ? truncate(batch.category, 200) : '';
      const recoveryCode = typeof batch.recoveryCode === 'string' ? truncate(batch.recoveryCode, 200) : '';
      if (!diagnosisCode || !category || !recoveryCode) {
        throw new TypeError('Le lot doit préciser diagnosisCode, category et recoveryCode');
      }
      const recovery = this.recoveries.get(recoveryCode);
      if (!recovery) throw new Error(`Aucun correcteur enregistré pour ${recoveryCode}`);
      if (typeof recovery.verify !== 'function') {
        throw new Error(`Le correcteur ${recoveryCode} ne possède pas de vérification finale`);
      }
      if (batch.provenance !== 'controlled-simulation' || batch.verified !== true) {
        throw new Error('Le lot doit provenir d’une simulation contrôlée et avoir été vérifié');
      }
      const readCount = (name) => {
        const value = batch[name] == null ? 0 : batch[name];
        if (!Number.isSafeInteger(value) || value < 0) throw new TypeError(`${name} doit être un entier positif sûr`);
        return value;
      };
      const attempts = readCount('attempts');
      const successes = readCount('successes');
      const failures = readCount('failures');
      const regressions = readCount('regressions');
      const rollbacks = readCount('rollbacks');
      if (!attempts || successes + failures !== attempts) {
        throw new Error('Le lot doit contenir au moins un essai et successes + failures doit égaler attempts');
      }
      if (regressions > failures || rollbacks > failures) {
        throw new Error('Les régressions et rollbacks ne peuvent pas dépasser les échecs');
      }
      if (successes && options.trustPositiveEvidence !== true) {
        throw new Error('Les succès synthétiques exigent trustPositiveEvidence: true');
      }
      if (this.syntheticTraining.episodes + attempts > this.config.maxSyntheticTrainingEpisodes) {
        throw new RangeError(`Le budget de ${this.config.maxSyntheticTrainingEpisodes} épisodes synthétiques est dépassé`);
      }
      const totalDurationMs = typeof batch.totalDurationMs === 'number' && Number.isFinite(batch.totalDurationMs)
        ? Math.max(0, batch.totalDurationMs)
        : 0;
      const effectiveAttempts = Math.min(attempts, this.config.maxSyntheticEvidencePerBatch);
      const effectiveFailures = Math.min(failures, effectiveAttempts);
      const effectiveSuccesses = Math.min(successes, effectiveAttempts - effectiveFailures);
      const effectiveRegressions = Math.min(regressions, effectiveFailures);
      const effectiveRollbacks = Math.min(rollbacks, effectiveFailures);
      const effectiveDurationMs = attempts ? totalDurationMs * (effectiveAttempts / attempts) : 0;
      const incident = {
        category,
        recoveryCode,
        diagnosis: { code: diagnosisCode }
      };
      const learned = this.knowledgeStore.recordBatch(incident, recoveryCode, {
        attempts: effectiveAttempts,
        successes: effectiveSuccesses,
        failures: effectiveFailures,
        regressions: effectiveRegressions,
        rollbacks: effectiveRollbacks,
        totalDurationMs: effectiveDurationMs
      });
      this.syntheticTraining.episodes += attempts;
      this.syntheticTraining.batches += 1;
      this.syntheticTraining.effectiveSamples += effectiveAttempts;
      this.syntheticTraining.successes += successes;
      this.syntheticTraining.failures += failures;
      this.syntheticTraining.regressions += regressions;
      this.syntheticTraining.rollbacks += rollbacks;
      return {
        accepted: true,
        rawEpisodes: attempts,
        effectiveSamples: effectiveAttempts,
        evidenceCapped: effectiveAttempts < attempts,
        recoveryCode,
        learned,
        training: this.getSyntheticTrainingSummary()
      };
    }

    getSyntheticTrainingSummary() {
      return safeClone(Object.assign({}, this.syntheticTraining, {
        enabled: this.config.allowSyntheticTraining,
        episodeBudget: this.config.maxSyntheticTrainingEpisodes,
        evidenceCapPerBatch: this.config.maxSyntheticEvidencePerBatch
      }));
    }

    exportLearningProfile(metadata = {}) {
      if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata)) metadata = {};
      const profileMetadata = Object.assign({}, metadata);
      if (this.syntheticTraining.episodes) {
        profileMetadata.syntheticTraining = this.getSyntheticTrainingSummary();
      }
      const profile = {
        schema: 'charlie-game-doctor-learning-profile/v4.1',
        profileVersion: 1,
        generatedAt: nowIso(),
        doctorVersion: VERSION,
        game: {
          name: this.config.gameName,
          build: this.config.build
        },
        policy: {
          minimumLearningSamples: this.config.minimumLearningSamples,
          minimumLearnedRecoveryRate: this.config.minimumLearnedRecoveryRate,
          positiveEvidenceRequiresExplicitTrust: true
        },
        metadata: safeClone(profileMetadata, { maxDepth: 5, maxKeys: 40, redactSensitive: true }),
        entries: this.knowledgeStore.exportEntries()
      };
      profile.integrity = {
        algorithm: 'fnv1a32-integrity-only',
        checksum: learningProfileChecksum(profile),
        securityBoundary: false
      };
      return profile;
    }

    importLearningProfile(profile, options = {}) {
      if (!profile || typeof profile !== 'object' || Array.isArray(profile)) {
        throw new TypeError('Profil d’apprentissage invalide');
      }
      if (profile.schema !== 'charlie-game-doctor-learning-profile/v4.1' || profile.profileVersion !== 1) {
        throw new Error('Format de profil d’apprentissage incompatible');
      }
      if (!Array.isArray(profile.entries) || profile.entries.length > this.config.maxKnowledgeEntries) {
        throw new Error('Nombre d’entrées du profil invalide');
      }
      if (!profile.integrity || profile.integrity.algorithm !== 'fnv1a32-integrity-only'
        || profile.integrity.checksum !== learningProfileChecksum(profile)) {
        throw new Error('Intégrité du profil d’apprentissage invalide');
      }
      const profileGame = profile.game && profile.game.name;
      if (options.allowGameMismatch !== true && profileGame && profileGame !== this.config.gameName) {
        throw new Error(`Profil prévu pour « ${truncate(profileGame, 160)} », jeu courant « ${this.config.gameName} »`);
      }
      const result = this.knowledgeStore.importEntries(profile.entries, options);
      this.breadcrumb('learning.profile-imported', {
        checksum: profile.integrity.checksum,
        accepted: result.accepted,
        rejected: result.rejected,
        trustPositiveEvidence: result.trustPositiveEvidence
      });
      return Object.assign(result, {
        checksum: profile.integrity.checksum,
        profileDoctorVersion: profile.doctorVersion || null,
        profileGame: profileGame || null
      });
    }

    downloadLearningProfile(filename = 'charlie-game-doctor-learning-profile-v4.2.json', metadata = {}) {
      return this.downloadArtifact(filename, this.exportLearningProfile(metadata), 'application/json');
    }

    clearKnowledge() {
      this.knowledgeStore.clear();
      return true;
    }

    getServiceLevelSummary(options = {}) {
      if (!options || typeof options !== 'object') options = {};
      const targetMs = boundedNumber(options.targetAutoRecoveryMs, this.config.sloAutoRecoveryTargetMs, 1, 600000, true);
      const minimumAutoRecoveryRate = boundedNumber(options.minimumAutoRecoveryRate, 0, 0, 100);
      const routed = this.store.items.filter((incident) => incident.routable !== false && !String(incident.category).startsWith('doctor.'));
      const automaticallyResolved = routed.filter((incident) => incident.status === 'resolved'
        && incident.resolution && incident.resolution.mode === 'automatic');
      const durations = automaticallyResolved
        .map((incident) => incident.resolution && incident.resolution.timeToResolutionMs)
        .filter((duration) => typeof duration === 'number' && Number.isFinite(duration));
      const averageMs = durations.length
        ? Math.round(durations.reduce((sum, duration) => sum + duration, 0) / durations.length * 1000) / 1000
        : null;
      const p95Ms = percentile(durations, 0.95);
      const withinTarget = durations.filter((duration) => duration <= targetMs).length;
      const autoRecoveryRate = routed.length ? Math.round(automaticallyResolved.length / routed.length * 1000) / 10 : null;
      const blockers = [];
      if (p95Ms != null && p95Ms > targetMs) blockers.push(`P95 de récupération ${p95Ms} ms supérieur à la cible ${targetMs} ms`);
      if (autoRecoveryRate != null && autoRecoveryRate < minimumAutoRecoveryRate) {
        blockers.push(`Taux d’auto-récupération ${autoRecoveryRate} % inférieur au minimum ${minimumAutoRecoveryRate} %`);
      }
      return {
        status: routed.length ? (blockers.length ? 'missed' : 'met') : 'no-data',
        passed: blockers.length === 0,
        targetAutoRecoveryMs: targetMs,
        minimumAutoRecoveryRate,
        routedIncidents: routed.length,
        automaticallyResolved: automaticallyResolved.length,
        unresolved: routed.filter((incident) => incident.status === 'unresolved').length,
        autoRecoveryRate,
        averageAutoRecoveryMs: averageMs,
        medianAutoRecoveryMs: percentile(durations, 0.5),
        p95AutoRecoveryMs: p95Ms,
        withinTarget,
        withinTargetRate: durations.length ? Math.round(withinTarget / durations.length * 1000) / 10 : null,
        blockers
      };
    }

    getReliabilitySummary() {
      const unresolved = this.store.items.filter((incident) => incident.status === 'unresolved');
      const openCircuits = this.getRecoveryHealth().filter((recovery) => recovery.circuitOpen);
      const recoveryResults = this.metrics.recoveries.filter((record) => !record.skipped);
      const failedRecoveries = recoveryResults.filter((record) => !record.success).length;
      const knowledge = this.knowledgeStore.summary();
      let penalty = 0;
      const recommendations = [];
      const penaltyBySeverity = { critical: 28, high: 14, medium: 6, low: 2, info: 0 };
      for (const incident of unresolved) {
        const frequencyMultiplier = Math.min(1.8, 1 + Math.log2(Math.max(1, incident.count || 1)) * 0.15);
        penalty += (penaltyBySeverity[incident.severity] || 6) * frequencyMultiplier;
      }
      if (this.safeMode.active) {
        penalty += 20;
        recommendations.push('Traiter la boucle de crashs avant de quitter le mode sans échec.');
      }
      if (openCircuits.length) {
        penalty += Math.min(16, openCircuits.length * 6);
        recommendations.push('Examiner les récupérations dont le circuit breaker est ouvert.');
      }
      if (this.metrics.regressions) {
        penalty += Math.min(15, this.metrics.regressions * 4);
        recommendations.push('Bloquer la publication jusqu’à résolution des régressions observées.');
      }
      if (recoveryResults.length && failedRecoveries) {
        penalty += Math.min(10, failedRecoveries / recoveryResults.length * 10);
      }
      if (this.metrics.memoryRatio != null && this.metrics.memoryRatio >= this.config.memoryPressureRatio) {
        penalty += 8;
        recommendations.push('Réduire la pression mémoire ou libérer les ressources inutilisées.');
      }
      if (this.metrics.monitoring.overBudget > 0) {
        penalty += Math.min(6, this.metrics.monitoring.overBudget);
        recommendations.push('Réduire la profondeur des états ou espacer les contrôles coûteux.');
      }
      if (this.store.storageDisabled) {
        penalty += 5;
        recommendations.push('Rétablir le stockage local des diagnostics.');
      }
      if (knowledge.unstableEntries) {
        penalty += Math.min(10, knowledge.unstableEntries * 4);
        recommendations.push('Désactiver ou renforcer les récupérations historiquement instables.');
      }
      if (this.metrics.recoveryQueue.rateLimited) {
        penalty += Math.min(10, this.metrics.recoveryQueue.rateLimited * 2);
        recommendations.push('Traiter la tempête de corrections ayant dépassé le budget global.');
      }
      const score = Math.max(0, Math.min(100, Math.round((100 - penalty) * 10) / 10));
      if (unresolved.some((incident) => ['critical', 'high'].includes(incident.severity))) {
        recommendations.unshift('Corriger en priorité les incidents critiques et élevés encore ouverts.');
      }
      return {
        score,
        status: score >= 90 ? 'healthy' : (score >= 70 ? 'degraded' : 'critical'),
        unresolved: unresolved.length,
        openCircuits: openCircuits.length,
        regressions: this.metrics.regressions,
        recoverySuccessRate: recoveryResults.length
          ? Math.round((recoveryResults.length - failedRecoveries) / recoveryResults.length * 1000) / 10
          : null,
        monitoringOverhead: safeClone(this.metrics.monitoring),
        serviceLevels: this.getServiceLevelSummary(),
        knowledge: safeClone(knowledge),
        recoveryQueue: safeClone(this.metrics.recoveryQueue),
        persistence: {
          enabled: this.config.persist,
          disabledAfterError: this.store.storageDisabled,
          writes: this.store.writeCount,
          pending: this.store.pendingSave
        },
        recommendations: Array.from(new Set(recommendations)).slice(0, 8)
      };
    }

    evaluateReleaseGate(options = {}) {
      if (!options || typeof options !== 'object') options = {};
      const minimumScore = boundedNumber(options.minimumScore, this.config.minimumReleaseScore, 0, 100);
      const maxCritical = boundedNumber(options.maxCritical, 0, 0, 100000, true);
      const maxHigh = boundedNumber(options.maxHigh, 0, 0, 100000, true);
      const maxRegressions = boundedNumber(options.maxRegressions, 0, 0, 100000, true);
      const maxUnstableRecoveries = boundedNumber(options.maxUnstableRecoveries, 0, 0, 100000, true);
      const reliability = this.getReliabilitySummary();
      const serviceLevels = this.getServiceLevelSummary({
        targetAutoRecoveryMs: options.targetAutoRecoveryMs,
        minimumAutoRecoveryRate: options.minimumAutoRecoveryRate
      });
      const knowledge = this.knowledgeStore.summary();
      const unresolved = this.store.items.filter((incident) => incident.status === 'unresolved');
      const critical = unresolved.filter((incident) => incident.severity === 'critical').length;
      const high = unresolved.filter((incident) => incident.severity === 'high').length;
      const pending = this.store.items.filter((incident) => incident.status === 'auto_fixing').length;
      const blockers = [];
      if (reliability.score < minimumScore) blockers.push(`Score de fiabilité ${reliability.score} inférieur au minimum ${minimumScore}`);
      if (critical > maxCritical) blockers.push(`${critical} incident(s) critique(s) non résolu(s)`);
      if (high > maxHigh) blockers.push(`${high} incident(s) élevé(s) non résolu(s)`);
      if (this.metrics.regressions > maxRegressions) blockers.push(`${this.metrics.regressions} régression(s) détectée(s)`);
      if (knowledge.unstableEntries > maxUnstableRecoveries) blockers.push(`${knowledge.unstableEntries} récupération(s) historiquement instable(s)`);
      blockers.push(...serviceLevels.blockers);
      if (this.safeMode.active) blockers.push('Mode sans échec encore actif');
      if (pending) blockers.push(`${pending} correction(s) encore en cours`);
      if (this.getRecoveryHealth().some((recovery) => recovery.circuitOpen)) blockers.push('Au moins un circuit breaker est ouvert');
      return {
        passed: blockers.length === 0,
        evaluatedAt: nowIso(),
        minimumScore,
        reliabilityScore: reliability.score,
        unresolvedCritical: critical,
        unresolvedHigh: high,
        regressions: this.metrics.regressions,
        unstableRecoveries: knowledge.unstableEntries,
        serviceLevels,
        blockers
      };
    }

    compareWithReport(previousReport) {
      return compareReports(previousReport, this.exportReport());
    }

    async runChaosCampaign(scenarios, options = {}) {
      if (!Array.isArray(scenarios) || !scenarios.length) throw new TypeError('Une campagne de chaos attend une liste de scénarios');
      if (scenarios.length > this.config.maxChaosScenarios) {
        throw new Error(`Campagne limitée à ${this.config.maxChaosScenarios} scénario(s)`);
      }
      if (!this.config.allowChaosTesting && options.confirm !== 'ALLOW_CHAOS_TESTING') {
        throw new Error('Chaos testing désactivé : utiliser allowChaosTesting dans un build de test ou confirmer explicitement');
      }
      const seed = options.seed == null ? `${this.config.build}:chaos` : options.seed;
      const random = createSeededRandom(seed);
      const campaignStarted = monotonicNow();
      const results = [];
      for (let index = 0; index < scenarios.length; index += 1) {
        const scenario = scenarios[index] || {};
        const id = scenario && scenario.id ? truncate(scenario.id, 160) : `chaos-${index + 1}`;
        const startedAt = monotonicNow();
        let incident = null;
        let injectedResult = null;
        let error = null;
        let verification = null;
        try {
          if (!scenario || typeof scenario.inject !== 'function') throw new TypeError(`Scénario ${id} sans fonction inject`);
          injectedResult = await withTimeout(
            scenario.inject({ doctor: this, random, seed, index }),
            boundedNumber(scenario.timeoutMs, 5000, 1, 600000, true),
            `Chaos ${id}`
          );
          const candidate = injectedResult && injectedResult.incident ? injectedResult.incident : injectedResult;
          const candidateId = typeof candidate === 'string' ? candidate : candidate && candidate.id;
          incident = candidateId ? this.store.items.find((item) => item.id === candidateId) || null : null;
          if (incident) await this.waitForIncident(incident);
          if (typeof scenario.verify === 'function') {
            verification = await withTimeout(
              scenario.verify({ doctor: this, incident, result: injectedResult, random, seed, index }),
              boundedNumber(scenario.timeoutMs, 5000, 1, 600000, true),
              `Vérification chaos ${id}`
            );
          }
        } catch (caught) {
          error = normalizeError(caught).message;
        } finally {
          if (scenario && typeof scenario.cleanup === 'function') {
            try { await scenario.cleanup({ doctor: this, incident, result: injectedResult, seed, index }); }
            catch (cleanupError) { error = error || `Nettoyage : ${normalizeError(cleanupError).message}`; }
          }
        }
        const statusMatches = !scenario.expectedStatus || Boolean(incident && incident.status === scenario.expectedStatus);
        const diagnosisMatches = !scenario.expectedDiagnosis
          || Boolean(incident && incident.diagnosis && incident.diagnosis.code === scenario.expectedDiagnosis);
        const verificationPassedResult = typeof scenario.verify !== 'function' || verificationPassed(verification);
        const passed = !error && statusMatches && diagnosisMatches && verificationPassedResult;
        results.push({
          id,
          passed,
          durationMs: Math.round((monotonicNow() - startedAt) * 1000) / 1000,
          incidentId: incident && incident.id || null,
          status: incident && incident.status || null,
          diagnosis: incident && incident.diagnosis && incident.diagnosis.code || null,
          expectedStatus: scenario.expectedStatus || null,
          expectedDiagnosis: scenario.expectedDiagnosis || null,
          verification: verification && typeof verification === 'object' ? safeClone(verification) : verification,
          error: error || (!statusMatches ? 'Statut inattendu' : (!diagnosisMatches ? 'Diagnostic inattendu' : (!verificationPassedResult ? 'Vérification refusée' : null)))
        });
        if (!passed && options.stopOnFailure === true) break;
      }
      const report = {
        schema: 'charlie-game-doctor-chaos/v4',
        generatedAt: nowIso(),
        seed: String(seed),
        game: { name: this.config.gameName, build: this.config.build },
        summary: {
          total: results.length,
          passed: results.filter((result) => result.passed).length,
          failed: results.filter((result) => !result.passed).length,
          durationMs: Math.round((monotonicNow() - campaignStarted) * 1000) / 1000
        },
        results
      };
      this.lastChaosCampaign = safeClone(report, { maxDepth: 10, maxKeys: 250 });
      return report;
    }

    buildTriage() {
      const prioritized = this.getPrioritizedIncidents();
      const byCategory = {};
      for (const incident of this.store.items) {
        byCategory[incident.category] = (byCategory[incident.category] || 0) + (incident.count || 1);
      }
      return {
        totalUnique: this.store.items.length,
        totalOccurrences: this.store.items.reduce((sum, item) => sum + (item.count || 1), 0),
        critical: this.store.items.filter((item) => item.severity === 'critical').length,
        high: this.store.items.filter((item) => item.severity === 'high').length,
        unresolved: this.store.items.filter((item) => item.status === 'unresolved').length,
        resolved: this.store.items.filter((item) => item.status === 'resolved').length,
        autoFixing: this.store.items.filter((item) => item.status === 'auto_fixing').length,
        categories: byCategory,
        priorities: prioritized.slice(0, 10).map((item) => ({
          id: item.id,
          score: item.priorityScore,
          severity: item.severity,
          category: item.category,
          message: item.message,
          diagnosis: item.diagnosis.title,
          status: item.status,
          count: item.count
        }))
      };
    }

    getUnresolvedIssues() {
      return this.getPrioritizedIncidents()
        .filter((incident) => incident.status === 'unresolved' && incident.issue)
        .map((incident) => safeClone(incident.issue, { maxDepth: 10, maxKeys: 250 }));
    }

    getResolvedIncidents() {
      return this.getPrioritizedIncidents().filter((incident) => incident.status === 'resolved');
    }

    buildUnresolvedReport() {
      const issues = this.getUnresolvedIssues();
      return {
        schema: 'charlie-game-doctor-unresolved-inbox/v4',
        generatedAt: nowIso(),
        game: { name: this.config.gameName, build: this.config.build },
        summary: {
          issuesToFix: issues.length,
          totalOccurrences: issues.reduce((sum, issue) => sum + (issue.occurrences || 1), 0)
        },
        issues
      };
    }

    buildRuntimeSarif(options = {}) {
      const includeResolved = options && options.includeResolved === true;
      const incidents = this.getPrioritizedIncidents().filter((incident) => incident.routable
        && (includeResolved || incident.status === 'unresolved'));
      const levelBySeverity = { critical: 'error', high: 'error', medium: 'warning', low: 'note', info: 'note' };
      const ruleIds = Array.from(new Set(incidents.map((incident) => incident.diagnosis && incident.diagnosis.code || 'unknown'))).sort();
      const ruleIndex = new Map(ruleIds.map((id, index) => [id, index]));
      return {
        version: '2.1.0',
        $schema: 'https://json.schemastore.org/sarif-2.1.0.json',
        runs: [{
          tool: {
            driver: {
              name: 'Charlie Game Doctor Runtime',
              version: VERSION,
              rules: ruleIds.map((id) => {
                const incident = incidents.find((item) => (item.diagnosis && item.diagnosis.code || 'unknown') === id);
                return {
                  id,
                  shortDescription: { text: incident && incident.diagnosis && incident.diagnosis.title || id },
                  help: { text: (incident && incident.diagnosis && incident.diagnosis.recommendedFixes || []).join(' ') }
                };
              })
            }
          },
          results: incidents.map((incident) => {
            const ruleId = incident.diagnosis && incident.diagnosis.code || 'unknown';
            const physicalLocation = incident.source ? {
              artifactLocation: { uri: incident.source }
            } : null;
            return {
              ruleId,
              ruleIndex: ruleIndex.get(ruleId),
              level: levelBySeverity[incident.severity] || 'warning',
              message: { text: `${incident.diagnosis && incident.diagnosis.title || 'Incident'} — ${incident.message}` },
              partialFingerprints: { primaryLocationLineHash: incident.fingerprint },
              baselineState: incident.regressionCount > 0 ? 'updated' : 'new',
              locations: physicalLocation ? [{ physicalLocation }] : [],
              properties: {
                incidentId: incident.id,
                issueId: incident.issue && incident.issue.issueId || null,
                status: incident.status,
                severity: incident.severity,
                occurrences: incident.count || 1,
                regressions: incident.regressionCount || 0,
                recoveryCode: incident.recovery && incident.recovery.code || null
              }
            };
          })
        }]
      };
    }

    buildJUnitReport() {
      const incidents = this.getPrioritizedIncidents().filter((incident) => incident.routable);
      const failures = incidents.filter((incident) => incident.status === 'unresolved').length;
      const skipped = incidents.filter((incident) => incident.status === 'observed' || incident.status === 'detected').length;
      const durationMs = incidents.reduce((sum, incident) => sum
        + (incident.resolution && incident.resolution.timeToResolutionMs || incident.recovery && incident.recovery.durationMs || 0), 0);
      const cases = incidents.map((incident) => {
        const duration = (incident.resolution && incident.resolution.timeToResolutionMs
          || incident.recovery && incident.recovery.durationMs || 0) / 1000;
        const name = escapeXml(`${incident.diagnosis && incident.diagnosis.title || incident.category}: ${incident.message}`);
        const className = escapeXml(incident.category);
        if (incident.status === 'unresolved') {
          const detail = escapeXml((incident.issue && incident.issue.howToFix || []).join(' | '));
          return `    <testcase classname="${className}" name="${name}" time="${duration.toFixed(6)}"><failure message="${escapeXml(incident.message)}" type="${escapeXml(incident.diagnosis && incident.diagnosis.code || 'unknown')}">${detail}</failure></testcase>`;
        }
        if (incident.status === 'observed' || incident.status === 'detected') {
          return `    <testcase classname="${className}" name="${name}" time="${duration.toFixed(6)}"><skipped message="Incident non routé"/></testcase>`;
        }
        return `    <testcase classname="${className}" name="${name}" time="${duration.toFixed(6)}"/>`;
      });
      return [
        '<?xml version="1.0" encoding="UTF-8"?>',
        `<testsuites tests="${incidents.length}" failures="${failures}" skipped="${skipped}" time="${(durationMs / 1000).toFixed(6)}">`,
        `  <testsuite name="Charlie Game Doctor ${escapeXml(this.config.build)}" tests="${incidents.length}" failures="${failures}" skipped="${skipped}" time="${(durationMs / 1000).toFixed(6)}">`,
        ...cases,
        '  </testsuite>',
        '</testsuites>',
        ''
      ].join('\n');
    }

    buildIncidentNDJSON() {
      return this.getPrioritizedIncidents().map((incident) => JSON.stringify(safeClone({
        schema: 'charlie-game-doctor-event/v4',
        exportedAt: nowIso(),
        game: { name: this.config.gameName, build: this.config.build },
        incident
      }, { maxDepth: 10, maxKeys: 250 }))).join('\n');
    }

    buildReproductionBundle(incidentId) {
      const incident = this.store.items.find((item) => item.id === incidentId);
      if (!incident) throw new Error('Incident introuvable pour le paquet de reproduction');
      const incidentTime = new Date(incident.lastSeenAt || incident.occurredAt).getTime();
      const snapshots = this.stateSnapshots
        .filter((snapshot) => new Date(snapshot.at).getTime() <= incidentTime + 1000)
        .slice(-6);
      const breadcrumbs = this.breadcrumbs.filter((crumb) => {
        const delta = Math.abs(new Date(crumb.at).getTime() - incidentTime);
        return delta <= 30000;
      });
      const rootIncident = incident.correlation
        ? this.store.items.find((item) => item.id === incident.correlation.rootCauseIncidentId)
        : incident;
      const bundle = {
        schema: 'charlie-game-doctor-reproduction/v4',
        generatedAt: nowIso(),
        game: { name: this.config.gameName, build: this.config.build },
        environment: detectEnvironment(),
        seed: typeof this.config.getSeed === 'function' ? safeClone(this.config.getSeed()) : null,
        incident: safeClone(incident, { maxDepth: 12, maxKeys: 300 }),
        rootCauseCandidate: safeClone(rootIncident, { maxDepth: 8, maxKeys: 180 }),
        snapshots: safeClone(snapshots, { maxDepth: 10, maxKeys: 250 }),
        checkpoint: safeClone(this.lastCheckpoint, { maxDepth: 10, maxKeys: 250 }),
        breadcrumbs: safeClone(breadcrumbs, { maxDepth: 8, maxKeys: 150 }),
        inputs: safeClone(this.inputTimeline.slice(-this.config.maxInputEvents)),
        activeLoads: safeClone(Array.from(this.activeLoads.values()).map((load) => ({
          name: load.name,
          timeoutMs: load.timeoutMs,
          details: load.details
        }))),
        instructions: [
          `Lancer exactement la version ${this.config.build}`,
          'Restaurer le dernier snapshot ou checkpoint disponible',
          'Réutiliser la graine aléatoire lorsqu’elle est fournie',
          'Rejouer les entrées dans l’ordre temporel indiqué',
          `Vérifier la réapparition de l’empreinte ${incident.fingerprint}`
        ]
      };
      bundle.integrity = { algorithm: 'fnv1a-32', digest: hash(safeStringify(bundle)) };
      return bundle;
    }

    verifyReproductionBundle(bundle) {
      if (!bundle || typeof bundle !== 'object' || !bundle.integrity) {
        return { valid: false, expected: null, actual: null, reason: 'Intégrité absente' };
      }
      const payload = Object.assign({}, bundle);
      delete payload.integrity;
      const actual = hash(safeStringify(payload));
      const expected = bundle.integrity.digest;
      return {
        valid: bundle.integrity.algorithm === 'fnv1a-32' && actual === expected,
        algorithm: bundle.integrity.algorithm,
        expected,
        actual
      };
    }

    exportReport() {
      return {
        schema: 'charlie-game-doctor-report/v4',
        generatedAt: nowIso(),
        doctorVersion: VERSION,
        session: {
          id: this.sessionId,
          startedAt: this.startedAt,
          gameName: this.config.gameName,
          build: this.config.build
        },
        environment: detectEnvironment(),
        metadata: safeClone(this.config.metadata),
        safeMode: safeClone(this.safeMode),
        metrics: safeClone(this.metrics, { maxDepth: 8, maxKeys: 200 }),
        recoveryHealth: safeClone(this.getRecoveryHealth()),
        recoveryKnowledge: safeClone(this.knowledgeStore.summary()),
        serviceLevels: safeClone(this.getServiceLevelSummary()),
        reliability: safeClone(this.getReliabilitySummary()),
        releaseGate: safeClone(this.evaluateReleaseGate()),
        lastChaosCampaign: safeClone(this.lastChaosCampaign),
        rootCauseCandidates: safeClone(this.getRootCauseCandidates()),
        triage: this.buildTriage(),
        incidents: safeClone(this.getPrioritizedIncidents(), { maxDepth: 10, maxKeys: 250 }),
        recentBreadcrumbs: safeClone(this.breadcrumbs.slice(-100)),
        snapshotSummary: this.stateSnapshots.map((snapshot) => ({ id: snapshot.id, label: snapshot.label, at: snapshot.at })),
        recentInputs: this.inputTimeline.slice()
      };
    }

    downloadReport(filename) {
      const report = this.exportReport();
      const finalName = filename || `game-doctor-${this.config.build}-${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
      if (typeof window !== 'undefined' && window.gameDoctorBridge && typeof window.gameDoctorBridge.saveReport === 'function') {
        return window.gameDoctorBridge.saveReport(finalName, report);
      }
      if (typeof document === 'undefined' || typeof Blob === 'undefined') return report;
      const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = finalName;
      anchor.click();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      return finalName;
    }

    downloadUnresolvedReport(filename) {
      const report = this.buildUnresolvedReport();
      const finalName = filename || `bugs-a-corriger-${this.config.build}-${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
      if (typeof window !== 'undefined' && window.gameDoctorBridge && typeof window.gameDoctorBridge.saveReport === 'function') {
        return window.gameDoctorBridge.saveReport(finalName, report);
      }
      if (typeof document === 'undefined' || typeof Blob === 'undefined') return report;
      const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = finalName;
      anchor.click();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      return finalName;
    }

    downloadReproductionBundle(incidentId, filename) {
      const bundle = this.buildReproductionBundle(incidentId);
      const finalName = filename || `reproduction-${bundle.incident.fingerprint}-${this.config.build}.json`;
      if (typeof window !== 'undefined' && window.gameDoctorBridge && typeof window.gameDoctorBridge.saveReport === 'function') {
        return window.gameDoctorBridge.saveReport(finalName, bundle);
      }
      if (typeof document === 'undefined' || typeof Blob === 'undefined') return bundle;
      const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = finalName;
      anchor.click();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      return finalName;
    }

    downloadArtifact(filename, payload, mimeType = 'application/octet-stream') {
      const content = typeof payload === 'string' ? payload : JSON.stringify(payload, null, 2);
      if (typeof window !== 'undefined' && window.gameDoctorBridge) {
        if (typeof window.gameDoctorBridge.saveArtifact === 'function') {
          return window.gameDoctorBridge.saveArtifact(filename, content, mimeType);
        }
        if (typeof payload !== 'string' && typeof window.gameDoctorBridge.saveReport === 'function') {
          return window.gameDoctorBridge.saveReport(filename, payload);
        }
      }
      if (typeof document === 'undefined' || typeof Blob === 'undefined') return payload;
      const blob = new Blob([content], { type: mimeType });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = filename;
      anchor.click();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      return filename;
    }

    downloadRuntimeSarif(filename) {
      return this.downloadArtifact(
        filename || `game-doctor-runtime-${this.config.build}.sarif`,
        this.buildRuntimeSarif(),
        'application/sarif+json'
      );
    }

    downloadJUnitReport(filename) {
      return this.downloadArtifact(
        filename || `game-doctor-runtime-${this.config.build}.xml`,
        this.buildJUnitReport(),
        'application/xml'
      );
    }

    downloadIncidentNDJSON(filename) {
      return this.downloadArtifact(
        filename || `game-doctor-incidents-${this.config.build}.ndjson`,
        this.buildIncidentNDJSON(),
        'application/x-ndjson'
      );
    }

    async askAdvisor(incidentId) {
      if (typeof this.config.advisor !== 'function') throw new Error('Aucun conseiller IA externe configuré');
      const incident = this.store.items.find((item) => item.id === incidentId);
      if (!incident) throw new Error('Incident introuvable');
      return this.config.advisor({ incident: safeClone(incident), report: this.exportReport() });
    }

    clear() {
      this.store.clear();
      this.handlingPromises.clear();
      this.renderOverlay();
    }

    toggleOverlay(force) {
      this.overlayVisible = typeof force === 'boolean' ? force : !this.overlayVisible;
      if (this.overlayHost) this.overlayHost.dataset.open = this.overlayVisible ? 'true' : 'false';
      this.renderOverlay();
    }

    mountOverlay() {
      if (typeof document === 'undefined' || this.overlayHost) return;
      const host = document.createElement('div');
      host.id = 'charlie-game-doctor-root';
      host.dataset.open = 'false';
      const shadow = host.attachShadow ? host.attachShadow({ mode: 'open' }) : host;
      shadow.innerHTML = `
        <style>
          :host{all:initial}*{box-sizing:border-box}.cgd-button{position:fixed;right:16px;bottom:16px;z-index:2147483646;width:48px;height:48px;border:1px solid #3b82f6;border-radius:50%;background:#07101f;color:#dbeafe;font:700 12px/1 system-ui;box-shadow:0 10px 32px #0009;cursor:pointer}.cgd-count{position:absolute;right:-4px;top:-5px;min-width:20px;height:20px;padding:0 5px;border-radius:10px;background:#ef4444;color:white;display:grid;place-items:center;font:700 11px system-ui}.cgd-panel{display:none;position:fixed;right:16px;bottom:76px;z-index:2147483647;width:min(700px,calc(100vw - 24px));max-height:min(800px,calc(100vh - 100px));overflow:auto;border:1px solid #24344f;border-radius:16px;background:#07101ff7;color:#dce7f7;box-shadow:0 20px 70px #000c;font:13px/1.4 system-ui}.open .cgd-panel{display:block}.cgd-head{position:sticky;top:0;padding:14px 16px;background:#0b1729;border-bottom:1px solid #24344f;z-index:2}.cgd-title{font-size:15px;font-weight:800}.cgd-sub{color:#8ea2bd;margin-top:2px}.cgd-actions{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px}.cgd-actions button,.cgd-recover,.cgd-copy{border:1px solid #334a6e;border-radius:8px;background:#10213a;color:#dce7f7;padding:7px 9px;cursor:pointer}.cgd-actions button:disabled,.cgd-recover:disabled{opacity:.55;cursor:wait}.cgd-search{width:100%;margin-top:10px;border:1px solid #334a6e;border-radius:9px;background:#07101f;color:#dce7f7;padding:8px 10px;outline:none}.cgd-search:focus{border-color:#60a5fa}.cgd-summary{display:grid;grid-template-columns:repeat(6,1fr);gap:8px;padding:12px 16px}.cgd-stat{background:#0d1c31;border-radius:9px;padding:8px}.cgd-stat b{display:block;font-size:18px}.cgd-list{padding:0 10px 12px}.cgd-section{margin:14px 4px 6px;color:#dbeafe;font-weight:800}.cgd-item{border:1px solid #24344f;border-left:4px solid #64748b;border-radius:10px;margin:8px 0;padding:10px;background:#0a1628}.cgd-item[data-severity="critical"]{border-left-color:#fb7185}.cgd-item[data-severity="high"]{border-left-color:#f97316}.cgd-item[data-severity="medium"]{border-left-color:#facc15}.cgd-item[data-severity="low"]{border-left-color:#38bdf8}.cgd-item[data-status="resolved"]{border-left-color:#22c55e;background:#0b211c}.cgd-row{display:flex;justify-content:space-between;gap:10px}.cgd-message{font-weight:700;word-break:break-word}.cgd-meta{color:#8ea2bd;font-size:11px;margin-top:4px}.cgd-diagnosis{color:#bfdbfe;margin-top:7px}.cgd-label{color:#93c5fd;font-weight:800;margin-top:8px}.cgd-steps{margin:4px 0 0;padding-left:20px}.cgd-recover,.cgd-copy{margin-top:9px;margin-right:6px}.cgd-status{font-size:11px;border-radius:10px;padding:2px 7px;background:#3f1720;color:#fecdd3;white-space:nowrap}.cgd-item[data-status="resolved"] .cgd-status{background:#123c2a;color:#bbf7d0}.cgd-empty{padding:24px;text-align:center;color:#8ea2bd}@media(max-width:700px){.cgd-summary{grid-template-columns:repeat(2,1fr)}}
        </style>
        <div class="cgd-wrap">
          <button class="cgd-button" type="button" title="Game Doctor (Ctrl+Maj+D)">GD<span class="cgd-count">0</span></button>
          <section class="cgd-panel" aria-label="Charlie Game Doctor">
            <header class="cgd-head"><div class="cgd-title">Charlie Game Doctor V4.2 — Centre de fiabilité</div><div class="cgd-sub"></div><div class="cgd-actions"><button data-action="unresolved">Bugs à corriger</button><button data-action="reproduction">Pack reproduction</button><button data-action="sarif">SARIF</button><button data-action="junit">JUnit</button><button data-action="folder">Ouvrir le dossier</button><button data-action="export">Rapport complet</button><button data-action="safe-mode" hidden>Quitter le mode sûr</button><button data-action="clear">Effacer</button><button data-action="close">Fermer</button></div><input class="cgd-search" type="search" placeholder="Filtrer par message, catégorie ou diagnostic…" aria-label="Filtrer les incidents"></header>
            <div class="cgd-summary"></div><div class="cgd-list"></div>
          </section>
        </div>`;
      document.documentElement.appendChild(host);
      this.overlayHost = host;
      const wrap = shadow.querySelector('.cgd-wrap');
      shadow.querySelector('.cgd-button').addEventListener('click', () => this.toggleOverlay());
      shadow.querySelector('[data-action="close"]').addEventListener('click', () => this.toggleOverlay(false));
      shadow.querySelector('[data-action="export"]').addEventListener('click', () => this.downloadReport());
      shadow.querySelector('[data-action="unresolved"]').addEventListener('click', () => this.downloadUnresolvedReport());
      shadow.querySelector('[data-action="sarif"]').addEventListener('click', () => this.downloadRuntimeSarif());
      shadow.querySelector('[data-action="junit"]').addEventListener('click', () => this.downloadJUnitReport());
      shadow.querySelector('[data-action="reproduction"]').addEventListener('click', () => {
        const incident = this.getPrioritizedIncidents().find((item) => item.status === 'unresolved')
          || this.getPrioritizedIncidents()[0];
        if (incident) this.downloadReproductionBundle(incident.id);
      });
      shadow.querySelector('[data-action="folder"]').addEventListener('click', () => {
        if (window.gameDoctorBridge && typeof window.gameDoctorBridge.openUnresolvedFolder === 'function') {
          window.gameDoctorBridge.openUnresolvedFolder().catch(() => {});
        }
      });
      shadow.querySelector('[data-action="safe-mode"]').addEventListener('click', () => this.exitSafeMode());
      shadow.querySelector('[data-action="clear"]').addEventListener('click', () => this.clear());
      shadow.querySelector('.cgd-search').addEventListener('input', (event) => {
        this.overlayQuery = truncate(event.target && event.target.value || '', 120).toLowerCase();
        this.renderOverlay();
      });
      shadow.querySelector('.cgd-list').addEventListener('click', async (event) => {
        const copyButton = event.target && event.target.closest ? event.target.closest('[data-copy]') : null;
        if (copyButton) {
          const copyIncident = this.store.items.find((item) => item.id === copyButton.dataset.copy);
          if (copyIncident && copyIncident.issue && typeof navigator !== 'undefined'
            && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
            navigator.clipboard.writeText(JSON.stringify(copyIncident.issue, null, 2)).catch(() => {});
          }
          return;
        }
        const button = event.target && event.target.closest ? event.target.closest('[data-recover]') : null;
        if (!button) return;
        const incident = this.store.items.find((item) => item.id === button.dataset.recover);
        const recovery = this.getRecoveryFor(incident);
        if (!incident || !recovery) return;
        if (recovery.risk === 'high' && typeof window.confirm === 'function'
          && !window.confirm('Cette correction est classée à risque élevé. La lancer manuellement ?')) return;
        button.disabled = true;
        button.textContent = 'Correction en cours…';
        try { await this.runRecovery(incident.id); } catch (_error) { this.renderOverlay(); }
      });
      if (this.config.overlayShortcut) {
        const shortcut = (event) => {
          if (event.ctrlKey && event.shiftKey && event.code === 'KeyD') {
            event.preventDefault();
            this.toggleOverlay();
          }
        };
        window.addEventListener('keydown', shortcut, true);
        this.cleanups.push(() => window.removeEventListener('keydown', shortcut, true));
      }
      host.dataset.open = this.overlayVisible ? 'true' : 'false';
      wrap.classList.toggle('open', this.overlayVisible);
      this.renderOverlay();
    }

    renderOverlay() {
      if (!this.overlayHost) return;
      const shadow = this.overlayHost.shadowRoot || this.overlayHost;
      const wrap = shadow.querySelector('.cgd-wrap');
      if (!wrap) return;
      wrap.classList.toggle('open', this.overlayVisible);
      const triage = this.buildTriage();
      const reliability = this.getReliabilitySummary();
      const serviceLevels = this.getServiceLevelSummary();
      const releaseGate = this.evaluateReleaseGate();
      shadow.querySelector('.cgd-count').textContent = String(triage.unresolved);
      shadow.querySelector('.cgd-count').style.display = triage.unresolved ? 'grid' : 'none';
      shadow.querySelector('.cgd-sub').textContent = `${this.config.gameName} · ${this.config.build} · FPS ${this.metrics.fps == null ? '—' : this.metrics.fps} · publication ${releaseGate.passed ? 'AUTORISÉE' : 'BLOQUÉE'} · réparations ${this.activeRecoveryCount} active(s), ${this.recoveryQueue.length} en attente · ${this.safeMode.active ? 'MODE SANS ÉCHEC' : 'Mode normal'}`;
      shadow.querySelector('[data-action="safe-mode"]').hidden = !this.safeMode.active;
      shadow.querySelector('.cgd-summary').innerHTML = `
        <div class="cgd-stat"><b>${reliability.score}</b>fiabilité</div>
        <div class="cgd-stat"><b>${triage.unresolved}</b>à corriger</div>
        <div class="cgd-stat"><b>${triage.resolved}</b>auto-réglés</div>
        <div class="cgd-stat"><b>${triage.high + triage.critical}</b>urgents</div>
        <div class="cgd-stat"><b>${this.metrics.regressions}</b>régressions</div>
        <div class="cgd-stat"><b>${serviceLevels.p95AutoRecoveryMs == null ? '—' : `${Math.round(serviceLevels.p95AutoRecoveryMs)} ms`}</b>P95 correction</div>`;
      const list = shadow.querySelector('.cgd-list');
      const query = this.overlayQuery || '';
      const prioritized = this.getPrioritizedIncidents().filter((item) => {
        if (!query) return true;
        const diagnosis = item.diagnosis || {};
        return `${item.message || ''} ${item.category || ''} ${diagnosis.title || ''} ${diagnosis.code || ''}`
          .toLowerCase().includes(query);
      });
      const unresolved = prioritized.filter((item) => item.status === 'unresolved').slice(0, 15);
      const resolved = prioritized.filter((item) => item.status === 'resolved').slice(0, 10);
      if (!unresolved.length && !resolved.length) {
        list.innerHTML = `<div class="cgd-empty">${query ? 'Aucun incident ne correspond à ce filtre.' : 'Aucun incident détecté.'}</div>`;
        return;
      }
      const unresolvedHtml = unresolved.length ? `
        <div class="cgd-section">À corriger</div>
        ${unresolved.map((item) => {
          const issue = item.issue || this.buildIssueMessage(item, 'En attente de correction.');
          const recovery = this.getRecoveryFor(item);
          const plan = issue.automaticRecovery && issue.automaticRecovery.plan;
          const learned = plan && plan.learned;
          const effectiveConfidence = plan && typeof plan.effectiveConfidence === 'number'
            ? plan.effectiveConfidence
            : (plan && plan.confidence || 0);
          return `<article class="cgd-item" data-severity="${escapeHtml(item.severity)}" data-status="unresolved">
            <div class="cgd-row"><span class="cgd-message">${escapeHtml(issue.bug.message)}</span><span class="cgd-status">À CORRIGER</span></div>
            <div class="cgd-meta">${escapeHtml(issue.issueId)} · ${escapeHtml(item.category)} · score ${item.priorityScore} · ×${item.count}</div>
            <div class="cgd-label">En quoi consiste le bug ?</div>
            <div class="cgd-diagnosis">${escapeHtml(issue.whatItMeans.explanation)}</div>
            <div class="cgd-diagnosis">Cause probable : ${escapeHtml(issue.whatItMeans.likelyCauses[0] || 'à confirmer')}</div>
            <div class="cgd-diagnosis">Cause racine : ${escapeHtml(issue.rootCause && issue.rootCause.message)} (${Math.round(((issue.rootCause && issue.rootCause.confidence) || 0) * 100)} %)</div>
            ${plan && plan.available ? `<div class="cgd-diagnosis">Confiance effective : ${Math.round(effectiveConfidence * 100)} % · risque ${escapeHtml(plan.risk)}${learned && learned.available ? ` · historique ${Math.round((learned.confidence || 0) * 100)} % sur ${learned.samples || 0} essai(s)` : ''}</div>` : ''}
            ${plan && plan.blockedReason ? `<div class="cgd-diagnosis">Automatisation bloquée : ${escapeHtml(plan.blockedReason)}</div>` : ''}
            <div class="cgd-label">Comment le régler ?</div>
            <ol class="cgd-steps">${issue.howToFix.map((step) => `<li>${escapeHtml(step)}</li>`).join('')}</ol>
            ${issue.location.source ? `<div class="cgd-meta">Emplacement : ${escapeHtml(issue.location.source)}</div>` : ''}
            ${issue.quarantine && issue.quarantine.applied ? `<div class="cgd-meta">Sous-système isolé : ${escapeHtml(issue.quarantine.subsystem)}</div>` : ''}
            ${recovery ? `<button class="cgd-recover" data-recover="${escapeHtml(item.id)}">Relancer la correction (${escapeHtml(recovery.risk)})</button>` : ''}
            <button class="cgd-copy" data-copy="${escapeHtml(item.id)}">Copier la fiche</button>
          </article>`;
        }).join('')}` : '';
      const resolvedHtml = resolved.length ? `
        <div class="cgd-section">Réglés automatiquement</div>
        ${resolved.map((item) => {
          const learned = item.recovery && item.recovery.learned;
          const elapsed = item.resolution && item.resolution.timeToResolutionMs;
          const queueWait = item.recovery && item.recovery.queueWaitMs;
          return `<article class="cgd-item" data-severity="${escapeHtml(item.severity)}" data-status="resolved">
            <div class="cgd-row"><span class="cgd-message">${escapeHtml(item.message)}</span><span class="cgd-status">RÉGLÉ</span></div>
            <div class="cgd-meta">${escapeHtml(item.category)} · ×${item.count} · ${escapeHtml(item.resolution && item.resolution.recoveryCode)}</div>
            <div class="cgd-diagnosis">${escapeHtml(item.resolution && item.resolution.detail)}${item.recovery && item.recovery.rolledBack ? ' · rollback appliqué' : ''}</div>
            <div class="cgd-meta">Confiance ${Math.round(((item.resolution && item.resolution.confidence) || 0) * 100)} % · ${item.resolution && item.resolution.verificationChecks || 0} contrôle(s) · résolution ${elapsed == null ? '—' : `${Math.round(elapsed)} ms`}${queueWait ? ` · attente ${Math.round(queueWait)} ms` : ''}${learned && learned.available ? ` · historique ${Math.round((learned.confidence || 0) * 100)} % / ${learned.samples || 0}` : ''}</div>
          </article>`;
        }).join('')}` : '';
      list.innerHTML = `${unresolvedHtml}${resolvedHtml}`;
    }
  }

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  function create(options) {
    return new GameDoctor(options);
  }

  return Object.freeze({
    VERSION,
    GameDoctor,
    create,
    diagnose,
    compareReports,
    safeClone
  });
});
