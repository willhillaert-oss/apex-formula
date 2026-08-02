/* APEX FORMULA V45 — finition de course, stabilité et lisibilité.
   Cette couche réutilise le moteur, le renderer, la physique, les circuits et
   la boucle d'animation existants. Elle n'ajoute aucun canvas, aucune requête
   réseau et aucune seconde boucle de rendu. */
(() => {
  "use strict";

  const VERSION = "0.48.0";
  const STORAGE_KEY = "apex-formula-v45-polish-v1";
  const TRACKS = Object.freeze(["spa", "monaco", "monza", "silverstone", "zandvoort"]);
  const TRACK_NAMES = Object.freeze({
    spa: "SPA-FRANCORCHAMPS",
    monaco: "MONACO",
    monza: "MONZA",
    silverstone: "SILVERSTONE",
    zandvoort: "ZANDVOORT",
  });
  const SECTOR_MARKS = Object.freeze([1 / 3, 2 / 3]);
  const state = {
    installed: false,
    game: null,
    track: "spa",
    sectors: [null, null, null],
    lastSectors: [null, null, null],
    cumulative: 0,
    bestSectors: {},
    hudMode: "full",
    lastSnapshot: null,
    lastHudAt: 0,
    lastEngineerAt: 0,
    highlightUntil: 0,
    highlightKind: "",
    alerts: new Set(),
    sectorEvents: 0,
    bestSectorEvents: 0,
    invalidStateRecoveries: 0,
    automaticPauses: 0,
    savedWrites: 0,
    focusPausePending: false,
    lastError: "",
  };

  const finite = (value, fallback = 0) => {
    const number = Number(value);
    return Number.isFinite(number) ? number : fallback;
  };
  const clamp = (value, minimum = 0, maximum = 1) =>
    Math.max(minimum, Math.min(maximum, finite(value, minimum)));
  const game = () => window.__APEX_FORMULA__ || null;
  const isEditable = (target) =>
    !!target?.closest?.("input,select,textarea,[contenteditable]:not([contenteditable='false'])");

  function sanitizeSector(value) {
    const number = Number(value);
    return Number.isFinite(number) && number >= 1000 && number <= 900000 ? Math.round(number) : null;
  }

  function readState() {
    try {
      const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
      state.hudMode = raw.hudMode === "essential" ? "essential" : "full";
      const stored = raw.bestSectors && typeof raw.bestSectors === "object" ? raw.bestSectors : {};
      for (const track of TRACKS) {
        const values = Array.isArray(stored[track]) ? stored[track] : [];
        state.bestSectors[track] = [0, 1, 2].map((index) => sanitizeSector(values[index]));
      }
    } catch (error) {
      state.lastError = `Lecture des préférences V45 : ${error?.message || error}`;
      state.bestSectors = Object.fromEntries(TRACKS.map((track) => [track, [null, null, null]]));
    }
  }

  function writeState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        version: 1,
        hudMode: state.hudMode,
        bestSectors: state.bestSectors,
      }));
      state.savedWrites += 1;
      return true;
    } catch (error) {
      state.lastError = `Sauvegarde des préférences V45 : ${error?.message || error}`;
      return false;
    }
  }

  function getTrackId(currentGame = state.game) {
    const candidates = [
      currentGame?.world?.circuit?.id,
      currentGame?.world?.circuit?.trackId,
      currentGame?.selectedTrack,
      currentGame?.settings?.track,
      currentGame?.settings?.circuit,
      document.querySelector("#circuit-options .selected")?.dataset?.value,
    ];
    const match = candidates
      .map((value) => String(value || "").toLowerCase())
      .find((value) => TRACKS.includes(value));
    return match || "spa";
  }

  function formatTime(value) {
    const milliseconds = sanitizeSector(value);
    if (milliseconds === null) return "--:--.---";
    const minutes = Math.floor(milliseconds / 60000);
    const seconds = Math.floor((milliseconds % 60000) / 1000);
    const fraction = milliseconds % 1000;
    return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}.${String(fraction).padStart(3, "0")}`;
  }

  function formatDelta(value) {
    const delta = Number(value);
    if (!Number.isFinite(delta)) return "DELTA —";
    const sign = delta > 0 ? "+" : delta < 0 ? "−" : "±";
    return `${sign}${(Math.abs(delta) / 1000).toFixed(3)}`;
  }

  function refreshApplicationIdentity(currentGame = state.game) {
    const track = getTrackId(currentGame);
    document.title = `APEX FORMULA 2026 — ${TRACK_NAMES[track]} • V48 APPLICATION`;
    const label = document.querySelector(".runtime-build-label");
    if (label) {
      label.hidden = false;
      label.textContent = `APEX V48 • APPLICATION WINDOWS • ${TRACK_NAMES[track]} • 5 CIRCUITS`;
    }
  }

  function installStyles() {
    if (document.getElementById("apex-v45-style")) return;
    const style = document.createElement("style");
    style.id = "apex-v45-style";
    style.textContent = `
      #apex-v45-sector-panel{position:absolute;z-index:3;top:126px;left:24px;width:282px;
        padding:9px 11px 10px;border-left:2px solid #25d9ff;pointer-events:none;
        font-variant-numeric:tabular-nums;transition:opacity .18s,transform .18s}
      #apex-v45-sector-panel .v45-sector-head{display:flex;align-items:center;justify-content:space-between;
        color:#8f9ca7;font:900 8px/1 Inter,Arial,sans-serif;letter-spacing:.14em}
      #apex-v45-sector-delta{color:#cfd9dd;font-size:10px}
      #apex-v45-sector-delta.gain{color:#39ee97;text-shadow:0 0 12px #39ee9766}
      #apex-v45-sector-delta.loss{color:#ffd13b}
      #apex-v45-sector-delta.best{color:#cf80ff;text-shadow:0 0 12px #be5cff77}
      #apex-v45-sector-values{display:grid;grid-template-columns:repeat(3,1fr);gap:5px;margin-top:7px}
      #apex-v45-sector-values span{display:grid;grid-template-columns:auto 1fr;align-items:center;gap:5px;
        min-height:27px;padding:0 6px;background:#ffffff08;border:1px solid #ffffff10;
        color:#dbe5e8;font:800 9px/1 Inter,Arial,sans-serif}
      #apex-v45-sector-values i{color:#25d9ff;font-style:normal;font-size:7px}
      #apex-v45-sector-values b{text-align:right;font-size:8px}
      #leaderboard{top:224px}
      #apex-v45-hud-mode{position:relative}
      #apex-v45-hud-mode::after{content:"V";position:absolute;right:12px;color:#25d9ff}
      #apex-v45-auto-pause-note{display:none;margin:0 0 12px;padding:9px;border:1px solid #ffd13b66;
        color:#ffd13b;background:#1a1305a8;font:900 9px/1.4 Inter,Arial,sans-serif;letter-spacing:.1em}
      #apex-v45-auto-pause-note.visible{display:block}
      html.apex-v45-hud-essential #leaderboard,
      html.apex-v45-hud-essential .map-panel,
      html.apex-v45-hud-essential .ultimate-status,
      html.apex-v45-hud-essential #race-progress,
      html.apex-v45-hud-essential #v21-advanced-hud,
      html.apex-v45-hud-essential #apex-v44-hud-progress{display:none!important}
      html.apex-v45-hud-essential #apex-v45-sector-panel{top:126px}
      @media(max-width:960px){
        #apex-v45-sector-panel{top:112px;left:12px}
        #leaderboard{top:210px}
      }
      @media(max-width:680px){
        #apex-v45-sector-panel{width:222px;top:112px}
        #apex-v45-sector-values{gap:3px}
        #apex-v45-sector-values span{padding:0 4px}
        #apex-v45-sector-values b{font-size:7px}
      }
      @media(max-height:620px){#apex-v45-sector-panel{display:none}}
      @media(prefers-reduced-motion:reduce){
        #apex-v45-sector-panel,#apex-v45-sector-delta{transition:none!important}
      }
    `;
    document.head.append(style);
  }

  function ensureInterface() {
    const hud = document.getElementById("hud");
    if (hud && !document.getElementById("apex-v45-sector-panel")) {
      const panel = document.createElement("section");
      panel.id = "apex-v45-sector-panel";
      panel.className = "glass-panel";
      panel.setAttribute("aria-label", "Chronométrage par secteurs");
      panel.innerHTML = `
        <div class="v45-sector-head">
          <span>SECTEURS</span>
          <b id="apex-v45-sector-delta">DELTA —</b>
        </div>
        <div id="apex-v45-sector-values">
          <span><i>S1</i><b data-v45-sector="0">--:--.---</b></span>
          <span><i>S2</i><b data-v45-sector="1">--:--.---</b></span>
          <span><i>S3</i><b data-v45-sector="2">--:--.---</b></span>
        </div>
      `;
      hud.append(panel);
    }

    const pauseCard = document.querySelector("#pause-screen .pause-card");
    if (pauseCard && !document.getElementById("apex-v45-hud-mode")) {
      const button = document.createElement("button");
      button.id = "apex-v45-hud-mode";
      button.className = "secondary-button";
      button.type = "button";
      button.addEventListener("click", () => toggleHudMode());
      const controls = document.getElementById("pause-controls-button");
      controls?.insertAdjacentElement("afterend", button);
      if (!button.isConnected) pauseCard.append(button);

      const note = document.createElement("p");
      note.id = "apex-v45-auto-pause-note";
      note.textContent = "PAUSE AUTOMATIQUE : la fenêtre a perdu le focus. Reprends quand tu es prêt.";
      pauseCard.querySelector("#resume-button")?.insertAdjacentElement("beforebegin", note);
      if (!note.isConnected) pauseCard.prepend(note);
    }

    const controlsGrid = document.querySelector("#controls-modal .controls-grid");
    if (controlsGrid && !controlsGrid.querySelector("[data-v45-control='hud']")) {
      const row = document.createElement("div");
      row.dataset.v45Control = "hud";
      row.innerHTML = "<kbd>V</kbd><span>HUD complet / essentiel</span>";
      controlsGrid.append(row);
    }
    applyHudMode(state.hudMode, false);
    if (!document.title.includes("V48 APPLICATION") ||
      !document.querySelector(".runtime-build-label")?.textContent?.includes("APEX V48")) {
      refreshApplicationIdentity(state.game);
    }
  }

  function applyHudMode(mode, save = true) {
    state.hudMode = mode === "essential" ? "essential" : "full";
    document.documentElement.classList.toggle("apex-v45-hud-essential", state.hudMode === "essential");
    const button = document.getElementById("apex-v45-hud-mode");
    if (button) {
      button.textContent = state.hudMode === "essential" ? "HUD ESSENTIEL" : "HUD COMPLET";
      button.setAttribute("aria-pressed", state.hudMode === "essential" ? "true" : "false");
    }
    if (save) writeState();
    return state.hudMode;
  }

  function toggleHudMode() {
    const next = state.hudMode === "full" ? "essential" : "full";
    applyHudMode(next);
    state.game?.ui?.showMessage?.(
      next === "essential" ? "HUD ESSENTIEL ACTIVÉ" : "HUD COMPLET ACTIVÉ",
      "info",
      1200,
    );
    return next;
  }

  function resetSession(currentGame = state.game) {
    state.game = currentGame || state.game;
    state.track = getTrackId(currentGame);
    state.sectors = [null, null, null];
    state.lastSectors = [null, null, null];
    state.cumulative = 0;
    state.lastSnapshot = null;
    state.lastHudAt = 0;
    state.lastEngineerAt = 0;
    state.highlightUntil = 0;
    state.highlightKind = "";
    state.alerts.clear();
    ensureInterface();
    refreshApplicationIdentity(currentGame);
    updateSectorPanel(currentGame, true);
  }

  function snapshot(currentGame) {
    const player = currentGame?.player;
    const entrant = player ? currentGame?.entrantByVehicle?.get?.(player) : null;
    if (!player || !entrant) return null;
    return {
      progress: clamp(entrant.progress ?? player.progress, 0, 0.999999),
      playerProgress: clamp(player.progress, 0, 0.999999),
      lapIndex: Math.max(0, Math.floor(finite(entrant.lapIndex))),
      currentLapMs: Math.max(0, finite(entrant.currentLapMs)),
      hasCrossedStart: !!entrant.hasCrossedStart,
      finished: !!entrant.finished,
      lapTimes: Array.isArray(entrant.lapTimes) ? entrant.lapTimes : [],
      phase: String(currentGame?.race?.phase || ""),
    };
  }

  function crossedForward(before, after, target) {
    let travelled = after - before;
    if (travelled < 0) travelled += 1;
    if (travelled <= 0 || travelled > 0.12) return false;
    let distance = target - before;
    if (distance < 0) distance += 1;
    return distance > 0 && distance <= travelled;
  }

  function recordSector(index, milliseconds) {
    const sector = sanitizeSector(milliseconds);
    if (sector === null || index < 0 || index > 2) return false;
    state.sectors[index] = sector;
    state.cumulative = state.sectors
      .slice(0, index + 1)
      .reduce((total, value) => total + finite(value), 0);
    const best = state.bestSectors[state.track] || [null, null, null];
    const isBest = best[index] === null || sector < best[index];
    if (isBest) {
      best[index] = sector;
      state.bestSectors[state.track] = best;
      state.bestSectorEvents += 1;
      writeState();
    }
    state.highlightKind = isBest ? "best" : "split";
    state.highlightUntil = performance.now() + 1600;
    state.sectorEvents += 1;
    return true;
  }

  function processSectors(currentGame, before, after) {
    if (!after || after.phase !== "racing") return;
    if (!before) {
      state.lastSnapshot = after;
      return;
    }

    if (!before.hasCrossedStart && after.hasCrossedStart) {
      state.sectors = [null, null, null];
      state.cumulative = 0;
      return;
    }
    if (!after.hasCrossedStart) return;

    const resetAtLine = before.progress > 0.88 && after.progress < 0.12 &&
      after.currentLapMs + 1000 < before.currentLapMs;
    if (resetAtLine && after.lapIndex === before.lapIndex) {
      state.sectors = [null, null, null];
      state.cumulative = 0;
      state.highlightKind = "invalid";
      state.highlightUntil = performance.now() + 1600;
      return;
    }

    if (state.sectors[0] === null && crossedForward(before.progress, after.progress, SECTOR_MARKS[0])) {
      recordSector(0, after.currentLapMs);
    }
    if (state.sectors[0] !== null && state.sectors[1] === null &&
      crossedForward(before.progress, after.progress, SECTOR_MARKS[1])) {
      recordSector(1, after.currentLapMs - finite(state.sectors[0]));
    }
    if (after.lapIndex > before.lapIndex) {
      const completedLap = sanitizeSector(after.lapTimes[after.lapTimes.length - 1]);
      if (completedLap !== null && before.hasCrossedStart &&
        state.sectors[0] !== null && state.sectors[1] !== null) {
        recordSector(2, completedLap - finite(state.sectors[0]) - finite(state.sectors[1]));
      }
      state.lastSectors = [...state.sectors];
      state.sectors = [null, null, null];
      state.cumulative = 0;
    }
  }

  function referenceAt(progress) {
    const best = state.bestSectors[state.track] || [];
    if (best.some((value) => sanitizeSector(value) === null)) return null;
    const p = clamp(progress, 0, 0.999999);
    if (p < SECTOR_MARKS[0]) return best[0] * (p / SECTOR_MARKS[0]);
    if (p < SECTOR_MARKS[1]) {
      return best[0] + best[1] * ((p - SECTOR_MARKS[0]) / (SECTOR_MARKS[1] - SECTOR_MARKS[0]));
    }
    return best[0] + best[1] + best[2] * ((p - SECTOR_MARKS[1]) / (1 - SECTOR_MARKS[1]));
  }

  function liveDelta(currentGame) {
    const data = snapshot(currentGame);
    if (!data?.hasCrossedStart || data.phase !== "racing") return null;
    const reference = referenceAt(data.progress);
    if (reference === null || data.currentLapMs < 500) return null;
    return data.currentLapMs - reference;
  }

  function updateSectorPanel(currentGame = state.game, force = false) {
    const now = performance.now();
    if (!force && now - state.lastHudAt < 90) return;
    state.lastHudAt = now;
    ensureInterface();
    if (!document.title.includes("V48 APPLICATION")) refreshApplicationIdentity(currentGame);
    const best = state.bestSectors[state.track] || [null, null, null];
    document.querySelectorAll("[data-v45-sector]").forEach((node, index) => {
      node.textContent = formatTime(state.sectors[index] ?? state.lastSectors[index] ?? best[index]);
      node.parentElement?.classList.toggle("v45-current", state.sectors[index] !== null);
    });
    const deltaNode = document.getElementById("apex-v45-sector-delta");
    if (!deltaNode) return;
    const delta = liveDelta(currentGame);
    deltaNode.textContent = state.highlightKind === "invalid" && now < state.highlightUntil
      ? "TOUR INVALIDE"
      : formatDelta(delta);
    deltaNode.classList.remove("gain", "loss", "best");
    if (state.highlightKind === "best" && now < state.highlightUntil) deltaNode.classList.add("best");
    else if (Number.isFinite(delta)) deltaNode.classList.add(delta <= 0 ? "gain" : "loss");
    if (now >= state.highlightUntil) state.highlightKind = "";
  }

  function notifyOnce(id, message, tone = "warning", duration = 1900) {
    if (state.alerts.has(id)) return false;
    const now = performance.now();
    if (now - state.lastEngineerAt < 2400) return false;
    state.alerts.add(id);
    state.lastEngineerAt = now;
    state.game?.ui?.showMessage?.(message, tone, duration);
    return true;
  }

  function engineerCheck(currentGame) {
    const now = performance.now();
    if (now - state.lastEngineerAt < 500 || currentGame?.race?.phase !== "racing") return;
    const player = currentGame?.player;
    if (!player || ["servicing", "complete"].includes(player.pitServiceState)) return;
    const telemetry = player.getStrategyTelemetry?.() || {};
    const wear = clamp(telemetry.wear ?? player.tyreWear);
    const damage = clamp((telemetry.damage ?? player.damage) / 100);
    const wetness = clamp(telemetry.trackWetness ?? telemetry.wetness ?? player.trackWetness);
    const compound = String(telemetry.compound || player.tyreCompound || "medium").toLowerCase();
    const brakeTemperature = finite(
      telemetry.brakes?.averageTemperature ??
      telemetry.brakeTempC ??
      telemetry.brakeTemperature,
    );
    const brakeFade = clamp(telemetry.brakes?.averageFade ?? telemetry.brakeFade);

    if (brakeTemperature > 1060 || brakeFade > 0.20) {
      notifyOnce("brakes-critical", "FREINS EN SURCHAUFFE · RELÂCHE LE FREINAGE", "danger", 2300);
    } else if (brakeTemperature > 900 || brakeFade > 0.10) {
      notifyOnce("brakes-hot", "TEMPÉRATURE FREINS ÉLEVÉE", "warning", 1800);
    } else if (damage >= 0.68) {
      notifyOnce("damage-critical", "DÉGÂTS IMPORTANTS · ARRÊT CONSEILLÉ", "danger", 2400);
    } else if (wear >= 0.82 && !player.pitStopRequested) {
      notifyOnce("tyres-critical", "PNEUS TRÈS USÉS · DEMANDE L’ARRÊT AVEC B", "danger", 2400);
    } else if (wear >= 0.64) {
      notifyOnce("tyres-worn", "USURE PNEUS ÉLEVÉE · SURVEILLE LE GRIP", "warning", 2000);
    } else if (wetness >= 0.24 && !["inter", "wet"].includes(compound)) {
      notifyOnce("wrong-wet-tyre", "PLUIE · INTER OU WET CONSEILLÉS", "warning", 2200);
    } else if (wetness <= 0.06 && ["inter", "wet"].includes(compound)) {
      notifyOnce("wrong-dry-tyre", "PISTE SÈCHE · PNEUS SECS CONSEILLÉS", "warning", 2200);
    }
  }

  function validVector(vector) {
    return !!vector && Number.isFinite(Number(vector.x)) &&
      Number.isFinite(Number(vector.y)) && Number.isFinite(Number(vector.z));
  }

  function recoverInvalidState(currentGame) {
    const player = currentGame?.player;
    if (!player || currentGame?.race?.phase !== "racing") return false;
    if (["servicing", "complete"].includes(player.pitServiceState)) return false;
    const valid = validVector(player.position) &&
      Number.isFinite(Number(player.speed)) &&
      Number.isFinite(Number(player.heading)) &&
      Number.isFinite(Number(player.progress)) &&
      Number.isFinite(Number(player.lateral));
    if (valid) return false;
    try {
      currentGame.input?.clear?.();
      if (!Number.isFinite(Number(player.safePose?.progress))) {
        player.safePose = { progress: 0.02, lateral: 0, heading: 0 };
      }
      if (typeof player.resetToSafe === "function") player.resetToSafe();
      else player.resetTo?.(0.02, 0);
      player.speed = 0;
      player.yawRate = 0;
      const entrant = currentGame.entrantByVehicle?.get?.(player);
      if (entrant && Number.isFinite(Number(player.progress))) {
        entrant.progress = clamp(player.progress, 0, 0.999999);
        entrant.previousProgress = entrant.progress;
      }
      state.invalidStateRecoveries += 1;
      currentGame.ui?.showMessage?.("ÉTAT DE COURSE RÉCUPÉRÉ · VOITURE REMISE EN PISTE", "danger", 2600);
      return true;
    } catch (error) {
      state.lastError = `Récupération V45 : ${error?.message || error}`;
      return false;
    }
  }

  function bindLifecycle() {
    if (document.documentElement.dataset.apexV45Lifecycle === "true") return;
    document.documentElement.dataset.apexV45Lifecycle = "true";
    document.addEventListener("visibilitychange", () => {
      const currentGame = state.game || game();
      if (document.hidden && currentGame?.state === "race" && currentGame?.race?.phase === "racing") {
        currentGame.input?.clear?.();
        currentGame.togglePause?.(true);
        state.automaticPauses += 1;
        state.focusPausePending = true;
        document.getElementById("apex-v45-auto-pause-note")?.classList.add("visible");
      } else if (!document.hidden && state.focusPausePending) {
        document.getElementById("apex-v45-auto-pause-note")?.classList.add("visible");
      }
    }, { passive: true });
    document.getElementById("resume-button")?.addEventListener("click", () => {
      state.focusPausePending = false;
      document.getElementById("apex-v45-auto-pause-note")?.classList.remove("visible");
    });
    window.addEventListener("keydown", (event) => {
      if (event.code !== "KeyV" || event.repeat || isEditable(event.target)) return;
      if ((state.game || game())?.state !== "race") return;
      event.preventDefault();
      event.stopPropagation();
      toggleHudMode();
    }, true);
  }

  function patchGame(currentGame) {
    if (!currentGame || currentGame._apexV45PolishWrapped) return false;
    state.game = currentGame;

    if (typeof currentGame.startNewRace === "function") {
      const originalStart = currentGame.startNewRace.bind(currentGame);
      currentGame.startNewRace = function apexV45StartNewRace(...args) {
        const result = originalStart(...args);
        return Promise.resolve(result).then((value) => {
          resetSession(this);
          return value;
        });
      };
    }

    if (typeof currentGame.fixedUpdate === "function") {
      const originalFixed = currentGame.fixedUpdate.bind(currentGame);
      currentGame.fixedUpdate = function apexV45FixedUpdate(delta) {
        const before = snapshot(this);
        const result = originalFixed(delta);
        recoverInvalidState(this);
        const after = snapshot(this);
        if (state.track !== getTrackId(this)) resetSession(this);
        processSectors(this, before, after);
        state.lastSnapshot = after;
        engineerCheck(this);
        updateSectorPanel(this);
        return result;
      };
    }

    if (typeof currentGame.updateHUD === "function") {
      const originalHud = currentGame.updateHUD.bind(currentGame);
      currentGame.updateHUD = function apexV45UpdateHud(...args) {
        const result = originalHud(...args);
        updateSectorPanel(this);
        return result;
      };
    }

    if (typeof currentGame.returnToMenu === "function") {
      const originalReturn = currentGame.returnToMenu.bind(currentGame);
      currentGame.returnToMenu = function apexV45ReturnToMenu(...args) {
        state.alerts.clear();
        state.sectors = [null, null, null];
        state.lastSectors = [null, null, null];
        state.cumulative = 0;
        state.focusPausePending = false;
        document.getElementById("apex-v45-auto-pause-note")?.classList.remove("visible");
        const result = originalReturn(...args);
        updateSectorPanel(this, true);
        return result;
      };
    }

    currentGame._apexV45PolishWrapped = true;
    return true;
  }

  function report() {
    const currentGame = state.game || game();
    return {
      loaded: true,
      version: VERSION,
      name: "APEX FORMULA V48 APPLICATION POLISH",
      application: true,
      offline: true,
      installed: state.installed,
      track: getTrackId(currentGame),
      tracks: [...TRACKS],
      sectors: [...state.sectors],
      lastSectors: [...state.lastSectors],
      bestSectors: [...(state.bestSectors[getTrackId(currentGame)] || [])],
      hudMode: state.hudMode,
      improvements: {
        sectorTiming: true,
        liveDelta: true,
        persistentBestSectors: true,
        raceEngineerWarnings: true,
        invalidPhysicsRecovery: true,
        focusLossPause: true,
        essentialHud: true,
        desktopApplicationIdentity: true,
      },
      preservation: {
        circuits: 5,
        renderer: true,
        physics: true,
        aiBodyFittedHitboxes: true,
        pitStops: true,
        tyreStrategies: true,
        damage: true,
        fullRaceWeekend: true,
        garageAndLiveries: true,
      },
      counters: {
        sectorEvents: state.sectorEvents,
        bestSectorEvents: state.bestSectorEvents,
        invalidStateRecoveries: state.invalidStateRecoveries,
        automaticPauses: state.automaticPauses,
        savedWrites: state.savedWrites,
      },
      architecture: {
        createsCanvas: false,
        createsRenderer: false,
        createsAnimationLoop: false,
        externalRequests: false,
      },
      lastError: state.lastError || null,
    };
  }

  function install() {
    if (state.installed) return true;
    readState();
    installStyles();
    ensureInterface();
    refreshApplicationIdentity();
    bindLifecycle();
    const timer = window.setInterval(() => {
      const currentGame = game();
      if (!currentGame) return;
      state.game = currentGame;
      patchGame(currentGame);
      state.track = getTrackId(currentGame);
      ensureInterface();
      updateSectorPanel(currentGame, true);
      if (currentGame._apexV45PolishWrapped) window.clearInterval(timer);
    }, 120);
    window.setTimeout(() => window.clearInterval(timer), 30000);
    window.__APEX_BUILD__ = "2026-08-01-app-v46";
    window.__APEX_APPLICATION_V45__ = Object.freeze({
      version: VERSION,
      application: true,
      offline: true,
      tracks: [...TRACKS],
    });
    const api = Object.freeze({
      loaded: true,
      version: VERSION,
      report,
      setHudMode: applyHudMode,
      toggleHudMode,
    });
    window.__APEX_V45_POLISH__ = api;
    window.__APEX_V45_REPORT__ = report;
    state.installed = true;
    return true;
  }

  install();
})();
