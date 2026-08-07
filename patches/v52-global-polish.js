/* APEX FORMULA V52.7 — final PC graphics recovery and runtime polish.
 *
 * The renderer remains owned by the canonical game. This layer only observes
 * its existing canvas and makes a lost WebGL context visible/recoverable,
 * which avoids the common state where only the wheels or the asphalt remain.
 */
(() => {
  "use strict";

  const root = typeof window !== "undefined" ? window : globalThis;
  const VERSION = "52.7";
  const state = {
    installed: false,
    game: null,
    canvas: null,
    canvasBindings: 0,
    contextLosses: 0,
    contextRestores: 0,
    lastError: "",
  };

  const game = () => root.__APEX_FORMULA__ || null;
  const message = (value, tone = "info", duration = 2200) => {
    try { game()?.ui?.showMessage?.(value, tone, duration); } catch (error) { state.lastError = String(error?.message || error); }
  };

  function doctor(kind, error) {
    const detail = String(error?.message || error || "").slice(0, 220);
    state.lastError = detail;
    try { root.gameDoctor?.breadcrumb?.(`v527.${kind}`, { detail }); } catch (_) { /* diagnostics facultatifs */ }
  }

  function restoreRenderer() {
    const current = game();
    const world = current?.world;
    try {
      const mode = String(world?.qualityMode || "auto").toLowerCase();
      world?.setQuality?.(mode);
      root.__APEX_GRAPHICS_V34__?.configureQuality?.(world, mode);
      root.dispatchEvent?.(new root.Event("resize"));
      message("RENDU GRAPHIQUE RÉCUPÉRÉ · QUALITÉ ADAPTATIVE ACTIVE", "success", 2400);
      return true;
    } catch (error) {
      doctor("context-restore", error);
      message("RENDU PARTIEL · PASSE EN MODE FLUIDE", "warning", 2600);
      try {
        world?.setQuality?.("fluid");
        root.__APEX_GRAPHICS_V34__?.configureQuality?.(world, "fluid");
      } catch (fallbackError) { doctor("fluid-fallback", fallbackError); }
      return false;
    }
  }

  function onContextLost(event) {
    event?.preventDefault?.();
    state.contextLosses += 1;
    doctor("context-lost", "Le contexte WebGL a été perdu.");
    try { game()?.input?.clear?.(); } catch (error) { doctor("input-clear", error); }
    message("GPU EN RÉCUPÉRATION · LA COURSE EST CONSERVÉE", "danger", 3200);
  }

  function onContextRestored() {
    state.contextRestores += 1;
    restoreRenderer();
  }

  function bindCanvas() {
    const canvas = game()?.world?.renderer?.domElement || root.document?.querySelector?.("#webgl-container canvas");
    if (!canvas || canvas === state.canvas || typeof canvas.addEventListener !== "function") return false;
    state.canvas = canvas;
    state.canvasBindings += 1;
    canvas.addEventListener("webglcontextlost", onContextLost, { passive: false });
    canvas.addEventListener("webglcontextrestored", onContextRestored, { passive: true });
    return true;
  }

  function patch(current) {
    if (!current || current._apexV527GlobalPolishWrapped) return false;
    state.game = current;
    const originalFixed = typeof current.fixedUpdate === "function" ? current.fixedUpdate.bind(current) : null;
    if (originalFixed) {
      current.fixedUpdate = function apexV527FixedUpdate(...args) {
        bindCanvas();
        return originalFixed(...args);
      };
    }
    current._apexV527GlobalPolishWrapped = true;
    bindCanvas();
    return true;
  }

  function report() {
    const current = state.game || game();
    return {
      loaded: true,
      version: VERSION,
      installed: state.installed,
      track: current?.world?.circuit?.id || null,
      graphicsRecovery: {
        existingCanvasObserved: true,
        webglContextRecovery: true,
        fluidFallbackOnRestoreFailure: true,
        canvasBindings: state.canvasBindings,
        contextLosses: state.contextLosses,
        contextRestores: state.contextRestores,
      },
      architecture: {
        createsRenderer: false,
        createsCanvas: false,
        createsAnimationLoop: false,
        createsPhysicsEngine: false,
        externalRequests: false,
      },
      lastError: state.lastError || null,
    };
  }

  function install() {
    if (state.installed) return true;
    state.installed = true;
    patch(game());
    root.addEventListener?.("apex:v49-assets-ready", () => patch(game()), { passive: true });
    root.__APEX_GLOBAL_POLISH_V527__ = Object.freeze({ version: VERSION, install, report });
    root.__APEX_GLOBAL_POLISH_V527_REPORT__ = report;
    return true;
  }

  install();
})();
