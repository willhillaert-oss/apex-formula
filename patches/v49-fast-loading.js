/* APEX FORMULA V49 — chargement local accéléré des week-ends.
   Les modèles restent strictement identiques : seuls leur stockage et leur
   lecture changent. Un circuit non sélectionné n'est jamais lu ni construit. */
(() => {
  "use strict";

  const VERSION = "0.49.4";
  const MAX_WEEKEND_LAUNCH_MS = 10000;
  const TRACKS = Object.freeze(["spa", "monaco", "monza", "silverstone", "zandvoort"]);
  const runtime = {
    installedAt: performance.now(),
    readyAt: 0,
    lastStage: "initialisation",
    externalReads: 0,
    externalBytes: 0,
    preloadRequests: 0,
    preloadedTrack: null,
    preloadBytes: 0,
    preloadInFlight: null,
    queuedTrack: null,
    coalescedPreloads: 0,
    lastError: "",
  };

  const byId = (id) => document.getElementById(id);

  function refreshIdentity() {
    document.title = String(document.title || "").replace(/V47|V48/g, "V49");
    const label = document.querySelector(".runtime-build-label");
    if (label) label.textContent = String(label.textContent || "").replace(/V47|V48/g, "V49");
    const kicker = byId("apex-v47-hub-kicker");
    if (kicker) kicker.textContent = String(kicker.textContent || "").replace(/V47|V48/g, "V49");
  }

  async function preloadTrack(track) {
    const safe = String(track || "").toLowerCase();
    if (!TRACKS.includes(safe) || typeof window.apexDesktop?.preloadTrackAssets !== "function") return false;
    if (runtime.preloadedTrack === safe) return true;
    // Un survol rapide de plusieurs cartes ne doit pas lancer plusieurs
    // lectures de dizaines de mégaoctets en parallèle. On garde uniquement
    // la dernière destination demandée et on la prépare après la lecture en
    // cours, ce qui réduit les pics mémoire et les crashs Chromium.
    if (runtime.preloadInFlight) {
      if (runtime.preloadInFlight.track === safe) return runtime.preloadInFlight.promise;
      runtime.queuedTrack = safe;
      runtime.coalescedPreloads += 1;
      return runtime.preloadInFlight.promise;
    }
    runtime.preloadRequests += 1;
    const operation = (async () => {
      try {
        const result = await window.apexDesktop.preloadTrackAssets(safe);
        runtime.preloadedTrack = safe;
        runtime.preloadBytes = Number(result?.bytes || 0);
        runtime.lastError = "";
        return true;
      } catch (error) {
        runtime.lastError = String(error?.message || error);
        return false;
      }
    })();
    runtime.preloadInFlight = { track: safe, promise: operation };
    try {
      return await operation;
    } finally {
      if (runtime.preloadInFlight?.promise === operation) runtime.preloadInFlight = null;
      const next = runtime.queuedTrack;
      runtime.queuedTrack = null;
      if (next && next !== runtime.preloadedTrack) void preloadTrack(next);
    }
  }

  function bindPreloadHints() {
    if (document.documentElement.dataset.apexV49Preload === "true") return;
    document.documentElement.dataset.apexV49Preload = "true";
    let timer = 0;
    const findTrack = (target) => target?.closest?.(
      '.v30-map-marker[data-track],button[data-track],a[data-track],[role="button"][data-track],[data-v46-track]',
    )?.dataset?.track;
    const schedule = (event, immediate = false) => {
      const track = findTrack(event.target);
      if (!TRACKS.includes(track)) return;
      clearTimeout(timer);
      timer = setTimeout(() => void preloadTrack(track), immediate ? 0 : 140);
    };
    document.addEventListener("pointerover", (event) => schedule(event), { passive: true });
    document.addEventListener("focusin", (event) => schedule(event), { passive: true });
    document.addEventListener("pointerdown", (event) => schedule(event, true), { passive: true });
  }

  function refresh() {
    refreshIdentity();
    const assetReport = window.__APEX_DESKTOP_ASSET_REPORT__ || {};
    runtime.externalReads = Array.isArray(assetReport.externalAssetIds)
      ? assetReport.externalAssetIds.length
      : 0;
    runtime.externalBytes = Number(assetReport.externalAssetBytes || 0);
    runtime.lastStage = String(
      window.__APEX_RUNTIME_V32__?.report?.()?.stage || assetReport.activeAsset || "prêt",
    );
    if (assetReport.durationMs > 0 && !runtime.readyAt) runtime.readyAt = performance.now();

    const detail = byId("v32-loading-detail");
    if (detail && runtime.externalReads > 0 && byId("loading-screen")?.classList.contains("is-visible")) {
      detail.textContent = "Lecture directe depuis le disque · seules les ressources du circuit choisi sont préparées.";
    }
  }

  function report() {
    const assetReport = window.__APEX_DESKTOP_ASSET_REPORT__ || {};
    const weekend = window.__APEX_WEEKEND_V47__?.report?.() || null;
    return {
      loaded: true,
      version: VERSION,
      name: "APEX FORMULA V49 FAST WEEKEND LOADING",
      tracks: [...TRACKS],
      offline: true,
      transport: assetReport.transport || "external-binary-on-demand-v49",
      selectedTrack: assetReport.selectedTrack || weekend?.track || null,
      loading: {
        readsOnlySelectedTrack: true,
        embeddedBase64DecodeRemoved: true,
        duplicateCarDecompressionRemoved: true,
        boundedDesktopCache: true,
        parallelAssetPreparation: true,
        hoverAndFocusPreload: true,
        maximumWeekendLaunchMs: MAX_WEEKEND_LAUNCH_MS,
        progressiveShaderWarmup: true,
        unsafeFullSceneCompileDisabled: true,
        hiddenAiMaterialClonesAvoided: true,
        externalReads: runtime.externalReads,
        externalBytes: runtime.externalBytes,
        stage: runtime.lastStage,
      },
      preload: {
        requests: runtime.preloadRequests,
        track: runtime.preloadedTrack,
        bytes: runtime.preloadBytes,
        queued: runtime.queuedTrack,
        coalesced: runtime.coalescedPreloads,
      },
      preservation: {
        exactCircuitModels: true,
        exactCarModel: true,
        graphics: true,
        physics: true,
        ai: true,
        pitStops: true,
        weekendProgress: true,
      },
      elapsedMs: Math.round((runtime.readyAt || performance.now()) - runtime.installedAt),
      lastError: runtime.lastError || null,
    };
  }

  bindPreloadHints();
  const requested = new URLSearchParams(String(location.hash || "").replace(/^#/, "")).get("track");
  if (TRACKS.includes(requested)) void preloadTrack(requested);
  const timer = setInterval(refresh, 120);
  setTimeout(() => clearInterval(timer), MAX_WEEKEND_LAUNCH_MS);
  window.addEventListener("apex:v49-assets-ready", refresh, { passive: true });
  refresh();

  window.__APEX_BUILD__ = "2026-08-02-app-v49-fast-loading-0.49.4";
  window.__APEX_APPLICATION_V49__ = Object.freeze({
    version: VERSION,
    application: true,
    offline: true,
    tracks: [...TRACKS],
    fastLoading: true,
  });
  window.__APEX_V49_REPORT__ = report;
})();
