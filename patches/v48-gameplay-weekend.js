/* APEX FORMULA V48 — race engineer, weekend depth and gameplay director.
   Additive runtime: reuses the V47 weekend controller and the existing V23
   vehicle physics. It creates no renderer, canvas, network request or loop. */
(() => {
  "use strict";

  const VERSION = "0.48.0";
  const STORE_KEY = "apex-formula-v48-engineer-v1";
  const TRACKS = Object.freeze(["spa", "monaco", "monza", "silverstone", "zandvoort"]);
  const TYRES = Object.freeze(["soft", "medium", "hard", "inter", "wet"]);
  const TYRE_LABELS = Object.freeze({ soft: "SOFT", medium: "MEDIUM", hard: "HARD", inter: "INTER", wet: "WET" });
  const SESSION_LABELS = Object.freeze({
    fp1: "ESSAIS LIBRES 1", fp2: "ESSAIS LIBRES 2", fp3: "ESSAIS LIBRES 3",
    sq1: "SPRINT QUALIFYING 1", sq2: "SPRINT QUALIFYING 2", sq3: "SPRINT QUALIFYING 3",
    sprint: "SPRINT", q1: "QUALIFICATIONS 1", q2: "QUALIFICATIONS 2", q3: "QUALIFICATIONS 3", race: "GRAND PRIX",
  });
  const TRACK_PROFILES = Object.freeze({
    spa: Object.freeze({ braking: 72, tyreStress: 70, overtaking: 76, note: "Appui moyen · surveille Eau Rouge et la météo." }),
    monaco: Object.freeze({ braking: 86, tyreStress: 48, overtaking: 24, note: "Appui maximal · précision et traction prioritaires." }),
    monza: Object.freeze({ braking: 94, tyreStress: 56, overtaking: 88, note: "Faible appui · gros freinages et vitesse de pointe." }),
    silverstone: Object.freeze({ braking: 68, tyreStress: 91, overtaking: 72, note: "Virages rapides · protège surtout le pneu avant." }),
    zandvoort: Object.freeze({ braking: 82, tyreStress: 84, overtaking: 58, note: "Fort banking · stabilité et usure de l’avant prioritaires." }),
  });

  const runtime = {
    installed: false,
    game: null,
    session: null,
    store: null,
    lastReport: null,
    lastHubSignature: "",
    lastMessageAt: 0,
    lastError: "",
    counters: { sessions: 0, laps: 0, engineerCalls: 0, brakeAssists: 0, strategiesApplied: 0 },
    originals: {},
  };

  const finite = (value, fallback = 0) => Number.isFinite(Number(value)) ? Number(value) : fallback;
  const clamp = (value, minimum, maximum) => Math.max(minimum, Math.min(maximum, finite(value, minimum)));
  const byId = (id) => document.getElementById(id);
  const clone = (value) => value == null ? value : JSON.parse(JSON.stringify(value));
  const game = () => window.__APEX_FORMULA__ || null;
  const weekendApi = () => window.__APEX_WEEKEND_V47__ || window.__APEX_V47_WEEKEND__ || null;
  const weekendReport = () => {
    try { return weekendApi()?.report?.() || null; } catch { return null; }
  };
  const escapeHtml = (value) => String(value ?? "")
    .replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;").replaceAll("'", "&#039;");

  function formatLap(milliseconds) {
    if (!Number.isFinite(milliseconds) || milliseconds <= 0) return "—";
    const total = Math.round(milliseconds);
    const minutes = Math.floor(total / 60000);
    const seconds = Math.floor(total % 60000 / 1000);
    return `${minutes}:${String(seconds).padStart(2, "0")}.${String(total % 1000).padStart(3, "0")}`;
  }

  function defaultStore() {
    return {
      schemaVersion: 1,
      trackKnowledge: Object.fromEntries(TRACKS.map((track) => [track, 0])),
      debriefs: [],
      preferences: { engineer: true, compactHud: false },
      updatedAt: Date.now(),
    };
  }

  function loadStore() {
    let value = null;
    try { value = JSON.parse(localStorage.getItem(STORE_KEY) || "null"); } catch {}
    const store = defaultStore();
    if (value?.schemaVersion === 1) {
      for (const track of TRACKS) store.trackKnowledge[track] = clamp(value.trackKnowledge?.[track], 0, 100);
      store.debriefs = Array.isArray(value.debriefs) ? value.debriefs.slice(-24) : [];
      store.preferences.engineer = value.preferences?.engineer !== false;
      store.preferences.compactHud = !!value.preferences?.compactHud;
    }
    runtime.store = store;
    return store;
  }

  function saveStore() {
    if (!runtime.store) runtime.store = defaultStore();
    runtime.store.updatedAt = Date.now();
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(runtime.store));
      return true;
    } catch (error) {
      runtime.lastError = String(error?.message || error);
      return false;
    }
  }

  function currentSessionDefinition(report = weekendReport()) {
    if (!report?.session) return null;
    return report.schedule?.find?.((session) => session.id === report.session) || null;
  }

  function nextSessionDefinition(report = weekendReport()) {
    if (!report?.nextSession) return null;
    return report.schedule?.find?.((session) => session.id === report.nextSession) || null;
  }

  function currentWeekendState() {
    try { return weekendApi()?.getState?.() || null; } catch { return null; }
  }

  function weatherFor(report, sessionId) {
    const forecast = report?.weather?.forecast?.[sessionId] || {};
    return { start: forecast.start || "dry", end: forecast.end || forecast.start || "dry", changeAt: forecast.changeAt ?? null };
  }

  function strategyFor(report, state, session) {
    const laps = session?.kind === "sprint"
      ? Math.max(1, Math.ceil(finite(state?.settings?.totalLaps, 3) / 3))
      : Math.max(1, finite(state?.settings?.totalLaps, 3));
    const weather = weatherFor(report, session?.id);
    const wetStart = weather.start === "rain" ? "wet" : weather.start === "damp" ? "inter" : null;
    const wetEnd = weather.end === "rain" ? "wet" : weather.end === "damp" ? "inter" : null;
    if (wetStart) {
      return {
        start: wetStart,
        next: wetEnd || "medium",
        stopLap: weather.start !== weather.end ? Math.max(1, Math.round(laps * finite(weather.changeAt, 0.55))) : null,
        title: weather.start !== weather.end ? "STRATÉGIE MÉTÉO" : "STRATÉGIE PLUIE",
        detail: weather.start !== weather.end ? "Reste réactif au changement d’adhérence." : "Pas d’arrêt obligatoire sous la pluie.",
      };
    }
    if (session?.kind === "sprint") {
      return { start: laps <= 2 ? "soft" : "medium", next: null, stopLap: null, title: "SPRINT SANS ARRÊT", detail: "Attaque courte, gestion thermique prioritaire." };
    }
    if (session?.kind !== "race") {
      const forced = session?.dryCompound || (session?.kind === "qualifying" ? "soft" : "medium");
      return { start: forced, next: null, stopLap: null, title: "PLAN DE SESSION", detail: session?.kind === "practice" ? "Enchaîne les tours propres avant de chercher la performance." : "Préserve un tour de préparation avant la tentative rapide." };
    }
    const start = laps <= 3 ? "soft" : laps <= 6 ? "medium" : "hard";
    const next = start === "soft" ? "medium" : start === "medium" ? "hard" : "medium";
    const stopLap = Math.max(2, Math.min(laps - 1, Math.round(laps * (start === "soft" ? 0.42 : 0.56))));
    return {
      start,
      next: wetEnd || next,
      stopLap: weather.start !== weather.end ? Math.max(1, Math.round(laps * finite(weather.changeAt, 0.55))) : stopLap,
      title: weather.start !== weather.end ? "COURSE ÉVOLUTIVE" : "UN ARRÊT",
      detail: weather.start !== weather.end ? "La météo peut déplacer la fenêtre d’arrêt." : "Deux gommes slick différentes pour respecter la règle de course.",
    };
  }

  function knowledgeFor(track) {
    return clamp(runtime.store?.trackKnowledge?.[track], 0, 100);
  }

  function objectiveFor(session, report, state) {
    if (!session) return { title: "WEEK-END", detail: "Prépare la prochaine session." };
    if (session.id === "fp1") return { title: "ACCLIMATATION", detail: "2 tours valides · aucun gros dégât · limites de piste propres." };
    if (session.id === "fp2") return { title: "LONG RUN", detail: "3 tours valides · écart inférieur à 3,5 % · un passage aux stands." };
    if (session.id === "fp3") return { title: "SIMULATION QUALIFS", detail: "Un tour valide dans les 102,5 % du meilleur temps." };
    if (session.kind === "qualifying") {
      const cut = ["q1", "sq1"].includes(session.id) ? 6 : ["q2", "sq2"].includes(session.id) ? 4 : 1;
      return { title: session.id.endsWith("3") ? "POLE" : `PASSER DANS LE TOP ${cut}`, detail: "Prépare les pneus, évite le trafic et valide ton meilleur tour." };
    }
    if (session.kind === "sprint") return { title: "OBJECTIF SPRINT", detail: "Gagne des positions sans arrêt obligatoire et protège la voiture." };
    return { title: "OBJECTIF GRAND PRIX", detail: "Termine la course, respecte les pneus et limite les dégâts." };
  }

  function installStyles() {
    if (byId("apex-v48-style")) return;
    const style = document.createElement("style");
    style.id = "apex-v48-style";
    style.textContent = `
      #apex-v48-hub{border-color:rgba(37,217,255,.26)!important;background:linear-gradient(145deg,rgba(37,217,255,.08),rgba(3,12,19,.74))!important}
      #apex-v48-hub .v48-title{display:flex;align-items:center;justify-content:space-between;gap:8px;color:#25d9ff;font-size:8px;letter-spacing:.16em;font-weight:950}
      #apex-v48-hub .v48-title b{color:#37ed9a;font-size:9px}#apex-v48-hub .v48-objective{margin:8px 0 5px;color:#f4fbff;font-size:10px;font-weight:900}
      #apex-v48-hub .v48-copy{color:#91aab7;font-size:7px;line-height:1.55}#apex-v48-hub .v48-strategy{display:grid;grid-template-columns:auto 1fr auto;align-items:center;gap:8px;margin-top:9px;padding:8px;border:1px solid rgba(255,255,255,.08);background:rgba(0,0,0,.2)}
      #apex-v48-hub .v48-tyre{display:grid;place-items:center;width:34px;height:34px;border-radius:50%;border:2px solid var(--v48-colour,#ffd15c);color:#fff;font-size:8px;font-weight:950;box-shadow:0 0 14px color-mix(in srgb,var(--v48-colour) 35%,transparent)}
      #apex-v48-hub .v48-strategy strong{display:block;color:#fff;font-size:8px}#apex-v48-hub .v48-strategy small{display:block;margin-top:3px;color:#7f98a5;font-size:6px}
      #apex-v48-hub .v48-actions{display:grid;grid-template-columns:1fr 1fr;gap:5px;margin-top:8px}#apex-v48-hub button{cursor:pointer}#apex-v48-apply,#apex-v48-skip-practice{border:1px solid rgba(37,217,255,.3);background:rgba(37,217,255,.08);color:#dff9ff;padding:7px;font-size:6px;font-weight:900;letter-spacing:.08em}
      #apex-v48-engineer{position:absolute;z-index:14;left:24px;bottom:164px;width:min(310px,29vw);pointer-events:none;opacity:0;transform:translateY(8px);transition:.2s;background:linear-gradient(135deg,rgba(3,10,16,.94),rgba(4,17,26,.87));border-left:3px solid #25d9ff;box-shadow:0 14px 36px rgba(0,0,0,.34);padding:10px 12px;color:#eafaff}
      #apex-v48-engineer.visible{opacity:1;transform:none}#apex-v48-engineer header{display:flex;justify-content:space-between;align-items:center;color:#25d9ff;font-size:7px;letter-spacing:.17em;font-weight:950}#apex-v48-engineer header b{color:#37ed9a}
      #apex-v48-engineer .v48-live-main{margin-top:7px;font-size:10px;font-weight:950}#apex-v48-engineer .v48-live-detail{margin-top:4px;color:#91aab7;font-size:7px;line-height:1.45}#apex-v48-engineer .v48-live-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:4px;margin-top:8px}
      #apex-v48-engineer .v48-live-grid span{padding:5px;background:rgba(255,255,255,.045);color:#78919e;font-size:6px}#apex-v48-engineer .v48-live-grid b{display:block;margin-top:2px;color:#eafaff;font-size:8px;font-variant-numeric:tabular-nums}
      #apex-v48-engineer.warning{border-left-color:#ffd260}#apex-v48-engineer.danger{border-left-color:#ff596b}
      html.apex-v48-compact #apex-v48-engineer{width:220px}html.apex-v48-compact #apex-v48-engineer .v48-live-detail{display:none}
      @media(max-width:900px){#apex-v48-engineer{left:10px;bottom:150px;width:220px}.v48-actions{grid-template-columns:1fr!important}}
      @media(max-width:620px){#apex-v48-engineer{display:none}}
      @media(prefers-reduced-motion:reduce){#apex-v48-engineer{transition:none}}
    `;
    document.head.append(style);
  }

  function tyreColour(compound) {
    return ({ soft: "#ff4052", medium: "#ffd260", hard: "#edf4f7", inter: "#45dd75", wet: "#44a0ff" })[compound] || "#25d9ff";
  }

  function ensureHubPanel() {
    const side = document.querySelector("#apex-v47-weekend-hub .apex-v47-side");
    if (!side) return false;
    let panel = byId("apex-v48-hub");
    if (!panel) {
      panel = document.createElement("div");
      panel.id = "apex-v48-hub";
      panel.className = "apex-v47-panel apex-v47-info";
      panel.innerHTML = `
        <div class="v48-title"><span>INGÉNIEUR DE COURSE V49</span><b id="apex-v48-knowledge">0%</b></div>
        <div id="apex-v48-objective" class="v48-objective">BRIEFING</div>
        <div id="apex-v48-objective-copy" class="v48-copy"></div>
        <div class="v48-strategy"><span id="apex-v48-strategy-tyre" class="v48-tyre">M</span><div><strong id="apex-v48-strategy-title">PLAN DE SESSION</strong><small id="apex-v48-strategy-copy"></small></div><b id="apex-v48-pit-lap"></b></div>
        <div class="v48-actions"><button id="apex-v48-apply" type="button">APPLIQUER LE PNEU CONSEILLÉ</button><button id="apex-v48-skip-practice" type="button">SIMULER LES ESSAIS</button></div>
      `;
      side.prepend(panel);
      byId("apex-v48-apply")?.addEventListener("click", applyRecommendedStrategy);
      byId("apex-v48-skip-practice")?.addEventListener("click", simulateRemainingPractice);
    }
    return true;
  }

  function ensureEngineerHud() {
    const hud = byId("hud");
    if (!hud || byId("apex-v48-engineer")) return !!byId("apex-v48-engineer");
    const panel = document.createElement("section");
    panel.id = "apex-v48-engineer";
    panel.setAttribute("role", "status");
    panel.setAttribute("aria-live", "polite");
    panel.innerHTML = `
      <header><span>RACE ENGINEER</span><b id="apex-v48-live-session">V49</b></header>
      <div id="apex-v48-live-main" class="v48-live-main">PRÉPARATION</div>
      <div id="apex-v48-live-detail" class="v48-live-detail">Les données de session apparaîtront au départ.</div>
      <div class="v48-live-grid"><span>RYTHME<b id="apex-v48-live-pace">—</b></span><span>PNEUS<b id="apex-v48-live-tyre">—</b></span><span>FREINS<b id="apex-v48-live-brakes">—</b></span></div>
    `;
    hud.append(panel);
    return true;
  }

  function hubSignature(report) {
    return report ? `${report.track}:${report.stage}:${report.nextSession}:${(report.completedSessions || []).join(",")}:${report.storage?.revision || 0}` : "";
  }

  function updateHub() {
    const report = weekendReport();
    const state = currentWeekendState();
    if (!report || !state || !ensureHubPanel()) return;
    const next = nextSessionDefinition(report);
    const objective = objectiveFor(next, report, state);
    const strategy = strategyFor(report, state, next);
    const profile = TRACK_PROFILES[report.track] || TRACK_PROFILES.spa;
    byId("apex-v48-knowledge").textContent = `${Math.round(knowledgeFor(report.track))}%`;
    byId("apex-v48-objective").textContent = objective.title;
    byId("apex-v48-objective-copy").textContent = `${objective.detail} ${profile.note}`;
    const tyre = byId("apex-v48-strategy-tyre");
    if (tyre) {
      tyre.textContent = TYRE_LABELS[strategy.start]?.slice(0, 1) || "M";
      tyre.style.setProperty("--v48-colour", tyreColour(strategy.start));
    }
    byId("apex-v48-strategy-title").textContent = strategy.title;
    byId("apex-v48-strategy-copy").textContent = `${TYRE_LABELS[strategy.start]}${strategy.next ? ` → ${TYRE_LABELS[strategy.next]}` : ""} · ${strategy.detail}`;
    byId("apex-v48-pit-lap").textContent = strategy.stopLap ? `T${strategy.stopLap}` : "—";
    const apply = byId("apex-v48-apply");
    if (apply) {
      apply.dataset.compound = strategy.start;
      apply.disabled = report.stage === "active" || !next;
      apply.textContent = `MONTER LES ${TYRE_LABELS[strategy.start]}`;
    }
    const skip = byId("apex-v48-skip-practice");
    if (skip) skip.hidden = !next || next.kind !== "practice";
    runtime.lastHubSignature = hubSignature(report);
    refreshIdentity();
  }

  function applyRecommendedStrategy() {
    const button = byId("apex-v48-apply");
    const compound = button?.dataset.compound;
    if (!TYRES.includes(compound)) return false;
    const applied = weekendApi()?.setStartingTyre?.(compound);
    if (applied) runtime.counters.strategiesApplied += 1;
    return !!applied;
  }

  function simulateRemainingPractice() {
    const api = weekendApi();
    if (!api?.simulate || !confirm("Simuler toutes les séances d’essais restantes et conserver leurs résultats ?")) return false;
    let safety = 0;
    while (safety < 3) {
      const report = weekendReport();
      const next = nextSessionDefinition(report);
      if (!next || next.kind !== "practice") break;
      api.simulate();
      safety += 1;
    }
    updateHub();
    return safety > 0;
  }

  function entrantForPlayer(currentGame) {
    return currentGame?.entrantByVehicle?.get?.(currentGame.player) || currentGame?.race?.entrants?.find?.((entrant) => entrant.id === "player") || null;
  }

  function telemetryFor(currentGame) {
    try { return currentGame?.player?.getStrategyTelemetry?.() || {}; } catch { return {}; }
  }

  function initializeLiveSession(currentGame, report) {
    const definition = currentSessionDefinition(report);
    const entrant = entrantForPlayer(currentGame);
    const telemetry = telemetryFor(currentGame);
    runtime.session = {
      id: report.session,
      definition,
      startedAt: performance.now(),
      initialLaps: finite(entrant?.completedLaps),
      lastLaps: finite(entrant?.completedLaps),
      lastBest: finite(entrant?.bestLapMs, Infinity),
      initialDamage: finite(telemetry.damage, currentGame?.player?.damage),
      initialStops: finite(telemetry.pitStops, currentGame?.player?.pitStopCount),
      lastPenalty: finite(entrant?.penaltySeconds),
      lastStrikes: finite(currentGame?._v17TrackLimitStrikes),
      messages: new Set(),
      lastSpeed: Math.abs(finite(currentGame?.player?.speed)),
      strategy: strategyFor(report, currentWeekendState(), definition),
    };
    runtime.counters.sessions += 1;
    tuneCollisionModel(currentGame);
    tuneAiForSession(currentGame, definition, report);
    refreshIdentity();
    engineerMessage(currentGame, `${definition?.short || report.session} · ${objectiveFor(definition, report, currentWeekendState()).title}`, "info", 2400, true);
  }

  function tuneCollisionModel(currentGame) {
    const player = currentGame?.player;
    if (!player) return;
    if (!player._v34CollisionModel) {
      player._v17CollisionModel = { type: "body-fitted-fallback-v49", halfLength: 2.92, halfWidth: 0.98 };
    }
  }

  function tuneAiForSession(currentGame, session, report) {
    const pace = session?.kind === "practice" ? 0.985 : session?.kind === "qualifying" ? 1.012 : session?.kind === "sprint" ? 1.006 : 1;
    const wet = report?.weather?.current && report.weather.current !== "dry";
    for (const ai of currentGame?.aiVehicles || []) {
      if (!Number.isFinite(ai.__apexV48BaseSkill)) ai.__apexV48BaseSkill = clamp(ai.skill, 0.82, 1.12);
      const variation = wet ? 0.992 + ((String(ai.id).charCodeAt(String(ai.id).length - 1) || 1) % 7) * 0.003 : 1;
      ai.skill = clamp(ai.__apexV48BaseSkill * pace * variation, 0.84, 1.15);
      if (!ai._v34CollisionModel && ai._v17CollisionModel) {
        Object.assign(ai._v17CollisionModel, { type: "body-fitted-fallback-v49", halfLength: 2.92, halfWidth: 0.98 });
      }
    }
  }

  function engineerMessage(currentGame, message, type = "info", duration = 1800, force = false) {
    if (runtime.store?.preferences?.engineer === false) return false;
    const now = performance.now();
    if (!force && now - runtime.lastMessageAt < 1600) return false;
    runtime.lastMessageAt = now;
    runtime.counters.engineerCalls += 1;
    currentGame?.ui?.showMessage?.(message, type, duration);
    return true;
  }

  function qualifyingPace(currentGame, session) {
    const entrant = entrantForPlayer(currentGame);
    const playerBest = finite(entrant?.bestLapMs, Infinity);
    const participants = currentGame?.race?.entrants || [];
    const valid = participants.map((item) => finite(item.bestLapMs, Infinity)).filter(Number.isFinite).sort((a, b) => a - b);
    if (!valid.length || !Number.isFinite(playerBest)) return { label: "AUCUN TOUR", gap: null };
    const cut = ["q1", "sq1"].includes(session?.id) ? 6 : ["q2", "sq2"].includes(session?.id) ? 4 : 1;
    const cutoff = valid[Math.min(cut - 1, valid.length - 1)];
    const gap = playerBest - cutoff;
    return { label: gap <= 0 ? `SAFE ${(-gap / 1000).toFixed(2)}S` : `ZONE ROUGE +${(gap / 1000).toFixed(2)}S`, gap };
  }

  function consistencyFor(entrant) {
    const laps = (entrant?.lapTimes || []).filter((time) => Number.isFinite(time) && time > 1000).slice(-4);
    if (laps.length < 2) return null;
    const average = laps.reduce((sum, time) => sum + time, 0) / laps.length;
    return Math.max(...laps.map((time) => Math.abs(time - average))) / average;
  }

  function updateLiveHud(currentGame, report) {
    ensureEngineerHud();
    const panel = byId("apex-v48-engineer");
    if (!panel) return;
    const active = report?.stage === "active" && !!report.session && currentGame?.race;
    panel.classList.toggle("visible", active);
    if (!active) return;
    const session = currentSessionDefinition(report);
    const entrant = entrantForPlayer(currentGame);
    const telemetry = telemetryFor(currentGame);
    const laps = Math.max(0, finite(entrant?.completedLaps) - finite(runtime.session?.initialLaps));
    const tyreWear = clamp(telemetry.wear, 0, 1);
    const brakeTemp = finite(telemetry.brakeTemperature, telemetry.brakes?.averageTemperature);
    const qualifying = session?.kind === "qualifying" ? qualifyingPace(currentGame, session) : null;
    const consistency = consistencyFor(entrant);
    const strategy = runtime.session?.strategy || strategyFor(report, currentWeekendState(), session);
    const objective = objectiveFor(session, report, currentWeekendState());
    let detail = `${laps} TOUR${laps > 1 ? "S" : ""} · MEILLEUR ${formatLap(entrant?.bestLapMs)}`;
    if (session?.id === "fp2" && consistency != null) detail += ` · ÉCART ${(consistency * 100).toFixed(1)}%`;
    if (["race", "sprint"].includes(session?.kind) && strategy.stopLap) detail += ` · FENÊTRE T${Math.max(1, strategy.stopLap - 1)}–T${strategy.stopLap + 1}`;
    byId("apex-v48-live-session").textContent = session?.short || report.session.toUpperCase();
    byId("apex-v48-live-main").textContent = qualifying?.label || objective.title;
    byId("apex-v48-live-detail").textContent = detail;
    byId("apex-v48-live-pace").textContent = qualifying?.label || (consistency == null ? formatLap(entrant?.bestLapMs) : `${(consistency * 100).toFixed(1)}%`);
    byId("apex-v48-live-tyre").textContent = `${TYRE_LABELS[telemetry.compound] || telemetry.compoundLabel || "—"} ${Math.round((1 - tyreWear) * 100)}%`;
    byId("apex-v48-live-brakes").textContent = brakeTemp ? `${Math.round(brakeTemp)}°C` : "OK";
    panel.classList.toggle("warning", tyreWear > 0.62 || brakeTemp > 930 || (qualifying?.gap || 0) > 0);
    panel.classList.toggle("danger", tyreWear > 0.82 || brakeTemp > 1080 || finite(telemetry.damage) > 55);
  }

  function enhanceBraking(currentGame, delta, speedBefore) {
    const player = currentGame?.player;
    if (!player || currentGame?.race?.phase !== "racing" || player.inPitLane || player.surface !== "road") return;
    const braking = !!currentGame.input?.state?.brake && finite(player.brake) > 0.86;
    const mode = player.driveMode || currentGame.settings?.drivingMode || "sport";
    if (!braking || mode === "pro" || Math.abs(finite(player.steer)) > 0.32 || speedBefore < 12) return;
    const actual = Math.max(0, (speedBefore - Math.abs(finite(player.speed))) / Math.max(delta, 0.001));
    const minimum = mode === "assisted" ? 17.5 : 15.5;
    if (actual >= minimum) return;
    const assist = Math.min(2.2, minimum - actual) * delta;
    const sign = Math.sign(player.speed) || 1;
    player.speed = sign * Math.max(0, Math.abs(player.speed) - assist);
    runtime.counters.brakeAssists += 1;
  }

  function monitorSession(currentGame, report) {
    if (!runtime.session || runtime.session.id !== report.session) initializeLiveSession(currentGame, report);
    const entrant = entrantForPlayer(currentGame);
    const telemetry = telemetryFor(currentGame);
    if (!entrant) return;
    const completed = finite(entrant.completedLaps);
    if (completed > runtime.session.lastLaps) {
      runtime.session.lastLaps = completed;
      runtime.counters.laps += 1;
      const latest = entrant.lapTimes?.at?.(-1);
      const improvement = finite(entrant.bestLapMs, Infinity) < runtime.session.lastBest;
      if (improvement) runtime.session.lastBest = entrant.bestLapMs;
      engineerMessage(currentGame, `${improvement ? "MEILLEUR TOUR" : "TOUR VALIDÉ"} · ${formatLap(latest)}`, improvement ? "success" : "info", 1700);
    }
    const strikes = finite(currentGame._v17TrackLimitStrikes);
    if (strikes > runtime.session.lastStrikes) {
      runtime.session.lastStrikes = strikes;
      engineerMessage(currentGame, `LIMITES DE PISTE · AVERTISSEMENT ${strikes}/2`, "warning", 1900, true);
    }
    const penalty = finite(entrant.penaltySeconds);
    if (penalty > runtime.session.lastPenalty) {
      engineerMessage(currentGame, `PÉNALITÉS · +${Math.round(penalty)} S AU TOTAL`, "danger", 2000, true);
      runtime.session.lastPenalty = penalty;
    }
    const wear = clamp(telemetry.wear, 0, 1);
    for (const threshold of [0.48, 0.68, 0.83]) {
      const key = `wear-${threshold}`;
      if (wear >= threshold && !runtime.session.messages.has(key)) {
        runtime.session.messages.add(key);
        engineerMessage(currentGame, threshold >= 0.83 ? "PNEUS CRITIQUES · RENTRE AUX STANDS" : `USURE PNEUS ${Math.round(wear * 100)}%`, threshold >= 0.83 ? "danger" : "warning", 2100, true);
      }
    }
    const brakeTemp = finite(telemetry.brakeTemperature, telemetry.brakes?.averageTemperature);
    for (const threshold of [930, 1080]) {
      const key = `brakes-${threshold}`;
      if (brakeTemp >= threshold && !runtime.session.messages.has(key)) {
        runtime.session.messages.add(key);
        engineerMessage(currentGame, threshold > 1000 ? "FREINS CRITIQUES · LÈVE ET REFROIDIS" : "TEMPÉRATURE FREINS ÉLEVÉE", threshold > 1000 ? "danger" : "warning", 2100, true);
      }
    }
    const strategy = runtime.session.strategy;
    const lap = Math.max(1, finite(entrant.completedLaps) + 1);
    if (strategy?.stopLap && lap >= strategy.stopLap - 1 && !runtime.session.messages.has("pit-window")) {
      runtime.session.messages.add("pit-window");
      engineerMessage(currentGame, `FENÊTRE D’ARRÊT OUVERTE · PNEUS ${TYRE_LABELS[strategy.next] || "AU CHOIX"}`, "warning", 2400, true);
    }
  }

  function completeDebrief(report) {
    const previous = runtime.lastReport;
    if (!runtime.session || previous?.stage !== "active" || report?.stage === "active") return;
    const state = currentWeekendState();
    const result = state?.results?.[runtime.session.id]?.find?.((row) => row.id === "player") || null;
    const practice = state?.practicePrograms?.[runtime.session.id] || null;
    const gain = practice ? 3 + practice.score * 0.06 : result?.rank ? Math.max(0.8, 4.5 - result.rank * 0.35) : 0.5;
    const track = report?.track || previous?.track;
    if (TRACKS.includes(track)) runtime.store.trackKnowledge[track] = clamp(knowledgeFor(track) + gain, 0, 100);
    runtime.store.debriefs.push({ track, session: runtime.session.id, rank: result?.rank || null, score: practice?.score || null, at: Date.now() });
    runtime.store.debriefs = runtime.store.debriefs.slice(-24);
    saveStore();
    runtime.session = null;
  }

  function directorStep(currentGame, delta, speedBefore) {
    const report = weekendReport();
    if (!report) return;
    completeDebrief(report);
    if (report.stage === "active" && report.session && currentGame?.race) {
      monitorSession(currentGame, report);
      enhanceBraking(currentGame, delta, speedBefore);
      updateLiveHud(currentGame, report);
    } else {
      byId("apex-v48-engineer")?.classList.remove("visible");
      const signature = hubSignature(report);
      if (signature !== runtime.lastHubSignature || byId("apex-v47-weekend-hub")?.classList.contains("is-visible")) updateHub();
    }
    runtime.lastReport = clone(report);
  }

  function patchGame(currentGame) {
    if (!currentGame || currentGame._apexV48GameplayWrapped || !currentGame._apexV47WeekendWrapped) return false;
    runtime.game = currentGame;
    runtime.originals.fixedUpdate = currentGame.fixedUpdate.bind(currentGame);
    runtime.originals.updateHUD = currentGame.updateHUD.bind(currentGame);
    runtime.originals.returnToMenu = currentGame.returnToMenu.bind(currentGame);
    currentGame.fixedUpdate = function apexV48FixedUpdate(delta) {
      const speedBefore = Math.abs(finite(this.player?.speed));
      const result = runtime.originals.fixedUpdate(delta);
      try { directorStep(this, delta, speedBefore); } catch (error) { runtime.lastError = String(error?.message || error); }
      return result;
    };
    currentGame.updateHUD = function apexV48UpdateHud(...args) {
      const result = runtime.originals.updateHUD(...args);
      try { updateLiveHud(this, weekendReport()); } catch (error) { runtime.lastError = String(error?.message || error); }
      return result;
    };
    currentGame.returnToMenu = function apexV48ReturnToMenu(...args) {
      runtime.session = null;
      byId("apex-v48-engineer")?.classList.remove("visible");
      return runtime.originals.returnToMenu(...args);
    };
    currentGame._apexV48GameplayWrapped = true;
    return true;
  }

  function refreshIdentity() {
    document.title = document.title.replace(/V47|V48/g, "V49");
    const label = document.querySelector(".runtime-build-label");
    if (label) label.textContent = String(label.textContent || "").replace(/V47|V48/g, "V49").replace("WEEK-END OFFICIEL", "GAMEPLAY & WEEK-END PRO");
    const kicker = byId("apex-v47-hub-kicker");
    if (kicker) kicker.textContent = kicker.textContent.replace(/V47|V48/g, "V49");
  }

  function report() {
    const weekend = weekendReport();
    return {
      loaded: true,
      version: VERSION,
      name: "APEX FORMULA V48 GAMEPLAY & WEEK-END PRO",
      installed: runtime.installed,
      offline: true,
      weekend: weekend ? { stage: weekend.stage, track: weekend.track, session: weekend.session, nextSession: weekend.nextSession } : null,
      gameplay: {
        preservesV23Physics: true,
        brakeConfidenceAssist: "assisted/sport only",
        collisionModel: { type: "eleven-part-body-fitted", parts: 11, paddingMeters: 0 },
        sessionAwareAi: true,
        liveQualifyingCutoff: true,
        tyreBrakeDamageEngineer: true,
      },
      weekendSystems: {
        practiceBriefings: true,
        measurableObjectives: true,
        strategyPlanner: true,
        remainingPracticeSimulation: true,
        trackKnowledge: clone(runtime.store?.trackKnowledge || {}),
        debriefHistory: runtime.store?.debriefs?.length || 0,
      },
      counters: clone(runtime.counters),
      architecture: { createsRenderer: false, createsCanvas: false, createsLoop: false, externalRequests: false },
      lastError: runtime.lastError || null,
    };
  }

  function install() {
    if (runtime.installed) return true;
    loadStore();
    installStyles();
    ensureHubPanel();
    ensureEngineerHud();
    document.documentElement.classList.toggle("apex-v48-compact", runtime.store.preferences.compactHud);
    const timer = setInterval(() => {
      ensureHubPanel();
      ensureEngineerHud();
      refreshIdentity();
      const currentGame = game();
      if (currentGame) patchGame(currentGame);
      if (currentGame?._apexV48GameplayWrapped && byId("apex-v48-hub")) clearInterval(timer);
    }, 150);
    setTimeout(() => clearInterval(timer), 45000);
    const currentGame = game();
    if (currentGame) patchGame(currentGame);
    window.addEventListener("beforeunload", saveStore, { passive: true });
    window.__APEX_BUILD__ = "2026-08-01-app-v48";
    window.__APEX_APPLICATION_V48__ = Object.freeze({ version: VERSION, application: true, offline: true, tracks: [...TRACKS] });
    window.__APEX_GAMEPLAY_V48__ = Object.freeze({ version: VERSION, report, updateHub, applyRecommendedStrategy, simulateRemainingPractice });
    window.__APEX_V48_REPORT__ = report;
    runtime.installed = true;
    return true;
  }

  install();
})();
