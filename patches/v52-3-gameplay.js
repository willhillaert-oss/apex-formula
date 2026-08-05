/* APEX FORMULA V52.3 — racecraft, pit reliability and session integrity.
   Additive supervisor over the proven V23/V34 physics, V24 pit flow and V47
   weekend controller. It creates no renderer, vehicle, circuit or frame loop. */
(() => {
  "use strict";

  const VERSION = "0.52.3";
  const CHECKPOINT_KEY = "apex-formula-v52-3-session-checkpoint-v1";
  const CHECKPOINT_SCHEMA = 1;
  const PIT_DEBOUNCE_MS = 360;
  const CHECKPOINT_INTERVAL_MS = 4000;
  const TYRES = Object.freeze(["soft", "medium", "hard", "inter", "wet"]);

  const runtime = {
    installed: false,
    game: null,
    checkpoint: null,
    lastCheckpointAt: 0,
    lastPitRequestAt: -Infinity,
    lastPitState: "idle",
    lastLap: -1,
    lastWeekendSignature: "",
    recoveryNoticeShown: false,
    lastError: "",
    counters: {
      gamesPatched: 0,
      playersPatched: 0,
      brakeSamples: 0,
      brakeConflictsResolved: 0,
      pitRequests: 0,
      pitDebounces: 0,
      pitRequestsBlocked: 0,
      tyreSelectionsBlocked: 0,
      serviceHardStops: 0,
      finiteRecoveries: 0,
      checkpointWrites: 0,
      checkpointClears: 0,
      completedLaps: 0,
    },
  };

  const finite = (value, fallback = 0) => Number.isFinite(Number(value)) ? Number(value) : fallback;
  const clamp = (value, minimum = 0, maximum = 1) => Math.max(minimum, Math.min(maximum, finite(value, minimum)));
  const now = () => {
    try { return finite(performance?.now?.(), Date.now()); }
    catch { return Date.now(); }
  };
  const game = () => window.__APEX_FORMULA__ || null;
  const weekendApi = () => window.__APEX_WEEKEND_V47__ || window.__APEX_V47_WEEKEND__ || null;

  function weekendReport() {
    try { return weekendApi()?.report?.() || null; }
    catch (error) {
      runtime.lastError = String(error?.message || error);
      return null;
    }
  }

  function weekendState() {
    try { return weekendApi()?.getState?.() || null; }
    catch (error) {
      runtime.lastError = String(error?.message || error);
      return null;
    }
  }

  function playerEntrant(currentGame) {
    return currentGame?.entrantByVehicle?.get?.(currentGame.player)
      || (currentGame?.race?.entrants || []).find((entrant) => entrant?.id === "player")
      || null;
  }

  function readCheckpoint() {
    try {
      const value = JSON.parse(localStorage.getItem(CHECKPOINT_KEY) || "null");
      if (!value || value.schemaVersion !== CHECKPOINT_SCHEMA || typeof value.track !== "string") return null;
      return value;
    } catch (error) {
      runtime.lastError = String(error?.message || error);
      try { localStorage.removeItem(CHECKPOINT_KEY); } catch {}
      return null;
    }
  }

  function checkpointSnapshot(currentGame = runtime.game || game(), reason = "periodic") {
    if (!currentGame?.player) return null;
    const report = weekendReport();
    const entrant = playerEntrant(currentGame);
    const player = currentGame.player;
    const pit = player.v24GetState?.() || player.__apexV24Pit || null;
    const track = String(currentGame.world?.circuit?.id || report?.track || "").toLowerCase();
    if (!track) return null;
    return {
      schemaVersion: CHECKPOINT_SCHEMA,
      applicationVersion: VERSION,
      reason,
      track,
      savedAt: Date.now(),
      weekend: report ? {
        format: report.format || null,
        stage: report.stage || null,
        session: report.session || null,
        nextSession: report.nextSession || null,
        completedSessions: Array.isArray(report.completedSessions) ? [...report.completedSessions] : [],
      } : null,
      race: {
        phase: String(currentGame.race?.phase || ""),
        lap: Math.max(0, Math.round(finite(entrant?.completedLaps))),
        totalLaps: Math.max(0, Math.round(finite(currentGame.race?.totalLaps))),
      },
      car: {
        compound: String(player.tyreCompound || "medium"),
        tyreWear: clamp(player.tyreWear),
        damage: clamp(finite(player.damage) / 100) * 100,
        pitRequested: !!player.pitStopRequested,
        pitState: String(player.pitServiceState || "idle"),
        pitStops: Math.max(0, Math.round(finite(player.pitStopCount))),
        requiredStops: Math.max(0, Math.round(finite(pit?.requiredStops))),
      },
    };
  }

  function saveCheckpoint(reason = "periodic", force = false) {
    const timestamp = now();
    if (!force && timestamp - runtime.lastCheckpointAt < CHECKPOINT_INTERVAL_MS) return false;
    const snapshot = checkpointSnapshot(runtime.game || game(), reason);
    if (!snapshot) return false;
    try {
      localStorage.setItem(CHECKPOINT_KEY, JSON.stringify(snapshot));
      runtime.checkpoint = snapshot;
      runtime.lastCheckpointAt = timestamp;
      runtime.counters.checkpointWrites += 1;
      return true;
    } catch (error) {
      runtime.lastError = String(error?.message || error);
      return false;
    }
  }

  function clearCheckpoint(reason = "session-complete") {
    try { localStorage.removeItem(CHECKPOINT_KEY); }
    catch (error) { runtime.lastError = String(error?.message || error); }
    runtime.checkpoint = null;
    runtime.lastCheckpointAt = 0;
    runtime.counters.checkpointClears += 1;
    return reason;
  }

  function prepareControls(player, input = {}) {
    if (!input || typeof input !== "object") return input;
    const mode = String(player?.driveMode || runtime.game?.settings?.drivingMode || "sport").toLowerCase();
    const service = ["servicing", "complete"].includes(String(player?.pitServiceState || "idle"));
    if (mode === "pro" || service) return input;

    const rawBrake = clamp(input.brake);
    if (rawBrake <= 0) return input;
    /* A mild progressive pedal curve adds initial bite without bypassing the
       authoritative carbon-brake temperature, lock-up or wet-grip limits. */
    const brake = clamp(1 - Math.pow(1 - rawBrake, 1.16));
    let throttle = clamp(input.throttle);
    if (brake > 0.16 && throttle > 0.02) {
      const maximumThrottle = brake >= 0.72 ? 0 : clamp(1 - (brake - 0.16) * 1.55);
      if (throttle > maximumThrottle) {
        throttle = maximumThrottle;
        runtime.counters.brakeConflictsResolved += 1;
      }
    }
    runtime.counters.brakeSamples += 1;
    return { ...input, brake, throttle };
  }

  function patchPlayer(player) {
    if (!player || typeof player.update !== "function" || player._apexV523GameplayWrapped) return false;
    const originalUpdate = player.update.bind(player);
    player.update = function apexV523PlayerUpdate(delta, input = {}) {
      return originalUpdate(delta, prepareControls(this, input));
    };
    player._apexV523GameplayWrapped = true;
    runtime.counters.playersPatched += 1;
    return true;
  }

  function enforceSessionIntegrity(currentGame) {
    const player = currentGame?.player;
    if (!player) return false;
    const validPose = Number.isFinite(Number(player.position?.x))
      && Number.isFinite(Number(player.position?.y))
      && Number.isFinite(Number(player.position?.z))
      && Number.isFinite(Number(player.heading))
      && Number.isFinite(Number(player.speed));
    if (!validPose) {
      player.resetToSafe?.();
      player.speed = 0;
      player.yawRate = 0;
      player.externalVelocity?.set?.(0, 0, 0);
      runtime.counters.finiteRecoveries += 1;
    }
    if (player.pitServiceState === "servicing" && Math.abs(finite(player.speed)) > 0.001) {
      player.speed = 0;
      player.yawRate = 0;
      player.externalVelocity?.set?.(0, 0, 0);
      runtime.counters.serviceHardStops += 1;
    }
    return true;
  }

  function updateLapCheckpoint(currentGame) {
    const completed = Math.max(0, Math.round(finite(playerEntrant(currentGame)?.completedLaps)));
    if (runtime.lastLap < 0) runtime.lastLap = completed;
    if (completed <= runtime.lastLap) return false;
    runtime.lastLap = completed;
    runtime.counters.completedLaps += 1;
    return saveCheckpoint("completed-lap", true);
  }

  function updatePitCheckpoint(currentGame) {
    const state = String(currentGame?.player?.pitServiceState || "idle");
    if (state === runtime.lastPitState) return false;
    runtime.lastPitState = state;
    return saveCheckpoint(`pit-${state}`, true);
  }

  function updateWeekendCheckpoint(currentGame) {
    const report = weekendReport();
    if (!report) return false;
    const signature = `${report.track || ""}:${report.stage || ""}:${report.session || ""}:${report.nextSession || ""}`;
    if (signature === runtime.lastWeekendSignature) return false;
    const previous = runtime.lastWeekendSignature;
    runtime.lastWeekendSignature = signature;
    if (report.stage === "active") return saveCheckpoint("weekend-session-active", true);
    if (report.stage === "complete") {
      clearCheckpoint("weekend-complete");
      return true;
    }
    if (previous.includes(":active:") && report.stage === "hub") {
      const interrupted = weekendState()?.interruptedSessionId;
      if (interrupted) return saveCheckpoint("session-interrupted", true);
      clearCheckpoint("session-complete");
      return true;
    }
    return false;
  }

  function showRecoveryNotice(currentGame) {
    if (runtime.recoveryNoticeShown || !runtime.checkpoint) return false;
    const state = weekendState();
    const report = weekendReport();
    if (!state?.interruptedSessionId || report?.stage !== "hub") return false;
    runtime.recoveryNoticeShown = true;
    currentGame?.ui?.showMessage?.(
      `SESSION ${String(state.interruptedSessionId).toUpperCase()} RÉCUPÉRÉE · RELANCE-LA DEPUIS LE HUB`,
      "info",
      2600,
    );
    return true;
  }

  function patchGame(currentGame) {
    if (!currentGame || currentGame._apexV523GameplayWrapped) return false;
    runtime.game = currentGame;
    const originalStart = typeof currentGame.startNewRace === "function" ? currentGame.startNewRace.bind(currentGame) : null;
    const originalFixed = typeof currentGame.fixedUpdate === "function" ? currentGame.fixedUpdate.bind(currentGame) : null;
    const originalFinish = typeof currentGame.finishRace === "function" ? currentGame.finishRace.bind(currentGame) : null;
    const originalReturn = typeof currentGame.returnToMenu === "function" ? currentGame.returnToMenu.bind(currentGame) : null;
    const originalPitRequest = typeof currentGame.requestPitStop === "function" ? currentGame.requestPitStop.bind(currentGame) : null;
    const originalTyreSelection = typeof currentGame.selectTargetTyre === "function" ? currentGame.selectTargetTyre.bind(currentGame) : null;

    if (originalStart) {
      currentGame.startNewRace = function apexV523StartNewRace(...args) {
        return Promise.resolve(originalStart(...args)).then((result) => {
          runtime.game = this;
          runtime.lastLap = Math.max(0, Math.round(finite(playerEntrant(this)?.completedLaps)));
          runtime.lastPitState = String(this.player?.pitServiceState || "idle");
          runtime.lastPitRequestAt = -Infinity;
          patchPlayer(this.player);
          enforceSessionIntegrity(this);
          updateWeekendCheckpoint(this);
          saveCheckpoint("race-launch", true);
          return result;
        });
      };
    }

    if (originalFixed) {
      currentGame.fixedUpdate = function apexV523FixedUpdate(delta) {
        patchPlayer(this.player);
        const result = originalFixed(delta);
        patchPlayer(this.player);
        enforceSessionIntegrity(this);
        updateLapCheckpoint(this);
        updatePitCheckpoint(this);
        updateWeekendCheckpoint(this);
        saveCheckpoint("periodic", false);
        showRecoveryNotice(this);
        return result;
      };
    }

    if (originalPitRequest) {
      currentGame.requestPitStop = function apexV523RequestPitStop(...args) {
        const state = String(this.player?.pitServiceState || "idle");
        if (["servicing", "complete"].includes(state)) {
          runtime.counters.pitRequestsBlocked += 1;
          this.ui?.showMessage?.("ARRÊT VERROUILLÉ · SERVICE EN COURS", "warning", 1200);
          return false;
        }
        const timestamp = now();
        if (timestamp - runtime.lastPitRequestAt < PIT_DEBOUNCE_MS) {
          runtime.counters.pitDebounces += 1;
          return !!this.player?.pitStopRequested;
        }
        runtime.lastPitRequestAt = timestamp;
        const result = originalPitRequest(...args);
        runtime.counters.pitRequests += 1;
        saveCheckpoint("pit-request", true);
        return result;
      };
    }

    if (originalTyreSelection) {
      currentGame.selectTargetTyre = function apexV523SelectTargetTyre(compound, ...args) {
        const safe = String(compound || "").toLowerCase();
        const state = String(this.player?.pitServiceState || "idle");
        if (!TYRES.includes(safe) || ["servicing", "complete"].includes(state)) {
          runtime.counters.tyreSelectionsBlocked += 1;
          if (["servicing", "complete"].includes(state)) {
            this.ui?.showMessage?.("PNEUS VERROUILLÉS · SERVICE EN COURS", "warning", 1200);
          }
          return false;
        }
        const result = originalTyreSelection(compound, ...args);
        saveCheckpoint("tyre-selection", true);
        return result;
      };
    }

    if (originalFinish) {
      currentGame.finishRace = function apexV523FinishRace(...args) {
        const result = originalFinish(...args);
        updateWeekendCheckpoint(this);
        if (weekendReport()?.stage !== "active") clearCheckpoint("race-finished");
        return result;
      };
    }

    if (originalReturn) {
      currentGame.returnToMenu = function apexV523ReturnToMenu(...args) {
        saveCheckpoint("return-to-menu", true);
        const result = originalReturn(...args);
        updateWeekendCheckpoint(this);
        return result;
      };
    }

    currentGame._apexV523GameplayWrapped = true;
    runtime.counters.gamesPatched += 1;
    patchPlayer(currentGame.player);
    enforceSessionIntegrity(currentGame);
    return true;
  }

  function report() {
    const currentGame = runtime.game || game();
    const braking = currentGame?.player?.getStrategyTelemetry?.()?.brakingEstimate || null;
    return {
      loaded: true,
      version: VERSION,
      installed: runtime.installed,
      track: currentGame?.world?.circuit?.id || weekendReport()?.track || null,
      systems: {
        progressiveBrakePedal: true,
        throttleBrakeConflictArbitration: "assisted/sport only",
        proModeUnmodified: true,
        v23PhysicsPreserved: true,
        v34BodyFittedCollisionPreserved: true,
        v24PitFlowPreserved: true,
        pitRequestDebounceMs: PIT_DEBOUNCE_MS,
        pitServiceHardStop: true,
        tyreSelectionServiceLock: true,
        weekendSessionJournal: true,
        interruptedSessionRecovery: true,
      },
      braking,
      checkpoint: runtime.checkpoint ? {
        track: runtime.checkpoint.track,
        reason: runtime.checkpoint.reason,
        session: runtime.checkpoint.weekend?.session || null,
        savedAt: runtime.checkpoint.savedAt,
      } : null,
      counters: { ...runtime.counters },
      architecture: {
        createsRenderer: false,
        createsCanvas: false,
        createsVehicle: false,
        createsCircuit: false,
        createsAnimationLoop: false,
        externalRequests: false,
      },
      lastError: runtime.lastError || null,
    };
  }

  function install() {
    if (runtime.installed) return true;
    runtime.checkpoint = readCheckpoint();
    const currentGame = game();
    if (currentGame) patchGame(currentGame);
    const timer = setInterval(() => {
      const candidate = game();
      if (candidate) {
        runtime.game = candidate;
        patchGame(candidate);
        showRecoveryNotice(candidate);
        if (candidate._apexV523GameplayWrapped) clearInterval(timer);
      }
    }, 120);
    setTimeout(() => clearInterval(timer), 30000);
    window.addEventListener?.("beforeunload", () => saveCheckpoint("before-unload", true), { passive: true });
    window.__APEX_BUILD__ = "2026-08-03-v52.3-gameplay";
    runtime.installed = true;
    return true;
  }

  const api = Object.freeze({
    loaded: true,
    version: VERSION,
    install,
    saveCheckpoint,
    clearCheckpoint,
    getCheckpoint: () => runtime.checkpoint ? JSON.parse(JSON.stringify(runtime.checkpoint)) : null,
    report,
  });
  window.__APEX_GAMEPLAY_V52_3__ = api;
  window.__APEX_V52_3_GAMEPLAY_REPORT__ = report;
  install();
})();
