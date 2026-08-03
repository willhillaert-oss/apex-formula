/* APEX FORMULA V49 — chargement local accéléré des week-ends.
   Les modèles restent strictement identiques : seuls leur stockage et leur
   lecture changent. Un circuit non sélectionné n'est jamais lu ni construit. */
(() => {
  "use strict";

  const VERSION = "0.49.5";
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
    runtime.preloadRequests += 1;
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
  }

  function bindPreloadHints() {
    if (document.documentElement.dataset.apexV49Preload === "true") return;
    document.documentElement.dataset.apexV49Preload = "true";
    let timer = 0;
    const findTrack = (target) => {
      const item = target?.closest?.(
        '.v30-map-marker[data-track],button[data-track],a[data-track],[role="button"][data-track],[data-v46-track],[data-v52-track]',
      );
      return item?.dataset?.track || item?.dataset?.v46Track || item?.dataset?.v52Track;
    };
    const schedule = (event) => {
      const track = findTrack(event.target);
      if (!TRACKS.includes(track)) return;
      clearTimeout(timer);
      // Only the lightweight centerline/pit-line data is prepared. Large GLB
      // files are read once, at the moment the selected race actually starts.
      timer = setTimeout(() => void preloadTrack(track), 0);
    };
    document.addEventListener("pointerdown", schedule, { passive: true });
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
        hoverAndFocusPreload: false,
        selectionPreloadOnly: true,
        largeModelsDeferredUntilLaunch: true,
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

  window.__APEX_BUILD__ = "2026-08-02-app-v49-fast-loading-0.49.5";
  window.__APEX_APPLICATION_V49__ = Object.freeze({
    version: VERSION,
    application: true,
    offline: true,
    tracks: [...TRACKS],
    fastLoading: true,
  });
  window.__APEX_V49_REPORT__ = report;
})();
