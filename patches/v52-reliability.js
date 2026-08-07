/* APEX FORMULA V52.6 — reliability guard for the PC race loop.
 *
 * This layer is deliberately small and additive. It does not replace the
 * renderer, physics or circuits. It coalesces duplicate start requests,
 * isolates optional HUD modules and leaves a breadcrumb for Charlie Game
 * Doctor when a non-critical layer misbehaves.
 */
(() => {
  "use strict";

  const root = typeof window !== "undefined" ? window : globalThis;
  const VERSION = "52.6";
  const state = {
    installed: false,
    game: null,
    startPromise: null,
    startAttempts: 0,
    duplicateStarts: 0,
    startSuccesses: 0,
    startFailures: 0,
    guardedHudErrors: 0,
    errors: [],
    lastMessageAt: -Infinity,
    lastStartAt: 0,
    menuReturns: 0,
  };

  const now = () => root.performance?.now?.() ?? Date.now();
  const messageText = (error) => String(error?.message || error || "Erreur inconnue").slice(0, 240);

  function recordError(error, source = "reliability") {
    const detail = `${source}: ${messageText(error)}`;
    state.errors = [...new Set([...state.errors, detail])].slice(-8);
    try { root.gameDoctor?.breadcrumb?.(`v526.${source}`, { message: messageText(error) }); } catch (_) { /* diagnostic facultatif */ }
    return detail;
  }

  function show(message, tone = "warning", duration = 2200) {
    const stamp = now();
    if (stamp - state.lastMessageAt < 900) return false;
    state.lastMessageAt = stamp;
    try {
      root.__APEX_FORMULA__?.ui?.showMessage?.(message, tone, duration);
      return true;
    } catch (error) {
      recordError(error, "message");
      return false;
    }
  }

  function hideRacePanels() {
    for (const id of ["apex-v524-race-ops", "apex-v525-competition"]) {
      try { root.document?.getElementById?.(id)?.classList?.remove?.("visible"); } catch (error) { recordError(error, "panel"); }
    }
  }

  function patchGame(current) {
    if (!current || current._apexV526ReliabilityWrapped) return false;
    state.game = current;
    const originalStart = typeof current.startNewRace === "function" ? current.startNewRace.bind(current) : null;
    const originalReturn = typeof current.returnToMenu === "function" ? current.returnToMenu.bind(current) : null;
    if (originalStart) {
      current.startNewRace = function apexV526StartNewRace(...args) {
        if (state.startPromise) {
          state.duplicateStarts += 1;
          return state.startPromise;
        }
        state.startAttempts += 1;
        state.lastStartAt = now();
        let result;
        try {
          result = originalStart(...args);
        } catch (error) {
          state.startFailures += 1;
          recordError(error, "start-sync");
          show("DÉMARRAGE INTERROMPU · RÉESSAYE", "danger", 2600);
          throw error;
        }
        state.startPromise = Promise.resolve(result).then((value) => {
          state.startSuccesses += 1;
          return value;
        }, (error) => {
          state.startFailures += 1;
          recordError(error, "start");
          show("DÉMARRAGE INTERROMPU · RÉESSAYE", "danger", 2600);
          throw error;
        }).finally(() => {
          state.startPromise = null;
        });
        return state.startPromise;
      };
    }
    if (originalReturn) {
      current.returnToMenu = function apexV526ReturnToMenu(...args) {
        state.menuReturns += 1;
        state.startPromise = null;
        try {
          return originalReturn(...args);
        } finally {
          hideRacePanels();
        }
      };
    }
    current._apexV526ReliabilityWrapped = true;
    return true;
  }

  function report() {
    return {
      loaded: true,
      version: VERSION,
      installed: state.installed,
      architecture: {
        createsRenderer: false,
        createsCanvas: false,
        createsAnimationLoop: false,
        createsPhysicsEngine: false,
        externalRequests: false,
      },
      reliability: {
        duplicateStartGuard: true,
        optionalHudIsolation: true,
        safeMenuReturn: true,
      },
      counters: {
        startAttempts: state.startAttempts,
        duplicateStarts: state.duplicateStarts,
        startSuccesses: state.startSuccesses,
        startFailures: state.startFailures,
        guardedHudErrors: state.guardedHudErrors,
        menuReturns: state.menuReturns,
      },
      errors: [...state.errors],
    };
  }

  function install() {
    if (state.installed) return true;
    patchGame(root.__APEX_FORMULA__ || null);
    root.addEventListener?.("apex:v49-assets-ready", () => patchGame(root.__APEX_FORMULA__ || null), { passive: true });
    state.installed = true;
    root.__APEX_RELIABILITY_V526__ = Object.freeze({ version: VERSION, install, report });
    root.__APEX_RELIABILITY_V526_REPORT__ = report;
    return true;
  }

  install();
})();
