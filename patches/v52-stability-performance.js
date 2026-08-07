/* APEX FORMULA V52.1 — PC stability and performance guard.
 *
 * This layer does not own the render loop. It reads the measurements already
 * produced by V34/V37/V40, clears stuck keyboard input after focus loss and
 * applies a conservative quality fallback only when AUTO is selected.
 */
(() => {
  "use strict";

  const VERSION = "0.52.6";
  const TRACKS = Object.freeze(["spa", "monaco", "monza", "silverstone", "zandvoort"]);
  const MODES = Object.freeze(["fluid", "auto", "ultra"]);
  const state = {
    installed: false,
    samples: 0,
    fps: null,
    p95Ms: null,
    lowSamples: 0,
    stableSamples: 0,
    downshifts: 0,
    upshifts: 0,
    inputClears: 0,
    lastAction: null,
    lastError: "",
    timer: 0,
    cooldownUntil: 0,
  };

  const finite = (value, fallback = null) => Number.isFinite(Number(value)) ? Number(value) : fallback;
  const game = () => window.__APEX_FORMULA__ || null;
  const world = () => game()?.world || null;
  const text = (value) => String(value ?? "").trim().toLowerCase();
  const activeRace = () => {
    const current = game();
    return current?.state === "race" && ["racing", "grid", "paused"].includes(text(current?.race?.phase));
  };

  function selectedQuality() {
    const selected = document.querySelector("#quality-options .selected,#quality-options [aria-checked='true']");
    const value = selected?.dataset?.value || world()?.qualityMode || "auto";
    return MODES.includes(text(value)) ? text(value) : "auto";
  }

  function performanceSample() {
    const v34 = window.__APEX_GRAPHICS_PERFORMANCE_REPORT_V34__?.performance || {};
    const v37 = window.__APEX_V37_GET_REPORT__?.()?.frames || {};
    const v39 = window.__APEX_V39_GET_REPORT__?.() || {};
    const fps = finite(v34.estimatedFps ?? v34.fps ?? v37.fps ?? v39.fps);
    const p95 = finite(v34.frameP95Ms ?? v34.p95Ms ?? v37.p95Ms ?? v39.p95Ms);
    return { fps, p95Ms: p95 };
  }

  function reportAction(action, reason) {
    state.lastAction = { action, reason, at: Date.now() };
    try {
      window.gameDoctor?.breadcrumb?.(`performance.${action}`, { reason, fps: state.fps, p95Ms: state.p95Ms });
    } catch (_error) { /* diagnostics never affect gameplay */ }
  }

  function setQuality(mode, reason) {
    const currentWorld = world();
    if (!currentWorld || typeof currentWorld.setQuality !== "function" || !MODES.includes(mode)) return false;
    try {
      currentWorld.setQuality(mode);
      window.__APEX_GRAPHICS_V34__?.configureQuality?.(currentWorld, mode);
      reportAction(mode === "fluid" ? "downshift" : "restore", reason);
      return text(currentWorld.qualityMode) === mode;
    } catch (error) {
      state.lastError = String(error?.message || error);
      try {
        window.gameDoctor?.capture?.("performance.quality_change_failed", state.lastError, {
          severity: "medium",
          includeState: false,
          evidence: { mode, reason },
        });
      } catch (_ignored) { /* best effort */ }
      return false;
    }
  }

  function clearInputs(reason) {
    const current = game();
    if (!current?.input?.clear) return false;
    try {
      current.input.clear();
      state.inputClears += 1;
      reportAction("input-clear", reason);
      return true;
    } catch (error) {
      state.lastError = String(error?.message || error);
      return false;
    }
  }

  function sample() {
    const current = game();
    if (!current) return;
    const sample = performanceSample();
    state.fps = sample.fps;
    state.p95Ms = sample.p95Ms;
    state.samples += 1;
    if (!activeRace() || document.hidden || selectedQuality() !== "auto") {
      state.lowSamples = 0;
      state.stableSamples = 0;
      return;
    }

    const now = Date.now();
    const low = (sample.fps != null && sample.fps < 30) || (sample.p95Ms != null && sample.p95Ms > 36);
    const stable = sample.fps != null && sample.fps >= 55 && (sample.p95Ms == null || sample.p95Ms < 22);
    if (low) {
      state.lowSamples += 1;
      state.stableSamples = 0;
      if (state.lowSamples >= 3 && now >= state.cooldownUntil && text(world()?.qualityMode) !== "fluid") {
        if (setQuality("fluid", "FPS durablement sous le budget PC")) {
          state.downshifts += 1;
          state.cooldownUntil = now + 30000;
          current.ui?.showMessage?.("MODE FLUIDE ACTIVÉ · VOITURES ET PISTE CONSERVÉES", "warning", 3200);
        }
        state.lowSamples = 0;
      }
      return;
    }
    state.lowSamples = 0;
    if (stable && text(world()?.qualityMode) === "fluid") {
      state.stableSamples += 1;
      // V40 remains the authority for the return to AUTO. We only record the
      // stable window here, avoiding two governors fighting over the renderer.
      if (state.stableSamples === 15) state.upshifts += 1;
    } else {
      state.stableSamples = 0;
    }
  }

  function report() {
    const currentWorld = world();
    return {
      loaded: true,
      version: VERSION,
      installed: state.installed,
      mode: selectedQuality(),
      quality: currentWorld?.qualityMode || "auto",
      performance: { samples: state.samples, fps: state.fps, p95Ms: state.p95Ms },
      safeguards: {
        automaticFluidFallback: true,
        fallbackOnlyInAuto: true,
        essentialScenePreserved: true,
        noSecondRenderer: true,
        noSecondCanvas: true,
        noSecondFrameLoop: true,
        noNetwork: true,
      },
      counters: {
        downshifts: state.downshifts,
        stableWindows: state.upshifts,
        inputClears: state.inputClears,
      },
      lastAction: state.lastAction,
      lastError: state.lastError || null,
      tracks: [...TRACKS],
    };
  }

  function install() {
    if (state.installed) return true;
    state.installed = true;
    window.addEventListener("blur", () => clearInputs("fenêtre PC perdue"), { passive: true });
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) clearInputs("onglet PC masqué");
      if (document.hidden) window.__APEX_V50__?.saveSnapshot?.("visibility-hidden");
    }, { passive: true });
    window.addEventListener("pagehide", () => {
      clearInputs("pagehide");
      window.__APEX_V50__?.saveSnapshot?.("pagehide");
    }, { passive: true });
    state.timer = window.setInterval(sample, 2000);
    sample();
    window.addEventListener("beforeunload", () => window.clearInterval(state.timer), { once: true, passive: true });
    window.__APEX_STABILITY_V52__ = Object.freeze({ version: VERSION, install, report, clearInputs });
    window.__APEX_STABILITY_V52_REPORT__ = report;
    return true;
  }

  if (game()) {
    install();
  } else {
    let attempts = 0;
    const installer = window.setInterval(() => {
      attempts += 1;
      if (game()) {
        install();
        window.clearInterval(installer);
      } else if (attempts >= 240) {
        window.clearInterval(installer);
      }
    }, 250);
  }
})();
