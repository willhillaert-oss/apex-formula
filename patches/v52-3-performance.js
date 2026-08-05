/* APEX FORMULA V52.3 — performance, memory and rendering resilience.
   This additive layer reuses the canonical game, renderer and frame loop. It
   never changes the exact car/circuit assets, physics, collisions or visuals. */
(() => {
  "use strict";

  const VERSION = "0.52.3";
  const TRACKS = Object.freeze(["spa", "monaco", "monza", "silverstone", "zandvoort"]);
  const ESSENTIAL_CAR = /(?:BODY_(?:CHASSIS|ENGINE_COVER|ROLLHOOP|SIDEPOD)|CHASSIS|MONOCOQUE|SIDEPOD|NOSE_CONE|FRONT_WING_(?:ENDPLATE|MAINPLANE|MAIN)|REAR_WING_(?:ENDPLATE|MAINPLANE|ELEMENT)|HALO_(?:FRONT_CENTRAL_PILLAR|UPPER_LOOP)|WHEEL_(?:FL|FR|RL|RR)_TIRE)(?:_|$)/i;
  const VISUALS = new WeakMap();
  const WORLDS = new WeakSet();
  const runtime = {
    installedAt: performance.now(),
    installed: false,
    game: null,
    startPromise: null,
    rawAssetBytesBefore: 0,
    rawAssetBytesReleased: 0,
    rawAssetIdsReleased: [],
    releaseCalls: 0,
    renderListFlushes: 0,
    visualChecks: 0,
    visualRestores: 0,
    contextLost: 0,
    contextRestored: 0,
    focusResets: 0,
    hiddenPauses: 0,
    launchRecoveries: 0,
    lastLaunchMs: 0,
    lastError: "",
  };

  const finite = (value, fallback = 0) => {
    const number = Number(value);
    return Number.isFinite(number) ? number : fallback;
  };
  const game = () => window.__APEX_FORMULA__ || runtime.game || null;
  const world = (currentGame = game()) => currentGame?.world || null;
  const track = (currentGame = game()) => {
    const id = String(currentGame?.world?.circuit?.id || window.APEX_V15_SELECTED_TRACK || "").toLowerCase();
    return TRACKS.includes(id) ? id : null;
  };

  function assetMemory() {
    const store = window.__APEX_ASSETS__;
    if (!(store instanceof Map)) return { entries: 0, bytes: 0, ids: [] };
    let bytes = 0;
    const ids = [];
    for (const [id, value] of store) {
      if (!(value instanceof Uint8Array)) continue;
      bytes += value.byteLength;
      ids.push(id);
    }
    return { entries: ids.length, bytes, ids };
  }

  function rawAssetsAreSafeToRelease(currentGame = game()) {
    const report = window.__APEX_DESKTOP_ASSET_REPORT__ || {};
    return !!(
      currentGame?.world?.scene &&
      currentGame?.world?.renderer &&
      currentGame?.world?.circuit &&
      currentGame?.player?.mesh &&
      report.activeAsset == null &&
      !report.error &&
      (report.progress == null || finite(report.progress) >= 100)
    );
  }

  function releaseRawAssets(reason = "world-ready", currentGame = game()) {
    const store = window.__APEX_ASSETS__;
    if (!(store instanceof Map) || !rawAssetsAreSafeToRelease(currentGame)) return { released: [], bytes: 0, reason };
    const before = assetMemory();
    if (!runtime.rawAssetBytesBefore) runtime.rawAssetBytesBefore = before.bytes;
    const released = [];
    let bytes = 0;
    for (const [id, value] of [...store]) {
      if (!(value instanceof Uint8Array)) continue;
      bytes += value.byteLength;
      released.push(id);
      store.delete(id);
    }
    runtime.releaseCalls += 1;
    runtime.rawAssetBytesReleased += bytes;
    runtime.rawAssetIdsReleased = [...new Set([...runtime.rawAssetIdsReleased, ...released])];
    return { released, bytes, reason };
  }

  function flushRenderLists(target = world()) {
    const renderer = target?.renderer;
    if (!renderer) return false;
    try {
      renderer.renderLists?.dispose?.();
      renderer.info?.reset?.();
      runtime.renderListFlushes += 1;
      return true;
    } catch (error) {
      runtime.lastError = String(error?.message || error);
      return false;
    }
  }

  function cacheForVehicle(vehicle) {
    const root = vehicle?.mesh || vehicle?.visual?.group;
    if (!root?.traverse) return null;
    let cache = VISUALS.get(vehicle);
    if (cache?.root === root) return cache;
    const essential = [];
    root.traverse((object) => {
      if (!object?.isMesh) return;
      const name = String(object.name || object.userData?.apexNodeName || "");
      if (ESSENTIAL_CAR.test(name)) essential.push(object);
    });
    cache = { root, essential };
    VISUALS.set(vehicle, cache);
    return cache;
  }

  function restoreVisiblePath(object, stop) {
    let restored = 0;
    let current = object;
    while (current) {
      if (current.visible === false) {
        current.visible = true;
        restored += 1;
      }
      if (current === stop) break;
      current = current.parent;
    }
    return restored;
  }

  function ensureVisualIntegrity(currentGame = game()) {
    const targetWorld = currentGame?.world;
    if (!targetWorld) return 0;
    let restored = 0;
    runtime.visualChecks += 1;
    restored += restoreVisiblePath(targetWorld.scene, targetWorld.scene);
    const circuitRoot = targetWorld.circuit?.group;
    if (circuitRoot) restored += restoreVisiblePath(circuitRoot, targetWorld.scene);
    for (const vehicle of [currentGame.player, ...(currentGame.aiVehicles || [])].filter(Boolean)) {
      const cache = cacheForVehicle(vehicle);
      if (!cache) continue;
      restored += restoreVisiblePath(cache.root, cache.root);
      for (const object of cache.essential) restored += restoreVisiblePath(object, cache.root);
    }
    runtime.visualRestores += restored;
    return restored;
  }

  function resetFrameClock(currentGame = game()) {
    if (!currentGame) return false;
    currentGame.input?.clear?.();
    currentGame.accumulator = 0;
    if ("lastFrameTime" in currentGame) currentGame.lastFrameTime = performance.now();
    runtime.focusResets += 1;
    return true;
  }

  function showMessage(message, tone = "warning", duration = 2600) {
    try { game()?.ui?.showMessage?.(message, tone, duration); } catch {}
  }

  function bindRendererLifecycle(targetWorld) {
    if (!targetWorld?.renderer?.domElement || WORLDS.has(targetWorld)) return false;
    WORLDS.add(targetWorld);
    const canvas = targetWorld.renderer.domElement;
    canvas.addEventListener?.("webglcontextlost", (event) => {
      event.preventDefault?.();
      runtime.contextLost += 1;
      const currentGame = game();
      currentGame?.input?.clear?.();
      currentGame && (currentGame.accumulator = 0);
      if (currentGame?.state === "race" && currentGame.race && typeof currentGame.togglePause === "function") {
        currentGame.togglePause(true);
      }
      showMessage("MOTEUR GRAPHIQUE SUSPENDU · RESTAURATION EN COURS", "danger", 9000);
    }, { passive: false });
    canvas.addEventListener?.("webglcontextrestored", () => {
      runtime.contextRestored += 1;
      try {
        targetWorld.renderer?.resetState?.();
        targetWorld.resize?.();
        targetWorld.setQuality?.(targetWorld.qualityMode || "auto");
        flushRenderLists(targetWorld);
        ensureVisualIntegrity(game());
        window.__APEX_GRAPHICS_V49__?.scan?.(targetWorld, "context-restored-v52-3");
        resetFrameClock(game());
        showMessage("MOTEUR GRAPHIQUE RESTAURÉ · COURSE EN PAUSE", "success", 4200);
      } catch (error) {
        runtime.lastError = String(error?.message || error);
      }
    }, { passive: true });
    if (typeof targetWorld.updateCamera === "function" && !targetWorld.updateCamera.apexV523Performance) {
      const original = targetWorld.updateCamera;
      let lastCheck = 0;
      const wrapped = function apexV523PerformanceCamera(...args) {
        const result = original.apply(this, args);
        const now = performance.now();
        if (now - lastCheck >= 250) {
          lastCheck = now;
          ensureVisualIntegrity(game());
        }
        return result;
      };
      Object.defineProperty(wrapped, "apexV523Performance", { value: true });
      targetWorld.updateCamera = wrapped;
    }
    return true;
  }

  function recoverLaunch(error, currentGame = game()) {
    runtime.lastError = String(error?.message || error || "Erreur inconnue");
    runtime.launchRecoveries += 1;
    currentGame?.input?.clear?.();
    if (currentGame) currentGame.accumulator = 0;
    document.getElementById("loading-screen")?.classList?.remove?.("is-visible");
    try {
      if (currentGame?.state === "race" && typeof currentGame.returnToMenu === "function") currentGame.returnToMenu();
      else currentGame?.ui?.showMenu?.();
    } catch {}
    showMessage(`CHARGEMENT INTERROMPU · ${runtime.lastError}`, "danger", 5000);
    return false;
  }

  function patchGame(currentGame) {
    if (!currentGame || currentGame._apexV523PerformanceWrapped) return false;
    runtime.game = currentGame;
    const originalStart = typeof currentGame.startNewRace === "function" ? currentGame.startNewRace.bind(currentGame) : null;
    const originalReturn = typeof currentGame.returnToMenu === "function" ? currentGame.returnToMenu.bind(currentGame) : null;
    const originalMenuCar = typeof currentGame.createMenuCar === "function" ? currentGame.createMenuCar.bind(currentGame) : null;
    if (originalStart) {
      currentGame.startNewRace = function apexV523PerformanceStart(...args) {
        if (runtime.startPromise) return runtime.startPromise;
        const started = performance.now();
        runtime.startPromise = Promise.resolve().then(() => originalStart(...args)).then((result) => {
          runtime.lastLaunchMs = Math.max(0, Math.round(performance.now() - started));
          bindRendererLifecycle(this.world);
          flushRenderLists(this.world);
          ensureVisualIntegrity(this);
          releaseRawAssets("race-start", this);
          return result;
        }).catch((error) => {
          recoverLaunch(error, this);
          throw error;
        }).finally(() => {
          runtime.startPromise = null;
        });
        return runtime.startPromise;
      };
    }
    if (originalReturn) {
      currentGame.returnToMenu = function apexV523PerformanceReturn(...args) {
        const finish = (result) => {
          resetFrameClock(this);
          flushRenderLists(this.world);
          ensureVisualIntegrity(this);
          releaseRawAssets("return-to-menu", this);
          return result;
        };
        const result = originalReturn(...args);
        return result && typeof result.then === "function" ? result.then(finish) : finish(result);
      };
    }
    if (originalMenuCar) {
      currentGame.createMenuCar = function apexV523PerformanceMenuCar(...args) {
        const result = originalMenuCar(...args);
        ensureVisualIntegrity(this);
        return result;
      };
    }
    currentGame._apexV523PerformanceWrapped = true;
    bindRendererLifecycle(currentGame.world);
    ensureVisualIntegrity(currentGame);
    releaseRawAssets("install", currentGame);
    return true;
  }

  function report() {
    const currentGame = game();
    const targetWorld = world(currentGame);
    const assets = assetMemory();
    const scanStats = window.__APEX_V52_3_GRAPHICS_SCAN_STATS__ || {};
    const heap = performance.memory ? {
      usedMb: Math.round(performance.memory.usedJSHeapSize / 1048576),
      totalMb: Math.round(performance.memory.totalJSHeapSize / 1048576),
      limitMb: Math.round(performance.memory.jsHeapSizeLimit / 1048576),
    } : null;
    return {
      loaded: true,
      installed: runtime.installed,
      version: VERSION,
      name: "APEX FORMULA V52.3 PERFORMANCE & RESILIENCE",
      track: track(currentGame),
      loading: {
        adaptiveWeekendTimeoutMs: track(currentGame) === "zandvoort" ? 45000 : 10000,
        zandvoortFirstLaunchProtected: true,
        lastLaunchMs: runtime.lastLaunchMs,
        duplicateStartsShared: true,
        scanRequests: finite(scanStats.requests),
        immediateScans: finite(scanStats.immediate),
        deferredScans: finite(scanStats.deferred),
        cancelledRedundantScans: finite(scanStats.cancelled),
      },
      memory: {
        rawEntriesRemaining: assets.entries,
        rawBytesRemaining: assets.bytes,
        rawBytesBeforeRelease: runtime.rawAssetBytesBefore,
        rawBytesReleased: runtime.rawAssetBytesReleased,
        rawIdsReleased: [...runtime.rawAssetIdsReleased],
        releaseCalls: runtime.releaseCalls,
        renderListFlushes: runtime.renderListFlushes,
        heap,
      },
      rendering: {
        rendererReused: !!targetWorld?.renderer,
        canvasReused: !!targetWorld?.renderer?.domElement,
        visualChecks: runtime.visualChecks,
        visualRestores: runtime.visualRestores,
        carParentVisibilityGuard: true,
        circuitRootVisibilityGuard: true,
        contextLost: runtime.contextLost,
        contextRestored: runtime.contextRestored,
      },
      lifecycle: {
        focusClockResets: runtime.focusResets,
        hiddenPauses: runtime.hiddenPauses,
        launchRecoveries: runtime.launchRecoveries,
      },
      preservation: {
        exactCarAsset: true,
        exactCircuitAssets: true,
        pbrMaterials: true,
        qualityProfiles: true,
        physics: true,
        ai: true,
        collisions: true,
        pitStops: true,
        weekend: true,
      },
      architecture: {
        createsRenderer: false,
        createsCanvas: false,
        createsAnimationLoop: false,
        externalRequests: false,
      },
      lastError: runtime.lastError || null,
      elapsedMs: Math.round(performance.now() - runtime.installedAt),
    };
  }

  function install() {
    const currentGame = game();
    if (!currentGame) return false;
    patchGame(currentGame);
    bindRendererLifecycle(currentGame.world);
    runtime.installed = true;
    return true;
  }

  document.addEventListener("visibilitychange", () => {
    const currentGame = game();
    if (document.hidden) {
      currentGame?.input?.clear?.();
      if (currentGame) currentGame.accumulator = 0;
      if (currentGame?.state === "race" && currentGame.race && typeof currentGame.togglePause === "function") {
        currentGame.togglePause(true);
        runtime.hiddenPauses += 1;
      }
    } else {
      resetFrameClock(currentGame);
      ensureVisualIntegrity(currentGame);
    }
  }, { passive: true });
  window.addEventListener("focus", () => {
    resetFrameClock(game());
    ensureVisualIntegrity(game());
  }, { passive: true });
  window.addEventListener("pagehide", () => game()?.input?.clear?.(), { passive: true });

  let attempts = 0;
  const installer = window.setInterval(() => {
    attempts += 1;
    if (install() || attempts >= 225) window.clearInterval(installer);
  }, 200);
  install();

  window.__APEX_V52_3_PERFORMANCE__ = Object.freeze({
    loaded: true,
    version: VERSION,
    install,
    patchGame,
    report,
    releaseRawAssets,
    ensureVisualIntegrity,
    flushRenderLists,
    recoverLaunch,
  });
  window.__APEX_V52_3_PERFORMANCE_REPORT__ = report;
})();
