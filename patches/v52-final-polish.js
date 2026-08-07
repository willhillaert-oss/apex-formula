/* APEX FORMULA V52.3 — ingénieur de course et feedback de pilotage.
 *
 * Cette couche ne remplace ni la physique, ni le HUD canonique, ni la boucle
 * fixe. Elle lit la télémétrie déjà produite par V21–V52 et ajoute un retour
 * lisible : état de la voiture, stratégie immédiate et conseils contextualisés.
 */
(() => {
  "use strict";

  const VERSION = "52.3";
  const MODES = Object.freeze(["fluid", "auto", "ultra"]);
  const TYRE_LABELS = Object.freeze({ soft: "SOFT", medium: "MEDIUM", hard: "HARD", inter: "INTER", wet: "WET" });
  const state = {
    installed: false,
    game: null,
    updates: 0,
    warnings: 0,
    lastHudAt: 0,
    lastWarningAt: -Infinity,
    lastWarningKey: "",
    lastPhase: "",
    lastAdvice: "",
    panelVisible: true,
    errors: [],
  };

  const finite = (value, fallback = 0) => Number.isFinite(Number(value)) ? Number(value) : fallback;
  const clamp = (value, minimum = 0, maximum = 1) => Math.max(minimum, Math.min(maximum, finite(value, minimum)));
  const text = (value) => String(value ?? "").trim().toLowerCase();
  const byId = (id) => document.getElementById(id);
  const game = () => window.__APEX_FORMULA__ || null;
  const weekendReport = () => {
    try {
      return (window.__APEX_WEEKEND_V47__ || window.__APEX_V47_WEEKEND__)?.report?.() || null;
    } catch (_error) {
      return null;
    }
  };

  function recordError(error) {
    const message = String(error?.message || error || "Erreur inconnue");
    state.errors = [...new Set([...state.errors, message])].slice(-8);
    return message;
  }

  function normalPercent(value, fallback = null) {
    if (!Number.isFinite(Number(value))) return fallback;
    const number = Number(value);
    return clamp(number > 1.01 ? number / 100 : number);
  }

  function firstFinite(...values) {
    for (const value of values) if (Number.isFinite(Number(value))) return Number(value);
    return null;
  }

  function rawTelemetry(currentGame) {
    const player = currentGame?.player;
    const candidates = [
      window.__APEX_V34_PHYSICS_AI__?.physics,
      window.__APEX_PHYSICS_V23__,
      window.__APEX_PHYSICS_V22__,
      window.__APEX_PHYSICS_V21__,
    ];
    for (const api of candidates) {
      try {
        const getter = api?.getTelemetry || api?.telemetry;
        const result = typeof getter === "function" ? getter(player) : null;
        if (result) return result;
      } catch (error) {
        recordError(error);
      }
    }
    try { return player?.getStrategyTelemetry?.() || {}; } catch (error) { recordError(error); return {}; }
  }

  function entrantFor(currentGame) {
    return currentGame?.entrantByVehicle?.get?.(currentGame.player)
      || currentGame?.race?.entrants?.find?.((entrant) => entrant.id === "player")
      || null;
  }

  function positionFor(currentGame, entrant) {
    const ordered = [...(currentGame?.race?.entrants || [])].sort((a, b) => {
      const progressA = finite(a.completedLaps) + finite(a.vehicle?.progress, finite(a.progress));
      const progressB = finite(b.completedLaps) + finite(b.vehicle?.progress, finite(b.progress));
      return progressB - progressA;
    });
    const index = ordered.indexOf(entrant);
    return index >= 0 ? index + 1 : Math.max(1, Math.round(finite(entrant?.position, 1)));
  }

  function telemetryFor(currentGame = state.game || game()) {
    const player = currentGame?.player;
    const raw = rawTelemetry(currentGame);
    const tires = raw?.tires || raw?.tyres || {};
    const brakes = raw?.brakes || {};
    const ersObject = raw?.ers || {};
    const compound = text(raw?.compound || raw?.tyreCompound || player?.tyreCompound || "medium") || "medium";
    const tyreWear = clamp(firstFinite(tires.averageWear, tires.wear, raw?.wear, player?.tyreWear) ?? 0);
    const damage = clamp(firstFinite(raw?.damage, player?.damage) ?? 0, 0, 100);
    const brakeFade = clamp(firstFinite(brakes.averageFade, raw?.brakeFade) ?? 0);
    const ers = normalPercent(firstFinite(
      raw?.ersEnergy,
      ersObject.energy,
      ersObject.charge,
      player?.ersEnergy,
      player?.ersCharge,
    ));
    const rpm = normalPercent(firstFinite(raw?.rpmRatio, player?.rpmRatio));
    const entrant = entrantFor(currentGame);
    const laps = Array.isArray(entrant?.lapTimes) ? entrant.lapTimes.filter((value) => Number.isFinite(Number(value)) && Number(value) > 0) : [];
    const lastLap = laps.length ? Number(laps[laps.length - 1]) : null;
    const bestLap = firstFinite(entrant?.bestLapMs);
    return {
      player,
      raw,
      speedKmh: Math.round(Math.abs(finite(player?.speed)) * 3.6),
      gear: firstFinite(player?.gear, player?.currentGear, raw?.gear),
      rpm,
      ers,
      drs: Boolean(player?.drsActive ?? raw?.drs?.active ?? raw?.drsActive),
      compound,
      tyreWear,
      tyreLife: Math.round((1 - tyreWear) * 100),
      tyreTemperature: firstFinite(tires.averageTemperature, raw?.tireTemp, raw?.tyreTemp),
      brakeTemperature: firstFinite(brakes.averageTemperature, raw?.brakeTemperature, raw?.brakeTempC),
      brakeFade,
      damage,
      wetness: clamp(firstFinite(raw?.trackWetness, raw?.wetness, player?.trackWetness) ?? 0),
      grip: clamp(firstFinite(raw?.dynamics?.grip?.overall, raw?.grip, player?.tyreGrip) ?? 1, .4, 1.12),
      inPitLane: Boolean(player?.inPitLane),
      pitState: text(player?.pitServiceState || raw?.pitServiceState || "idle"),
      position: positionFor(currentGame, entrant),
      completedLaps: Math.max(0, Math.floor(finite(entrant?.completedLaps))),
      totalLaps: Math.max(1, Math.floor(finite(currentGame?.race?.totalLaps, 1))),
      lastLap,
      bestLap,
      lapDelta: lastLap && bestLap ? lastLap - bestLap : null,
    };
  }

  function formatDelta(value) {
    if (!Number.isFinite(Number(value))) return "—";
    const milliseconds = Math.round(Number(value));
    return `${milliseconds >= 0 ? "+" : "−"}${Math.abs(milliseconds / 1000).toFixed(3)} S`;
  }

  function sessionLabel() {
    const report = weekendReport();
    const labels = { fp1: "EL1", fp2: "EL2", fp3: "EL3", q1: "Q1", q2: "Q2", q3: "Q3", sprint: "SPRINT", race: "GRAND PRIX" };
    return labels[report?.session] || String(report?.session || "COURSE").toUpperCase();
  }

  function adviceFor(telemetry) {
    if (telemetry.pitState === "servicing") return { key: "service", text: "SERVICE EN COURS · RESTE IMMOBILE", tone: "info" };
    if (telemetry.inPitLane) return { key: "pit-lane", text: "PIT-LANE · LIMITEUR ET TRAJECTOIRE ACTIVE", tone: "info" };
    if (telemetry.damage >= 68) return { key: "damage-critical", text: "DÉGÂTS CRITIQUES · BOX DÈS QUE POSSIBLE", tone: "danger" };
    if (telemetry.tyreLife <= 18) return { key: "tyre-critical", text: "GOMME CRITIQUE · PRÉPARE UN ARRÊT", tone: "danger" };
    if (telemetry.brakeFade >= .2) return { key: "brake-hot", text: "FREINS CHAUDS · RELÂCHE AVANT LE PROCHAIN FREINAGE", tone: "warning" };
    if (telemetry.wetness >= .58 && telemetry.compound !== "wet") return { key: "wrong-wet", text: "PISTE TRÈS HUMIDE · PNEUS WET CONSEILLÉS", tone: "warning" };
    if (telemetry.wetness >= .16 && telemetry.wetness < .58 && !["inter", "wet"].includes(telemetry.compound)) return { key: "wrong-damp", text: "PISTE HUMIDE · PNEUS INTER CONSEILLÉS", tone: "warning" };
    if (telemetry.ers != null && telemetry.ers < .12) return { key: "ers-low", text: "ERS BAS · CONSERVE L’ÉNERGIE DANS LE SECTEUR", tone: "warning" };
    if (telemetry.lapDelta != null && telemetry.lapDelta < -150) return { key: "pace-good", text: `RYTHME EN HAUSSE · ${formatDelta(telemetry.lapDelta)} SUR LE MEILLEUR TOUR`, tone: "success" };
    return { key: "stable", text: "RYTHME STABLE · CONCENTRE-TOI SUR LES SORTIES DE VIRAGE", tone: "info" };
  }

  function notifyAdvice(currentGame, advice) {
    const now = performance.now();
    if (advice.key === state.lastWarningKey && now - state.lastWarningAt < 4500) return;
    if (advice.key === "stable" || now - state.lastWarningAt < 1500) return;
    state.lastWarningKey = advice.key;
    state.lastWarningAt = now;
    state.warnings += 1;
    try { currentGame?.ui?.showMessage?.(advice.text, advice.tone, 1800); } catch (error) { recordError(error); }
  }

  function installStyles() {
    if (byId("apex-v523-final-style")) return;
    const style = document.createElement("style");
    style.id = "apex-v523-final-style";
    style.textContent = `
      #apex-v523-engineer{position:fixed;z-index:2147483630;left:18px;bottom:18px;width:min(316px,calc(100vw - 36px));padding:12px;border:1px solid rgba(41,220,255,.32);background:linear-gradient(145deg,rgba(4,13,21,.94),rgba(2,6,11,.88));box-shadow:0 18px 50px rgba(0,0,0,.38),inset 0 1px rgba(255,255,255,.04);backdrop-filter:blur(16px);color:#eafaff;font-family:Inter,Arial,sans-serif;display:none;pointer-events:auto}
      #apex-v523-engineer.visible{display:block}#apex-v523-engineer.collapsed .v523-body{display:none}#apex-v523-engineer.danger{border-color:rgba(255,76,106,.72);box-shadow:0 0 26px rgba(255,76,106,.14),0 18px 50px rgba(0,0,0,.38)}#apex-v523-engineer.warning{border-color:rgba(255,210,96,.66)}
      .v523-head{display:flex;align-items:center;justify-content:space-between;gap:10px;border-bottom:1px solid rgba(162,221,244,.12);padding-bottom:8px}.v523-head span{color:#29dcff;font:900 8px/1 Inter,Arial,sans-serif;letter-spacing:.14em}.v523-head button{width:24px;height:22px;border:1px solid rgba(158,216,239,.2);background:rgba(255,255,255,.04);color:#c9e9f3;cursor:pointer;font:900 12px/1 Inter,Arial,sans-serif}.v523-main{display:flex;align-items:end;justify-content:space-between;padding:10px 0 8px}.v523-main strong{font:italic 900 17px/1 Impact,Haettenschweiler,Arial Narrow,sans-serif;letter-spacing:.035em}.v523-main small{color:#7893a0;font:800 8px/1 Inter,Arial,sans-serif;letter-spacing:.1em}.v523-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:5px}.v523-grid span{min-width:0;padding:7px 6px;border:1px solid rgba(156,216,239,.1);background:rgba(255,255,255,.025);color:#78919d;font:800 6px/1.1 Inter,Arial,sans-serif;letter-spacing:.08em}.v523-grid b{display:block;margin-top:5px;overflow:hidden;color:#effcff;font-size:9px;white-space:nowrap;text-overflow:ellipsis}.v523-bars{display:grid;grid-template-columns:1fr 1fr;gap:7px;margin-top:8px}.v523-bar{height:4px;background:#15232d;overflow:hidden}.v523-bar i{display:block;width:0;height:100%;background:#29dcff;transition:width .16s}.v523-bar[data-kind="ers"] i{background:#37ed9a}.v523-bar[data-kind="wear"] i{background:#ffd260}.v523-bar-label{display:flex;justify-content:space-between;margin:7px 0 4px;color:#718996;font:800 6px/1 Inter,Arial,sans-serif;letter-spacing:.09em}.v523-advice{margin:9px 0 0;color:#9eb8c2;font:750 8px/1.35 Inter,Arial,sans-serif;letter-spacing:.04em}.v523-advice[data-tone="danger"]{color:#ff8c9b}.v523-advice[data-tone="warning"]{color:#ffe19a}.v523-advice[data-tone="success"]{color:#86ffc2}@media(max-width:650px){#apex-v523-engineer{left:8px;bottom:8px;width:calc(100vw - 16px)}.v523-grid{grid-template-columns:repeat(2,1fr)}}@media(prefers-reduced-motion:reduce){.v523-bar i{transition:none}}
    `;
    document.head.append(style);
  }

  function ensurePanel() {
    if (byId("apex-v523-engineer")) return true;
    installStyles();
    const panel = document.createElement("aside");
    panel.id = "apex-v523-engineer";
    panel.setAttribute("aria-label", "Ingénieur de course en direct");
    panel.innerHTML = `
      <div class="v523-head"><span>RACE ENGINEER · LIVE</span><button id="v523-collapse" type="button" aria-label="Réduire le panneau">−</button></div>
      <div class="v523-body"><div class="v523-main"><strong id="v523-state">PRÊT</strong><small id="v523-session">GRAND PRIX</small></div>
      <div class="v523-grid"><span>POSITION<b id="v523-position">P—</b></span><span>TOUR<b id="v523-lap">— / —</b></span><span>VITESSE<b id="v523-speed">—</b></span><span>RAPPORT<b id="v523-gear">—</b></span><span>PNEUS<b id="v523-tyres">—</b></span><span>ERS<b id="v523-ers">—</b></span><span>DRS<b id="v523-drs">OFF</b></span><span>DÉGÂTS<b id="v523-damage">100%</b></span></div>
      <div class="v523-bars"><div><div class="v523-bar-label"><span>ÉNERGIE ERS</span><b id="v523-ers-label">—</b></div><div class="v523-bar" data-kind="ers"><i id="v523-ers-bar"></i></div></div><div><div class="v523-bar-label"><span>GOMME RESTANTE</span><b id="v523-wear-label">—</b></div><div class="v523-bar" data-kind="wear"><i id="v523-wear-bar"></i></div></div></div>
      <p id="v523-advice" class="v523-advice" data-tone="info" aria-live="polite">Préparation du moteur de course.</p></div>`;
    document.body.append(panel);
    byId("v523-collapse")?.addEventListener("click", () => {
      state.panelVisible = !state.panelVisible;
      panel.classList.toggle("collapsed", !state.panelVisible);
      byId("v523-collapse").textContent = state.panelVisible ? "−" : "+";
    });
    return true;
  }

  function setText(id, value) {
    const node = byId(id);
    if (node && node.textContent !== String(value)) node.textContent = String(value);
  }

  function updatePanel(currentGame = state.game || game(), force = false) {
    const now = performance.now();
    if (!force && now - state.lastHudAt < 90) return false;
    state.lastHudAt = now;
    if (!ensurePanel()) return false;
    const panel = byId("apex-v523-engineer");
    const active = currentGame?.state === "race" && !!currentGame?.race;
    panel.classList.toggle("visible", active && state.panelVisible);
    if (!active) return false;
    const telemetry = telemetryFor(currentGame);
    const phase = text(currentGame?.race?.phase || "racing");
    const advice = adviceFor(telemetry);
    const quality = text(currentGame?.world?.qualityMode || "auto");
    const stateText = telemetry.pitState === "servicing" ? "SERVICE" : telemetry.inPitLane ? "PIT-LANE" : phase === "lights" ? "DÉPART" : "EN COURSE";
    setText("v523-state", stateText);
    setText("v523-session", `${sessionLabel()} · ${MODES.includes(quality) ? quality.toUpperCase() : "AUTO"}`);
    setText("v523-position", `P${telemetry.position}`);
    setText("v523-lap", `${Math.min(telemetry.totalLaps, telemetry.completedLaps + 1)} / ${telemetry.totalLaps}`);
    setText("v523-speed", `${telemetry.speedKmh} KM/H`);
    setText("v523-gear", telemetry.gear == null ? "—" : telemetry.gear <= 0 ? "N" : `G${Math.round(telemetry.gear)}`);
    setText("v523-tyres", `${TYRE_LABELS[telemetry.compound] || telemetry.compound.toUpperCase()} ${telemetry.tyreLife}%`);
    setText("v523-ers", telemetry.ers == null ? "—" : `${Math.round(telemetry.ers * 100)}%`);
    setText("v523-drs", telemetry.drs ? "ACTIF" : "OFF");
    setText("v523-damage", `${Math.round(100 - telemetry.damage)}%`);
    setText("v523-ers-label", telemetry.ers == null ? "—" : `${Math.round(telemetry.ers * 100)}%`);
    setText("v523-wear-label", `${telemetry.tyreLife}%`);
    const ersBar = byId("v523-ers-bar");
    const wearBar = byId("v523-wear-bar");
    if (ersBar) ersBar.style.width = `${Math.round((telemetry.ers ?? 0) * 100)}%`;
    if (wearBar) wearBar.style.width = `${telemetry.tyreLife}%`;
    const adviceNode = byId("v523-advice");
    if (adviceNode) {
      adviceNode.textContent = advice.text;
      adviceNode.dataset.tone = advice.tone;
    }
    panel.classList.toggle("danger", advice.tone === "danger");
    panel.classList.toggle("warning", advice.tone === "warning");
    if (phase !== state.lastPhase) {
      state.lastPhase = phase;
      state.lastWarningKey = "";
    }
    notifyAdvice(currentGame, advice);
    state.updates += 1;
    return true;
  }

  function togglePanel(force) {
    ensurePanel();
    const panel = byId("apex-v523-engineer");
    const visible = typeof force === "boolean" ? force : !panel?.classList.contains("visible");
    state.panelVisible = visible;
    panel?.classList.toggle("visible", visible && state.game?.state === "race");
    return visible;
  }

  function wrapGame(currentGame) {
    if (!currentGame || currentGame._apexV523FinalWrapped) return false;
    state.game = currentGame;
    const originalFixed = typeof currentGame.fixedUpdate === "function" ? currentGame.fixedUpdate : null;
    const originalHud = typeof currentGame.updateHUD === "function" ? currentGame.updateHUD : null;
    const originalStart = typeof currentGame.startNewRace === "function" ? currentGame.startNewRace : null;
    const originalReturn = typeof currentGame.returnToMenu === "function" ? currentGame.returnToMenu : null;
    if (originalFixed) {
      currentGame.fixedUpdate = function apexV523FixedUpdate(...args) {
        const result = originalFixed.apply(this, args);
        updatePanel(this);
        return result;
      };
    }
    if (originalHud) {
      currentGame.updateHUD = function apexV523UpdateHud(...args) {
        const result = originalHud.apply(this, args);
        updatePanel(this);
        return result;
      };
    }
    if (originalStart) {
      currentGame.startNewRace = function apexV523StartNewRace(...args) {
        const result = originalStart.apply(this, args);
        const done = (value) => { state.lastWarningKey = ""; updatePanel(this, true); return value; };
        return result && typeof result.then === "function" ? result.then(done) : done(result);
      };
    }
    if (originalReturn) {
      currentGame.returnToMenu = function apexV523ReturnToMenu(...args) {
        const result = originalReturn.apply(this, args);
        byId("apex-v523-engineer")?.classList.remove("visible");
        return result;
      };
    }
    currentGame._apexV523FinalWrapped = true;
    return true;
  }

  function install() {
    ensurePanel();
    const currentGame = game();
    if (currentGame) {
      state.game = currentGame;
      wrapGame(currentGame);
      state.installed = true;
    }
    return state.installed;
  }

  function report() {
    const currentGame = state.game || game();
    const telemetry = currentGame ? telemetryFor(currentGame) : null;
    return {
      loaded: true,
      version: VERSION,
      installed: state.installed,
      panel: {
        visible: byId("apex-v523-engineer")?.classList.contains("visible") === true,
        updates: state.updates,
        warnings: state.warnings,
      },
      telemetry: telemetry ? {
        speedKmh: telemetry.speedKmh,
        gear: telemetry.gear,
        compound: telemetry.compound,
        tyreLife: telemetry.tyreLife,
        damage: telemetry.damage,
        brakeFade: telemetry.brakeFade,
        ers: telemetry.ers,
        drs: telemetry.drs,
      } : null,
      architecture: {
        reusesCanonicalTelemetry: true,
        reusesCanonicalHudLoop: true,
        createsRenderer: false,
        createsCanvas: false,
        createsAnimationLoop: false,
        networkRequests: false,
      },
      errors: [...state.errors],
    };
  }

  window.addEventListener("keydown", (event) => {
    if (event.code !== "F2" || event.repeat || event.target?.closest?.("input,select,textarea,[contenteditable]")) return;
    event.preventDefault();
    togglePanel();
  }, true);

  window.__APEX_FINAL_POLISH_V52__ = Object.freeze({ loaded: true, version: VERSION, install, update: updatePanel, togglePanel, report });
  window.__APEX_FINAL_POLISH_V52_REPORT__ = report;
  const installer = window.setInterval(() => {
    if (install()) window.clearInterval(installer);
  }, 250);
  window.setTimeout(() => window.clearInterval(installer), 30000);
  install();
})();
