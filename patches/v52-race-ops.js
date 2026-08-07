/* APEX FORMULA V52.4 — race operations, driving profiles and session feedback.
 *
 * This is an additive PC layer. It reuses the canonical fixed-step loop,
 * telemetry and HUD; it does not create a renderer, canvas, network request or
 * independent animation loop. The goal is to make a race easier to read and
 * more consistent to drive without changing the validated circuit assets.
 */
(() => {
  "use strict";

  const root = typeof window !== "undefined" ? window : globalThis;
  const VERSION = "52.4";
  const STORE_KEY = "apex-formula-v524-race-ops-v1";
  const TRACKS = Object.freeze(["spa", "monaco", "monza", "silverstone", "zandvoort"]);
  const MODES = Object.freeze(["assisted", "sport", "pro"]);
  const MODE_LABELS = Object.freeze({ assisted: "ASSISTÉ", sport: "SPORT", pro: "PRO" });
  const FLAG_LABELS = Object.freeze({
    green: "GREEN",
    yellow: "YELLOW",
    blue: "BLUE",
    red: "RED",
    pit: "PIT-LANE",
    chequered: "FINISH",
  });
  const state = {
    installed: false,
    game: null,
    mode: "sport",
    lastHudAt: 0,
    lastMessageAt: -Infinity,
    lastLap: 0,
    lapInvalid: false,
    offTrackTime: 0,
    cleanLaps: 0,
    bestLapMs: null,
    lastLapMs: null,
    lastDeltaMs: null,
    lastControl: "green",
    finishSignature: "",
    modeChanges: 0,
    lapSamples: 0,
    warnings: 0,
    errors: [],
  };

  const finite = (value, fallback = 0) => Number.isFinite(Number(value)) ? Number(value) : fallback;
  const optionalNumber = (value) => Number.isFinite(Number(value)) ? Number(value) : null;
  const clamp = (value, minimum = 0, maximum = 1) => Math.max(minimum, Math.min(maximum, finite(value, minimum)));
  const text = (value) => String(value ?? "").trim().toLowerCase();
  const byId = (id) => root.document?.getElementById?.(id) || null;
  const currentGame = () => root.__APEX_FORMULA__ || null;
  const now = () => root.performance?.now?.() ?? Date.now();
  const showMessage = (message, tone = "info", duration = 1500) => {
    const stamp = now();
    if (stamp - state.lastMessageAt < 650) return false;
    state.lastMessageAt = stamp;
    try { currentGame()?.ui?.showMessage?.(message, tone, duration); return true; } catch (error) { recordError(error); return false; }
  };

  function recordError(error) {
    const message = String(error?.message || error || "Erreur inconnue");
    state.errors = [...new Set([...state.errors, message])].slice(-8);
    return message;
  }

  function weekendReport() {
    try {
      return (root.__APEX_WEEKEND_V47__ || root.__APEX_V47_WEEKEND__)?.report?.() || null;
    } catch (error) {
      recordError(error);
      return null;
    }
  }

  function trackId(game = currentGame()) {
    const report = weekendReport();
    const id = text(report?.track || game?.world?.circuit?.id || "");
    return TRACKS.includes(id) ? id : "unknown";
  }

  function sessionId() {
    const report = weekendReport();
    return text(report?.session || report?.nextSession || "race") || "race";
  }

  function readStore() {
    const fallback = { schemaVersion: 1, mode: "sport", bests: {} };
    try {
      const raw = root.localStorage?.getItem?.(STORE_KEY);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw);
      if (parsed?.schemaVersion !== 1) return fallback;
      return {
        ...fallback,
        ...parsed,
        mode: MODES.includes(text(parsed.mode)) ? text(parsed.mode) : "sport",
        bests: parsed.bests && typeof parsed.bests === "object" ? parsed.bests : {},
      };
    } catch (error) {
      recordError(error);
      return fallback;
    }
  }

  function writeStore(store) {
    try {
      root.localStorage?.setItem?.(STORE_KEY, JSON.stringify({
        schemaVersion: 1,
        mode: MODES.includes(text(store?.mode)) ? text(store.mode) : state.mode,
        bests: store?.bests && typeof store.bests === "object" ? store.bests : {},
        updatedAt: Date.now(),
      }));
      return true;
    } catch (error) {
      recordError(error);
      return false;
    }
  }

  function storedBest(track = trackId(), session = sessionId()) {
    const store = readStore();
    return optionalNumber(store.bests?.[track]?.[session]);
  }

  function saveBest(milliseconds, track = trackId(), session = sessionId()) {
    const value = optionalNumber(milliseconds);
    if (value == null || value <= 0 || track === "unknown") return false;
    const store = readStore();
    const previous = optionalNumber(store.bests?.[track]?.[session]);
    if (previous != null && previous <= value) return false;
    store.bests[track] = { ...(store.bests[track] || {}), [session]: Math.round(value) };
    store.mode = state.mode;
    writeStore(store);
    state.bestLapMs = Math.round(value);
    return true;
  }

  function entrantFor(game = currentGame()) {
    return game?.entrantByVehicle?.get?.(game.player)
      || game?.race?.entrants?.find?.((entrant) => entrant?.id === "player")
      || null;
  }

  function telemetryFor(game = currentGame()) {
    const player = game?.player;
    const sources = [
      root.__APEX_V34_PHYSICS_AI__?.physics,
      root.__APEX_PHYSICS_V23__,
      root.__APEX_PHYSICS_V22__,
      root.__APEX_PHYSICS_V21__,
    ];
    let raw = {};
    for (const source of sources) {
      try {
        const reader = source?.getTelemetry || source?.telemetry;
        if (typeof reader === "function") {
          const result = reader(player);
          if (result) { raw = result; break; }
        }
      } catch (error) { recordError(error); }
    }
    if (!Object.keys(raw).length) {
      try { raw = player?.getStrategyTelemetry?.() || {}; } catch (error) { recordError(error); }
    }
    const tires = raw?.tires || raw?.tyres || {};
    const brakes = raw?.brakes || {};
    const wear = clamp(raw?.wear ?? tires.averageWear ?? player?.tyreWear, 0, 1);
    const damage = clamp(raw?.damage ?? player?.damage, 0, 100);
    const wetness = clamp(raw?.trackWetness ?? raw?.wetness ?? player?.trackWetness, 0, 1);
    return {
      raw,
      speedKmh: Math.round(Math.abs(finite(player?.speed)) * 3.6),
      compound: text(raw?.compound || raw?.tyreCompound || player?.tyreCompound || "medium") || "medium",
      tyreLife: Math.round((1 - wear) * 100),
      tyreWear: wear,
      damage,
      wetness,
      brakeFade: clamp(raw?.brakeFade ?? brakes.averageFade, 0, 1),
      inPitLane: Boolean(player?.inPitLane),
      pitState: text(player?.pitServiceState || raw?.pitServiceState || "idle"),
      wrongWay: Boolean(player?.wrongWay || player?.wrongWaySeconds > 0.25),
    };
  }

  function offTrackFor(game, telemetry) {
    const player = game?.player;
    if (!player) return false;
    if (text(player.surface) === "grass" || text(player.surface) === "gravel") return true;
    const frame = player.track?.frameAt?.(finite(player.progress), finite(player.lateral));
    if (!frame) return false;
    const lateral = finite(player.lateral);
    const width = lateral >= 0 ? finite(frame.leftWidth, 7.85) : finite(frame.rightWidth, 7.85);
    return Math.abs(lateral) > width + 0.28 || telemetry?.raw?.offTrack === true;
  }

  function controlFor(game, telemetry, offTrack) {
    const race = game?.race || {};
    const explicit = text(race.flag || race.currentFlag || game?.raceControl || game?.flag || game?.currentFlag);
    if (explicit.includes("red")) return "red";
    if (explicit.includes("blue")) return "blue";
    if (explicit.includes("yellow")) return "yellow";
    if (explicit.includes("green")) return "green";
    if (text(race.phase) === "finished") return "chequered";
    if (telemetry?.wrongWay) return "red";
    if (telemetry?.inPitLane) return "pit";
    if (offTrack || telemetry?.damage >= 70) return "yellow";
    return "green";
  }

  function adviceFor(telemetry, control) {
    if (control === "red") return { text: "DRAPEAU ROUGE · RALENTIS ET RESTE EN SÉCURITÉ", tone: "danger" };
    if (control === "yellow") return { text: "DRAPEAU JAUNE · PAS DE DÉPASSEMENT DANS LA ZONE", tone: "warning" };
    if (control === "blue") return { text: "DRAPEAU BLEU · SURVEILLE LE RIVAL PLUS RAPIDE", tone: "info" };
    if (control === "pit") return { text: "PIT-LANE · LIMITEUR ET ARRÊT AU BOX", tone: "info" };
    if (telemetry?.damage >= 68) return { text: "DÉGÂTS CRITIQUES · PRÉPARE UN ARRÊT", tone: "danger" };
    if (telemetry?.tyreLife <= 18) return { text: "GOMME CRITIQUE · BOX DÈS QUE POSSIBLE", tone: "warning" };
    if (telemetry?.brakeFade >= .2) return { text: "FREINS CHAUDS · RELÂCHE AVANT LE PROCHAIN FREINAGE", tone: "warning" };
    if (telemetry?.wetness >= .58 && telemetry.compound !== "wet") return { text: "PISTE TRÈS HUMIDE · PNEUS WET CONSEILLÉS", tone: "warning" };
    if (telemetry?.wetness >= .16 && telemetry.wetness < .58 && !["inter", "wet"].includes(telemetry.compound)) return { text: "PISTE HUMIDE · PNEUS INTER CONSEILLÉS", tone: "warning" };
    return { text: state.lapInvalid ? "TOUR INVALIDÉ · RECONSTRUIS UN TOUR PROPRE" : "TOUR PROPRE · CONCENTRE-TOI SUR LES SORTIES", tone: state.lapInvalid ? "warning" : "success" };
  }

  function ensureStyles() {
    if (byId("apex-v524-race-ops-style") || !root.document?.createElement) return;
    const style = root.document.createElement("style");
    style.id = "apex-v524-race-ops-style";
    style.textContent = `
      #apex-v524-race-ops{position:fixed;z-index:2147483631;right:18px;bottom:18px;width:min(300px,calc(100vw - 36px));display:none;padding:12px;border:1px solid rgba(41,220,255,.3);border-right:3px solid #25d9ff;background:linear-gradient(145deg,rgba(5,15,24,.95),rgba(2,6,11,.9));box-shadow:0 18px 50px rgba(0,0,0,.38),inset 0 1px rgba(255,255,255,.04);backdrop-filter:blur(16px);color:#eefaff;font-family:Inter,Arial,sans-serif;pointer-events:auto}
      #apex-v524-race-ops.visible{display:block}#apex-v524-race-ops[data-control=yellow]{border-right-color:#ffd260}#apex-v524-race-ops[data-control=red]{border-right-color:#ff596b;box-shadow:0 0 24px rgba(255,89,107,.18),0 18px 50px rgba(0,0,0,.38)}#apex-v524-race-ops[data-control=blue]{border-right-color:#74a8ff}
      .v524-head{display:flex;align-items:center;justify-content:space-between;gap:8px;border-bottom:1px solid rgba(158,216,239,.13);padding-bottom:8px}.v524-head span{color:#29dcff;font:900 8px/1 Inter,Arial,sans-serif;letter-spacing:.14em}.v524-head b{color:#7ee7ff;font:950 9px/1 Impact,Arial,sans-serif;letter-spacing:.1em}.v524-head b[data-tone=danger]{color:#ff8290}.v524-head b[data-tone=warning]{color:#ffe19a}.v524-head b[data-tone=success]{color:#86ffc2}
      .v524-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:5px;margin-top:9px}.v524-grid span{min-width:0;padding:7px 6px;border:1px solid rgba(156,216,239,.1);background:rgba(255,255,255,.025);color:#78919d;font:800 6px/1.1 Inter,Arial,sans-serif;letter-spacing:.08em}.v524-grid b{display:block;margin-top:5px;overflow:hidden;color:#effcff;font-size:9px;white-space:nowrap;text-overflow:ellipsis}
      .v524-advice{margin:9px 0 0;color:#9eb8c2;font:750 8px/1.35 Inter,Arial,sans-serif;letter-spacing:.04em}.v524-advice[data-tone=danger]{color:#ff8c9b}.v524-advice[data-tone=warning]{color:#ffe19a}.v524-advice[data-tone=success]{color:#86ffc2}.v524-mode{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:9px;padding-top:8px;border-top:1px solid rgba(158,216,239,.1);color:#78919d;font:800 7px/1 Inter,Arial,sans-serif;letter-spacing:.1em}.v524-mode button{border:1px solid rgba(41,220,255,.35);background:rgba(41,220,255,.08);color:#e9fbff;padding:6px 8px;cursor:pointer;font:900 7px/1 Inter,Arial,sans-serif;letter-spacing:.08em}.v524-mode button:hover{border-color:#29dcff;background:rgba(41,220,255,.18)}
      #apex-v50-command-centre .v524-profile{grid-column:1/-1;display:flex;align-items:center;justify-content:space-between;gap:10px;padding:12px;border:1px solid rgba(41,220,255,.22);background:linear-gradient(135deg,rgba(41,220,255,.08),rgba(255,255,255,.02));color:#8da7b3;font:800 7px/1.35 Inter,Arial,sans-serif;letter-spacing:.1em}.v524-profile strong{display:block;margin-top:4px;color:#f2fcff;font-size:13px;letter-spacing:.04em}.v524-profile button{border:1px solid rgba(41,220,255,.38);background:rgba(41,220,255,.09);color:#eafaff;padding:8px 10px;cursor:pointer;font:900 7px/1 Inter,Arial,sans-serif;letter-spacing:.1em}.v524-profile button:hover{background:rgba(41,220,255,.2)}
      @media(max-width:720px){#apex-v524-race-ops{right:8px;bottom:8px;width:calc(100vw - 16px)}}@media(prefers-reduced-motion:reduce){#apex-v524-race-ops *{transition:none!important}}
    `;
    root.document.head?.append?.(style);
  }

  function ensurePanel() {
    if (byId("apex-v524-race-ops") || !root.document?.createElement || !root.document.body) return Boolean(byId("apex-v524-race-ops"));
    ensureStyles();
    const panel = root.document.createElement("aside");
    panel.id = "apex-v524-race-ops";
    panel.setAttribute?.("aria-label", "Direction de course V52.4");
    panel.innerHTML = `
      <div class="v524-head"><span>RACE CONTROL · V52.4</span><b id="v524-control">GREEN</b></div>
      <div class="v524-grid"><span>MODE<b id="v524-mode">SPORT</b></span><span>TOUR<b id="v524-lap">— / —</b></span><span>DELTA<b id="v524-delta">—</b></span><span>VITESSE<b id="v524-speed">—</b></span><span>PROPRE<b id="v524-clean">0</b></span><span>MEILLEUR<b id="v524-best">—</b></span></div>
      <p id="v524-advice" class="v524-advice" data-tone="info" aria-live="polite">Préparation de la direction de course.</p>
      <div class="v524-mode"><span>PROFIL DE CONDUITE · F7</span><button id="v524-cycle-mode" type="button">CHANGER</button></div>`;
    root.document.body.append(panel);
    byId("v524-cycle-mode")?.addEventListener?.("click", () => cycleDrivingMode());
    return true;
  }

  function ensureCommandProfile() {
    const actions = root.document?.querySelector?.("#apex-v50-command-centre .v50-command-actions");
    if (!actions || byId("v524-command-profile")) return Boolean(byId("v524-command-profile"));
    const block = root.document.createElement("div");
    block.id = "v524-command-profile";
    block.className = "v524-profile";
    block.innerHTML = `<div><span>PROFIL DE CONDUITE · V52.4</span><strong id="v524-command-mode">${MODE_LABELS[state.mode]}</strong></div><button type="button" id="v524-command-mode-button">CHANGER · F7</button>`;
    actions.prepend?.(block);
    block.querySelector?.("button")?.addEventListener?.("click", () => cycleDrivingMode());
    return true;
  }

  function setText(id, value) {
    const node = byId(id);
    if (node && node.textContent !== String(value)) node.textContent = String(value);
  }

  function setDrivingMode(mode, announce = true) {
    const safe = MODES.includes(text(mode)) ? text(mode) : "sport";
    state.mode = safe;
    const game = currentGame();
    try {
      if (game?.settings && typeof game.settings === "object") game.settings.drivingMode = safe;
      if (game?.player) {
        game.player.driveMode = safe;
        game.player.assistMode = safe;
      }
    } catch (error) { recordError(error); }
    const store = readStore();
    store.mode = safe;
    writeStore(store);
    state.modeChanges += 1;
    setText("v524-mode", MODE_LABELS[safe]);
    setText("v524-command-mode", MODE_LABELS[safe]);
    if (announce) showMessage(`PROFIL ${MODE_LABELS[safe]} · RÉGLAGES APPLIQUÉS`, "info", 1300);
    return safe;
  }

  function cycleDrivingMode() {
    const index = MODES.indexOf(state.mode);
    return setDrivingMode(MODES[(index + 1) % MODES.length]);
  }

  function resetSessionMetrics(game = currentGame()) {
    const entrant = entrantFor(game);
    state.lastLap = Math.max(0, Math.floor(finite(entrant?.completedLaps)));
    state.lapInvalid = false;
    state.offTrackTime = 0;
    state.cleanLaps = 0;
    state.bestLapMs = storedBest(trackId(game), sessionId());
    state.lastLapMs = null;
    state.lastDeltaMs = null;
    state.lastControl = "green";
    state.finishSignature = "";
  }

  function lapValue(entrant) {
    if (!Array.isArray(entrant?.lapTimes)) return null;
    const values = entrant.lapTimes.filter((value) => Number.isFinite(Number(value)) && Number(value) > 0);
    return values.length ? Number(values[values.length - 1]) : null;
  }

  function updateLapState(game, delta) {
    if (!game?.player || text(game?.race?.phase) !== "racing") return;
    const telemetry = telemetryFor(game);
    const offTrack = offTrackFor(game, telemetry);
    const dt = clamp(delta, 0, 0.12);
    state.lapSamples += 1;
    state.offTrackTime = offTrack ? state.offTrackTime + dt : Math.max(0, state.offTrackTime - dt * 2);
    if (state.offTrackTime >= 0.55 && !state.lapInvalid) {
      state.lapInvalid = true;
      state.warnings += 1;
      showMessage("TOUR INVALIDÉ · LIMITES DE PISTE DÉPASSÉES", "warning", 1500);
    }
    const entrant = entrantFor(game);
    const completed = Math.max(0, Math.floor(finite(entrant?.completedLaps)));
    if (completed <= state.lastLap) return;
    const last = lapValue(entrant);
    state.lastLap = completed;
    state.lastLapMs = last;
    state.lastDeltaMs = last != null && state.bestLapMs != null ? last - state.bestLapMs : null;
    if (!state.lapInvalid) {
      state.cleanLaps += 1;
      if (last != null && saveBest(last, trackId(game), sessionId())) {
        showMessage(`NOUVEAU MEILLEUR TOUR · ${(last / 1000).toFixed(3)} S`, "success", 1700);
      } else {
        showMessage(`TOUR PROPRE · ${completed}`, "success", 1050);
      }
    }
    state.lapInvalid = false;
    state.offTrackTime = 0;
  }

  function finishSummary(game) {
    const phase = text(game?.race?.phase);
    if (phase !== "finished") return;
    const entrant = entrantFor(game);
    const signature = `${trackId(game)}:${sessionId()}:${finite(entrant?.completedLaps)}:${optionalNumber(entrant?.bestLapMs)}`;
    if (!signature || signature === state.finishSignature) return;
    state.finishSignature = signature;
    if (optionalNumber(entrant?.bestLapMs) != null) saveBest(entrant.bestLapMs, trackId(game), sessionId());
    showMessage(`SESSION TERMINÉE · ${state.cleanLaps} TOUR(S) PROPRE(S)`, "success", 2200);
  }

  // Les panneaux de télémétrie sont optionnels : une donnée de circuit
  // incomplète ne doit jamais interrompre la boucle physique canonique.
  function safeUpdatePanel(game = currentGame(), force = false) {
    try {
      return updatePanel(game, force);
    } catch (error) {
      recordError(error);
      state.warnings += 1;
      return false;
    }
  }

  function updatePanel(game = currentGame(), force = false) {
    const stamp = now();
    if (!force && stamp - state.lastHudAt < 90) return false;
    state.lastHudAt = stamp;
    ensurePanel();
    ensureCommandProfile();
    const panel = byId("apex-v524-race-ops");
    const active = game?.state === "race" && !!game?.race;
    panel?.classList?.toggle?.("visible", active);
    if (!active) return false;
    const telemetry = telemetryFor(game);
    const offTrack = offTrackFor(game, telemetry);
    const control = controlFor(game, telemetry, offTrack);
    const advice = adviceFor(telemetry, control);
    const entrant = entrantFor(game);
    const total = Math.max(1, Math.floor(finite(game?.race?.totalLaps, 1)));
    const lap = Math.min(total, state.lastLap + 1);
    const best = state.bestLapMs ?? storedBest(trackId(game), sessionId());
    panel?.setAttribute?.("data-control", control);
    setText("v524-control", FLAG_LABELS[control] || control.toUpperCase());
    setText("v524-mode", MODE_LABELS[state.mode]);
    setText("v524-lap", `${lap} / ${total}`);
    setText("v524-delta", state.lastDeltaMs == null ? "—" : `${state.lastDeltaMs >= 0 ? "+" : "−"}${Math.abs(state.lastDeltaMs / 1000).toFixed(3)} S`);
    setText("v524-speed", `${telemetry.speedKmh} KM/H`);
    setText("v524-clean", String(state.cleanLaps));
    setText("v524-best", best == null ? "—" : `${(best / 1000).toFixed(3)} S`);
    const controlNode = byId("v524-control");
    if (controlNode) controlNode.dataset.tone = advice.tone;
    const adviceNode = byId("v524-advice");
    if (adviceNode) { adviceNode.textContent = advice.text; adviceNode.dataset.tone = advice.tone; }
    setText("v524-command-mode", MODE_LABELS[state.mode]);
    state.lastControl = control;
    finishSummary(game);
    return true;
  }

  function patchGame(game) {
    if (!game || game._apexV524RaceOpsWrapped) return false;
    state.game = game;
    const originalStart = typeof game.startNewRace === "function" ? game.startNewRace.bind(game) : null;
    const originalFixed = typeof game.fixedUpdate === "function" ? game.fixedUpdate.bind(game) : null;
    const originalHud = typeof game.updateHUD === "function" ? game.updateHUD.bind(game) : null;
    const originalReturn = typeof game.returnToMenu === "function" ? game.returnToMenu.bind(game) : null;
    if (originalStart) {
      game.startNewRace = function apexV524StartNewRace(...args) {
        resetSessionMetrics(this);
        setDrivingMode(state.mode, false);
        return Promise.resolve(originalStart(...args)).then((result) => {
          resetSessionMetrics(this);
          safeUpdatePanel(this, true);
          return result;
        }).catch((error) => { recordError(error); throw error; });
      };
    }
    if (originalFixed) {
      game.fixedUpdate = function apexV524FixedUpdate(...args) {
        const result = originalFixed(...args);
        try {
          updateLapState(this, args[0]);
          safeUpdatePanel(this);
        } catch (error) {
          // Les métriques restent non bloquantes : la physique continue.
          recordError(error);
        }
        return result;
      };
    }
    if (originalHud) {
      game.updateHUD = function apexV524UpdateHud(...args) {
        const result = originalHud(...args);
        safeUpdatePanel(this);
        return result;
      };
    }
    if (originalReturn) {
      game.returnToMenu = function apexV524ReturnToMenu(...args) {
        const result = originalReturn(...args);
        byId("apex-v524-race-ops")?.classList?.remove?.("visible");
        resetSessionMetrics(this);
        return result;
      };
    }
    game._apexV524RaceOpsWrapped = true;
    setDrivingMode(state.mode, false);
    return true;
  }

  function report() {
    const game = state.game || currentGame();
    const telemetry = telemetryFor(game);
    return {
      loaded: true,
      version: VERSION,
      installed: state.installed,
      track: trackId(game),
      session: sessionId(),
      drivingMode: state.mode,
      gameplay: {
        profileSelector: true,
        progressiveControlsPreserved: true,
        cleanLapTracking: true,
        personalBestTracking: true,
        raceControlFeedback: true,
        telemetry,
      },
      raceControl: { state: state.lastControl, labels: { ...FLAG_LABELS } },
      sessionStats: {
        cleanLaps: state.cleanLaps,
        lastLapMs: state.lastLapMs,
        bestLapMs: state.bestLapMs,
        lastDeltaMs: state.lastDeltaMs,
        lapSamples: state.lapSamples,
      },
      architecture: {
        createsRenderer: false,
        createsCanvas: false,
        createsAnimationLoop: false,
        createsPhysicsEngine: false,
        externalRequests: false,
        mutatesCollisionGeometry: false,
      },
      counters: { modeChanges: state.modeChanges, warnings: state.warnings },
      errors: [...state.errors],
    };
  }

  function install() {
    if (state.installed) return true;
    const store = readStore();
    state.mode = MODES.includes(store.mode) ? store.mode : "sport";
    ensureStyles();
    ensurePanel();
    ensureCommandProfile();
    const game = currentGame();
    if (game) patchGame(game);
    root.addEventListener?.("keydown", (event) => {
      if (event.code === "F7" && !event.repeat) {
        event.preventDefault?.();
        cycleDrivingMode();
      }
    }, { passive: false });
    root.addEventListener?.("apex:v49-assets-ready", () => patchGame(currentGame()), { passive: true });
    state.installed = true;
    root.__APEX_RACE_OPS_V524__ = Object.freeze({ version: VERSION, install, setDrivingMode, cycleDrivingMode, update: updatePanel, report });
    root.__APEX_RACE_OPS_V524_REPORT__ = report;
    updatePanel(currentGame(), true);
    return true;
  }

  install();
})();
