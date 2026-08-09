/* APEX FORMULA V52.10 — récupération performance PC.
 *
 * Le diagnostic Charlie signale deux pannes différentes : un FPS durablement
 * inférieur au budget et une tâche synchrone de plusieurs secondes. Ce module
 * garde le renderer et la boucle du jeu existants, désactive directement les
 * options coûteuses quand le mode AUTO n'arrive pas à le faire, et répartit la
 * réduction des décors en tranches de quelques millisecondes.
 */
(() => {
  "use strict";

  const root = typeof window !== "undefined" ? window : globalThis;
  const VERSION = "52.10";
  const MODES = Object.freeze(["fluid", "auto", "ultra"]);
  const DECOR_RE = /(?:TERRAIN|RELIEF|GRASS|PELOUSE|FOREST|FOLIAGE|VEGETATION|TREE|TRUNK|BUSH|SHRUB|HEDGE|DUNE|BUILDING|ROOF|FACADE|ARCHITECTURE|GRANDSTAND|TRIBUNE|SEATING|CROWD|SPECTATOR|HOTEL|CASINO|HARBOUR|HARBOR|YACHT|PARKING|PAVILION|HOSPITALITY|PADDOCK|SIGN|BANNER|FLAG|MARSHAL|CAMERA|LIGHT[_ -]?(?:POLE|FIXTURE|POST)|CANOPY|FOUNDATION|MOUND|TERRACE|ROOFTOP|SKYLIGHT|HVAC|CONCESSION|PODIUM|LANDMARK|STONE|UNDERGROWTH|MARRAM)/i;
  const KEEP_RE = /(?:TRACK|ASPHALT|TARMAC|ROAD|RUNOFF|GRAVEL|CURB|KERB|VIBREUR|EDGE|START|FINISH|GRID|PIT|PITLANE|TUNNEL|GUARDRAIL|ARMCO|FENCE|TECPRO|BARRIER|SAFER|DRAIN|GANTRY|WALL)/i;
  const state = {
    installed: false,
    game: null,
    world: null,
    mode: "auto",
    forceDirect: false,
    lowSamples: 0,
    stableSamples: 0,
    samples: 0,
    fps: null,
    p95Ms: null,
    frameEmaMs: 16.7,
    frameDurations: [],
    longFrames: 0,
    longTasks: 0,
    recoveryAttempts: 0,
    qualityErrors: 0,
    hiddenMeshes: 0,
    optimizerPending: false,
    optimizerRuns: 0,
    optimizerProcessed: 0,
    optimizerTimer: 0,
    sampleTimer: 0,
    observer: false,
    frameWrapped: false,
    startWrapped: false,
    qualityWrapped: false,
    circuitBreakerBypassed: true,
    lastAction: null,
    lastError: null,
    errors: [],
  };

  const finite = (value, fallback = null) => Number.isFinite(Number(value)) ? Number(value) : fallback;
  const text = (value) => String(value ?? "").trim().toLowerCase();
  const clock = () => finite(root.performance?.now?.(), Date.now());
  const game = () => root.__APEX_FORMULA__ || null;
  const world = () => game()?.world || state.world || null;
  const defer = (callback, delay = 0) => {
    const timer = root.setTimeout || (typeof setTimeout === "function" ? setTimeout : null);
    if (timer) return timer(callback, delay);
    callback();
    return 0;
  };

  function remember(error) {
    const message = String(error?.message || error || "Erreur inconnue");
    state.lastError = message;
    state.errors = [...new Set([...state.errors, message])].slice(-8);
    return message;
  }

  function message(textValue, tone = "warning", duration = 2600) {
    try { game()?.ui?.showMessage?.(textValue, tone, duration); } catch (error) { remember(error); }
  }

  function breadcrumb(action, details = {}) {
    state.lastAction = { action, at: Date.now(), ...details };
    try { root.gameDoctor?.breadcrumb?.(`performance.${action}`, details); } catch (_) { /* diagnostics facultatifs */ }
  }

  function readPerformance() {
    const v34 = root.__APEX_GRAPHICS_PERFORMANCE_REPORT_V34__?.performance || {};
    const v37 = root.__APEX_V37_GET_REPORT__?.()?.frames || {};
    const v39 = root.__APEX_V39_GET_REPORT__?.() || {};
    const fps = finite(v34.estimatedFps ?? v34.fps ?? v37.fps ?? v39.fps);
    const p95 = finite(v34.frameP95Ms ?? v34.p95Ms ?? v37.p95Ms ?? v39.p95Ms);
    const ownFps = state.frameEmaMs > 0 ? 1000 / state.frameEmaMs : null;
    return { fps: fps ?? ownFps, p95Ms: p95 ?? percentile(state.frameDurations, .95) };
  }

  function percentile(values, amount) {
    if (!values.length) return null;
    const sorted = [...values].sort((a, b) => a - b);
    return sorted[Math.min(sorted.length - 1, Math.max(0, Math.floor((sorted.length - 1) * amount)))];
  }

  function objectLabel(object) {
    const values = [];
    let current = object;
    let depth = 0;
    while (current && depth < 5) {
      for (const value of [current.name, current.userData?.apexNodeName, current.userData?.apexMeshName]) {
        if (value) values.push(String(value));
      }
      current = current.parent;
      depth += 1;
    }
    return values.join(" ").toUpperCase();
  }

  function isCritical(object) {
    if (!object || object.userData?.apexCarV33 || object.userData?.apexCarV34BaseVisible !== undefined) return true;
    const label = objectLabel(object);
    return !label || KEEP_RE.test(label) && !DECOR_RE.test(label);
  }

  function optimizeOptionalDecor(target) {
    const currentWorld = target || world();
    if (!currentWorld?.scene || state.optimizerPending) return false;
    const stack = [currentWorld.scene];
    state.optimizerPending = true;
    state.optimizerRuns += 1;
    const step = () => {
      const started = clock();
      let processed = 0;
      while (stack.length && processed < 64 && clock() - started < 4) {
        const object = stack.pop();
        if (!object) continue;
        processed += 1;
        for (const child of object.children || []) stack.push(child);
        if (!object.isMesh || isCritical(object)) continue;
        if (!DECOR_RE.test(objectLabel(object))) continue;
        if (object.visible !== false) state.hiddenMeshes += 1;
        object.visible = false;
        object.castShadow = false;
        object.receiveShadow = false;
        object.userData = { ...(object.userData || {}), apexV5210OptionalHidden: true };
      }
      state.optimizerProcessed += processed;
      if (stack.length) {
        state.optimizerTimer = defer(step, 0);
        return;
      }
      state.optimizerPending = false;
      state.optimizerTimer = 0;
      try {
        const effects = currentWorld.effects;
        if (effects?.points) effects.points.visible = false;
        if (effects?.marks) effects.marks.visible = false;
      } catch (error) { remember(error); }
    };
    defer(step, 0);
    return true;
  }

  function directFluidFallback(reason = "performance") {
    const currentWorld = world();
    if (!currentWorld) return false;
    state.forceDirect = true;
    state.mode = "fluid";
    state.recoveryAttempts += 1;
    root.__APEX_V5210_SKIP_DEEP_SCANS__ = true;
    try {
      currentWorld.qualityMode = "fluid";
      currentWorld.qualityCap = Math.min(finite(currentWorld.qualityCap, .72), .72);
      const renderer = currentWorld.renderer;
      const ratio = finite(renderer?.getPixelRatio?.(), 1);
      renderer?.setPixelRatio?.(Math.min(ratio, .72));
      if (renderer?.shadowMap) {
        renderer.shadowMap.enabled = false;
        renderer.shadowMap.autoUpdate = false;
        renderer.shadowMap.needsUpdate = false;
      }
      const v34 = currentWorld._v34GraphicsPerformanceState;
      if (v34) {
        v34.quality = "fluid";
        v34.dprCeiling = Math.min(finite(v34.dprCeiling, .72), .72);
        v34.pressure = Math.max(3, finite(v34.pressure, 0));
        v34.postSuspended = true;
      }
      const v28 = currentWorld._v28GraphicsState;
      if (v28?.post) v28.post.enabled = false;
      if (v28) v28.postBudget = .35;
      const v27 = currentWorld._v27GraphicsState;
      if (v27?.post) {
        v27.post.enabled = false;
        if (v27.post.target) v27.post.target.samples = 0;
      }
      const effects = currentWorld.effects;
      if (effects?.points) effects.points.visible = false;
      if (effects?.marks) effects.marks.visible = false;
      optimizeOptionalDecor(currentWorld);
      breadcrumb("direct-fluid", { reason, bypassedCircuitBreaker: true });
      message("MODE FLUIDE DE SECOURS · DÉCORS ET EFFETS RÉDUITS, PISTE/VOITURES CONSERVÉES", "warning", 3400);
      return true;
    } catch (error) {
      state.qualityErrors += 1;
      remember(error);
      breadcrumb("direct-fluid-failed", { reason });
      return false;
    }
  }

  function wrapWorld(currentWorld) {
    if (!currentWorld || state.world === currentWorld && state.qualityWrapped) return;
    state.world = currentWorld;
    if (typeof currentWorld.setQuality === "function" && !currentWorld.setQuality.apexV5210Recovery) {
      const original = currentWorld.setQuality;
      const wrapped = function apexV5210SetQuality(mode, ...args) {
        if (state.forceDirect && text(mode) === "fluid") {
          directFluidFallback("quality-request");
          return this.qualityMode;
        }
        try { return original.call(this, mode, ...args); } catch (error) { remember(error); return this.qualityMode; }
      };
      wrapped.apexV5210Recovery = true;
      currentWorld.setQuality = wrapped;
      state.qualityWrapped = true;
    }
  }

  function wrapGame(currentGame) {
    if (!currentGame) return false;
    state.game = currentGame;
    wrapWorld(currentGame.world);
    if (typeof currentGame.frame === "function" && !currentGame.frame.apexV5210Recovery) {
      const original = currentGame.frame;
      const wrapped = function apexV5210Frame(...args) {
        const started = clock();
        try { return original.apply(this, args); }
        finally {
          const duration = Math.max(0, clock() - started);
          if (duration >= 4 && duration < 1000) {
            state.frameEmaMs = state.frameEmaMs * .82 + duration * .18;
            state.frameDurations.push(duration);
            if (state.frameDurations.length > 180) state.frameDurations.splice(0, state.frameDurations.length - 180);
            if (duration > 42) state.longFrames += 1;
          }
        }
      };
      wrapped.apexV5210Recovery = true;
      currentGame.frame = wrapped;
      state.frameWrapped = true;
    }
    if (typeof currentGame.startNewRace === "function" && !currentGame.startNewRace.apexV5210Recovery) {
      const original = currentGame.startNewRace;
      const wrapped = function apexV5210StartNewRace(...args) {
        root.__APEX_V5210_SKIP_DEEP_SCANS__ = true;
        const result = original.apply(this, args);
        return result && typeof result.then === "function"
          ? result.then((value) => { wrapWorld(this.world); if (state.forceDirect) directFluidFallback("race-ready"); return value; })
          : result;
      };
      wrapped.apexV5210Recovery = true;
      currentGame.startNewRace = wrapped;
      state.startWrapped = true;
    }
    return true;
  }

  function sample() {
    const currentGame = game();
    if (!currentGame) return;
    wrapGame(currentGame);
    const values = readPerformance();
    state.fps = values.fps;
    state.p95Ms = values.p95Ms;
    state.samples += 1;
    const active = currentGame.state === "race" && ["racing", "grid", "paused"].includes(text(currentGame.race?.phase));
    if (!active || root.document?.hidden) {
      state.lowSamples = 0;
      return;
    }
    const low = (state.fps != null && state.fps < 30) || (state.p95Ms != null && state.p95Ms > 36) || state.frameEmaMs > 42;
    const stable = state.fps != null && state.fps >= 52 && (state.p95Ms == null || state.p95Ms < 23);
    if (low) {
      state.lowSamples += 1;
      state.stableSamples = 0;
      if (state.lowSamples >= 2 && !state.forceDirect) {
        directFluidFallback("low-fps");
        state.lowSamples = 0;
      }
    } else if (stable) {
      state.stableSamples += 1;
    } else {
      state.stableSamples = 0;
    }
  }

  function installLongTaskObserver() {
    if (typeof root.PerformanceObserver !== "function") return;
    try {
      const observer = new root.PerformanceObserver((list) => {
        for (const entry of list.getEntries?.() || []) if (finite(entry.duration, 0) >= 100) state.longTasks += 1;
      });
      observer.observe({ type: "longtask", buffered: true });
      state.observer = true;
    } catch (error) { remember(error); }
  }

  function report() {
    const currentWorld = world();
    const performance = readPerformance();
    return {
      loaded: true,
      version: VERSION,
      installed: state.installed,
      mode: state.mode,
      fps: performance.fps,
      p95Ms: performance.p95Ms,
      frameEmaMs: Number(state.frameEmaMs.toFixed(2)),
      samples: state.samples,
      longFrames: state.longFrames,
      longTasks: state.longTasks,
      recoveryAttempts: state.recoveryAttempts,
      qualityErrors: state.qualityErrors,
      optimizer: { pending: state.optimizerPending, runs: state.optimizerRuns, processed: state.optimizerProcessed, hiddenMeshes: state.hiddenMeshes },
      circuitBreakerBypassed: state.circuitBreakerBypassed,
      currentQuality: currentWorld?.qualityMode || state.mode,
      safeguards: {
        noSecondRenderer: true,
        noSecondCanvas: true,
        noSecondAnimationLoop: true,
        noNetwork: true,
        longTaskObserver: state.observer,
        progressiveSceneWork: true,
      },
      lastAction: state.lastAction,
      lastError: state.lastError,
      errors: [...state.errors],
    };
  }

  function install() {
    if (state.installed) return true;
    const currentGame = game();
    if (!currentGame) return false;
    root.__APEX_V5210_SKIP_DEEP_SCANS__ = true;
    state.installed = true;
    wrapGame(currentGame);
    installLongTaskObserver();
    state.sampleTimer = root.setInterval?.(sample, 1000) || 0;
    sample();
    root.__APEX_PERFORMANCE_V5210__ = Object.freeze({ version: VERSION, install, report, recover: directFluidFallback });
    root.__APEX_PERFORMANCE_V5210_REPORT__ = report;
    return true;
  }

  if (!install()) {
    let attempts = 0;
    const timer = root.setInterval?.(() => {
      attempts += 1;
      if (install() || attempts >= 240) root.clearInterval?.(timer);
    }, 250);
  }
})();
