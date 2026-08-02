/* APEX FORMULA V50 — integrated race experience.
   One additive layer over the proven V49 engine: atomic launches, adaptive AI,
   progressive keyboard braking, dynamic strategy, race HUD, command centre
   and corruption-resistant snapshots. No renderer, canvas, network request or
   independent frame loop is created. */
(() => {
  "use strict";

  const VERSION = "0.50.0";
  const STORE_KEY = "apex-formula-v50-system-v1";
  const BACKUP_KEY = `${STORE_KEY}-backup`;
  const TRACKS = Object.freeze(["spa", "monaco", "monza", "silverstone", "zandvoort"]);
  const TRACK_NAMES = Object.freeze({
    spa: "SPA-FRANCORCHAMPS",
    monaco: "MONACO",
    monza: "MONZA",
    silverstone: "SILVERSTONE",
    zandvoort: "ZANDVOORT",
  });
  const TYRE_LABELS = Object.freeze({ soft: "SOFT", medium: "MEDIUM", hard: "HARD", inter: "INTER", wet: "WET" });
  const SESSION_LABELS = Object.freeze({
    fp1: "EL1", fp2: "EL2", fp3: "EL3", q1: "Q1", q2: "Q2", q3: "Q3",
    sq1: "SQ1", sq2: "SQ2", sq3: "SQ3", sprint: "SPRINT", race: "GRAND PRIX",
  });
  const runtime = {
    installed: false,
    game: null,
    store: null,
    startPromise: null,
    launchStartedAt: 0,
    lastLaunchMs: 0,
    lastLap: -1,
    lastHudAt: 0,
    lastHubSignature: "",
    lastStrategySignature: "",
    strategy: null,
    aiFactor: 0,
    aiTarget: 0,
    brakePressure: 0,
    observer: null,
    observerTimer: 0,
    counters: {
      starts: 0,
      sharedStarts: 0,
      completedLaps: 0,
      aiAdjustments: 0,
      brakeSamples: 0,
      strategyUpdates: 0,
      snapshots: 0,
      snapshotRecoveries: 0,
      uiUpdates: 0,
    },
    errors: [],
  };

  const finite = (value, fallback = 0) => Number.isFinite(Number(value)) ? Number(value) : fallback;
  const clamp = (value, minimum = 0, maximum = 1) => Math.max(minimum, Math.min(maximum, finite(value, minimum)));
  const damp = (current, target, rate, delta) => {
    const amount = 1 - Math.exp(-Math.max(0, rate) * clamp(delta, 0, 0.12));
    return finite(current, target) + (finite(target, current) - finite(current, target)) * amount;
  };
  const byId = (id) => document.getElementById(id);
  const game = () => window.__APEX_FORMULA__ || null;
  const weekendApi = () => window.__APEX_WEEKEND_V47__ || window.__APEX_V47_WEEKEND__ || null;
  const weekendReport = () => {
    try { return weekendApi()?.report?.() || null; } catch { return null; }
  };
  const weekendState = () => {
    try { return weekendApi()?.getState?.() || null; } catch { return null; }
  };
  const recordError = (error) => {
    const message = String(error?.message || error || "Erreur inconnue");
    runtime.errors.push(message);
    runtime.errors = [...new Set(runtime.errors)].slice(-12);
    return message;
  };

  function defaultStore() {
    return {
      schemaVersion: 1,
      preferences: { adaptiveAi: true, hud: "full", commandHints: true },
      launchHistory: [],
      snapshot: null,
      updatedAt: Date.now(),
    };
  }

  function hash(text) {
    let value = 2166136261;
    for (let index = 0; index < text.length; index += 1) {
      value ^= text.charCodeAt(index);
      value = Math.imul(value, 16777619);
    }
    return (value >>> 0).toString(16).padStart(8, "0");
  }

  function envelope(data) {
    const payload = JSON.stringify(data);
    return JSON.stringify({ payload, checksum: hash(payload) });
  }

  function decodeEnvelope(raw) {
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (typeof parsed?.payload !== "string" || parsed.checksum !== hash(parsed.payload)) throw new Error("Sauvegarde V50 corrompue");
    const data = JSON.parse(parsed.payload);
    if (data?.schemaVersion !== 1) throw new Error("Schéma de sauvegarde V50 incompatible");
    return data;
  }

  function loadStore() {
    const fallback = defaultStore();
    const normalize = (data) => {
      const store = { ...fallback, ...(data || {}) };
      store.preferences = { ...fallback.preferences, ...(store.preferences || {}) };
      store.launchHistory = Array.isArray(store.launchHistory) ? store.launchHistory.slice(-12) : [];
      store.snapshot = store.snapshot && typeof store.snapshot === "object" ? store.snapshot : null;
      return store;
    };
    try {
      runtime.store = normalize(decodeEnvelope(localStorage.getItem(STORE_KEY)));
      return runtime.store;
    } catch (primaryError) {
      try {
        runtime.store = normalize(decodeEnvelope(localStorage.getItem(BACKUP_KEY)));
        runtime.counters.snapshotRecoveries += 1;
        return runtime.store;
      } catch (backupError) {
        recordError(primaryError);
        recordError(backupError);
        runtime.store = fallback;
        return runtime.store;
      }
    }
  }

  function saveStore() {
    if (!runtime.store) runtime.store = defaultStore();
    runtime.store.updatedAt = Date.now();
    try {
      const previous = localStorage.getItem(STORE_KEY);
      if (previous) localStorage.setItem(BACKUP_KEY, previous);
      localStorage.setItem(STORE_KEY, envelope(runtime.store));
      return true;
    } catch (error) {
      recordError(error);
      return false;
    }
  }

  function telemetryFor(currentGame = runtime.game || game()) {
    const player = currentGame?.player;
    const candidates = [
      window.__APEX_V34_PHYSICS_AI__?.physics,
      window.__APEX_PHYSICS_V23__,
      window.__APEX_PHYSICS_V22__,
      window.__APEX_PHYSICS_V21__,
    ];
    for (const api of candidates) {
      try {
        const data = (api?.getTelemetry || api?.telemetry)?.(player);
        if (data) return data;
      } catch {}
    }
    try { return player?.getStrategyTelemetry?.() || {}; } catch { return {}; }
  }

  function entrantForPlayer(currentGame) {
    return currentGame?.entrantByVehicle?.get?.(currentGame.player)
      || currentGame?.race?.entrants?.find?.((entrant) => entrant.id === "player")
      || null;
  }

  function currentTrack(currentGame = runtime.game || game()) {
    const report = weekendReport();
    const id = report?.track || currentGame?.world?.circuit?.id || null;
    return TRACKS.includes(id) ? id : null;
  }

  function normalizedTelemetry(currentGame = runtime.game || game()) {
    const raw = telemetryFor(currentGame);
    const player = currentGame?.player;
    const tyreWear = clamp(
      raw?.tires?.averageWear ?? raw?.tyres?.averageWear ?? raw?.wear ?? player?.tyreWear,
      0,
      1,
    );
    const brakeTemperature = finite(
      raw?.brakes?.averageTemperature ?? raw?.brakeTemperature ?? raw?.brakeTempC,
      0,
    );
    const brakeFade = clamp(raw?.brakes?.averageFade ?? raw?.brakeFade, 0, 1);
    const grip = clamp(raw?.dynamics?.grip?.overall ?? raw?.grip ?? player?.tyreGrip, 0.4, 1.12);
    return {
      raw,
      compound: String(raw?.compound || raw?.tyreCompound || player?.tyreCompound || "medium").toLowerCase(),
      tyreWear,
      tyreLife: Math.round((1 - tyreWear) * 100),
      brakeTemperature,
      brakeFade,
      grip,
      wetness: clamp(raw?.trackWetness ?? player?.trackWetness, 0, 1),
      damage: clamp(finite(raw?.damage, player?.damage), 0, 100),
      speedKmh: Math.round(Math.abs(finite(player?.speed)) * 3.6),
    };
  }

  function buildSnapshot(currentGame = runtime.game || game()) {
    const report = weekendReport();
    const entrant = entrantForPlayer(currentGame);
    const telemetry = normalizedTelemetry(currentGame);
    return {
      schemaVersion: 1,
      at: Date.now(),
      track: currentTrack(currentGame),
      weekend: report ? {
        stage: report.stage,
        session: report.session,
        nextSession: report.nextSession,
        completedSessions: [...(report.completedSessions || [])],
      } : null,
      race: currentGame?.race ? {
        phase: currentGame.race.phase,
        totalLaps: finite(currentGame.race.totalLaps),
        completedLaps: finite(entrant?.completedLaps),
        bestLapMs: finite(entrant?.bestLapMs, null),
      } : null,
      car: {
        compound: telemetry.compound,
        tyreWear: telemetry.tyreWear,
        damage: telemetry.damage,
        pitRequested: !!currentGame?.player?.pitRequested,
      },
    };
  }

  function saveSnapshot(reason = "manual") {
    if (!runtime.store) loadStore();
    runtime.store.snapshot = { ...buildSnapshot(), reason };
    runtime.counters.snapshots += 1;
    return saveStore();
  }

  function tyreForConditions(telemetry, remainingLaps) {
    if (telemetry.wetness >= 0.58) return "wet";
    if (telemetry.wetness >= 0.16) return "inter";
    if (remainingLaps <= 2) return "soft";
    if (remainingLaps <= 7) return "medium";
    return "hard";
  }

  function strategyFor(currentGame = runtime.game || game()) {
    const report = weekendReport();
    const entrant = entrantForPlayer(currentGame);
    const telemetry = normalizedTelemetry(currentGame);
    const totalLaps = Math.max(1, finite(currentGame?.race?.totalLaps, weekendState()?.settings?.totalLaps || 3));
    const currentLap = Math.max(1, finite(entrant?.completedLaps) + 1);
    const remainingLaps = Math.max(0, totalLaps - currentLap + 1);
    const ideal = tyreForConditions(telemetry, remainingLaps);
    const wrongWeatherTyre = telemetry.wetness >= 0.58
      ? telemetry.compound !== "wet"
      : telemetry.wetness >= 0.16
        ? telemetry.compound !== "inter"
        : ["inter", "wet"].includes(telemetry.compound);
    const pitNow = wrongWeatherTyre || telemetry.tyreWear >= 0.78 || telemetry.damage >= 68;
    const pitSoon = !pitNow && (telemetry.tyreWear >= 0.60 || telemetry.brakeFade >= 0.17 || telemetry.damage >= 42);
    let title = "STRATÉGIE STABLE";
    let detail = `Reste en piste · ${telemetry.tyreLife}% de gomme restante.`;
    if (pitNow) {
      title = "ARRÊT IMMÉDIAT CONSEILLÉ";
      detail = wrongWeatherTyre ? "Les pneus ne correspondent plus à l’état de la piste." : telemetry.damage >= 68 ? "Répare la voiture et change de pneus." : "L’adhérence va chuter fortement.";
    } else if (pitSoon) {
      title = "PRÉPARE L’ARRÊT";
      detail = telemetry.brakeFade >= 0.17 ? "Refroidis les freins avant l’entrée des stands." : "La fenêtre stratégique approche.";
    } else if (remainingLaps <= 2) {
      title = "ATTAQUE FINALE";
      detail = "La gomme disponible permet d’augmenter progressivement le rythme.";
    }
    return {
      session: report?.session || null,
      title,
      detail,
      compound: ideal,
      pitNow,
      pitSoon,
      currentLap,
      totalLaps,
      remainingLaps,
      telemetry,
    };
  }

  function applyStrategy({ requestPit = true } = {}) {
    const currentGame = runtime.game || game();
    const strategy = strategyFor(currentGame);
    const selected = currentGame?.selectTargetTyre?.(strategy.compound);
    if (requestPit && (strategy.pitNow || strategy.pitSoon) && !currentGame?.player?.pitRequested) {
      currentGame?.requestPitStop?.();
    }
    currentGame?.ui?.showMessage?.(
      `STRATÉGIE V50 · ${TYRE_LABELS[strategy.compound] || strategy.compound}${strategy.pitNow ? " · BOX MAINTENANT" : ""}`,
      strategy.pitNow ? "warning" : "info",
      2200,
    );
    return !!selected;
  }

  function median(values) {
    const sorted = values.filter(Number.isFinite).sort((a, b) => a - b);
    if (!sorted.length) return null;
    const middle = Math.floor(sorted.length / 2);
    return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
  }

  function resetAiBaseline(currentGame) {
    runtime.aiFactor = 0;
    runtime.aiTarget = 0;
    for (const ai of currentGame?.aiVehicles || []) {
      if (Number.isFinite(ai.__apexV50BaseSkill)) ai.skill = ai.__apexV50BaseSkill;
      delete ai.__apexV50BaseSkill;
    }
  }

  function adjustAiBetweenLaps(currentGame) {
    if (runtime.store?.preferences?.adaptiveAi === false) return false;
    const entrant = entrantForPlayer(currentGame);
    const playerLaps = (entrant?.lapTimes || []).filter((value) => Number.isFinite(value) && value > 1000).slice(-3);
    const playerPace = median(playerLaps);
    const aiPace = median((currentGame?.race?.entrants || [])
      .filter((item) => item.id !== "player")
      .map((item) => finite(item.bestLapMs, NaN)));
    if (!playerPace || !aiPace) return false;
    const paceDelta = clamp((aiPace - playerPace) / aiPace, -0.08, 0.08);
    runtime.aiTarget = clamp(paceDelta * 0.52, -0.035, 0.035);
    runtime.aiFactor = clamp(runtime.aiFactor * 0.58 + runtime.aiTarget * 0.42, -0.035, 0.035);
    for (const ai of currentGame?.aiVehicles || []) {
      if (!Number.isFinite(ai.__apexV50BaseSkill)) ai.__apexV50BaseSkill = clamp(ai.skill, 0.82, 1.18);
      ai.skill = clamp(ai.__apexV50BaseSkill * (1 + runtime.aiFactor), 0.82, 1.18);
    }
    runtime.counters.aiAdjustments += 1;
    return true;
  }

  function patchPlayer(player) {
    if (!player || typeof player.update !== "function" || player._apexV50BrakeWrapped) return false;
    const original = player.update.bind(player);
    player.update = function apexV50PlayerUpdate(delta, input = {}) {
      const dt = clamp(delta, 1 / 300, 0.05);
      const mode = String(this.driveMode || runtime.game?.settings?.drivingMode || "sport").toLowerCase();
      if (mode === "pro") return original(dt, input);
      const raw = clamp(input.brake, 0, 1);
      const telemetry = normalizedTelemetry(runtime.game);
      const weatherLimit = 1 - telemetry.wetness * 0.12;
      const thermalLimit = 1 - telemetry.brakeFade * 0.22;
      const target = clamp(raw * 1.08 * weatherLimit * thermalLimit, 0, 1);
      runtime.brakePressure = damp(runtime.brakePressure, target, target > runtime.brakePressure ? 34 : 13, dt);
      runtime.counters.brakeSamples += 1;
      return original(dt, { ...input, brake: runtime.brakePressure });
    };
    player._apexV50BrakeWrapped = true;
    return true;
  }

  function installStyles() {
    if (byId("apex-v50-style")) return;
    const style = document.createElement("style");
    style.id = "apex-v50-style";
    style.textContent = `
      :root{--v50-cyan:#25d9ff;--v50-blue:#0877ff;--v50-green:#37ed9a;--v50-red:#ff596b;--v50-gold:#ffd260}
      #apex-v50-race-hud{position:absolute;z-index:13;left:50%;top:18px;transform:translateX(-50%);display:none;width:min(760px,74vw);pointer-events:none;color:#eefbff;font-family:Inter,Arial,sans-serif}
      #apex-v50-race-hud.visible{display:block}.v50-timing{display:grid;grid-template-columns:1fr auto 1fr;align-items:stretch;filter:drop-shadow(0 12px 22px #0009)}
      .v50-timing>div{min-height:48px;padding:8px 13px;border-top:1px solid #25d9ff55;border-bottom:1px solid #25d9ff35;background:linear-gradient(135deg,#07131deb,#02070bea);backdrop-filter:blur(16px)}
      .v50-timing .v50-left{border-left:3px solid var(--v50-cyan)}.v50-timing .v50-centre{min-width:170px;text-align:center;background:linear-gradient(135deg,#0b2030f2,#06101af2)}.v50-timing .v50-right{text-align:right;border-right:3px solid var(--v50-blue)}
      .v50-kicker{display:block;color:#7796a7;font-size:7px;font-weight:900;letter-spacing:.17em}.v50-timing strong{display:block;margin-top:4px;font-size:16px;letter-spacing:.04em;font-variant-numeric:tabular-nums}.v50-timing .v50-centre strong{color:var(--v50-cyan)}
      .v50-health{display:grid;grid-template-columns:repeat(4,1fr);gap:4px;width:72%;margin:5px auto 0}.v50-health span{padding:5px 8px;background:#030a0fd9;border-bottom:2px solid var(--v50-colour,#25d9ff);color:#7894a2;font-size:6px;letter-spacing:.1em}.v50-health b{display:block;margin-top:2px;color:#fff;font-size:8px}
      #apex-v50-strategy{position:absolute;z-index:15;right:24px;bottom:148px;width:min(290px,29vw);display:none;padding:11px;border:1px solid #25d9ff4d;border-right:3px solid var(--v50-cyan);background:linear-gradient(145deg,#07121cf2,#03080df2);color:#eaf9ff;box-shadow:0 18px 42px #0008;font-family:Inter,Arial,sans-serif}
      #apex-v50-strategy.visible{display:block}#apex-v50-strategy.warning{border-right-color:var(--v50-gold)}#apex-v50-strategy.danger{border-right-color:var(--v50-red)}
      #apex-v50-strategy header{display:flex;justify-content:space-between;color:var(--v50-cyan);font-size:7px;font-weight:950;letter-spacing:.15em}#apex-v50-strategy h3{margin:8px 0 4px;font-size:11px}#apex-v50-strategy p{margin:0;color:#90a8b5;font-size:7px;line-height:1.5}
      #apex-v50-strategy button{width:100%;margin-top:9px;padding:8px;border:1px solid #25d9ff66;background:#25d9ff16;color:#eafaff;font-size:7px;font-weight:950;letter-spacing:.1em;pointer-events:auto;cursor:pointer}
      #apex-v50-hub{margin-bottom:8px;padding:11px;border:1px solid #25d9ff35;background:linear-gradient(135deg,#25d9ff0d,#030a10a8);box-shadow:inset 3px 0 var(--v50-cyan)}.v50-hub-title{display:flex;justify-content:space-between;color:#fff;font-size:9px;font-weight:950}.v50-hub-title b{color:var(--v50-green)}
      .v50-session-line{display:flex;gap:3px;margin-top:9px}.v50-session-line i{flex:1;height:5px;background:#1b2b35;transform:skewX(-18deg)}.v50-session-line i.done{background:var(--v50-green)}.v50-session-line i.active{background:var(--v50-cyan);box-shadow:0 0 12px #25d9ff99}.v50-hub-copy{margin-top:8px;color:#8ca6b3;font-size:7px;line-height:1.5}
      #apex-v50-command-toggle{position:fixed;z-index:2147483645;left:18px;top:18px;padding:9px 12px;border:1px solid #25d9ff70;background:#06111be8;color:#dff9ff;font:950 8px/1 Inter,Arial,sans-serif;letter-spacing:.12em;cursor:pointer;box-shadow:0 10px 28px #0008}
      #apex-v50-command-centre{position:fixed;z-index:2147483647;inset:0;display:none;place-items:center;padding:20px;background:#010407c7;backdrop-filter:blur(12px);font-family:Inter,Arial,sans-serif}#apex-v50-command-centre.visible{display:grid}
      .v50-command-card{width:min(820px,92vw);max-height:88vh;overflow:auto;border:1px solid #25d9ff55;background:linear-gradient(145deg,#081620fa,#03070bfa);box-shadow:0 30px 90px #000;padding:20px;color:#eaf8fc}.v50-command-head{display:flex;justify-content:space-between;gap:20px;border-bottom:1px solid #ffffff12;padding-bottom:14px}.v50-command-head h2{margin:0;font-size:21px}.v50-command-head p{margin:5px 0 0;color:#7895a5;font-size:8px;letter-spacing:.12em}
      .v50-command-head button,.v50-command-grid button{border:1px solid #25d9ff55;background:#25d9ff0d;color:#e8faff;padding:9px 11px;font-size:7px;font-weight:900;letter-spacing:.09em;cursor:pointer}.v50-command-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-top:14px}.v50-command-block{padding:13px;border:1px solid #ffffff10;background:#ffffff05}.v50-command-block span{color:#7894a2;font-size:7px;letter-spacing:.12em}.v50-command-block b{display:block;margin-top:6px;color:#fff;font-size:14px}.v50-command-actions{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-top:14px}.v50-command-actions button.active{border-color:var(--v50-green);color:var(--v50-green);background:#37ed9a10}
      html.apex-v50-hud-compact #apex-v50-race-hud{width:min(590px,68vw)}html.apex-v50-hud-compact .v50-health{display:none}html.apex-v50-hud-compact #apex-v48-engineer{display:none}
      @media(max-width:900px){#apex-v50-race-hud{width:92vw;top:9px}.v50-health{width:90%}#apex-v50-strategy{right:10px;bottom:142px;width:225px}.v50-command-grid{grid-template-columns:1fr 1fr}}
      @media(max-width:620px){.v50-timing{grid-template-columns:1fr 1fr}.v50-timing .v50-right{display:none}.v50-health{display:none}#apex-v50-strategy{display:none!important}.v50-command-grid,.v50-command-actions{grid-template-columns:1fr}#apex-v50-command-toggle{left:8px;top:8px}}
      @media(prefers-reduced-motion:reduce){#apex-v50-race-hud,#apex-v50-command-centre *{transition:none!important}}
    `;
    document.head.append(style);
  }

  function ensureRaceHud() {
    const hud = byId("hud");
    if (!hud) return false;
    if (!byId("apex-v50-race-hud")) {
      const panel = document.createElement("section");
      panel.id = "apex-v50-race-hud";
      panel.setAttribute("aria-label", "Chronométrage V50");
      panel.innerHTML = `
        <div class="v50-timing"><div class="v50-left"><span class="v50-kicker" id="v50-session">SESSION</span><strong id="v50-position">P—</strong></div><div class="v50-centre"><span class="v50-kicker">MEILLEUR TOUR</span><strong id="v50-best">—:—.———</strong></div><div class="v50-right"><span class="v50-kicker">TOUR</span><strong id="v50-lap">— / —</strong></div></div>
        <div class="v50-health"><span style="--v50-colour:#25d9ff">VITESSE<b id="v50-speed">0 KM/H</b></span><span style="--v50-colour:#ffd260">PNEUS<b id="v50-tyres">—</b></span><span style="--v50-colour:#ff8a45">FREINS<b id="v50-brakes">—</b></span><span style="--v50-colour:#37ed9a">INTÉGRITÉ<b id="v50-integrity">100%</b></span></div>`;
      hud.append(panel);
    }
    if (!byId("apex-v50-strategy")) {
      const panel = document.createElement("aside");
      panel.id = "apex-v50-strategy";
      panel.innerHTML = `<header><span>STRATÉGIE DYNAMIQUE</span><b id="v50-strategy-tyre">MEDIUM</b></header><h3 id="v50-strategy-title">STRATÉGIE STABLE</h3><p id="v50-strategy-detail">Analyse en cours.</p><button id="v50-strategy-apply" type="button">APPLIQUER LA RECOMMANDATION</button>`;
      panel.querySelector("button").addEventListener("click", () => applyStrategy());
      hud.append(panel);
    }
    return true;
  }

  function ensureCommandCentre() {
    if (!byId("apex-v50-command-toggle")) {
      const toggle = document.createElement("button");
      toggle.id = "apex-v50-command-toggle";
      toggle.type = "button";
      toggle.textContent = "V50 · CENTRE DE COURSE";
      toggle.addEventListener("click", () => toggleCommandCentre());
      document.body.append(toggle);
    }
    if (byId("apex-v50-command-centre")) return true;
    const modal = document.createElement("section");
    modal.id = "apex-v50-command-centre";
    modal.setAttribute("role", "dialog");
    modal.setAttribute("aria-modal", "true");
    modal.setAttribute("aria-labelledby", "v50-command-title");
    modal.innerHTML = `
      <div class="v50-command-card"><div class="v50-command-head"><div><h2 id="v50-command-title">CENTRE DE COURSE V50</h2><p>PILOTAGE · STRATÉGIE · PERFORMANCE · FIABILITÉ</p></div><button id="v50-command-close" type="button">FERMER · ÉCHAP</button></div>
      <div class="v50-command-grid"><div class="v50-command-block"><span>CIRCUIT</span><b id="v50-command-track">GARAGE</b></div><div class="v50-command-block"><span>SESSION</span><b id="v50-command-session">PRÉPARATION</b></div><div class="v50-command-block"><span>CHARGEMENT</span><b id="v50-command-loading">≤ 10 S</b></div><div class="v50-command-block"><span>IA ADAPTATIVE</span><b id="v50-command-ai">ACTIVE</b></div><div class="v50-command-block"><span>QUALITÉ</span><b id="v50-command-quality">AUTO</b></div><div class="v50-command-block"><span>SAUVEGARDE</span><b id="v50-command-save">PROTÉGÉE</b></div></div>
      <div class="v50-command-actions"><button data-v50-quality="fluid" type="button">GRAPHISMES FLUIDES</button><button data-v50-quality="auto" type="button">GRAPHISMES AUTO</button><button data-v50-quality="ultra" type="button">GRAPHISMES ULTRA</button><button id="v50-command-ai-toggle" type="button">ACTIVER/DÉSACTIVER IA ADAPTATIVE</button><button id="v50-command-hud-toggle" type="button">HUD COMPLET/COMPACT</button><button id="v50-command-snapshot" type="button">SAUVEGARDER MAINTENANT</button></div></div>`;
    modal.querySelector("#v50-command-close").addEventListener("click", () => toggleCommandCentre(false));
    modal.addEventListener("click", (event) => { if (event.target === modal) toggleCommandCentre(false); });
    modal.querySelectorAll("[data-v50-quality]").forEach((button) => button.addEventListener("click", () => setQuality(button.dataset.v50Quality)));
    modal.querySelector("#v50-command-ai-toggle").addEventListener("click", toggleAdaptiveAi);
    modal.querySelector("#v50-command-hud-toggle").addEventListener("click", toggleHud);
    modal.querySelector("#v50-command-snapshot").addEventListener("click", () => { saveSnapshot("command-centre"); updateCommandCentre(); });
    document.body.append(modal);
    return true;
  }

  function formatLap(milliseconds) {
    if (!Number.isFinite(Number(milliseconds)) || milliseconds <= 0) return "—:—.———";
    const value = Math.round(milliseconds);
    const minutes = Math.floor(value / 60000);
    const seconds = Math.floor(value % 60000 / 1000);
    return `${minutes}:${String(seconds).padStart(2, "0")}.${String(value % 1000).padStart(3, "0")}`;
  }

  function positionFor(currentGame, entrant) {
    const ordered = [...(currentGame?.race?.entrants || [])].sort((a, b) => {
      const aProgress = finite(a.completedLaps) + finite(a.vehicle?.progress, finite(a.progress));
      const bProgress = finite(b.completedLaps) + finite(b.vehicle?.progress, finite(b.progress));
      return bProgress - aProgress;
    });
    const index = ordered.indexOf(entrant);
    return index >= 0 ? index + 1 : finite(entrant?.position, 1);
  }

  function updateRaceHud(currentGame = runtime.game || game(), force = false) {
    const now = performance.now();
    if (!force && now - runtime.lastHudAt < 90) return;
    runtime.lastHudAt = now;
    if (!ensureRaceHud()) return;
    const active = currentGame?.state === "race" && !!currentGame?.race;
    byId("apex-v50-race-hud")?.classList.toggle("visible", active);
    byId("apex-v50-strategy")?.classList.toggle("visible", active);
    if (!active) return;
    const report = weekendReport();
    const entrant = entrantForPlayer(currentGame);
    const telemetry = normalizedTelemetry(currentGame);
    const position = positionFor(currentGame, entrant);
    const completed = Math.max(0, finite(entrant?.completedLaps));
    const total = Math.max(1, finite(currentGame.race.totalLaps, 1));
    byId("v50-session").textContent = SESSION_LABELS[report?.session] || report?.session?.toUpperCase?.() || "COURSE";
    byId("v50-position").textContent = `P${position}`;
    byId("v50-best").textContent = formatLap(entrant?.bestLapMs);
    byId("v50-lap").textContent = `${Math.min(total, completed + 1)} / ${total}`;
    byId("v50-speed").textContent = `${telemetry.speedKmh} KM/H`;
    byId("v50-tyres").textContent = `${TYRE_LABELS[telemetry.compound] || telemetry.compound.toUpperCase()} ${telemetry.tyreLife}%`;
    byId("v50-brakes").textContent = telemetry.brakeTemperature ? `${Math.round(telemetry.brakeTemperature)}°C` : "OK";
    byId("v50-integrity").textContent = `${Math.round(100 - telemetry.damage)}%`;
    const strategy = strategyFor(currentGame);
    const signature = `${strategy.title}:${strategy.compound}:${strategy.currentLap}:${Math.round(strategy.telemetry.tyreWear * 20)}:${Math.round(strategy.telemetry.wetness * 10)}`;
    if (signature !== runtime.lastStrategySignature || force) {
      runtime.strategy = strategy;
      runtime.lastStrategySignature = signature;
      runtime.counters.strategyUpdates += 1;
      const panel = byId("apex-v50-strategy");
      panel?.classList.toggle("danger", strategy.pitNow);
      panel?.classList.toggle("warning", !strategy.pitNow && strategy.pitSoon);
      byId("v50-strategy-tyre").textContent = TYRE_LABELS[strategy.compound] || strategy.compound.toUpperCase();
      byId("v50-strategy-title").textContent = strategy.title;
      byId("v50-strategy-detail").textContent = strategy.detail;
    }
    runtime.counters.uiUpdates += 1;
  }

  function hubSignature(report) {
    return report ? `${report.track}:${report.stage}:${report.session}:${report.nextSession}:${(report.completedSessions || []).join(",")}` : "none";
  }

  function updateWeekendHub(force = false) {
    const host = document.querySelector("#apex-v47-weekend-hub .apex-v47-side");
    const report = weekendReport();
    if (!host || !report) return false;
    let panel = byId("apex-v50-hub");
    if (!panel) {
      panel = document.createElement("section");
      panel.id = "apex-v50-hub";
      panel.innerHTML = `<div class="v50-hub-title"><span>DIRECTION DE COURSE V50</span><b id="v50-hub-state">PRÊT</b></div><div id="v50-session-line" class="v50-session-line"></div><div id="v50-hub-copy" class="v50-hub-copy"></div>`;
      host.prepend(panel);
    }
    const signature = hubSignature(report);
    if (!force && signature === runtime.lastHubSignature) return true;
    runtime.lastHubSignature = signature;
    const completed = new Set(report.completedSessions || []);
    const schedule = report.schedule || [];
    const line = byId("v50-session-line");
    if (line) {
      line.replaceChildren(...schedule.map((session) => {
        const marker = document.createElement("i");
        marker.title = SESSION_LABELS[session.id] || session.short || session.id.toUpperCase();
        marker.className = completed.has(session.id) ? "done" : report.session === session.id || report.nextSession === session.id ? "active" : "";
        return marker;
      }));
    }
    const next = SESSION_LABELS[report.nextSession] || report.nextSession?.toUpperCase?.() || "WEEK-END TERMINÉ";
    byId("v50-hub-state").textContent = report.stage === "complete" ? "TERMINÉ" : `${completed.size}/${schedule.length}`;
    byId("v50-hub-copy").textContent = `${TRACK_NAMES[report.track] || report.track?.toUpperCase?.()} · prochaine étape : ${next}. Les réglages, pneus, météo et résultats sont sauvegardés automatiquement.`;
    runtime.counters.uiUpdates += 1;
    return true;
  }

  function updateCommandCentre() {
    ensureCommandCentre();
    const currentGame = runtime.game || game();
    const report = weekendReport();
    const track = currentTrack(currentGame);
    const quality = String(currentGame?.world?.qualityMode || "auto").toUpperCase();
    byId("v50-command-track").textContent = TRACK_NAMES[track] || "GARAGE";
    byId("v50-command-session").textContent = SESSION_LABELS[report?.session || report?.nextSession] || "PRÉPARATION";
    byId("v50-command-loading").textContent = runtime.lastLaunchMs ? `${Math.round(runtime.lastLaunchMs)} MS` : "≤ 10 S";
    byId("v50-command-ai").textContent = runtime.store?.preferences?.adaptiveAi === false ? "FIXE" : `${runtime.aiFactor >= 0 ? "+" : ""}${(runtime.aiFactor * 100).toFixed(1)}%`;
    byId("v50-command-quality").textContent = quality;
    byId("v50-command-save").textContent = runtime.store?.snapshot?.at ? "À JOUR" : "PROTÉGÉE";
    document.querySelectorAll("[data-v50-quality]").forEach((button) => button.classList.toggle("active", button.dataset.v50Quality === quality.toLowerCase()));
  }

  function toggleCommandCentre(force) {
    ensureCommandCentre();
    const modal = byId("apex-v50-command-centre");
    const open = typeof force === "boolean" ? force : !modal?.classList.contains("visible");
    modal?.classList.toggle("visible", open);
    if (open) updateCommandCentre();
    return open;
  }

  function setQuality(mode) {
    const safe = ["fluid", "auto", "ultra"].includes(mode) ? mode : "auto";
    const currentGame = runtime.game || game();
    currentGame?.world?.setQuality?.(safe);
    window.__APEX_GRAPHICS_V34__?.configureQuality?.(currentGame?.world, safe);
    updateCommandCentre();
    return safe;
  }

  function toggleAdaptiveAi() {
    runtime.store.preferences.adaptiveAi = runtime.store.preferences.adaptiveAi === false;
    if (!runtime.store.preferences.adaptiveAi) resetAiBaseline(runtime.game || game());
    saveStore();
    updateCommandCentre();
    return runtime.store.preferences.adaptiveAi;
  }

  function toggleHud() {
    runtime.store.preferences.hud = runtime.store.preferences.hud === "compact" ? "full" : "compact";
    document.documentElement.classList.toggle("apex-v50-hud-compact", runtime.store.preferences.hud === "compact");
    saveStore();
    return runtime.store.preferences.hud;
  }

  function onCompletedLap(currentGame) {
    const entrant = entrantForPlayer(currentGame);
    const completed = Math.max(0, finite(entrant?.completedLaps));
    if (completed <= runtime.lastLap) return;
    runtime.lastLap = completed;
    runtime.counters.completedLaps += 1;
    adjustAiBetweenLaps(currentGame);
    saveSnapshot("completed-lap");
    updateRaceHud(currentGame, true);
  }

  function patchGame(currentGame) {
    if (!currentGame || currentGame._apexV50Wrapped) return false;
    runtime.game = currentGame;
    const originalStart = typeof currentGame.startNewRace === "function" ? currentGame.startNewRace.bind(currentGame) : null;
    const originalFixed = typeof currentGame.fixedUpdate === "function" ? currentGame.fixedUpdate.bind(currentGame) : null;
    const originalHud = typeof currentGame.updateHUD === "function" ? currentGame.updateHUD.bind(currentGame) : null;
    const originalReturn = typeof currentGame.returnToMenu === "function" ? currentGame.returnToMenu.bind(currentGame) : null;
    if (originalStart) {
      currentGame.startNewRace = function apexV50StartNewRace(...args) {
        if (runtime.startPromise) {
          runtime.counters.sharedStarts += 1;
          return runtime.startPromise;
        }
        runtime.launchStartedAt = performance.now();
        runtime.counters.starts += 1;
        runtime.startPromise = Promise.resolve().then(() => originalStart(...args)).then((result) => {
          runtime.lastLaunchMs = Math.max(0, Math.round(performance.now() - runtime.launchStartedAt));
          runtime.store.launchHistory.push({ track: currentTrack(this), durationMs: runtime.lastLaunchMs, at: Date.now() });
          runtime.store.launchHistory = runtime.store.launchHistory.slice(-12);
          runtime.lastLap = Math.max(0, finite(entrantForPlayer(this)?.completedLaps));
          runtime.brakePressure = 0;
          resetAiBaseline(this);
          patchPlayer(this.player);
          saveSnapshot("session-start");
          updateRaceHud(this, true);
          updateCommandCentre();
          return result;
        }).catch((error) => {
          recordError(error);
          throw error;
        }).finally(() => {
          runtime.startPromise = null;
        });
        return runtime.startPromise;
      };
    }
    if (originalFixed) {
      currentGame.fixedUpdate = function apexV50FixedUpdate(...args) {
        const delta = args[0];
        patchPlayer(this.player);
        const result = originalFixed(...args);
        patchPlayer(this.player);
        onCompletedLap(this);
        updateRaceHud(this);
        return result;
      };
    }
    if (originalHud) {
      currentGame.updateHUD = function apexV50UpdateHud(...args) {
        const result = originalHud(...args);
        updateRaceHud(this);
        return result;
      };
    }
    if (originalReturn) {
      currentGame.returnToMenu = function apexV50ReturnToMenu(...args) {
        saveSnapshot("return-to-menu");
        const result = originalReturn(...args);
        byId("apex-v50-race-hud")?.classList.remove("visible");
        byId("apex-v50-strategy")?.classList.remove("visible");
        updateWeekendHub(true);
        return result;
      };
    }
    currentGame._apexV50Wrapped = true;
    patchPlayer(currentGame.player);
    return true;
  }

  function scheduleDomRefresh() {
    clearTimeout(runtime.observerTimer);
    runtime.observerTimer = setTimeout(() => {
      ensureRaceHud();
      ensureCommandCentre();
      updateWeekendHub();
      const currentGame = game();
      if (currentGame) patchGame(currentGame);
    }, 60);
  }

  function refreshIdentity() {
    document.title = String(document.title || "APEX FORMULA 2026").replace(/V4[5-9]/g, "V50");
    document.querySelectorAll(".runtime-build-label,.v46-footer-version,#apex-v47-hub-kicker").forEach((node) => {
      node.textContent = String(node.textContent || "").replace(/V4[5-9]/g, "V50");
    });
    const errorLabel = [...document.querySelectorAll("#fatal-error .micro-label")][0];
    if (errorLabel) errorLabel.textContent = "ERREUR DE DÉMARRAGE V51";
  }

  function report() {
    const currentGame = runtime.game || game();
    const telemetry = normalizedTelemetry(currentGame);
    const weekend = weekendReport();
    return {
      loaded: true,
      installed: runtime.installed,
      version: VERSION,
      name: "APEX FORMULA V50 EXCEPTIONAL",
      track: currentTrack(currentGame),
      tracks: [...TRACKS],
      launch: {
        atomic: true,
        maximumMs: 10000,
        lastDurationMs: runtime.lastLaunchMs,
        duplicateStartsShared: runtime.counters.sharedStarts,
        progressiveShaders: true,
      },
      gameplay: {
        basePhysicsPreserved: "V23 four-corner combined-slip",
        progressiveKeyboardBraking: true,
        currentBrakePressure: runtime.brakePressure,
        carbonBrakeThermalsPreserved: true,
        tyreThermalsAndWearPreserved: true,
        componentDamagePreserved: true,
        bodyFittedCollisionsPreserved: true,
        telemetry,
      },
      ai: {
        adaptive: runtime.store?.preferences?.adaptiveAi !== false,
        lapBoundaryOnly: true,
        noLiveRubberBanding: true,
        adjustmentPercent: Number((runtime.aiFactor * 100).toFixed(2)),
        maximumAdjustmentPercent: 3.5,
      },
      strategy: runtime.strategy ? {
        title: runtime.strategy.title,
        compound: runtime.strategy.compound,
        pitNow: runtime.strategy.pitNow,
      } : null,
      weekend: weekend ? {
        stage: weekend.stage,
        session: weekend.session,
        nextSession: weekend.nextSession,
        timeline: true,
        dynamicStrategy: true,
      } : null,
      dataSafety: {
        atomicEnvelope: true,
        checksum: "FNV-1a",
        rollingBackup: true,
        automaticSnapshots: true,
        lastSnapshotAt: runtime.store?.snapshot?.at || null,
      },
      interface: {
        raceHud: true,
        dynamicStrategyPanel: true,
        weekendTimeline: true,
        commandCentre: true,
        compactMode: runtime.store?.preferences?.hud === "compact",
      },
      graphics: {
        adaptiveProfilesPreserved: true,
        pbrV49Preserved: true,
        quality: currentGame?.world?.qualityMode || "auto",
      },
      architecture: {
        createsRenderer: false,
        createsCanvas: false,
        createsFrameLoop: false,
        externalRequests: false,
        collisionGeometryMutation: false,
      },
      counters: { ...runtime.counters },
      errors: [...runtime.errors],
    };
  }

  function install() {
    if (runtime.installed) return true;
    loadStore();
    installStyles();
    ensureRaceHud();
    ensureCommandCentre();
    refreshIdentity();
    document.documentElement.classList.toggle("apex-v50-hud-compact", runtime.store.preferences.hud === "compact");
    const currentGame = game();
    if (currentGame) patchGame(currentGame);
    runtime.observer = new MutationObserver(scheduleDomRefresh);
    runtime.observer.observe(document.body, { subtree: true, childList: true });
    window.addEventListener("keydown", (event) => {
      if (event.code === "F10") {
        event.preventDefault();
        toggleCommandCentre();
      } else if (event.code === "Escape" && byId("apex-v50-command-centre")?.classList.contains("visible")) {
        event.preventDefault();
        toggleCommandCentre(false);
      }
    });
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden") saveSnapshot("visibility-hidden");
    }, { passive: true });
    window.addEventListener("beforeunload", () => saveSnapshot("before-unload"), { passive: true });
    window.addEventListener("apex:v49-assets-ready", scheduleDomRefresh, { passive: true });
    updateWeekendHub(true);
    runtime.installed = true;
    window.__APEX_BUILD__ = "2026-08-02-app-v50-exceptional-0.50.0";
    window.__APEX_APPLICATION_V50__ = Object.freeze({ version: VERSION, application: true, offline: true, tracks: [...TRACKS] });
    window.__APEX_V50__ = Object.freeze({
      version: VERSION,
      install,
      report,
      strategy: strategyFor,
      applyStrategy,
      saveSnapshot,
      setQuality,
      toggleAdaptiveAi,
      toggleHud,
      toggleCommandCentre,
      patchGame,
      adjustAiBetweenLaps,
    });
    window.__APEX_V50_REPORT__ = report;
    return true;
  }

  install();
})();
