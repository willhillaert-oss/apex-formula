/* global CharlieGameDoctor */
(function installForCharlieGrandPrixV522() {
  'use strict';

  // Cet adaptateur n’expose que l’état utile. Évite de copier toute la scène Three.js.
  function readGameState() {
    const game = window.game || window.currentGame || null;
    const car = game && (game.playerCar || game.car);
    if (!game) return { phase: 'boot', ready: false };
    return {
      ready: true,
      phase: game.phase || game.sessionType || null,
      circuit: game.circuitId || null,
      lap: game.lap || 0,
      totalLaps: game.totalLaps || game.laps || 0,
      paused: Boolean(game.paused),
      player: car ? {
        speedKph: car.speedKph ?? car.speed ?? null,
        gear: car.gear ?? null,
        rpm: car.rpm ?? null,
        position: car.position ? { x: car.position.x, y: car.position.y, z: car.position.z } : null,
        tyreWear: car.tyreWear ?? null,
        fuel: car.fuel ?? null,
        damage: car.damage ?? null
      } : null
    };
  }

  function stateHasNoNonFinite(value, seen = new WeakSet()) {
    if (typeof value === 'number') return Number.isFinite(value);
    if (!value || typeof value !== 'object' || seen.has(value)) return true;
    seen.add(value);
    return Object.keys(value).every((key) => stateHasNoNonFinite(value[key], seen));
  }

  const canCheckpoint = typeof window.createRaceCheckpoint === 'function'
    && typeof window.restoreRaceCheckpoint === 'function';
  const renderer = window.renderer || window.threeRenderer;

  const doctor = CharlieGameDoctor.create({
    gameName: 'Charlie Grand Prix 26',
    build: String(window.GAME_VERSION || window.gameVersion || '0.52.2'),
    maxConcurrentRecoveries: 3,
    maxRecoveriesPerMinute: 24,
    recoveryQueueTimeoutMs: 4000,
    recoveryStormSafeMode: true,
    learningEnabled: true,
    minimumLearningSamples: 5,
    minimumLearnedRecoveryRate: 0.65,
    sloAutoRecoveryTargetMs: 2000,
    getState: readGameState,
    getReplayState: readGameState,
    getSeed: () => (window.game || window.currentGame)?.raceSeed ?? null,
    getCheckpoint: canCheckpoint ? () => window.createRaceCheckpoint() : null,
    restoreCheckpoint: canCheckpoint
      ? (checkpoint) => Promise.resolve(window.restoreRaceCheckpoint(checkpoint)).then((result) => result !== false)
      : null,
    setQuality: typeof window.setGraphicsQuality === 'function'
      ? (level) => Promise.resolve(window.setGraphicsQuality(level)).then((result) => result !== false)
      : null,
    retryAsset: typeof window.retryFailedAsset === 'function'
      ? (incident) => window.retryFailedAsset(incident.evidence)
      : null,
    restoreWebGL: typeof window.restoreGraphicsResources === 'function'
      ? () => window.restoreGraphicsResources()
      : null,
    releaseUnusedResources: typeof window.disposeUnusedAssets === 'function'
      ? () => window.disposeUnusedAssets()
      : null,
    repairSave: typeof window.repairLocalSave === 'function'
      ? () => window.repairLocalSave()
      : null,
    enterSafeMode: typeof window.enableGameSafeMode === 'function'
      ? (context) => window.enableGameSafeMode(context)
      : null,
    exitSafeMode: typeof window.disableGameSafeMode === 'function'
      ? () => window.disableGameSafeMode()
      : null,
    autoRecovery: {
      lowFpsQuality: true,
      invalidStateRollback: canCheckpoint,
      assetRetry: true,
      webglRestore: true,
      memoryCleanup: true,
      saveRepair: true
    },
    recoveryVerifiers: {
      invalidStateRollback: () => stateHasNoNonFinite(readGameState()),
      lowFps: typeof window.getGraphicsQuality === 'function'
        ? () => ['low', 'adaptive', 'safe'].includes(window.getGraphicsQuality())
        : null,
      assetRetry: typeof window.isAssetReady === 'function'
        ? (incident) => window.isAssetReady(incident.evidence)
        : null,
      webglRestore: renderer && typeof renderer.getContext === 'function'
        ? () => {
          const context = renderer.getContext();
          return Boolean(context) && (typeof context.isContextLost !== 'function' || !context.isContextLost());
        }
        : null,
      saveRepair: typeof window.isLocalSaveHealthy === 'function'
        ? () => window.isLocalSaveHealthy()
        : null
    },
    recoveryStabilityMs: {
      lowFps: 1000,
      invalidStateRollback: 750,
      assetRetry: 500,
      webglRestore: 1000,
      memoryCleanup: 1500,
      saveRepair: 750
    },
    metadata: {
      doctorGeneration: 'v4.2',
      distribution: 'electron-windows',
      targetLoadSeconds: 10
    }
  });

  // Le profil fourni sert par défaut de signal de prudence : les échecs et
  // rechutes appris sont importés, mais les succès synthétiques ne suffisent
  // pas à promouvoir une réparation dans une vraie partie.
  if (window.CHARLIE_GAME_DOCTOR_TRAINING_PROFILE) {
    try {
      doctor.importLearningProfile(window.CHARLIE_GAME_DOCTOR_TRAINING_PROFILE, {
        mode: 'merge',
        trustPositiveEvidence: false
      });
    } catch (error) {
      doctor.capture('doctor.learning_profile_rejected', `Profil d’apprentissage refusé : ${error.message || error}`, {
        severity: 'medium',
        route: false,
        includeState: false
      });
    }
  }

  doctor.watchValue('player.speedKph', () => readGameState().player?.speedKph, {
    min: -5,
    max: 420,
    maxDeltaPerSecond: 260,
    severity: 'high'
  });
  doctor.watchValue('player.tyreWear', () => readGameState().player?.tyreWear, {
    min: 0,
    max: 100
  });
  doctor.watchValue('player.fuel', () => readGameState().player?.fuel, {
    min: 0,
    max: 250
  });

  doctor.addInvariant('lap-bounds', (state) => {
    if (!state.ready || !state.totalLaps) return true;
    return state.lap >= 0 && state.lap <= state.totalLaps + 1
      ? true
      : { lap: state.lap, totalLaps: state.totalLaps };
  }, { message: 'Numéro de tour impossible', severity: 'high' });

  doctor.addInvariant('race-needs-player-car', (state) => {
    if (!state.ready || !/race|course/i.test(state.phase || '')) return true;
    return state.player ? true : { phase: state.phase };
  }, { message: 'Voiture du joueur absente pendant la course', severity: 'critical' });

  if (renderer && typeof renderer.getContext === 'function') {
    doctor.registerSubsystem('renderer-webgl', () => {
      const context = renderer.getContext();
      if (!context) return { contextMissing: true };
      return typeof context.isContextLost === 'function' && context.isContextLost()
        ? { contextLost: true }
        : true;
    }, {
      intervalMs: 3000,
      severity: 'critical',
      recover: typeof window.restoreGraphicsResources === 'function'
        ? () => window.restoreGraphicsResources()
        : null,
      automatic: true,
      risk: 'medium',
      precondition: () => {
        const context = renderer.getContext();
        return Boolean(context) && typeof context.isContextLost === 'function' && context.isContextLost();
      },
      verify: () => {
        const context = renderer.getContext();
        return Boolean(context) && (typeof context.isContextLost !== 'function' || !context.isContextLost());
      },
      stabilityWindowMs: 1000,
      stabilityChecks: 3
    });
  }

  if (typeof window.resetStuckAI === 'function') {
    doctor.registerRecovery('ai.stuck', (incident) => window.resetStuckAI(incident.evidence), {
      automatic: true,
      risk: 'low',
      maxPerSession: 3,
      maxConcurrent: 1,
      queueTimeoutMs: 3000,
      precondition: () => typeof window.isAIStillStuck !== 'function' || window.isAIStillStuck(),
      verify: () => typeof window.isAIStillStuck === 'function' ? !window.isAIStillStuck() : true,
      stabilityWindowMs: 750,
      stabilityChecks: 3
    });
  }

  doctor.start();
  if (canCheckpoint) doctor.checkpoint('démarrage-session');
  doctor.breadcrumb('game.adapter.ready', { build: doctor.config.build, checkpoint: canCheckpoint });
  window.gameDoctor = doctor;

  // À appeler dans le chargeur réel :
  // gameDoctor.loadingStart(`circuit:${circuitId}`);
  // await loadCircuit(circuitId);
  // gameDoctor.loadingEnd(`circuit:${circuitId}`);
})();
