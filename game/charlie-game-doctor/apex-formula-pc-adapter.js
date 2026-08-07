/* APEX FORMULA PC — Charlie Game Doctor adapter.
 *
 * This file is intentionally observational. It connects the doctor to the
 * existing V52 facade, renderer and loader without creating a second render
 * loop, WebGL context, physics model or network request.
 */
(function installApexFormulaPcDoctor(root) {
  "use strict";

  if (!root || root.__APEX_PC_DOCTOR_INSTALLED__) return;
  root.__APEX_PC_DOCTOR_INSTALLED__ = true;

  var TRACKS = Object.freeze(["spa", "monaco", "monza", "silverstone", "zandvoort"]);
  var startedAt = Date.now();
  var timer = 0;
  var trackTimer = 0;
  var startupEnded = false;
  var activeTrackLoad = null;
  var MAX_BOOT_WAIT_MS = 30000;

  function finiteOrNull(value) {
    var number = Number(value);
    return Number.isFinite(number) ? number : null;
  }

  function text(value) {
    return String(value == null ? "" : value).trim().toLowerCase();
  }

  function getGame() {
    return root.__APEX_FORMULA__ || null;
  }

  function getWorld() {
    return getGame() && getGame().world || null;
  }

  function getPlayer() {
    var game = getGame();
    var race = game && game.race;
    return game && (game.player || game.playerCar || game.car)
      || race && (race.player || race.playerCar)
      || null;
  }

  function positionOf(value) {
    var position = value && (value.position || value.worldPosition);
    if (!position) return null;
    var x = finiteOrNull(position.x);
    var y = finiteOrNull(position.y);
    var z = finiteOrNull(position.z);
    return x == null && y == null && z == null ? null : { x: x, y: y, z: z };
  }

  function readGameState() {
    var game = getGame();
    var world = game && game.world;
    var race = game && game.race;
    var player = getPlayer();
    var circuit = world && world.circuit && world.circuit.id
      || root.APEX_V15_SELECTED_TRACK
      || null;
    var phase = game && game.state || race && race.phase || null;
    var totalLaps = finiteOrNull(game && (game.totalLaps || game.laps))
      || finiteOrNull(race && (race.totalLaps || race.laps))
      || 0;
    var lap = finiteOrNull(game && game.lap)
      || finiteOrNull(race && race.lap)
      || finiteOrNull(player && player.lap)
      || 0;
    return {
      ready: Boolean(game),
      phase: phase,
      state: game && game.state || null,
      circuit: circuit,
      lap: lap,
      totalLaps: totalLaps,
      paused: Boolean(game && game.paused || text(phase) === "paused"),
      player: player ? {
        speedKph: finiteOrNull(player.speedKph != null ? player.speedKph : player.speed),
        gear: finiteOrNull(player.gear),
        rpm: finiteOrNull(player.rpm),
        tyreWear: finiteOrNull(player.tyreWear != null ? player.tyreWear : player.tyres && player.tyres.wear),
        fuel: finiteOrNull(player.fuel),
        damage: finiteOrNull(player.damage),
        position: positionOf(player)
      } : null,
      renderer: world && world.renderer ? {
        quality: world.qualityMode || null,
        contextLost: Boolean(world.renderer.getContext && world.renderer.getContext() &&
          world.renderer.getContext().isContextLost && world.renderer.getContext().isContextLost())
      } : null
    };
  }

  function setQuality(mode) {
    var world = getWorld();
    var next = ["fluid", "auto", "ultra"].indexOf(mode) >= 0 ? mode : "auto";
    if (!world || typeof world.setQuality !== "function") return false;
    try {
      world.setQuality(next);
      if (root.__APEX_GRAPHICS_V34__ && typeof root.__APEX_GRAPHICS_V34__.configureQuality === "function") {
        root.__APEX_GRAPHICS_V34__.configureQuality(world, next);
      }
      return String(world.qualityMode || next) === next;
    } catch (error) {
      return false;
    }
  }

  function releaseUnusedResources() {
    var api = root.__APEX_V37__;
    if (!api || typeof api.releaseRawAssets !== "function") return false;
    try {
      return api.releaseRawAssets({ all: false }) || false;
    } catch (error) {
      return false;
    }
  }

  function retryTrackAsset(incident) {
    var desktop = root.apexDesktop;
    var state = readGameState();
    var selected = incident && incident.evidence && incident.evidence.track || state.circuit;
    if (!desktop || typeof desktop.preloadTrackAssets !== "function" || !selected) return false;
    try {
      return Promise.resolve(desktop.preloadTrackAssets(selected)).then(function (result) {
        return result !== false;
      });
    } catch (error) {
      return false;
    }
  }

  function enterSafeMode() {
    var applied = setQuality("fluid");
    if (root.document && root.document.documentElement) {
      root.document.documentElement.dataset.apexDoctorSafe = "true";
    }
    return applied;
  }

  function exitSafeMode() {
    setQuality("auto");
    if (root.document && root.document.documentElement) {
      delete root.document.documentElement.dataset.apexDoctorSafe;
    }
    return true;
  }

  function hasFinishedStartup() {
    var game = getGame();
    if (!game) return false;
    var state = text(game.state);
    if (state === "menu" || state === "garage" || state === "race") return true;
    var loading = root.document && root.document.querySelector(".loading-screen.is-visible, #loading-screen.is-visible");
    return !loading && Date.now() - startedAt > 1200;
  }

  function fatalMessage() {
    var fatal = root.document && root.document.querySelector("#fatal-error.is-visible, .error-screen.is-visible");
    return fatal ? String(fatal.textContent || "Erreur de démarrage") .replace(/\s+/g, " ").trim().slice(0, 300) : "";
  }

  function monitorLoads(doctor) {
    if (!doctor) return;
    var now = Date.now();
    if (!startupEnded) {
      var fatal = fatalMessage();
      if (fatal) {
        startupEnded = true;
        doctor.loadingFail("game:startup", new Error(fatal), { source: "fatal-error" });
      } else if (hasFinishedStartup()) {
        startupEnded = true;
        doctor.loadingEnd("game:startup", { state: readGameState().state });
      } else if (now - startedAt > MAX_BOOT_WAIT_MS) {
        startupEnded = true;
        doctor.loadingFail("game:startup", new Error("Le jeu n'a pas atteint un état jouable dans le délai prévu."), {
          timeoutMs: MAX_BOOT_WAIT_MS
        });
      }
    }

    var currentTrack = readGameState().circuit;
    if (TRACKS.indexOf(currentTrack) >= 0 && currentTrack !== activeTrackLoad) {
      if (activeTrackLoad) doctor.loadingEnd("circuit:" + activeTrackLoad, { superseded: true });
      activeTrackLoad = currentTrack;
      doctor.loadingStart("circuit:" + currentTrack, { timeoutMs: 10000, track: currentTrack });
    }
    if (activeTrackLoad) {
      var world = getWorld();
      var loadingVisible = root.document && root.document.querySelector(".loading-screen.is-visible, #loading-screen.is-visible");
      if (world && world.circuit && world.circuit.id === activeTrackLoad && !loadingVisible && text(getGame() && getGame().state) === "race") {
        doctor.loadingEnd("circuit:" + activeTrackLoad, { track: activeTrackLoad });
      }
    }
  }

  function install(Doctor) {
    if (!Doctor || typeof Doctor.create !== "function") return false;
    var renderer = getWorld() && getWorld().renderer;
    var doctor = Doctor.create({
      gameName: "APEX FORMULA 2026 PC",
      build: "V52-PC-CHARLIE-4.2",
      maxConcurrentRecoveries: 2,
      maxRecoveriesPerMinute: 12,
      recoveryQueueTimeoutMs: 4000,
      recoveryStormSafeMode: true,
      learningEnabled: true,
      minimumLearningSamples: 5,
      minimumLearnedRecoveryRate: 0.65,
      sloAutoRecoveryTargetMs: 2000,
      loadTimeoutMs: 10000,
      getState: readGameState,
      getReplayState: readGameState,
      getSeed: function () {
        var game = getGame();
        return game && (game.raceSeed || game.seed) || null;
      },
      getCheckpoint: null,
      restoreCheckpoint: null,
      setQuality: setQuality,
      retryAsset: retryTrackAsset,
      restoreWebGL: null,
      releaseUnusedResources: releaseUnusedResources,
      repairSave: null,
      enterSafeMode: enterSafeMode,
      exitSafeMode: exitSafeMode,
      autoRecovery: {
        lowFpsQuality: true,
        invalidStateRollback: false,
        assetRetry: true,
        webglRestore: false,
        memoryCleanup: true,
        saveRepair: false
      },
      recoveryVerifiers: {
        lowFps: function () {
          var state = readGameState();
          return !state.renderer || !state.renderer.quality || ["fluid", "auto", "ultra"].indexOf(state.renderer.quality) >= 0;
        },
        assetRetry: function (incident) {
          var evidence = incident && incident.evidence || {};
          return !evidence.track || TRACKS.indexOf(evidence.track) >= 0;
        }
      },
      recoveryStabilityMs: { lowFps: 1000, assetRetry: 500, memoryCleanup: 1000 },
      metadata: {
        doctorGeneration: "v4.2",
        distribution: "electron-windows-pc",
        offline: true,
        targetLoadSeconds: 10,
        mobileBindings: "disabled"
      }
    });

    if (root.CHARLIE_GAME_DOCTOR_TRAINING_PROFILE) {
      try {
        doctor.importLearningProfile(root.CHARLIE_GAME_DOCTOR_TRAINING_PROFILE, {
          mode: "merge",
          trustPositiveEvidence: false
        });
      } catch (error) {
        doctor.capture("doctor.learning_profile_rejected", "Profil d'apprentissage refusé", {
          severity: "medium",
          includeState: false,
          error: error
        });
      }
    }

    doctor.watchValue("player.speedKph", function () { return readGameState().player && readGameState().player.speedKph; }, {
      min: -5, max: 450, maxDeltaPerSecond: 300, severity: "high"
    });
    doctor.watchValue("player.tyreWear", function () { return readGameState().player && readGameState().player.tyreWear; }, {
      min: 0, max: 100
    });
    doctor.watchValue("player.fuel", function () { return readGameState().player && readGameState().player.fuel; }, {
      min: 0, max: 250
    });
    doctor.watchValue("player.damage", function () { return readGameState().player && readGameState().player.damage; }, {
      min: 0, max: 100
    });

    doctor.addInvariant("lap-bounds", function (state) {
      if (!state.ready || !state.totalLaps || !/race|course/i.test(state.phase || "")) return true;
      return state.lap >= 0 && state.lap <= state.totalLaps + 1 ? true : { lap: state.lap, totalLaps: state.totalLaps };
    }, { message: "Numéro de tour impossible", severity: "high" });
    doctor.addInvariant("race-needs-player-car", function (state) {
      if (!state.ready || !/race|course/i.test(state.phase || "")) return true;
      return state.player ? true : { phase: state.phase };
    }, { message: "Voiture du joueur absente pendant la course", severity: "critical" });
    doctor.addInvariant("selected-circuit-known", function (state) {
      if (!state.circuit) return true;
      return TRACKS.indexOf(state.circuit) >= 0 ? true : { circuit: state.circuit };
    }, { message: "Circuit sélectionné inconnu", severity: "medium" });

    function registerRendererCheck() {
      var world = getWorld();
      var currentRenderer = world && world.renderer;
      if (!currentRenderer || typeof currentRenderer.getContext !== "function") return;
      doctor.registerSubsystem("renderer-webgl", function () {
        var context = currentRenderer.getContext();
        if (!context) return { contextMissing: true };
        return typeof context.isContextLost === "function" && context.isContextLost() ? { contextLost: true } : true;
      }, { intervalMs: 3000, severity: "critical", automatic: false });
      renderer = currentRenderer;
    }

    registerRendererCheck();
    doctor.start();
    doctor.breadcrumb("pc.adapter.ready", { build: "V52-PC-CHARLIE-4.2", tracks: TRACKS });
    doctor.loadingStart("game:startup", { timeoutMs: 10000, target: "menu-or-race" });

    root.gameDoctor = doctor;
    root.__APEX_PC_DOCTOR__ = Object.freeze({
      version: "4.2.0",
      build: "V52-PC-CHARLIE-4.2",
      offline: true,
      tracks: TRACKS,
      getState: readGameState,
      report: function () { return doctor.exportReport(); },
      doctor: doctor
    });

    timer = root.setInterval(function () {
      try {
        monitorLoads(doctor);
        if (!renderer) registerRendererCheck();
      } catch (error) {
        try {
          doctor.capture("doctor.adapter_error", "Adaptateur PC en erreur", { severity: "medium", includeState: false, error: error });
        } catch (_ignored) { /* diagnostics never break the game */ }
      }
    }, 250);
    trackTimer = root.setTimeout(function () {
      if (!startupEnded) monitorLoads(doctor);
    }, MAX_BOOT_WAIT_MS + 100);
    root.addEventListener("beforeunload", function () {
      root.clearInterval(timer);
      root.clearTimeout(trackTimer);
    }, { once: true });
    return true;
  }

  function waitForDoctor(deadline) {
    if (root.CharlieGameDoctor && root.__APEX_FORMULA__) {
      try {
        if (install(root.CharlieGameDoctor)) return;
      } catch (error) {
        try { root.console && root.console.error("APEX PC Game Doctor:", error); } catch (_ignored) { /* best effort */ }
      }
    }
    if (Date.now() < deadline) root.setTimeout(function () { waitForDoctor(deadline); }, 100);
  }

  waitForDoctor(Date.now() + MAX_BOOT_WAIT_MS);
}(typeof window !== "undefined" ? window : globalThis));
