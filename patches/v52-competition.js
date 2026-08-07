/* APEX FORMULA V52.5 — competition feedback and session performance.
 *
 * The layer adds racecraft information without touching the canonical physics
 * or the circuit files: rival gaps, sector state, session objectives and a
 * persistent performance grade are read from the existing race state.
 */
(() => {
  "use strict";

  const root = typeof window !== "undefined" ? window : globalThis;
  const VERSION = "52.5";
  const STORE_KEY = "apex-formula-v525-competition-v1";
  const TRACKS = Object.freeze(["spa", "monaco", "monza", "silverstone", "zandvoort"]);
  const state = {
    installed: false,
    game: null,
    lastHudAt: 0,
    lastSessionKey: "",
    lastLap: 0,
    cleanLaps: 0,
    score: 60,
    bestScore: 0,
    lastGrade: "C",
    lastSector: null,
    lastSectorMs: null,
    errors: [],
    updates: 0,
    strategyCalls: 0,
    storeCache: null,
    pendingStore: null,
    lastStoreWriteAt: -Infinity,
    storeWrites: 0,
  };

  const finite = (value, fallback = 0) => Number.isFinite(Number(value)) ? Number(value) : fallback;
  const optional = (value) => Number.isFinite(Number(value)) ? Number(value) : null;
  const clamp = (value, minimum = 0, maximum = 1) => Math.max(minimum, Math.min(maximum, finite(value, minimum)));
  const text = (value) => String(value ?? "").trim().toLowerCase();
  const byId = (id) => root.document?.getElementById?.(id) || null;
  const game = () => root.__APEX_FORMULA__ || null;
  const now = () => root.performance?.now?.() ?? Date.now();
  const recordError = (error) => {
    const message = String(error?.message || error || "Erreur inconnue");
    state.errors = [...new Set([...state.errors, message])].slice(-8);
    return message;
  };
  const message = (value, tone = "info", duration = 1500) => {
    try { game()?.ui?.showMessage?.(value, tone, duration); return true; } catch (error) { recordError(error); return false; }
  };

  function report() {
    try { return (root.__APEX_WEEKEND_V47__ || root.__APEX_V47_WEEKEND__)?.report?.() || null; } catch (error) { recordError(error); return null; }
  }

  function trackId(current = game()) {
    const id = text(report()?.track || current?.world?.circuit?.id || "");
    return TRACKS.includes(id) ? id : "unknown";
  }

  function sessionId() {
    return text(report()?.session || report()?.nextSession || "race") || "race";
  }

  function readStore() {
    const fallback = { schemaVersion: 1, scores: {} };
    if (state.storeCache) return state.storeCache;
    try {
      const raw = root.localStorage?.getItem?.(STORE_KEY);
      const parsed = raw ? JSON.parse(raw) : null;
      if (parsed?.schemaVersion !== 1 || !parsed.scores || typeof parsed.scores !== "object") {
        state.storeCache = fallback;
        return state.storeCache;
      }
      state.storeCache = { schemaVersion: 1, scores: parsed.scores };
      return state.storeCache;
    } catch (error) { recordError(error); state.storeCache = fallback; return state.storeCache; }
  }

  function writeStore(store) {
    try {
      const payload = { schemaVersion: 1, scores: store?.scores || {}, updatedAt: Date.now() };
      root.localStorage?.setItem?.(STORE_KEY, JSON.stringify(payload));
      state.storeCache = { schemaVersion: 1, scores: payload.scores };
      state.pendingStore = null;
      state.lastStoreWriteAt = now();
      state.storeWrites += 1;
      return true;
    } catch (error) { recordError(error); return false; }
  }

  // localStorage est synchrone : on conserve le meilleur score en mémoire et
  // on ne bloque l'interface qu'au plus une fois par seconde.
  function flushStore() {
    if (!state.pendingStore) return false;
    return writeStore(state.pendingStore);
  }

  function queueStore(store) {
    state.pendingStore = store;
    const stamp = now();
    if (stamp - state.lastStoreWriteAt >= 1000 || state.score >= 100) flushStore();
  }

  function progressOf(entrant) {
    return finite(entrant?.completedLaps) + finite(entrant?.vehicle?.progress, finite(entrant?.progress));
  }

  function orderedEntrants(current = game()) {
    return [...(current?.race?.entrants || [])].filter(Boolean).sort((a, b) => progressOf(b) - progressOf(a));
  }

  function playerEntrant(current = game()) {
    return current?.entrantByVehicle?.get?.(current.player) || current?.race?.entrants?.find?.((entrant) => entrant?.id === "player") || null;
  }

  function telemetry(current = game()) {
    const player = current?.player;
    const sources = [root.__APEX_V34_PHYSICS_AI__?.physics, root.__APEX_PHYSICS_V23__, root.__APEX_PHYSICS_V22__, root.__APEX_PHYSICS_V21__];
    let raw = {};
    for (const source of sources) {
      try {
        const reader = source?.getTelemetry || source?.telemetry;
        const result = typeof reader === "function" ? reader(player) : null;
        if (result) { raw = result; break; }
      } catch (error) { recordError(error); }
    }
    const tyres = raw?.tires || raw?.tyres || {};
    return {
      raw,
      damage: clamp(raw?.damage ?? player?.damage, 0, 100),
      wear: clamp(raw?.wear ?? tyres.averageWear ?? player?.tyreWear, 0, 1),
      speedKmh: Math.round(Math.abs(finite(player?.speed)) * 3.6),
      wetness: clamp(raw?.trackWetness ?? raw?.wetness ?? player?.trackWetness, 0, 1),
      pit: Boolean(player?.inPitLane),
    };
  }

  function formatGap(seconds) {
    if (!Number.isFinite(Number(seconds))) return "—";
    return `${seconds >= 0 ? "+" : "−"}${Math.abs(Number(seconds)).toFixed(3)} S`;
  }

  function gapSeconds(current, other, entrant) {
    const direct = optional(other?.gapMs ?? other?.gapToPlayerMs ?? other?.timeGapMs ?? other?.raceGapMs);
    if (direct != null) return Math.abs(direct) / 1000;
    const ownTime = optional(entrant?.raceTimeMs ?? entrant?.elapsedMs ?? entrant?.totalTimeMs);
    const otherTime = optional(other?.raceTimeMs ?? other?.elapsedMs ?? other?.totalTimeMs);
    if (ownTime != null && otherTime != null) return Math.abs(otherTime - ownTime) / 1000;
    const distance = Math.abs(progressOf(other) - progressOf(entrant));
    const length = Math.max(100, finite(current?.world?.circuit?.length, 7000));
    const speed = Math.max(12, Math.abs(finite(current?.player?.speed, 25)));
    return distance * length / speed;
  }

  function sectorState(current, entrant) {
    const player = current?.player;
    const raw = telemetry(current).raw;
    const index = optional(player?.sector ?? player?.currentSector ?? current?.race?.sector ?? raw?.sector);
    const sector = index == null ? null : Math.max(1, Math.min(3, Math.floor(index)));
    const last = optional(player?.lastSectorMs ?? raw?.lastSectorMs ?? entrant?.sectorTimes?.[sector - 1]);
    const best = optional(player?.bestSectorMs ?? raw?.bestSectorMs ?? entrant?.bestSectorTimes?.[sector - 1]);
    state.lastSector = sector;
    state.lastSectorMs = last;
    return { sector, lastMs: last, bestMs: best, deltaMs: last != null && best != null ? last - best : null };
  }

  function objective(current, cleanLaps, score) {
    const id = sessionId();
    if (/^q|sq/.test(id)) return `QUALIFICATION · MEILLEUR TOUR · NOTE ${gradeFor(score)}`;
    if (id === "race" || id === "sprint") return `COURSE · RYTHME + GOMME · ${cleanLaps} TOUR(S) PROPRE(S)`;
    return `ESSAIS · 3 TOURS PROPRES · ${Math.min(3, cleanLaps)}/3`;
  }

  function gradeFor(score) {
    if (score >= 90) return "A";
    if (score >= 78) return "B";
    if (score >= 62) return "C";
    if (score >= 45) return "D";
    return "E";
  }

  function computeScore(current, cleanLaps) {
    const info = telemetry(current);
    const entrant = playerEntrant(current);
    const best = optional(entrant?.bestLapMs);
    let score = 58 + Math.min(24, cleanLaps * 8);
    score -= info.damage * .32;
    score -= info.wear * 7;
    if (best != null && best > 0) score += 10;
    if (info.pit) score += 2;
    return Math.round(clamp(score, 0, 100));
  }

  function reset(current = game()) {
    state.lastSessionKey = `${trackId(current)}:${sessionId()}`;
    state.lastLap = Math.max(0, Math.floor(finite(playerEntrant(current)?.completedLaps)));
    state.cleanLaps = 0;
    state.score = 60;
    state.lastGrade = "C";
    state.lastSector = null;
    state.lastSectorMs = null;
  }

  function ensureStyles() {
    if (byId("apex-v525-competition-style") || !root.document?.createElement) return;
    const style = root.document.createElement("style");
    style.id = "apex-v525-competition-style";
    style.textContent = `
      #apex-v525-competition{margin-top:9px;padding-top:9px;border-top:1px solid rgba(158,216,239,.1);color:#9eb8c2;font:800 7px/1.35 Inter,Arial,sans-serif;letter-spacing:.06em}#apex-v525-competition .v525-title{display:flex;justify-content:space-between;gap:8px;color:#29dcff;font-size:7px;letter-spacing:.12em}#apex-v525-competition .v525-title b{color:#86ffc2}#apex-v525-competition .v525-row{display:grid;grid-template-columns:1fr 1fr 1fr;gap:5px;margin-top:7px}#apex-v525-competition .v525-row span{padding:6px;border:1px solid rgba(156,216,239,.1);background:rgba(255,255,255,.02);color:#78919d;font-size:6px}#apex-v525-competition .v525-row b{display:block;margin-top:4px;color:#f0fbff;font-size:8px}#apex-v525-competition .v525-objective{margin:7px 0 0;color:#c2d9e0;font-size:7px;line-height:1.4}#apex-v525-competition .v525-call{width:100%;margin-top:7px;border:1px solid rgba(55,237,154,.36);background:rgba(55,237,154,.07);color:#caffdf;padding:6px;cursor:pointer;font:900 7px/1 Inter,Arial,sans-serif;letter-spacing:.08em}#apex-v525-competition .v525-call:hover{background:rgba(55,237,154,.16)}@media(max-width:720px){#apex-v525-competition .v525-row{grid-template-columns:1fr 1fr}}
    `;
    root.document.head?.append?.(style);
  }

  function ensureBlock() {
    if (byId("apex-v525-competition")) return true;
    const host = byId("apex-v524-race-ops") || root.document?.body;
    if (!host || !root.document?.createElement) return false;
    ensureStyles();
    const block = root.document.createElement("section");
    block.id = "apex-v525-competition";
    block.innerHTML = `<div class="v525-title"><span>COMPETITION · V52.5</span><b id="v525-grade">NOTE C</b></div><div class="v525-row"><span>DEVANT<b id="v525-ahead">—</b></span><span>ÉCART<b id="v525-gap">—</b></span><span>SECTEUR<b id="v525-sector">—</b></span></div><p class="v525-objective" id="v525-objective">Préparation de l’objectif.</p><button class="v525-call" id="v525-strategy-call" type="button">APPELER L’INGÉNIEUR · F6</button>`;
    host.append?.(block);
    byId("v525-strategy-call")?.addEventListener?.("click", callEngineer);
    return true;
  }

  function callEngineer() {
    if (game()?.state !== "race") return false;
    state.strategyCalls += 1;
    const result = root.__APEX_V50__?.applyStrategy?.({ requestPit: true });
    if (!result) message("INGÉNIEUR · STRATÉGIE STABLE, RESTE EN PISTE", "info", 1600);
    return true;
  }

  function setText(id, value) {
    const node = byId(id);
    if (node && node.textContent !== String(value)) node.textContent = String(value);
  }

  function update(current = game(), force = false) {
    const stamp = now();
    if (!force && stamp - state.lastHudAt < 100) return false;
    state.lastHudAt = stamp;
    ensureBlock();
    const block = byId("apex-v525-competition");
    const active = current?.state === "race" && !!current?.race;
    block?.classList?.toggle?.("visible", active);
    if (!active) return false;
    const entrant = playerEntrant(current);
    const ordered = orderedEntrants(current);
    const position = Math.max(0, ordered.indexOf(entrant));
    const ahead = position > 0 ? ordered[position - 1] : null;
    const gap = ahead ? gapSeconds(current, ahead, entrant) : null;
    const sector = sectorState(current, entrant);
    const completed = Math.max(0, Math.floor(finite(entrant?.completedLaps)));
    const v524 = (() => {
      try { return root.__APEX_RACE_OPS_V524_REPORT__?.() || null; } catch (error) { recordError(error); return null; }
    })();
    if (Number.isFinite(Number(v524?.sessionStats?.cleanLaps))) {
      state.cleanLaps = Math.max(0, Math.floor(Number(v524.sessionStats.cleanLaps)));
      state.lastLap = Math.max(state.lastLap, completed);
    } else if (completed > state.lastLap) {
      state.cleanLaps += 1;
      state.lastLap = completed;
    }
    state.score = computeScore(current, state.cleanLaps);
    state.lastGrade = gradeFor(state.score);
    const scoreStore = readStore();
    const key = `${trackId(current)}:${sessionId()}`;
    const previous = optional(scoreStore.scores?.[key]);
    if (state.score > (previous || 0)) {
      scoreStore.scores[key] = state.score;
      state.bestScore = Math.max(state.bestScore, state.score);
      queueStore(scoreStore);
    } else state.bestScore = previous || state.score;
    setText("v525-grade", `NOTE ${state.lastGrade} · ${state.score}/100`);
    setText("v525-ahead", ahead ? `P${position}` : "LEADER");
    setText("v525-gap", ahead ? formatGap(gap) : "—");
    setText("v525-sector", sector.sector == null ? "—" : `S${sector.sector}${sector.deltaMs == null ? "" : ` ${sector.deltaMs >= 0 ? "+" : "−"}${Math.abs(sector.deltaMs / 1000).toFixed(3)}`}`);
    setText("v525-objective", objective(current, state.cleanLaps, state.score));
    state.updates += 1;
    return true;
  }

  // Le feedback compétition ne doit jamais pouvoir casser une course si un
  // entrant ou une mesure arrive momentanément incomplet.
  function safeUpdate(current = game(), force = false) {
    try {
      return update(current, force);
    } catch (error) {
      recordError(error);
      return false;
    }
  }

  function patch(current) {
    if (!current || current._apexV525CompetitionWrapped) return false;
    state.game = current;
    const originalStart = typeof current.startNewRace === "function" ? current.startNewRace.bind(current) : null;
    const originalFixed = typeof current.fixedUpdate === "function" ? current.fixedUpdate.bind(current) : null;
    const originalHud = typeof current.updateHUD === "function" ? current.updateHUD.bind(current) : null;
    const originalReturn = typeof current.returnToMenu === "function" ? current.returnToMenu.bind(current) : null;
    if (originalStart) current.startNewRace = function apexV525Start(...args) { flushStore(); reset(this); return Promise.resolve(originalStart(...args)).then((result) => { reset(this); safeUpdate(this, true); return result; }); };
    if (originalFixed) current.fixedUpdate = function apexV525Fixed(...args) { const result = originalFixed(...args); safeUpdate(this); return result; };
    if (originalHud) current.updateHUD = function apexV525Hud(...args) { const result = originalHud(...args); safeUpdate(this); return result; };
    if (originalReturn) current.returnToMenu = function apexV525Return(...args) { const result = originalReturn(...args); flushStore(); byId("apex-v525-competition")?.classList?.remove?.("visible"); reset(this); return result; };
    current._apexV525CompetitionWrapped = true;
    reset(current);
    return true;
  }

  function apiReport() {
    return {
      loaded: true,
      version: VERSION,
      installed: state.installed,
      track: trackId(state.game || game()),
      session: sessionId(),
      competition: {
        rivalGap: true,
        sectorFeedback: true,
        sessionObjectives: true,
        persistentPerformanceGrade: true,
        strategyShortcut: "F6",
      },
      score: { current: state.score, best: state.bestScore, grade: state.lastGrade, cleanLaps: state.cleanLaps },
      architecture: { createsRenderer: false, createsCanvas: false, createsAnimationLoop: false, createsPhysicsEngine: false, externalRequests: false },
      storage: { debouncedWrites: true, pending: Boolean(state.pendingStore), writes: state.storeWrites },
      counters: { updates: state.updates, strategyCalls: state.strategyCalls },
      errors: [...state.errors],
    };
  }

  function install() {
    if (state.installed) return true;
    ensureStyles();
    ensureBlock();
    const current = game();
    if (current) patch(current);
    root.addEventListener?.("keydown", (event) => {
      if (event.code === "F6" && !event.repeat) { event.preventDefault?.(); callEngineer(); }
    }, { passive: false });
    root.addEventListener?.("apex:v49-assets-ready", () => patch(game()), { passive: true });
    state.installed = true;
    root.__APEX_COMPETITION_V525__ = Object.freeze({ version: VERSION, install, update, callEngineer, report: apiReport });
    root.__APEX_COMPETITION_V525_REPORT__ = apiReport;
    safeUpdate(game(), true);
    return true;
  }

  install();
})();
