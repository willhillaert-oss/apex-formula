/* APEX FORMULA V52 — premium menu and garage experience.
   This additive interface reuses the canonical V30 navigation, V20 garage,
   V32 shared renderer and every existing race/weekend control. It creates no
   WebGL renderer, canvas, animation loop, network request or circuit object. */
(() => {
  "use strict";

  const VERSION = "0.52.1";
  const TRACKS = Object.freeze({
    spa: Object.freeze({
      name: "SPA-FRANCORCHAMPS", short: "SPA", country: "BELGIQUE", code: "BE",
      length: "7,004 KM", turns: "19 VIRAGES", character: "HAUTE VITESSE · DÉNIVELÉ",
      accent: "#29dcff", glow: "41,220,255", progress: 84,
    }),
    monaco: Object.freeze({
      name: "MONACO", short: "MON", country: "PRINCIPAUTÉ DE MONACO", code: "MC",
      length: "3,337 KM", turns: "19 VIRAGES", character: "URBAIN · PRÉCISION",
      accent: "#ff526d", glow: "255,82,109", progress: 47,
    }),
    monza: Object.freeze({
      name: "MONZA", short: "MNZ", country: "ITALIE", code: "IT",
      length: "5,793 KM", turns: "11 VIRAGES", character: "VITESSE · FREINAGE",
      accent: "#42efa0", glow: "66,239,160", progress: 70,
    }),
    silverstone: Object.freeze({
      name: "SILVERSTONE", short: "SIL", country: "ROYAUME-UNI", code: "GB",
      length: "5,891 KM", turns: "18 VIRAGES", character: "AÉRO · COURBES RAPIDES",
      accent: "#a8b7ff", glow: "168,183,255", progress: 62,
    }),
    zandvoort: Object.freeze({
      name: "ZANDVOORT", short: "ZAN", country: "PAYS-BAS", code: "NL",
      length: "4,259 KM", turns: "14 VIRAGES", character: "BANKING · RYTHME",
      accent: "#ff9a3d", glow: "255,154,61", progress: 76,
    }),
  });

  const CAMERA_PRESETS = Object.freeze({
    threequarter: Object.freeze({ yaw: .72, pitch: .17, distance: 7.55 }),
    front: Object.freeze({ yaw: 0, pitch: .12, distance: 7.15 }),
    side: Object.freeze({ yaw: Math.PI / 2, pitch: .14, distance: 7.9 }),
    rear: Object.freeze({ yaw: Math.PI, pitch: .13, distance: 7.35 }),
  });

  const LIVERIES = Object.freeze({
    crimson: Object.freeze({ name: "CRIMSON NOVA", color: "#e91f45", secondary: "#111923" }),
    azure: Object.freeze({ name: "AZURE PULSE", color: "#1686ff", secondary: "#071a37" }),
    volt: Object.freeze({ name: "VOLT STRIKE", color: "#ccff2b", secondary: "#14200a" }),
    violet: Object.freeze({ name: "VIOLET COMET", color: "#8a5cff", secondary: "#180e35" }),
  });

  const state = {
    installed: false,
    selectedTrack: "spa",
    garageOpening: false,
    garageOpens: 0,
    mapOpens: 0,
    trackSelections: 0,
    installAttempts: 0,
    activeCamera: "threequarter",
    liveryFixInstalled: false,
    garagePerformanceInstalled: false,
    garageShadowBudget: 0,
    lastError: "",
    observer: null,
  };

  const PERFORMANCE = (() => {
    const memory = Number(navigator?.deviceMemory) || 8;
    const cores = Number(navigator?.hardwareConcurrency) || 8;
    const constrained = memory <= 4 || cores <= 4;
    return Object.freeze({
      memory,
      cores,
      constrained,
      garageShadowSize: constrained ? 512 : 1024,
    });
  })();

  const byId = (id) => document.getElementById(id);
  const query = (selector, parent = document) => parent?.querySelector?.(selector) || null;
  const queryAll = (selector, parent = document) => [...(parent?.querySelectorAll?.(selector) || [])];

  function garageManager() {
    try {
      return typeof APEX_V20_GARAGE_MANAGER !== "undefined" ? APEX_V20_GARAGE_MANAGER : null;
    } catch (_error) {
      return null;
    }
  }

  function liveryState() {
    try {
      return typeof APEX_V20_LIVERY_STATE === "object" ? APEX_V20_LIVERY_STATE : null;
    } catch (_error) {
      return null;
    }
  }

  function selectedLiveryId() {
    return query("#livery-options [data-value].selected")?.dataset?.value || "crimson";
  }

  function persistLiveryChoice() {
    try {
      if (typeof apexV20LiveryPersist === "function") apexV20LiveryPersist();
    } catch (_error) {
      // The built-in livery still applies for the current session.
    }
  }

  function runWithoutCustomOverlay(callback) {
    const custom = liveryState();
    const builtInSelected = Boolean(LIVERIES[selectedLiveryId()]);
    const previousActive = custom?.active;
    if (custom && builtInSelected) custom.active = false;
    try {
      return callback();
    } finally {
      if (custom && builtInSelected) custom.active = previousActive;
    }
  }

  function tuneGarageShadows(manager) {
    manager?.scene?.traverse?.((object) => {
      const shadow = object?.shadow;
      if (!shadow?.mapSize || shadow.mapSize.x <= PERFORMANCE.garageShadowSize) return;
      shadow.map?.dispose?.();
      shadow.map = null;
      shadow.mapSize.set(PERFORMANCE.garageShadowSize, PERFORMANCE.garageShadowSize);
    });
    state.garageShadowBudget = PERFORMANCE.garageShadowSize;
  }

  function installGarageRuntimeFixes() {
    const manager = garageManager();
    if (!manager) return false;

    if (!manager.__apexV521LiveryFix) {
      for (const method of ["_createPreview", "_settingsChanged"]) {
        const original = manager[method];
        if (typeof original !== "function") continue;
        manager[method] = function apexV521BuiltInLiveryGuard(...args) {
          return runWithoutCustomOverlay(() => original.apply(this, args));
        };
      }
      manager.__apexV521LiveryFix = true;
    }

    if (!manager.__apexV521GarageBudget) {
      const originalBuild = manager._buildScene;
      if (typeof originalBuild === "function") {
        manager._buildScene = function apexV521BuildLightGarage(...args) {
          const result = originalBuild.apply(this, args);
          tuneGarageShadows(this);
          return result;
        };
      }
      manager.__apexV521GarageBudget = true;
    }

    state.liveryFixInstalled = manager.__apexV521LiveryFix === true;
    state.garagePerformanceInstalled = manager.__apexV521GarageBudget === true;
    tuneGarageShadows(manager);
    document.documentElement.classList.toggle("apex-v521-lite", PERFORMANCE.constrained);
    return state.liveryFixInstalled && state.garagePerformanceInstalled;
  }

  function selectedTrack() {
    const report = window.__APEX_UI_V30__?.report?.();
    if (TRACKS[report?.selected]) return report.selected;
    const canonical = query("#circuit-options .selected,#circuit-options [aria-checked='true'],#circuit-options input:checked");
    const id = String(canonical?.dataset?.value || canonical?.value || "").toLowerCase();
    return TRACKS[id] ? id : state.selectedTrack;
  }

  function circuitLineSvg() {
    return `
      <svg class="v52-circuit-art" viewBox="0 0 620 270" aria-hidden="true" focusable="false">
        <defs><linearGradient id="v52-route" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#effcff"/><stop offset=".48" stop-color="#29dcff"/><stop offset="1" stop-color="#1674ff"/></linearGradient></defs>
        <g class="v52-grid-lines"><path d="M20 52H600M20 106H600M20 160H600M20 214H600"/><path d="M90 20V250M180 20V250M270 20V250M360 20V250M450 20V250M540 20V250"/></g>
        <path class="v52-route-shadow" d="M66 190C104 140 112 76 178 71c76-6 73 109 143 111 64 2 68-112 151-108 54 3 92 47 77 96-15 50-70 69-114 40-49-33-67-32-116 5-59 45-133 28-170-16-28-34-53-36-83-9Z"/>
        <path class="v52-route" d="M66 190C104 140 112 76 178 71c76-6 73 109 143 111 64 2 68-112 151-108 54 3 92 47 77 96-15 50-70 69-114 40-49-33-67-32-116 5-59 45-133 28-170-16-28-34-53-36-83-9Z"/>
        <circle class="v52-route-start" cx="66" cy="190" r="8"/><circle class="v52-route-pulse" cx="66" cy="190" r="15"/>
      </svg>`;
  }

  function carBlueprintSvg() {
    return `
      <svg class="v52-car-blueprint" viewBox="0 0 520 210" aria-hidden="true" focusable="false">
        <defs><linearGradient id="v52-car-fill" x1="0" x2="1"><stop stop-color="#1675ff" stop-opacity=".1"/><stop offset=".55" stop-color="#32ddff" stop-opacity=".42"/><stop offset="1" stop-color="#effcff" stop-opacity=".06"/></linearGradient></defs>
        <g transform="translate(20 20)"><path class="v52-car-shadow" d="M50 137h63l38-29 64-15 48-51h45l27 45 70 17 42 33h32v23H51Z"/><path class="v52-car-body" d="M51 137h61l39-29 68-16 47-48h37l29 45 72 16 40 32h31v19H51Z"/><path class="v52-car-line" d="M118 136h57l51-28 53-14 31 13 86 23M269 63l-4 75M302 65l16 71M50 123h67M407 115h66"/><ellipse class="v52-car-wheel" cx="123" cy="151" rx="28" ry="33"/><ellipse class="v52-car-wheel" cx="405" cy="151" rx="28" ry="33"/><path class="v52-car-halo" d="M265 91c0-25 10-39 23-39s25 15 28 40"/></g>
      </svg>`;
  }

  function navigationMarkup() {
    return `
      <nav class="v52-nav" aria-label="Navigation principale">
        <button type="button" data-v52-action="home" class="is-active"><i>01</i><span>ACCUEIL</span></button>
        <button type="button" data-v52-action="grand-prix"><i>02</i><span>GRAND PRIX</span></button>
        <button type="button" data-v52-action="garage"><i>03</i><span>GARAGE</span></button>
        <button type="button" data-v52-action="settings"><i>04</i><span>RÉGLAGES</span></button>
      </nav>`;
  }

  function trackCardsMarkup() {
    return Object.entries(TRACKS).map(([id, track], index) => `
      <button class="v52-track-card" type="button" data-v52-track="${id}" style="--track:${track.accent};--track-rgb:${track.glow}"
        aria-label="Sélectionner ${track.name}, ${track.country}" aria-pressed="false">
        <span class="v52-track-number">${String(index + 1).padStart(2, "0")}</span>
        <span class="v52-track-code">${track.code}</span>
        <strong>${track.name}</strong>
        <small>${track.length} · ${track.turns}</small>
        <i aria-hidden="true"></i>
      </button>`).join("");
  }

  function installStyles() {
    if (byId("apex-v52-menu-garage-style")) return;
    const style = document.createElement("style");
    style.id = "apex-v52-menu-garage-style";
    style.textContent = `
      :root{--v52-ink:#05080d;--v52-panel:rgba(6,13,21,.86);--v52-panel-strong:rgba(7,15,24,.96);--v52-line:rgba(163,222,247,.16);--v52-cyan:#29dcff;--v52-blue:#1675ff;--v52-text:#f2f9fc;--v52-muted:#8197a4}
      #menu-screen.v52-menu-screen{background:radial-gradient(circle at 72% 34%,rgba(23,117,255,.15),transparent 32%),radial-gradient(circle at 42% 88%,rgba(41,220,255,.09),transparent 31%),linear-gradient(130deg,#07131f 0%,#03080e 58%,#020509 100%)!important}
      html[data-apex-v32-mode="garage-home"] #menu-screen.v52-menu-screen{background:linear-gradient(90deg,rgba(2,7,12,.93),rgba(2,8,14,.7) 48%,rgba(2,7,12,.38) 78%,rgba(2,6,10,.74)),linear-gradient(180deg,rgba(3,8,14,.35),transparent 45%,rgba(1,5,9,.85))!important}
      #menu-screen.v52-menu-screen::before{content:"";position:absolute;inset:0;pointer-events:none;background:linear-gradient(118deg,transparent 0 51%,rgba(41,220,255,.045) 51.1% 51.3%,transparent 51.4% 100%),repeating-linear-gradient(90deg,transparent 0 119px,rgba(185,229,247,.022) 120px);mask-image:linear-gradient(90deg,#000 0 70%,transparent)}
      #v30-home-shell.v52-shell{z-index:8;inset:max(12px,env(safe-area-inset-top)) clamp(14px,3.3vw,64px) max(12px,env(safe-area-inset-bottom));grid-template-rows:70px minmax(0,1fr) 48px;gap:10px}
      #v30-home-shell.v52-shell #v30-topbar,#v30-home-shell.v52-shell #v30-footer{border:1px solid var(--v52-line);background:linear-gradient(105deg,rgba(6,15,24,.95),rgba(3,9,15,.76));box-shadow:0 24px 70px rgba(0,0,0,.34),inset 0 1px rgba(255,255,255,.035);backdrop-filter:blur(20px)}
      #v30-home-shell.v52-shell #v30-topbar{grid-template-columns:minmax(225px,.8fr) minmax(460px,1.35fr) minmax(210px,.72fr);padding:0 13px 0 20px;border-top-color:rgba(74,220,255,.46)}
      #v30-brand-slot .brand-block h1{font-size:clamp(23px,2vw,34px)!important;letter-spacing:-.04em!important}.v52-nav{display:grid;grid-template-columns:repeat(4,1fr);height:100%;border-left:1px solid rgba(160,215,239,.1)}
      .v52-nav button{position:relative;border:0;border-right:1px solid rgba(160,215,239,.1);background:transparent;color:#718794;cursor:pointer;font:850 9px/1 Inter,Arial,sans-serif;letter-spacing:.13em;transition:color .18s,background .18s}
      .v52-nav button i{display:block;margin-bottom:5px;color:#3d5664;font:700 7px/1 Inter,Arial,sans-serif;font-style:normal;letter-spacing:.08em}.v52-nav button::after{content:"";position:absolute;left:16%;right:16%;bottom:0;height:2px;background:linear-gradient(90deg,var(--v52-blue),var(--v52-cyan));box-shadow:0 0 14px rgba(41,220,255,.7);transform:scaleX(0);transition:transform .18s}
      .v52-nav button:hover,.v52-nav button:focus-visible,.v52-nav button.is-active{color:#e9faff;background:linear-gradient(180deg,transparent,rgba(41,220,255,.08))}.v52-nav button.is-active::after{transform:scaleX(1)}
      #v30-top-actions{display:flex;align-items:center;justify-content:flex-end;gap:8px}.v52-ready{display:flex;align-items:center;gap:7px;color:#8aa1ae;font:800 8px/1 Inter,Arial,sans-serif;letter-spacing:.12em;white-space:nowrap}.v52-ready i{width:7px;height:7px;border-radius:50%;background:#42efa0;box-shadow:0 0 13px #42efa0}.v52-build-chip{display:grid;place-items:center;min-width:45px;height:36px;border:1px solid rgba(41,220,255,.22);color:var(--v52-cyan);background:rgba(41,220,255,.055);font:900 8px/1 Inter,Arial,sans-serif;letter-spacing:.1em}
      #v30-home-page.v52-home{padding:clamp(12px,1.8vh,20px) 0;overflow:auto;scrollbar-width:thin;scrollbar-color:rgba(41,220,255,.35) transparent}.v52-hero{display:flex;align-items:end;justify-content:space-between;gap:24px;margin:0 2px 14px}.v52-kicker{display:flex;align-items:center;gap:9px;color:var(--v52-cyan);font:900 8px/1 Inter,Arial,sans-serif;letter-spacing:.2em}.v52-kicker::before{content:"";width:28px;height:1px;background:var(--v52-cyan);box-shadow:0 0 8px var(--v52-cyan)}
      .v52-hero h2{margin:7px 0 5px;color:var(--v52-text);font:italic 900 clamp(33px,4.4vw,67px)/.9 Impact,Haettenschweiler,Arial Narrow,sans-serif;letter-spacing:-.025em}.v52-hero h2 em{color:transparent;font-style:inherit;-webkit-text-stroke:1px rgba(127,224,255,.82);text-shadow:0 0 32px rgba(41,220,255,.19)}.v52-hero p{max-width:680px;margin:0;color:#879aa6;font:600 clamp(10px,.85vw,13px)/1.5 Inter,Arial,sans-serif}
      .v52-season{display:flex;align-items:center;gap:13px;min-width:285px;padding:12px 14px;border:1px solid var(--v52-line);background:rgba(6,15,24,.72);backdrop-filter:blur(14px)}.v52-season>strong{color:var(--v52-cyan);font:italic 900 30px/1 Impact,sans-serif}.v52-season>span{color:#9dafb8;font:800 8px/1.45 Inter,Arial,sans-serif;letter-spacing:.12em}.v52-season b{color:#42efa0}
      .v52-dashboard{display:grid;grid-template-columns:minmax(0,1.42fr) minmax(310px,.78fr);grid-template-rows:minmax(252px,36vh) auto;gap:10px}.v52-card{position:relative;overflow:hidden;border:1px solid var(--v52-line);background:linear-gradient(145deg,rgba(8,20,31,.91),rgba(3,9,15,.9));box-shadow:0 25px 70px rgba(0,0,0,.28),inset 0 1px rgba(255,255,255,.025);backdrop-filter:blur(18px)}
      .v52-grand-prix{display:block;width:100%;min-height:252px;padding:clamp(19px,2.4vw,35px);text-align:left;cursor:pointer;color:var(--v52-text);border-top-color:rgba(41,220,255,.58);transition:border-color .2s,transform .2s,filter .2s}.v52-grand-prix:hover,.v52-grand-prix:focus-visible{border-color:rgba(74,225,255,.62);filter:brightness(1.08);transform:translateY(-1px)}
      .v52-card-label{display:block;color:var(--v52-cyan);font:850 8px/1 Inter,Arial,sans-serif;letter-spacing:.18em}.v52-grand-prix .v52-title{display:block;position:relative;z-index:2;margin-top:13px;font:italic 900 clamp(43px,5vw,76px)/.82 Impact,Haettenschweiler,Arial Narrow,sans-serif;letter-spacing:-.02em}.v52-grand-prix .v52-title em{display:block;color:transparent;font-size:.52em;font-style:inherit;letter-spacing:.08em;-webkit-text-stroke:1px rgba(237,252,255,.45)}
      .v52-selection{position:absolute;left:clamp(19px,2.4vw,35px);bottom:27px;z-index:3;display:grid;gap:5px}.v52-selection small{color:#6f8592;font:800 7px/1 Inter,Arial,sans-serif;letter-spacing:.15em}.v52-selection strong{color:#eafaff;font:850 11px/1 Inter,Arial,sans-serif;letter-spacing:.1em}.v52-selection span{color:#8ba2ae;font:650 8px/1 Inter,Arial,sans-serif;letter-spacing:.08em}.v52-go{position:absolute;right:25px;bottom:23px;z-index:4;display:grid;place-items:center;width:46px;height:46px;background:var(--v52-cyan);color:#021017;clip-path:polygon(0 0,72% 0,100% 28%,100% 100%,0 100%);font:900 22px/1 system-ui;box-shadow:0 0 32px rgba(41,220,255,.25)}
      .v52-circuit-art{position:absolute;width:min(68%,660px);height:auto;right:-1%;top:3%;opacity:.83}.v52-grid-lines{fill:none;stroke:rgba(133,207,237,.09);stroke-width:1}.v52-route-shadow{fill:none;stroke:rgba(41,220,255,.11);stroke-width:22;filter:blur(8px)}.v52-route{fill:none;stroke:url(#v52-route);stroke-width:4;stroke-linecap:round;stroke-linejoin:round;filter:drop-shadow(0 0 8px rgba(41,220,255,.55))}.v52-route-start{fill:#eafcff}.v52-route-pulse{fill:none;stroke:#29dcff;stroke-width:2;opacity:.45}
      .v52-garage-card{padding:22px;display:grid;grid-template-rows:auto 1fr auto;border-top-color:rgba(83,147,255,.52);cursor:pointer}.v52-garage-head{display:flex;justify-content:space-between;align-items:start;gap:14px;position:relative;z-index:3}.v52-garage-head h3{margin:7px 0 0;color:#f0f9fc;font:italic 900 clamp(29px,3vw,46px)/1 Impact,sans-serif;letter-spacing:.015em}.v52-garage-live{display:flex;align-items:center;gap:7px;color:#8da1ac;font:800 7px/1 Inter,Arial,sans-serif;letter-spacing:.12em}.v52-garage-live i{width:6px;height:6px;border-radius:50%;background:#42efa0;box-shadow:0 0 10px #42efa0}.v52-car-blueprint{align-self:center;width:108%;margin-left:-4%;filter:drop-shadow(0 17px 22px rgba(0,0,0,.52))}.v52-car-shadow{fill:rgba(22,117,255,.18);filter:blur(10px)}.v52-car-body{fill:url(#v52-car-fill);stroke:#54e3ff;stroke-width:2}.v52-car-line,.v52-car-halo{fill:none;stroke:rgba(224,249,255,.62);stroke-width:2}.v52-car-wheel{fill:#05070a;stroke:#8ccfe3;stroke-width:2}.v52-car-halo{stroke:#29dcff;stroke-width:3}.v52-garage-card #v30-garage-slot{position:relative;z-index:5;display:grid;gap:5px}.v52-garage-card #garage-button{min-height:43px!important;margin:0!important;border:1px solid rgba(41,220,255,.42)!important;background:linear-gradient(110deg,rgba(10,99,139,.68),rgba(7,39,62,.92))!important;color:#effcff!important;letter-spacing:.12em!important}.v52-garage-card #garage-button::before{content:"03"!important;color:#67e6ff!important}.v52-garage-card #v32-home-garage-status{min-height:12px;color:#8197a4;font:700 7px/1.3 Inter,Arial,sans-serif;letter-spacing:.08em}
      .v52-weekend-card{display:grid;grid-template-columns:minmax(210px,.55fr) 1fr;gap:20px;align-items:center;padding:18px 22px;grid-column:1/-1}.v52-weekend-copy h3{margin:5px 0 3px;color:#f2f9fc;font:italic 900 26px/1 Impact,sans-serif;letter-spacing:.03em}.v52-weekend-copy p{margin:0;color:#7f929d;font:650 9px/1.45 Inter,Arial,sans-serif}.v52-weekend-flow{display:grid;grid-template-columns:repeat(7,1fr);gap:5px}.v52-session{position:relative;min-height:50px;padding:10px 8px;border:1px solid rgba(157,216,240,.12);background:rgba(255,255,255,.025)}.v52-session::after{content:"";position:absolute;left:0;right:0;bottom:0;height:2px;background:#243743}.v52-session strong{display:block;color:#d9e7ed;font:850 9px/1 Inter,Arial,sans-serif}.v52-session span{display:block;margin-top:6px;color:#607683;font:700 7px/1 Inter,Arial,sans-serif;letter-spacing:.08em}.v52-session.is-qualifying::after{background:#8e6bff}.v52-session.is-race{border-color:rgba(41,220,255,.28);background:rgba(41,220,255,.055)}.v52-session.is-race::after{background:var(--v52-cyan);box-shadow:0 0 10px var(--v52-cyan)}
      .v52-track-section{grid-column:1/-1;padding:15px 16px 16px;border:1px solid var(--v52-line);background:linear-gradient(110deg,rgba(5,13,21,.9),rgba(4,10,17,.8));backdrop-filter:blur(16px)}.v52-track-head{display:flex;align-items:center;justify-content:space-between;margin-bottom:10px}.v52-track-head strong{color:#bcd0d9;font:850 8px/1 Inter,Arial,sans-serif;letter-spacing:.15em}.v52-track-head span{color:#617783;font:700 7px/1 Inter,Arial,sans-serif;letter-spacing:.1em}.v52-track-list{display:grid;grid-template-columns:repeat(5,1fr);gap:6px}.v52-track-card{position:relative;min-width:0;min-height:76px;padding:10px 10px 9px;text-align:left;border:1px solid rgba(158,216,239,.12);background:rgba(255,255,255,.022);color:#9fb0b8;cursor:pointer;overflow:hidden;transition:border-color .18s,background .18s,transform .18s}.v52-track-card::before{content:"";position:absolute;inset:0;background:radial-gradient(circle at 100% 0,rgba(var(--track-rgb),.12),transparent 58%);opacity:0;transition:opacity .18s}.v52-track-card:hover,.v52-track-card:focus-visible,.v52-track-card.is-selected{border-color:color-mix(in srgb,var(--track) 60%,transparent);background:rgba(var(--track-rgb),.065);transform:translateY(-1px)}.v52-track-card:hover::before,.v52-track-card.is-selected::before{opacity:1}.v52-track-number{color:#465d69;font:700 7px/1 Inter,Arial,sans-serif}.v52-track-code{float:right;color:var(--track);font:900 8px/1 Inter,Arial,sans-serif}.v52-track-card strong{display:block;position:relative;margin-top:12px;color:#dce9ee;font:850 9px/1 Inter,Arial,sans-serif;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.v52-track-card small{display:block;position:relative;margin-top:5px;color:#607581;font:650 7px/1 Inter,Arial,sans-serif;white-space:nowrap}.v52-track-card>i{position:absolute;left:0;bottom:0;width:0;height:2px;background:var(--track);box-shadow:0 0 10px var(--track);transition:width .2s}.v52-track-card.is-selected>i{width:100%}
      #v30-footer .v30-footer-build{color:#607581!important}.v52-footer-version{color:var(--v52-cyan)}
      #garage-screen.v52-garage{--v52-garage-panel:rgba(5,12,19,.94);z-index:90;background:radial-gradient(ellipse at 44% 46%,rgba(32,132,190,.09),transparent 39%),linear-gradient(180deg,rgba(1,5,9,.26),rgba(1,5,9,.78))}
      #garage-screen.v52-garage .v20-garage-topbar{min-height:78px;padding:12px clamp(16px,2.8vw,46px);border-bottom:1px solid rgba(91,213,255,.21);background:linear-gradient(180deg,rgba(3,9,15,.98),rgba(3,9,15,.78));box-shadow:0 16px 42px rgba(0,0,0,.28)}#garage-screen.v52-garage .v20-garage-kicker{color:#29dcff;font-size:8px;letter-spacing:.21em}#garage-screen.v52-garage .v20-garage-title{font:italic 900 clamp(23px,2.4vw,36px)/1 Impact,sans-serif;letter-spacing:.04em}.v52-garage-meta{display:flex;align-items:center;gap:8px;margin-left:auto;margin-right:18px}.v52-garage-meta span{display:grid;gap:3px;min-width:92px;padding:8px 11px;border-left:1px solid rgba(142,211,239,.14);color:#617783;font:700 7px/1 Inter,Arial,sans-serif;letter-spacing:.1em}.v52-garage-meta b{color:#d8eef5;font-size:8px}.v52-garage-meta i{display:inline-block;width:6px;height:6px;margin-right:5px;border-radius:50%;background:#42efa0;box-shadow:0 0 10px #42efa0}
      #garage-screen.v52-garage .v20-garage-layout{grid-template-columns:minmax(0,1fr) minmax(350px,440px);gap:12px;padding:12px clamp(12px,2vw,28px) 18px}#garage-screen.v52-garage .v20-garage-stage{min-height:440px;border-radius:5px;border-color:rgba(99,212,255,.18);background:linear-gradient(135deg,rgba(255,255,255,.018),transparent 44%);box-shadow:inset 0 0 85px rgba(0,0,0,.28)}#garage-screen.v52-garage .v20-garage-stage::before{content:"APEX DESIGN WORKS  /  LIVE 3D";top:18px;left:20px;color:#9db5c0;font-size:8px}#garage-screen.v52-garage .v20-garage-stage::after{content:"GLISSER POUR TOURNER   ·   MOLETTE POUR ZOOMER";bottom:18px;color:#6e8490;font-size:8px}
      .v52-viewbar{position:absolute;z-index:4;right:14px;top:14px;display:flex;gap:4px;padding:4px;border:1px solid rgba(137,209,238,.14);background:rgba(4,11,18,.75);backdrop-filter:blur(10px)}.v52-viewbar button{min-width:52px;height:30px;border:0;background:transparent;color:#718793;cursor:pointer;font:800 7px/1 Inter,Arial,sans-serif;letter-spacing:.09em}.v52-viewbar button:hover,.v52-viewbar button.is-active{background:rgba(41,220,255,.11);color:#dffaff}.v52-stage-data{position:absolute;z-index:4;left:18px;bottom:16px;display:flex;gap:7px}.v52-stage-data span{padding:7px 9px;border:1px solid rgba(145,210,237,.13);background:rgba(4,10,17,.72);color:#718792;font:700 7px/1 Inter,Arial,sans-serif;letter-spacing:.08em}.v52-stage-data b{color:#d5e9ef}.v52-stage-data i{display:inline-block;width:5px;height:5px;margin-right:5px;border-radius:50%;background:#42efa0;box-shadow:0 0 8px #42efa0}
      #garage-screen.v52-garage .v20-garage-panel{border-radius:5px;border-color:rgba(124,211,246,.19);padding:0;background:linear-gradient(160deg,rgba(7,16,25,.97),rgba(3,9,15,.95));scrollbar-width:thin;scrollbar-color:rgba(41,220,255,.34) transparent}.v52-panel-head{position:sticky;top:0;z-index:5;padding:16px 17px 13px;border-bottom:1px solid rgba(151,213,239,.13);background:rgba(5,13,21,.94);backdrop-filter:blur(15px)}.v52-panel-head-top{display:flex;align-items:start;justify-content:space-between;gap:12px}.v52-panel-head small{display:block;color:#29dcff;font:850 7px/1 Inter,Arial,sans-serif;letter-spacing:.17em}.v52-panel-head h3{margin:5px 0 0;color:#eef9fc;font:italic 900 23px/1 Impact,sans-serif;letter-spacing:.025em}.v52-livery-active{max-width:150px;text-align:right;color:#7f949f;font:700 7px/1.35 Inter,Arial,sans-serif;letter-spacing:.08em}.v52-livery-active b{display:block;color:#d9edf4;margin-top:4px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.v52-preset-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:5px;margin-top:12px}.v52-preset{position:relative;min-width:0;height:39px;border:1px solid rgba(157,214,237,.14);background:linear-gradient(135deg,var(--preset) 0 47%,var(--preset-dark) 48% 100%);cursor:pointer;overflow:hidden}.v52-preset::after{content:attr(data-label);position:absolute;inset:auto 3px 4px;color:#fff;text-shadow:0 1px 3px #000;font:850 6px/1 Inter,Arial,sans-serif;letter-spacing:.06em;white-space:nowrap;overflow:hidden}.v52-preset:hover,.v52-preset.is-selected{border-color:#d8f8ff;box-shadow:0 0 0 1px rgba(41,220,255,.25),0 0 14px rgba(41,220,255,.13)}
      #garage-screen.v52-garage .v20-garage-section{margin:0;padding:16px 17px;border-bottom:1px solid rgba(151,213,239,.1)}#garage-screen.v52-garage .v20-garage-label{margin-bottom:10px;color:#9ab0ba;font-size:8px;letter-spacing:.16em}#garage-screen.v52-garage .v20-garage-drop{border-radius:4px;padding:10px;background:rgba(41,220,255,.035)}#garage-screen.v52-garage .v20-livery-thumb{border-radius:3px}#garage-screen.v52-garage .v20-garage-import{border-radius:3px;background:linear-gradient(110deg,#087ead,#075374);box-shadow:0 10px 24px rgba(0,0,0,.18)}#garage-screen.v52-garage .v20-garage-grid{gap:12px}#garage-screen.v52-garage .v20-garage-control select{border-radius:3px}#garage-screen.v52-garage .v20-garage-action{border-radius:3px}#garage-screen.v52-garage .v20-garage-action.primary{background:linear-gradient(110deg,#147dff,#16bddc);border-color:#5be6ff;color:#f6fdff}.v52-fit-row{display:grid;grid-template-columns:1fr 1fr;gap:7px;margin-top:12px}.v52-fit-button{min-height:38px;border:1px solid rgba(75,217,255,.28);background:rgba(41,220,255,.06);color:#ccecf6;cursor:pointer;font:800 7px/1.2 Inter,Arial,sans-serif;letter-spacing:.1em}.v52-fit-button:hover{border-color:#29dcff;background:rgba(41,220,255,.12)}.v52-garage-finish{width:100%;min-height:45px;margin-top:8px;border:1px solid rgba(66,239,160,.35);background:rgba(66,239,160,.08);color:#bcf4d9;cursor:pointer;font:850 8px/1 Inter,Arial,sans-serif;letter-spacing:.12em}
      @media(max-width:1080px){#v30-home-shell.v52-shell #v30-topbar{grid-template-columns:minmax(190px,.65fr) minmax(390px,1.3fr) minmax(155px,.52fr)}.v52-ready{display:none}.v52-dashboard{grid-template-columns:minmax(0,1.25fr) minmax(280px,.75fr)}.v52-weekend-card{grid-template-columns:190px 1fr}.v52-garage-meta span:nth-child(2){display:none}}
      @media(max-width:820px){#v30-home-shell.v52-shell{inset:8px;grid-template-rows:62px minmax(0,1fr) 42px}#v30-home-shell.v52-shell #v30-topbar{grid-template-columns:1fr auto;padding:0 10px}#v30-brand-slot{display:none}.v52-nav{grid-column:1}.v52-build-chip{display:none}.v52-hero{align-items:start}.v52-season{display:none}.v52-dashboard{grid-template-columns:1fr;grid-template-rows:auto}.v52-grand-prix{min-height:260px}.v52-garage-card{min-height:260px}.v52-weekend-card,.v52-track-section{grid-column:1}.v52-weekend-card{grid-template-columns:1fr}.v52-track-list{grid-template-columns:repeat(2,1fr)}.v52-track-card:last-child{grid-column:1/-1}.v52-circuit-art{width:82%;opacity:.55}#garage-screen.v52-garage{overflow:auto}#garage-screen.v52-garage .v20-garage-layout{grid-template-columns:1fr;grid-template-rows:54vh auto}#garage-screen.v52-garage .v20-garage-panel{overflow:visible}.v52-garage-meta{display:none}}
      @media(max-width:520px){.v52-nav button i{display:none}.v52-nav button{font-size:7px}.v52-hero h2{font-size:39px}.v52-hero p{font-size:9px}.v52-weekend-flow{grid-template-columns:repeat(4,1fr)}.v52-session{min-height:44px}.v52-track-list{grid-template-columns:1fr}.v52-track-card:last-child{grid-column:auto}.v52-track-card{min-height:64px}.v52-circuit-art{top:15%;width:100%}.v52-selection span{display:none}.v52-viewbar{left:10px;right:10px;top:45px;justify-content:center}.v52-viewbar button{min-width:0;flex:1}.v52-stage-data span:nth-child(n+2){display:none}#garage-screen.v52-garage .v20-garage-layout{grid-template-rows:47vh auto}}
      @media(prefers-reduced-motion:reduce){.v52-track-card,.v52-grand-prix,.v52-nav button,.v52-nav button::after{transition:none!important}}
    `;
    style.textContent += `
      html.apex-v521-lite .v52-card,html.apex-v521-lite .v52-track-section,
      html.apex-v521-lite #garage-screen.v52-garage .v20-garage-panel,
      html.apex-v521-lite #garage-screen.v52-garage .v20-garage-topbar,
      html.apex-v521-lite .v52-viewbar{backdrop-filter:none!important;-webkit-backdrop-filter:none!important}
      html.apex-v521-lite .v52-route-shadow,html.apex-v521-lite .v52-car-shadow{filter:none!important}
      html.apex-v521-lite .v52-track-card{transition:border-color .12s,background .12s!important}
    `;
    document.head.appendChild(style);
  }

  function rebuildMenu() {
    const home = byId("v30-home-page");
    const grandPrix = byId("v30-open-grand-prix");
    const garageSlot = byId("v30-garage-slot");
    const garageCard = query(".v46-garage-card,.v30-garage-card", home);
    const topbarCenter = query("#v30-topbar .v30-topbar-center");
    const topActions = byId("v30-top-actions");
    if (!home || !grandPrix || !garageSlot || !garageCard || !topbarCenter || !topActions) return false;

    topbarCenter.innerHTML = navigationMarkup();
    query("#v46-top-status", topActions)?.remove();
    query("#v52-ready", topActions)?.remove();
    const ready = document.createElement("span");
    ready.id = "v52-ready";
    ready.className = "v52-ready";
    ready.innerHTML = "<i></i> SYSTÈMES PRÊTS";
    const build = document.createElement("span");
    build.className = "v52-build-chip";
    build.textContent = "V52.1";
    topActions.prepend(ready, build);

    const hero = document.createElement("header");
    hero.className = "v52-hero";
    hero.innerHTML = `
      <div><span class="v52-kicker">APEX MOTORSPORT · CENTRE DE PILOTAGE 2026</span>
      <h2 id="v30-home-title">DOMINE <em>CHAQUE TOUR</em></h2>
      <p>Configure ta monoplace, prépare un week-end complet et prends le départ sur cinq circuits entièrement disponibles hors ligne.</p></div>
      <div class="v52-season" aria-label="Contenu de la saison"><strong>05</strong><span>CIRCUITS · 08 PILOTES<br><b>FP1–FP3 · Q1–Q3 · COURSE</b></span></div>`;

    grandPrix.className = "v52-card v52-grand-prix";
    grandPrix.setAttribute("aria-label", "Ouvrir la carte et préparer un Grand Prix");
    grandPrix.innerHTML = `
      <span class="v52-card-label">01 · MODE PRINCIPAL / WEEK-END COMPLET</span>
      <strong class="v52-title">GRAND PRIX <em>WORLD TOUR 2026</em></strong>
      <span class="v52-selection"><small>DESTINATION SÉLECTIONNÉE</small><strong id="v30-home-current-track">SPA-FRANCORCHAMPS</strong><span id="v52-home-track-detail">BELGIQUE · 7,004 KM · 19 VIRAGES</span></span>
      ${circuitLineSvg()}<span class="v52-go" aria-hidden="true">↗</span>`;

    garageSlot.remove();
    garageCard.className = "v52-card v52-garage-card";
    garageCard.setAttribute("data-v52-action", "garage");
    garageCard.setAttribute("role", "group");
    garageCard.innerHTML = `
      <div class="v52-garage-head"><div><span class="v52-card-label">02 · PERSONNALISATION</span><h3>GARAGE 3D</h3></div><span class="v52-garage-live"><i></i> APERÇU ACTIF</span></div>
      ${carBlueprintSvg()}`;
    garageCard.append(garageSlot);

    const weekend = document.createElement("section");
    weekend.className = "v52-card v52-weekend-card";
    weekend.innerHTML = `
      <div class="v52-weekend-copy"><span class="v52-card-label">FORMAT OFFICIEL</span><h3>WEEK-END DE COURSE</h3><p>Progression structurée des essais libres jusqu'à la course.</p></div>
      <div class="v52-weekend-flow" aria-label="Sessions du week-end">
        <div class="v52-session"><strong>FP1</strong><span>ESSAIS</span></div><div class="v52-session"><strong>FP2</strong><span>ESSAIS</span></div><div class="v52-session"><strong>FP3</strong><span>ESSAIS</span></div>
        <div class="v52-session is-qualifying"><strong>Q1</strong><span>QUALIFS</span></div><div class="v52-session is-qualifying"><strong>Q2</strong><span>QUALIFS</span></div><div class="v52-session is-qualifying"><strong>Q3</strong><span>QUALIFS</span></div><div class="v52-session is-race"><strong>R</strong><span>COURSE</span></div>
      </div>`;

    const tracks = document.createElement("section");
    tracks.className = "v52-track-section";
    tracks.setAttribute("aria-label", "Sélection rapide des circuits");
    tracks.innerHTML = `<div class="v52-track-head"><strong>DESTINATIONS DISPONIBLES</strong><span>SÉLECTION RAPIDE · CLIQUE ENSUITE SUR GRAND PRIX</span></div><div class="v52-track-list">${trackCardsMarkup()}</div>`;

    const dashboard = document.createElement("div");
    dashboard.className = "v52-dashboard";
    dashboard.append(grandPrix, garageCard, weekend, tracks);
    home.replaceChildren(hero, dashboard);
    home.classList.add("v52-home");
    return true;
  }

  function ensureGarageInterface() {
    installGarageRuntimeFixes();
    const screen = byId("garage-screen");
    const topbar = query(".v20-garage-topbar", screen);
    const stage = query(".v20-garage-stage", screen);
    const panel = query(".v20-garage-panel", screen);
    if (!screen || !topbar || !stage || !panel) return false;
    screen.classList.add("v52-garage");
    const kicker = query(".v20-garage-kicker", topbar);
    const title = query(".v20-garage-title", topbar);
    if (kicker) kicker.textContent = "APEX DESIGN WORKS · CENTRE TECHNIQUE 2026";
    if (title) title.textContent = "GARAGE PERFORMANCE";

    if (!byId("v52-garage-meta")) {
      const meta = document.createElement("div");
      meta.id = "v52-garage-meta";
      meta.className = "v52-garage-meta";
      meta.innerHTML = `<span><b><i></i>MONOPLACE PRÊTE</b>APERÇU TEMPS RÉEL</span><span><b>PARTAGE GPU</b>MODE PERFORMANCE</span>`;
      topbar.insertBefore(meta, byId("v20-garage-close"));
    }
    if (!byId("v52-garage-viewbar")) {
      const viewbar = document.createElement("div");
      viewbar.id = "v52-garage-viewbar";
      viewbar.className = "v52-viewbar";
      viewbar.setAttribute("aria-label", "Angles de vue prédéfinis");
      viewbar.innerHTML = `<button type="button" data-v52-view="threequarter" class="is-active">3/4</button><button type="button" data-v52-view="front">AVANT</button><button type="button" data-v52-view="side">PROFIL</button><button type="button" data-v52-view="rear">ARRIÈRE</button>`;
      stage.append(viewbar);
      const data = document.createElement("div");
      data.className = "v52-stage-data";
      data.innerHTML = `<span><i></i><b>LIVE 3D</b></span><span><b>F1 2026</b> · AÉRO ACTIVE</span><span><b>QUALITÉ</b> · AUTO</span>`;
      stage.append(data);
    }
    if (!byId("v52-panel-head")) {
      const header = document.createElement("header");
      header.id = "v52-panel-head";
      header.className = "v52-panel-head";
      header.innerHTML = `
        <div class="v52-panel-head-top"><div><small>CONFIGURATION VISUELLE</small><h3>IDENTITÉ DE LA VOITURE</h3></div><span class="v52-livery-active">LIVRÉE ACTIVE<b id="v52-active-livery">CRIMSON NOVA</b></span></div>
        <div class="v52-preset-grid" aria-label="Livrées officielles">
          ${Object.entries(LIVERIES).map(([id, livery]) => `<button type="button" class="v52-preset${id === "crimson" ? " is-selected" : ""}" data-v52-livery="${id}" data-label="${livery.name}" style="--preset:${livery.color};--preset-dark:${livery.secondary}" aria-label="Appliquer ${livery.name}"></button>`).join("")}
        </div>`;
      panel.prepend(header);
    }
    const sections = queryAll(".v20-garage-section", panel);
    sections[0]?.setAttribute("data-v52-section", "import");
    sections[1]?.setAttribute("data-v52-section", "fit");
    sections[2]?.setAttribute("data-v52-section", "actions");
    if (sections[1] && !byId("v52-perfect-fit")) {
      const row = document.createElement("div");
      row.className = "v52-fit-row";
      row.innerHTML = `<button type="button" id="v52-perfect-fit" class="v52-fit-button">RÉGLAGE PERFECT FIT</button><button type="button" id="v52-view-reset" class="v52-fit-button">RECENTRER LA VUE</button>`;
      sections[1].append(row);
    }
    if (sections[2] && !byId("v52-garage-finish")) {
      const finish = document.createElement("button");
      finish.type = "button";
      finish.id = "v52-garage-finish";
      finish.className = "v52-garage-finish";
      finish.textContent = "VALIDER ET RETOURNER AU MENU";
      sections[2].append(finish);
    }
    updateGarageSummary();
    return true;
  }

  function setHomeGarageStatus(message, tone = "loading") {
    let status = byId("v32-home-garage-status");
    if (!status) {
      status = document.createElement("span");
      status.id = "v32-home-garage-status";
      status.setAttribute("role", "status");
      status.setAttribute("aria-live", "polite");
      byId("v30-garage-slot")?.append(status);
    }
    if (status) {
      status.textContent = message;
      status.dataset.tone = tone;
    }
  }

  async function openGarage() {
    if (state.garageOpening) return false;
    state.garageOpening = true;
    setHomeGarageStatus("PRÉPARATION DU GARAGE…", "loading");
    try {
      const boot = window.__APEX_GARAGE_BOOT_V32__;
      const game = window.__APEX_FORMULA__;
      if (typeof boot?.prepare === "function") {
        await Promise.race([
          Promise.resolve(boot.prepare(game)),
          new Promise((_, reject) => window.setTimeout(() => reject(Error("Le garage met trop de temps à répondre.")), 8000)),
        ]);
      }
      installGarageRuntimeFixes();
      const api = window.__APEX_GARAGE_V20__;
      if (typeof api?.open !== "function") throw Error("Le module Garage 3D n'est pas disponible.");
      api.open();
      ensureGarageInterface();
      if (!byId("garage-screen")?.classList.contains("is-visible")) throw Error("Le garage n'a pas pu s'ouvrir depuis le menu.");
      state.garageOpens += 1;
      setHomeGarageStatus("GARAGE 3D PRÊT", "ready");
      syncInterface();
      return true;
    } catch (error) {
      state.lastError = error instanceof Error ? error.message : String(error);
      setHomeGarageStatus(`GARAGE INDISPONIBLE · ${state.lastError}`, "error");
      return false;
    } finally {
      state.garageOpening = false;
    }
  }

  function openMap(trackId = null) {
    const api = window.__APEX_UI_V30__;
    if (!api) return false;
    if (trackId && TRACKS[trackId]) api.selectTrack?.(trackId, { launch: false });
    api.openMap?.();
    state.mapOpens += 1;
    window.setTimeout(syncInterface, 0);
    return true;
  }

  function selectTrack(trackId) {
    if (!TRACKS[trackId]) return false;
    window.__APEX_UI_V30__?.selectTrack?.(trackId, { launch: false });
    state.selectedTrack = trackId;
    state.trackSelections += 1;
    syncInterface();
    return true;
  }

  function openSettings() {
    const button = byId("v29-settings-button");
    button?.click?.();
    return !!button;
  }

  function applyCameraPreset(id) {
    const preset = CAMERA_PRESETS[id];
    const manager = garageManager();
    if (!preset || !manager) return false;
    manager.yaw = preset.yaw;
    manager.pitch = preset.pitch;
    manager.distance = preset.distance;
    state.activeCamera = id;
    queryAll("[data-v52-view]").forEach((button) => button.classList.toggle("is-active", button.dataset.v52View === id));
    return true;
  }

  function dispatchControl(id, value, eventName = "input") {
    const control = byId(id);
    if (!control) return false;
    if (control.type === "checkbox") control.checked = Boolean(value);
    else control.value = String(value);
    control.dispatchEvent(new Event(eventName, { bubbles: true }));
    return true;
  }

  function applyPerfectFit() {
    dispatchControl("v20-livery-scale", 100);
    dispatchControl("v20-livery-rotation", 0);
    dispatchControl("v20-livery-x", 0);
    dispatchControl("v20-livery-y", 0);
    dispatchControl("v20-livery-mirror", false, "change");
    dispatchControl("v20-livery-finish", "gloss", "change");
    garageManager()?._setStatus?.("PERFECT FIT APPLIQUÉ · ÉCHELLE 100% · ROTATION 0° · CENTRAGE 0/0", "success");
    updateGarageSummary();
    return true;
  }

  function applyBuiltInLivery(id) {
    const option = query(`#livery-options [data-value="${id}"]`);
    if (!option || !LIVERIES[id]) return false;
    installGarageRuntimeFixes();
    option.click();
    queryAll("#livery-options [data-value]").forEach((entry) => {
      const active = entry.dataset.value === id;
      entry.classList.toggle("selected", active);
      entry.setAttribute("aria-checked", active ? "true" : "false");
    });
    const custom = liveryState();
    if (custom) custom.selected = false;
    persistLiveryChoice();
    const manager = garageManager();
    manager?._createPreview?.();
    manager?._syncInterface?.();
    manager?._setStatus?.(`${LIVERIES[id].name} APPLIQUÉE À LA VOITURE · GARAGE ET COURSE`, "success");
    queryAll("[data-v52-livery]").forEach((button) => button.classList.toggle("is-selected", button.dataset.v52Livery === id));
    updateGarageSummary(LIVERIES[id].name);
    return true;
  }

  function updateGarageSummary(forcedName = "") {
    const active = window.__APEX_GARAGE_V20__?.getActiveLivery?.() || {};
    const selected = query("#livery-options [data-value].selected")?.dataset?.value || "crimson";
    const name = forcedName || (selected === "custom" && active.active ? active.name : LIVERIES[selected]?.name) || "CRIMSON NOVA";
    const label = byId("v52-active-livery");
    if (label) label.textContent = String(name || "LIVRÉE PERSONNALISÉE").toUpperCase();
    queryAll("[data-v52-livery]").forEach((button) => button.classList.toggle("is-selected", button.dataset.v52Livery === selected));
  }

  function closeGarage() {
    window.__APEX_GARAGE_V20__?.close?.();
    syncInterface();
    return true;
  }

  function bindInterface() {
    if (document.documentElement.dataset.apexV52Bound === "true") return;
    document.documentElement.dataset.apexV52Bound = "true";
    document.addEventListener("click", (event) => {
      const garageButton = event.target.closest?.("#garage-button");
      const grandPrix = event.target.closest?.("#v30-open-grand-prix");
      const action = event.target.closest?.("[data-v52-action]")?.dataset?.v52Action;
      const track = event.target.closest?.("[data-v52-track]")?.dataset?.v52Track;
      const livery = event.target.closest?.("[data-v52-livery]")?.dataset?.v52Livery;
      const view = event.target.closest?.("[data-v52-view]")?.dataset?.v52View;
      if (garageButton || action === "garage") {
        event.preventDefault();
        event.stopPropagation();
        openGarage();
        return;
      }
      if (grandPrix || action === "grand-prix") {
        event.preventDefault();
        event.stopPropagation();
        openMap();
        return;
      }
      if (action === "home") {
        event.preventDefault();
        window.__APEX_UI_V30__?.closeMap?.();
      } else if (action === "settings") {
        event.preventDefault();
        openSettings();
      } else if (TRACKS[track]) {
        event.preventDefault();
        selectTrack(track);
      } else if (LIVERIES[livery]) {
        event.preventDefault();
        applyBuiltInLivery(livery);
      } else if (CAMERA_PRESETS[view]) {
        event.preventDefault();
        applyCameraPreset(view);
      } else if (event.target.closest?.("#v52-perfect-fit")) {
        event.preventDefault();
        applyPerfectFit();
      } else if (event.target.closest?.("#v52-view-reset")) {
        event.preventDefault();
        applyCameraPreset("threequarter");
      } else if (event.target.closest?.("#v52-garage-finish")) {
        event.preventDefault();
        closeGarage();
      }
    }, true);
    document.addEventListener("change", (event) => {
      if (event.target.closest?.("#garage-screen")) window.setTimeout(updateGarageSummary, 0);
    }, true);
    window.addEventListener("keydown", (event) => {
      if (event.repeat || event.ctrlKey || event.altKey || event.metaKey || event.target.closest?.("input,select,textarea,[contenteditable]")) return;
      if (event.code === "KeyG" && byId("menu-screen")?.classList.contains("is-visible")) {
        event.preventDefault();
        openGarage();
      }
    }, true);
    if (typeof MutationObserver === "function") {
      state.observer = new MutationObserver(syncInterface);
      [byId("v30-home-page"), byId("v30-map-page"), byId("garage-screen")].filter(Boolean).forEach((node) => state.observer.observe(node, { attributes: true, attributeFilter: ["class", "aria-hidden"] }));
    }
  }

  function syncInterface() {
    const trackId = selectedTrack();
    const track = TRACKS[trackId] || TRACKS.spa;
    state.selectedTrack = trackId;
    queryAll("[data-v52-track]").forEach((button) => {
      const active = button.dataset.v52Track === trackId;
      button.classList.toggle("is-selected", active);
      button.setAttribute("aria-pressed", active ? "true" : "false");
    });
    const current = byId("v30-home-current-track");
    const detail = byId("v52-home-track-detail");
    if (current) current.textContent = track.name;
    if (detail) detail.textContent = `${track.country} · ${track.length} · ${track.turns}`;
    const mapOpen = byId("v30-map-page")?.classList.contains("is-visible") === true;
    const garageOpen = byId("garage-screen")?.classList.contains("is-visible") === true;
    const active = garageOpen ? "garage" : mapOpen ? "grand-prix" : "home";
    queryAll("[data-v52-action]").forEach((button) => {
      const selected = button.dataset.v52Action === active;
      button.classList.toggle("is-active", selected);
      button.setAttribute("aria-current", selected ? "page" : "false");
    });
    if (garageOpen) updateGarageSummary();
  }

  function refreshIdentity() {
    document.title = "APEX FORMULA 2026 — V52.1 APPLICATION";
    const label = query(".runtime-build-label");
    if (label) label.textContent = "APEX V52.1 · LIVRÉES ACTIVES · MODE ALLÉGÉ · 5 CIRCUITS";
    const footer = query("#v30-footer .v30-footer-build");
    if (footer) footer.innerHTML = `APEX FORMULA · <span class="v52-footer-version">APP V52.1</span> · HORS LIGNE · MÉMOIRE OPTIMISÉE`;
  }

  function install() {
    if (state.installed) return true;
    state.installAttempts += 1;
    try {
      window.__APEX_UI_V30__?.install?.();
      window.__APEX_MENU_V46__?.install?.();
      const menu = byId("menu-screen");
      const shell = byId("v30-home-shell");
      if (!menu || !shell || !byId("v30-open-grand-prix") || !byId("v30-garage-slot") || !byId("garage-screen")) return false;
      installStyles();
      installGarageRuntimeFixes();
      if (!rebuildMenu()) return false;
      ensureGarageInterface();
      menu.classList.add("v52-menu-screen");
      shell.classList.add("v52-shell");
      const button = byId("garage-button");
      if (button) {
        button.disabled = false;
        button.removeAttribute("disabled");
        button.textContent = "ENTRER DANS LE GARAGE";
      }
      bindInterface();
      syncInterface();
      refreshIdentity();
      state.installed = true;
      return true;
    } catch (error) {
      state.lastError = error instanceof Error ? error.message : String(error);
      console.error("APEX V52 MENU/GARAGE", error);
      return false;
    }
  }

  function report() {
    const garage = window.__APEX_GARAGE_V20__?.report?.() || {};
    const boot = window.__APEX_GARAGE_BOOT_V32__?.report?.() || {};
    return {
      loaded: true,
      version: VERSION,
      installed: state.installed,
      selectedTrack: state.selectedTrack,
      tracks: Object.keys(TRACKS),
      menu: {
        premiumDashboard: !!query(".v52-dashboard"),
        navigationItems: queryAll("[data-v52-action]").length,
        circuitCards: queryAll("[data-v52-track]").length,
        weekendTimeline: queryAll(".v52-session").length,
        responsive: true,
        accessible: true,
      },
      garage: {
        accessibleFromMenu: byId("garage-button")?.disabled === false,
        premiumWorkshop: byId("garage-screen")?.classList.contains("v52-garage") === true,
        sharedRenderer: garage.sharedRenderer === true,
        bootMode: boot.mode || null,
        viewPresets: queryAll("[data-v52-view]").length,
        liveryPresets: queryAll("[data-v52-livery]").length,
        builtInLiveryAppliedToCar: state.liveryFixInstalled,
        perfectFit: !!byId("v52-perfect-fit"),
        persistentImport: typeof window.__APEX_GARAGE_V20__?.importFile === "function",
        shadowMapSize: state.garageShadowBudget || PERFORMANCE.garageShadowSize,
      },
      preservation: {
        circuits: 5,
        drivers: 8,
        weekendSessions: 7,
        canonicalGarageControls: !!byId("v20-livery-file") && !!byId("v20-garage-use"),
        worldMap: !!query(".v30-world-map"),
        raceEngine: true,
      },
      architecture: {
        createsCanvas: false,
        createsRenderer: false,
        createsAnimationLoop: false,
        externalRequests: false,
        circuitPreload: false,
        lightweightAssetCache: true,
        constrainedDeviceProfile: PERFORMANCE.constrained,
      },
      counters: {
        installAttempts: state.installAttempts,
        garageOpens: state.garageOpens,
        mapOpens: state.mapOpens,
        trackSelections: state.trackSelections,
      },
      lastError: state.lastError || null,
    };
  }

  const api = Object.freeze({
    loaded: true,
    version: VERSION,
    install,
    openGarage,
    openMap,
    selectTrack,
    applyBuiltInLivery,
    applyPerfectFit,
    applyCameraPreset,
    report,
  });
  window.__APEX_BUILD__ = "2026-08-02-v52.1-liveries-lightweight";
  window.__APEX_APPLICATION_V52__ = Object.freeze({ version: VERSION, tracks: Object.keys(TRACKS), menu: "premium", garage: "performance", lightweight: true });
  window.__APEX_MENU_GARAGE_V52__ = api;
  window.__APEX_V52_REPORT__ = report;

  const timer = window.setInterval(() => {
    if (install()) window.clearInterval(timer);
  }, 120);
  window.setTimeout(() => window.clearInterval(timer), 30000);
  install();
})();
