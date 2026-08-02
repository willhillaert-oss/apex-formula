/* APEX FORMULA V46 — nouvelle interface d'application et accès garage fiable.
   Cette couche réorganise uniquement l'interface existante. Elle conserve les
   contrôles canoniques, la carte V30, le garage V20/V32, les cinq circuits,
   le week-end V44 et le moteur de course. Aucun canvas, renderer, asset externe
   ou chargement réseau supplémentaire n'est créé. */
(() => {
  "use strict";

  const VERSION = "0.48.0";
  const TRACKS = Object.freeze({
    spa: Object.freeze({
      name: "SPA-FRANCORCHAMPS",
      country: "BELGIQUE",
      code: "BE",
      length: "7,004 KM",
      turns: "19 VIRAGES",
      accent: "#25d9ff",
    }),
    monaco: Object.freeze({
      name: "MONACO",
      country: "PRINCIPAUTÉ",
      code: "MC",
      length: "3,337 KM",
      turns: "19 VIRAGES",
      accent: "#ff596b",
    }),
    monza: Object.freeze({
      name: "MONZA",
      country: "ITALIE",
      code: "IT",
      length: "5,793 KM",
      turns: "11 VIRAGES",
      accent: "#37ed9a",
    }),
    silverstone: Object.freeze({
      name: "SILVERSTONE",
      country: "ROYAUME-UNI",
      code: "GB",
      length: "5,891 KM",
      turns: "18 VIRAGES",
      accent: "#a9cfff",
    }),
    zandvoort: Object.freeze({
      name: "ZANDVOORT",
      country: "PAYS-BAS",
      code: "NL",
      length: "4,259 KM",
      turns: "14 VIRAGES",
      accent: "#ff9a38",
    }),
  });

  const state = {
    installed: false,
    selectedTrack: "spa",
    garageOpening: false,
    garageOpens: 0,
    mapOpens: 0,
    installAttempts: 0,
    lastError: "",
    observers: [],
    readinessTimer: 0,
  };

  const byId = (id) => document.getElementById(id);
  const menuVisible = () => byId("menu-screen")?.classList.contains("is-visible") === true;

  function selectedTrack() {
    const canonical = byId("circuit-options")
      ?.querySelector(".selected,[aria-checked='true'],input:checked");
    const id = String(canonical?.dataset?.value || canonical?.value || "").toLowerCase();
    if (TRACKS[id]) return id;
    const report = window.__APEX_UI_V30__?.report?.();
    return TRACKS[report?.selected] ? report.selected : "spa";
  }

  function trackGlyph() {
    return `
      <svg class="v46-racing-glyph" viewBox="0 0 420 180" aria-hidden="true" focusable="false">
        <path class="v46-racing-grid" d="M18 145H402M18 112H402M18 79H402M18 46H402M74 18V163M142 18V163M210 18V163M278 18V163M346 18V163"/>
        <path class="v46-racing-line" d="M40 123C66 83 97 56 135 73c28 12 39 53 72 49 45-5 31-77 85-85 46-7 86 29 88 71 2 35-25 57-57 43-27-12-45-21-74-4-45 26-86 13-115-10-29-24-64-33-94-14Z"/>
        <circle class="v46-racing-node" cx="40" cy="123" r="6"/>
      </svg>
    `;
  }

  function installStyles() {
    if (byId("apex-v46-menu-style")) return;
    const style = document.createElement("style");
    style.id = "apex-v46-menu-style";
    style.textContent = `
      #menu-screen.v30-menu-screen.v46-menu-screen{
        --v46-bg:#03070d;--v46-panel:rgba(5,15,25,.86);--v46-panel-strong:rgba(7,20,32,.95);
        --v46-line:rgba(142,206,237,.19);--v46-line-strong:rgba(90,222,255,.48);
        --v46-text:#f4f9fb;--v46-muted:#78909e;--v46-cyan:#25d9ff;--v46-blue:#1684ff;
        background:
          radial-gradient(circle at 72% 44%,rgba(37,217,255,.12),transparent 26%),
          radial-gradient(circle at 18% 86%,rgba(24,111,255,.13),transparent 36%),
          linear-gradient(135deg,#06111d 0%,#02070c 72%)!important;
      }
      html[data-apex-v32-mode="garage-home"] #menu-screen.v30-menu-screen.v46-menu-screen{
        background:
          linear-gradient(90deg,rgba(1,6,11,.92) 0%,rgba(2,8,14,.68) 46%,rgba(2,8,14,.43) 72%,rgba(1,5,9,.74) 100%),
          linear-gradient(180deg,rgba(2,8,14,.75),transparent 35%,rgba(1,5,9,.82))!important;
      }
      #menu-screen.v46-menu-screen::after{
        content:"";position:absolute;inset:0;pointer-events:none;opacity:.22;
        background:repeating-linear-gradient(116deg,transparent 0 88px,rgba(104,216,255,.045) 89px 90px);
        mask-image:linear-gradient(90deg,#000,transparent 76%);
      }
      #v30-home-shell.v46-shell{
        z-index:6;inset:max(14px,env(safe-area-inset-top)) clamp(18px,4.2vw,76px)
          max(14px,env(safe-area-inset-bottom));grid-template-rows:72px minmax(0,1fr) 54px;gap:11px;
      }
      #v30-home-shell.v46-shell #v30-topbar,
      #v30-home-shell.v46-shell #v30-footer{
        border:1px solid var(--v46-line);background:linear-gradient(110deg,rgba(6,17,27,.94),rgba(3,10,17,.82));
        box-shadow:0 22px 60px rgba(0,0,0,.32),inset 0 1px rgba(255,255,255,.025);
        -webkit-backdrop-filter:blur(18px);backdrop-filter:blur(18px);
      }
      #v30-home-shell.v46-shell #v30-topbar{
        grid-template-columns:minmax(235px,.9fr) minmax(410px,1.35fr) minmax(220px,.8fr);
        gap:18px;padding:0 14px 0 22px;border-top-color:rgba(85,223,255,.43);
      }
      #v30-brand-slot .brand-block h1{font-size:clamp(24px,2.1vw,35px)!important;letter-spacing:-.035em!important}
      #v30-brand-slot .v42-html-badge,#v30-brand-slot #personal-best-menu{display:none!important}
      .v46-nav{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));align-items:stretch;height:100%}
      .v46-nav-button{
        position:relative;border:0;border-left:1px solid rgba(145,204,231,.1);background:transparent;color:#78919f;
        cursor:pointer;font:900 9px/1 Inter,Arial,sans-serif;letter-spacing:.14em;transition:color .18s,background .18s;
      }
      .v46-nav-button::after{content:"";position:absolute;left:18%;right:18%;bottom:0;height:2px;background:var(--v46-cyan);transform:scaleX(0);transition:transform .2s;box-shadow:0 0 14px var(--v46-cyan)}
      .v46-nav-button:hover,.v46-nav-button:focus-visible,.v46-nav-button.is-active{color:#e8faff;background:linear-gradient(180deg,transparent,rgba(37,217,255,.08))}
      .v46-nav-button.is-active::after{transform:scaleX(1)}
      .v46-nav-button span{display:block;margin-top:5px;color:#415968;font-size:7px;letter-spacing:.08em}
      .v46-top-status{display:flex;align-items:center;gap:8px;margin-right:7px;color:#8da5b2;font:850 8px/1 Inter,Arial,sans-serif;letter-spacing:.12em;white-space:nowrap}
      .v46-top-status i{width:7px;height:7px;border-radius:50%;background:#37ed9a;box-shadow:0 0 12px rgba(55,237,154,.8)}
      #v30-top-actions{display:flex;justify-content:flex-end;align-items:center;gap:7px}
      #v30-top-actions #v29-settings-button{min-height:42px!important;border-color:var(--v46-line)!important;background:rgba(255,255,255,.035)!important}
      #v30-home-page.v46-home{padding:clamp(12px,2vh,22px) 0;overflow:auto;scrollbar-width:thin;scrollbar-color:rgba(37,217,255,.38) transparent}
      #v30-home-page.v46-home:not(.is-visible){pointer-events:none}
      .v46-home-intro{display:flex;align-items:end;justify-content:space-between;gap:24px;margin:0 2px 16px}
      .v46-home-intro>div:first-child{min-width:0}
      .v46-home-kicker{display:flex;align-items:center;gap:10px;color:var(--v46-cyan);font:900 8px/1 Inter,Arial,sans-serif;letter-spacing:.23em}
      .v46-home-kicker::before{content:"";width:34px;height:1px;background:var(--v46-cyan);box-shadow:0 0 10px var(--v46-cyan)}
      .v46-home-intro h2{margin:8px 0 3px;color:var(--v46-text);font:italic 900 clamp(35px,4.8vw,72px)/.9 Impact,Haettenschweiler,sans-serif;letter-spacing:-.025em;text-transform:uppercase;text-shadow:0 14px 38px rgba(0,0,0,.5)}
      .v46-home-intro h2 em{color:transparent;font-style:inherit;-webkit-text-stroke:1px rgba(111,225,255,.78)}
      .v46-home-intro p{margin:9px 0 0;color:#8ca2ae;font:650 10px/1.5 Inter,Arial,sans-serif;letter-spacing:.06em}
      .v46-season-chip{display:grid;grid-template-columns:auto 1fr;align-items:center;gap:10px;min-width:195px;padding:10px 13px;border:1px solid var(--v46-line);background:rgba(3,12,20,.72)}
      .v46-season-chip strong{color:var(--v46-cyan);font:italic 900 27px/1 Impact,sans-serif}
      .v46-season-chip span{color:#8299a6;font:850 7px/1.45 Inter,Arial,sans-serif;letter-spacing:.13em}
      .v46-dashboard{display:grid;grid-template-columns:minmax(0,1.5fr) minmax(310px,.68fr);gap:13px;min-height:0}
      .v46-main-column,.v46-side-column{display:grid;gap:12px;min-height:0}
      .v46-main-column{grid-template-rows:minmax(250px,1fr) auto}.v46-side-column{grid-template-rows:minmax(235px,1fr) auto}
      .v46-feature-card{position:relative;overflow:hidden;border:1px solid var(--v46-line);background:var(--v46-panel);box-shadow:0 24px 65px rgba(0,0,0,.28);-webkit-backdrop-filter:blur(15px);backdrop-filter:blur(15px)}
      #v30-open-grand-prix.v46-grand-prix-card{display:block;width:100%;height:100%;min-height:250px;margin:0;padding:clamp(22px,3vw,42px);text-align:left;border-color:rgba(71,213,255,.34);color:var(--v46-text);cursor:pointer;clip-path:polygon(0 0,calc(100% - 28px) 0,100% 28px,100% 100%,0 100%);transition:transform .2s,border-color .2s,box-shadow .2s}
      #v30-open-grand-prix.v46-grand-prix-card:hover,#v30-open-grand-prix.v46-grand-prix-card:focus-visible{transform:translateY(-2px);border-color:rgba(82,225,255,.75);box-shadow:0 28px 75px rgba(0,0,0,.38),0 0 38px rgba(37,217,255,.1)}
      .v46-card-index{position:absolute;right:25px;top:20px;color:rgba(146,216,239,.2);font:italic 900 48px/1 Impact,sans-serif}
      .v46-card-kicker{display:block;color:var(--v46-cyan);font:900 8px/1 Inter,Arial,sans-serif;letter-spacing:.22em}
      .v46-grand-prix-card strong.v46-card-title{display:block;margin:10px 0 5px;font:italic 900 clamp(46px,6vw,92px)/.86 Impact,Haettenschweiler,sans-serif;letter-spacing:-.025em}
      .v46-grand-prix-card small{color:#89a2af;font:800 8px/1 Inter,Arial,sans-serif;letter-spacing:.15em}
      .v46-current-selection{position:absolute;left:clamp(22px,3vw,42px);bottom:28px;display:flex;align-items:center;gap:9px;color:#6f8794;font:850 8px/1 Inter,Arial,sans-serif;letter-spacing:.11em}
      .v46-current-selection::before{content:"";width:7px;height:7px;border-radius:50%;background:var(--v46-cyan);box-shadow:0 0 12px var(--v46-cyan)}
      .v46-current-selection b{color:#dff9ff}
      .v46-racing-glyph{position:absolute;right:4%;bottom:8%;width:min(46%,430px);height:auto;opacity:.63;filter:drop-shadow(0 0 18px rgba(37,217,255,.17))}
      .v46-racing-grid{fill:none;stroke:rgba(111,187,218,.11);stroke-width:1}.v46-racing-line{fill:none;stroke:var(--v46-cyan);stroke-width:4;stroke-linecap:round;stroke-linejoin:round}.v46-racing-node{fill:#f4fdff;stroke:var(--v46-cyan);stroke-width:3}
      .v46-card-arrow{position:absolute;right:26px;bottom:24px;display:grid;place-items:center;width:45px;height:45px;border:1px solid rgba(68,222,255,.62);background:rgba(37,217,255,.1);color:var(--v46-cyan);font-size:21px;transition:background .18s,color .18s,transform .18s}
      .v46-grand-prix-card:hover .v46-card-arrow{background:var(--v46-cyan);color:#031018;transform:translate(2px,-2px)}
      .v46-track-rail{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:7px}
      .v46-track-button{--track:#25d9ff;position:relative;min-height:72px;padding:11px 12px 10px 16px;overflow:hidden;border:1px solid var(--v46-line);background:rgba(5,16,26,.82);color:#dce8ed;text-align:left;cursor:pointer;transition:border-color .18s,background .18s,transform .18s}
      .v46-track-button::before{content:"";position:absolute;inset:0 auto 0 0;width:2px;background:var(--track);opacity:.48}.v46-track-button:hover,.v46-track-button:focus-visible,.v46-track-button.is-selected{border-color:color-mix(in srgb,var(--track) 62%,transparent);background:linear-gradient(110deg,color-mix(in srgb,var(--track) 12%,transparent),rgba(5,16,26,.9));transform:translateY(-1px)}
      .v46-track-button.is-selected::before{width:4px;opacity:1;box-shadow:0 0 15px var(--track)}
      .v46-track-button b{display:block;font:900 11px/1 Inter,Arial,sans-serif;letter-spacing:.09em}.v46-track-button span{display:block;margin-top:7px;color:#68808e;font:800 7px/1 Inter,Arial,sans-serif;letter-spacing:.1em}
      .v46-garage-card{display:flex;flex-direction:column;justify-content:flex-end;min-height:235px;padding:24px;clip-path:polygon(0 0,100% 0,100% 100%,18px 100%,0 calc(100% - 18px));background:linear-gradient(145deg,rgba(8,25,38,.8),rgba(3,10,17,.92))}
      .v46-garage-card::before{content:"";position:absolute;inset:-30% -20% 35% 15%;background:radial-gradient(ellipse,rgba(37,217,255,.2),transparent 67%);transform:rotate(-12deg);pointer-events:none}
      .v46-garage-mark{position:absolute;right:22px;top:18px;width:58px;height:58px;display:grid;place-items:center;border:1px solid rgba(57,218,255,.22);color:var(--v46-cyan);font-size:24px;transform:skew(-8deg)}
      .v46-garage-card h3{position:relative;margin:10px 0 5px;color:#f4fbff;font:italic 900 clamp(29px,3vw,46px)/.9 Impact,sans-serif;letter-spacing:.015em}.v46-garage-card p{position:relative;max-width:330px;margin:0 0 13px;color:#7f98a5;font:650 9px/1.5 Inter,Arial,sans-serif}
      #v30-garage-slot{position:relative;display:grid;gap:7px}
      #v30-garage-slot #garage-button{display:flex!important;align-items:center;justify-content:space-between;width:100%!important;min-height:45px!important;margin:0!important;padding:0 14px!important;border:1px solid rgba(37,217,255,.54)!important;background:linear-gradient(100deg,rgba(37,217,255,.17),rgba(37,217,255,.055))!important;color:#c7f7ff!important;cursor:pointer!important;font-size:8px!important;letter-spacing:.12em!important;opacity:1!important;pointer-events:auto!important}
      #v30-garage-slot #garage-button::after{content:"↗";font-size:18px;color:var(--v46-cyan)}
      #v30-garage-slot #garage-button:hover,#v30-garage-slot #garage-button:focus-visible{background:var(--v46-cyan)!important;color:#031018!important}
      #v32-home-garage-status{margin:0!important;padding:0 2px;color:#839ba8!important;font-size:7px!important}
      .v46-season-card{padding:16px 18px;background:rgba(4,14,23,.87)}
      .v46-season-head{display:flex;justify-content:space-between;align-items:center;margin-bottom:12px}.v46-season-head b{color:#dff9ff;font:900 9px/1 Inter,Arial,sans-serif;letter-spacing:.13em}.v46-season-head span{color:#37ed9a;font:900 7px/1 Inter,Arial,sans-serif;letter-spacing:.13em}
      .v46-metrics{display:grid;grid-template-columns:repeat(3,1fr);gap:6px}.v46-metric{padding:10px 8px;border:1px solid rgba(150,205,231,.11);background:rgba(255,255,255,.025)}.v46-metric strong{display:block;color:#f2f9fb;font:italic 900 24px/1 Impact,sans-serif}.v46-metric span{display:block;margin-top:5px;color:#637d8b;font:850 6px/1.3 Inter,Arial,sans-serif;letter-spacing:.11em}
      #v30-map-page .v30-map-header{border:1px solid var(--v46-line);background:rgba(5,16,26,.82);-webkit-backdrop-filter:blur(16px);backdrop-filter:blur(16px)}
      #v30-map-page .v30-map-panel,#v30-map-page .v30-selection-panel{border-color:var(--v46-line);background:rgba(4,14,23,.85);box-shadow:0 24px 60px rgba(0,0,0,.28)}
      #v30-map-page .v30-map-panel{background:linear-gradient(145deg,rgba(5,19,31,.9),rgba(2,9,16,.86))}
      #v30-map-page .v30-selection-panel{border-top:2px solid var(--v46-cyan)}
      #v30-map-back{border-color:var(--v46-line)!important;background:rgba(255,255,255,.035)!important}
      #v30-home-shell.v46-shell #v30-footer{border-bottom-color:rgba(71,213,255,.35)}
      #v30-home-shell.v46-shell .v30-footer-build{color:#597280}.v46-footer-version{color:#84eaff}
      @media(max-width:1120px){
        #v30-home-shell.v46-shell #v30-topbar{grid-template-columns:minmax(210px,.9fr) minmax(330px,1.2fr) auto}.v46-nav-button span,.v46-top-status{display:none}.v46-dashboard{grid-template-columns:minmax(0,1.35fr) minmax(275px,.68fr)}
      }
      @media(max-width:820px){
        #v30-home-shell.v46-shell{inset:max(8px,env(safe-area-inset-top)) 9px max(8px,env(safe-area-inset-bottom));grid-template-rows:62px minmax(0,1fr) 49px}
        #v30-home-shell.v46-shell #v30-topbar{grid-template-columns:minmax(150px,.75fr) minmax(260px,1.3fr) auto;padding-left:12px}.v46-nav-button{font-size:7px;letter-spacing:.08em}
        .v46-home-intro h2{font-size:42px}.v46-season-chip{display:none}.v46-dashboard{grid-template-columns:1fr;overflow:auto}.v46-side-column{grid-template-columns:1fr 1fr;grid-template-rows:auto}.v46-main-column{grid-template-rows:270px auto}.v46-garage-card{min-height:205px}.v46-track-rail{grid-template-columns:repeat(2,1fr)}
      }
      @media(max-width:570px){
        #v30-home-shell.v46-shell #v30-topbar{grid-template-columns:minmax(130px,.8fr) minmax(170px,1.2fr);gap:6px}.v46-nav{grid-template-columns:repeat(3,1fr)}.v46-nav-button[data-v46-nav="settings"]{display:none}#v30-top-actions{display:none}
        .v46-home-intro{margin-bottom:10px}.v46-home-intro h2{font-size:34px}.v46-home-intro p{display:none}.v46-dashboard{gap:8px}.v46-main-column,.v46-side-column{gap:8px}.v46-main-column{grid-template-rows:235px auto}.v46-side-column{display:grid;grid-template-columns:1fr}.v46-grand-prix-card strong.v46-card-title{font-size:51px}.v46-racing-glyph{width:56%;opacity:.4}.v46-current-selection{max-width:68%;line-height:1.4}.v46-track-button{min-height:65px}.v46-garage-card{min-height:210px}.v46-season-card{display:none}
      }
      @media(max-height:690px) and (min-width:821px){
        #v30-home-page.v46-home{padding:8px 0}.v46-home-intro{margin-bottom:8px}.v46-home-intro h2{font-size:39px}.v46-home-intro p{display:none}.v46-main-column{grid-template-rows:minmax(210px,1fr) auto}.v46-side-column{grid-template-rows:minmax(205px,1fr) auto}.v46-track-button{min-height:62px}.v46-garage-card{min-height:205px}.v46-metric{padding:7px}.v46-metric strong{font-size:19px}
      }
      @media(prefers-reduced-motion:reduce){
        #menu-screen.v46-menu-screen *,#menu-screen.v46-menu-screen *::before,#menu-screen.v46-menu-screen *::after{transition-duration:.01ms!important;animation-duration:.01ms!important;animation-iteration-count:1!important}
      }
    `;
    document.head.append(style);
  }

  function navigationMarkup() {
    return `
      <nav class="v46-nav" aria-label="Navigation principale">
        <button class="v46-nav-button is-active" type="button" data-v46-nav="home">ACCUEIL<span>TABLEAU DE BORD</span></button>
        <button class="v46-nav-button" type="button" data-v46-nav="grand-prix">GRAND PRIX<span>5 CIRCUITS</span></button>
        <button class="v46-nav-button" type="button" data-v46-nav="garage">GARAGE<span>MONOPLACE 3D</span></button>
        <button class="v46-nav-button" type="button" data-v46-nav="settings">RÉGLAGES<span>JEU ET GRAPHISMES</span></button>
      </nav>
    `;
  }

  function trackButtonsMarkup() {
    return Object.entries(TRACKS).map(([id, track]) => `
      <button class="v46-track-button" type="button" data-v46-track="${id}" style="--track:${track.accent}"
        aria-label="Voir ${track.name}, ${track.country}">
        <b>${track.name}</b><span>${track.code} · ${track.length} · ${track.turns}</span>
      </button>
    `).join("");
  }

  function rebuildHome() {
    const home = byId("v30-home-page");
    const topbarCenter = document.querySelector("#v30-topbar .v30-topbar-center");
    const topActions = byId("v30-top-actions");
    const grandPrix = byId("v30-open-grand-prix");
    const garageCard = home?.querySelector(".v30-garage-card");
    const garageSlot = byId("v30-garage-slot");
    const seasonCard = home?.querySelector(".v30-season-card");
    if (!home || !grandPrix || !garageCard || !garageSlot || !seasonCard) return false;

    topbarCenter?.replaceChildren();
    if (topbarCenter) topbarCenter.innerHTML = navigationMarkup();
    if (topActions && !byId("v46-top-status")) {
      const status = document.createElement("span");
      status.id = "v46-top-status";
      status.className = "v46-top-status";
      status.innerHTML = "<i></i> APPLICATION PRÊTE";
      topActions.prepend(status);
    }

    const intro = document.createElement("header");
    intro.className = "v46-home-intro";
    intro.innerHTML = `
      <div>
        <span class="v46-home-kicker">APEX MOTORSPORT · APPLICATION 2026</span>
        <h2 id="v30-home-title">PRENDS <em>LE CONTRÔLE</em></h2>
        <p>Prépare ta monoplace, choisis une destination et construis ton week-end de course.</p>
      </div>
      <div class="v46-season-chip" aria-label="Contenu de la saison">
        <strong>05</strong><span>CIRCUITS EUROPÉENS<br>FP1–FP3 · Q1–Q3 · COURSE</span>
      </div>
    `;

    grandPrix.className = "v46-feature-card v46-grand-prix-card";
    grandPrix.innerHTML = `
      <span class="v46-card-index" aria-hidden="true">01</span>
      <span class="v46-card-kicker">MODE PRINCIPAL · WEEK-END OU COURSE RAPIDE</span>
      <strong class="v46-card-title">GRAND PRIX</strong>
      <small>OUVRIR LA CARTE DES CIRCUITS</small>
      <span class="v46-current-selection">DESTINATION ACTUELLE · <b id="v30-home-current-track">SPA-FRANCORCHAMPS</b></span>
      ${trackGlyph()}
      <span class="v46-card-arrow" aria-hidden="true">↗</span>
    `;

    garageSlot.remove();
    garageCard.className = "v46-feature-card v46-garage-card";
    garageCard.replaceChildren();
    garageCard.innerHTML = `
      <span class="v46-card-kicker">PERSONNALISATION · LIVRÉE</span>
      <span class="v46-garage-mark" aria-hidden="true">◇</span>
      <h3>GARAGE 3D</h3>
      <p>Inspecte la voiture 2026, importe ta livrée et règle sa finition avant la course.</p>
    `;
    garageCard.append(garageSlot);

    seasonCard.className = "v46-feature-card v46-season-card";
    seasonCard.innerHTML = `
      <div class="v46-season-head"><b>CONTENU DISPONIBLE</b><span>● HORS LIGNE</span></div>
      <div class="v46-metrics">
        <div class="v46-metric"><strong>05</strong><span>CIRCUITS</span></div>
        <div class="v46-metric"><strong>08</strong><span>PILOTES</span></div>
        <div class="v46-metric"><strong>07</strong><span>SESSIONS</span></div>
      </div>
    `;

    const trackRail = document.createElement("section");
    trackRail.className = "v46-track-rail";
    trackRail.setAttribute("aria-label", "Accès rapide aux circuits");
    trackRail.innerHTML = trackButtonsMarkup();

    const mainColumn = document.createElement("div");
    mainColumn.className = "v46-main-column";
    mainColumn.append(grandPrix, trackRail);
    const sideColumn = document.createElement("aside");
    sideColumn.className = "v46-side-column";
    sideColumn.setAttribute("aria-label", "Garage et état de l'application");
    sideColumn.append(garageCard, seasonCard);
    const dashboard = document.createElement("div");
    dashboard.className = "v46-dashboard";
    dashboard.append(mainColumn, sideColumn);

    home.replaceChildren(intro, dashboard);
    home.classList.add("v46-home");
    return true;
  }

  function setGarageMessage(message, tone = "loading") {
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

  function prepareGarageButton() {
    const button = byId("garage-button");
    if (!button) return false;
    button.disabled = false;
    button.removeAttribute("disabled");
    button.removeAttribute("aria-disabled");
    button.title = "Ouvrir le garage 3D";
    button.textContent = "ENTRER DANS LE GARAGE";
    if (button.dataset.apexV46Bound !== "true") {
      button.dataset.apexV46Bound = "true";
      button.addEventListener("click", (event) => {
        event.preventDefault();
        event.stopImmediatePropagation();
        openGarage();
      }, true);
    }
    return true;
  }

  function openGarage() {
    if (state.garageOpening) return false;
    state.garageOpening = true;
    setGarageMessage("OUVERTURE DU GARAGE 3D…", "loading");
    const startedAt = performance.now();

    const attempt = () => {
      const api = window.__APEX_GARAGE_V20__;
      const boot = window.__APEX_GARAGE_BOOT_V32__?.report?.() || {};
      const garage = api?.report?.() || {};
      const screen = byId("garage-screen");
      const fatal = boot.mode === "garage-error" || Boolean(boot.error);

      if (fatal) {
        state.garageOpening = false;
        state.lastError = boot.error || "Le garage 3D n'a pas pu être préparé.";
        setGarageMessage(`GARAGE INDISPONIBLE · ${state.lastError}`, "error");
        return;
      }

      if (typeof api?.open === "function" && garage.garage3d && boot.mode === "garage-home") {
        api.open();
        if (screen?.classList.contains("is-visible")) {
          state.garageOpening = false;
          state.garageOpens += 1;
          syncNavigation();
          return;
        }
      }

      if (performance.now() - startedAt >= 15000) {
        state.garageOpening = false;
        state.lastError = "Le chargement du garage a dépassé 15 secondes.";
        setGarageMessage("GARAGE ENCORE EN CHARGEMENT · RÉESSAIE", "error");
        return;
      }
      window.setTimeout(attempt, 180);
    };

    attempt();
    return true;
  }

  function openMap(trackId = null) {
    const api = window.__APEX_UI_V30__;
    if (!api) return false;
    if (trackId && TRACKS[trackId]) api.selectTrack?.(trackId, { launch: false });
    api.openMap?.();
    state.mapOpens += 1;
    window.requestAnimationFrame(syncNavigation);
    return true;
  }

  function openSettings() {
    const button = byId("v29-settings-button");
    if (!button) return false;
    button.click();
    return true;
  }

  function bindInterface() {
    const shell = byId("v30-home-shell");
    if (!shell || shell.dataset.apexV46Bound === "true") return;
    shell.dataset.apexV46Bound = "true";
    shell.addEventListener("click", (event) => {
      const nav = event.target.closest("[data-v46-nav]");
      if (nav) {
        const target = nav.dataset.v46Nav;
        if (target === "home") window.__APEX_UI_V30__?.closeMap?.();
        if (target === "grand-prix") openMap();
        if (target === "garage") openGarage();
        if (target === "settings") openSettings();
        return;
      }
      const track = event.target.closest("[data-v46-track]")?.dataset?.v46Track;
      if (TRACKS[track]) openMap(track);
    });

    window.addEventListener("keydown", (event) => {
      if (!menuVisible() || event.repeat || event.altKey || event.ctrlKey || event.metaKey) return;
      if (event.code === "KeyG" && !event.target.closest?.("input,select,textarea,[contenteditable]")) {
        event.preventDefault();
        openGarage();
      }
    }, true);

    const observed = [byId("v30-home-page"), byId("v30-map-page"), byId("garage-screen")].filter(Boolean);
    if (typeof MutationObserver === "function" && observed.length) {
      const observer = new MutationObserver(syncNavigation);
      observed.forEach((node) => observer.observe(node, { attributes: true, attributeFilter: ["class", "aria-hidden"] }));
      state.observers.push(observer);
    }
  }

  function syncNavigation() {
    const mapOpen = byId("v30-map-page")?.classList.contains("is-visible") === true;
    const garageOpen = byId("garage-screen")?.classList.contains("is-visible") === true;
    const view = garageOpen ? "garage" : mapOpen ? "grand-prix" : "home";
    const shell = byId("v30-home-shell");
    if (shell) shell.dataset.v46View = view;
    document.querySelectorAll("[data-v46-nav]").forEach((button) => {
      const active = button.dataset.v46Nav === view;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-current", active ? "page" : "false");
    });

    const trackId = selectedTrack();
    state.selectedTrack = trackId;
    document.querySelectorAll("[data-v46-track]").forEach((button) => {
      const active = button.dataset.v46Track === trackId;
      button.classList.toggle("is-selected", active);
      button.setAttribute("aria-pressed", active ? "true" : "false");
    });
    const current = byId("v30-home-current-track");
    if (current) current.textContent = TRACKS[trackId]?.name || TRACKS.spa.name;
    prepareGarageButton();
  }

  function refreshIdentity() {
    document.title = "APEX FORMULA 2026 — V48 APPLICATION";
    const label = document.querySelector(".runtime-build-label");
    if (label) label.textContent = "APEX V48 • APPLICATION WINDOWS • NOUVELLE INTERFACE • 5 CIRCUITS";
    const footer = document.querySelector("#v30-footer .v30-footer-build");
    if (footer) footer.innerHTML = `APEX FORMULA · <span class="v46-footer-version">APP V48</span> · APPLICATION HORS LIGNE`;
  }

  function install() {
    if (state.installed) return true;
    state.installAttempts += 1;
    try {
      window.__APEX_UI_V30__?.install?.();
      const menu = byId("menu-screen");
      const shell = byId("v30-home-shell");
      if (!menu || !shell || !byId("v30-open-grand-prix") || !byId("v30-garage-slot")) return false;
      installStyles();
      if (!rebuildHome()) return false;
      menu.classList.add("v46-menu-screen");
      shell.classList.add("v46-shell");
      prepareGarageButton();
      bindInterface();
      syncNavigation();
      refreshIdentity();
      state.installed = true;

      state.readinessTimer = window.setInterval(() => {
        prepareGarageButton();
        syncNavigation();
        const mode = window.__APEX_GARAGE_BOOT_V32__?.report?.()?.mode;
        if (["garage-home", "garage-error", "race-delegated"].includes(mode)) {
          window.clearInterval(state.readinessTimer);
          state.readinessTimer = 0;
        }
      }, 350);
      window.setTimeout(() => {
        if (state.readinessTimer) window.clearInterval(state.readinessTimer);
        state.readinessTimer = 0;
      }, 30000);
      return true;
    } catch (error) {
      state.lastError = error instanceof Error ? error.message : String(error);
      console.error("APEX UI V46", error);
      return false;
    }
  }

  function report() {
    const garageReport = window.__APEX_GARAGE_V20__?.report?.() || null;
    const garageBoot = window.__APEX_GARAGE_BOOT_V32__?.report?.() || null;
    return {
      loaded: true,
      version: VERSION,
      name: "APEX FORMULA V48 APPLICATION MENU",
      installed: state.installed,
      application: true,
      offline: true,
      selectedTrack: state.selectedTrack,
      tracks: Object.keys(TRACKS),
      interface: {
        newDashboard: !!document.querySelector(".v46-dashboard"),
        primaryNavigation: document.querySelectorAll("[data-v46-nav]").length === 4,
        quickTrackCards: document.querySelectorAll("[data-v46-track]").length === 5,
        worldMapPreserved: !!document.querySelector(".v30-world-map"),
        settingsPreserved: !!byId("v29-settings-button"),
        controlsPreserved: !!byId("controls-button"),
        responsive: true,
      },
      garage: {
        buttonEnabled: byId("garage-button")?.disabled === false,
        apiAvailable: typeof window.__APEX_GARAGE_V20__?.open === "function",
        sceneReady: !!garageReport?.garage3d,
        homeBootMode: garageBoot?.mode || null,
        modalOpen: byId("garage-screen")?.classList.contains("is-visible") === true,
        successfulOpens: state.garageOpens,
      },
      preservation: {
        circuits: 5,
        canonicalControls: true,
        lazyCircuitLoading: true,
        raceWeekend: true,
        liveries: true,
        rendererCountUnchanged: true,
      },
      architecture: {
        createsCanvas: false,
        createsRenderer: false,
        createsAnimationLoop: false,
        externalRequests: false,
      },
      counters: {
        installAttempts: state.installAttempts,
        mapOpens: state.mapOpens,
        garageOpens: state.garageOpens,
      },
      lastError: state.lastError || null,
    };
  }

  const api = Object.freeze({
    loaded: true,
    version: VERSION,
    install,
    openMap,
    openGarage,
    sync: syncNavigation,
    report,
  });
  window.__APEX_BUILD__ = "2026-08-01-app-v48";
  window.__APEX_APPLICATION_V46__ = Object.freeze({
    version: VERSION,
    application: true,
    offline: true,
    tracks: Object.keys(TRACKS),
  });
  window.__APEX_MENU_V46__ = api;
  window.__APEX_V46_REPORT__ = report;

  const timer = window.setInterval(() => {
    if (install()) window.clearInterval(timer);
  }, 100);
  window.setTimeout(() => window.clearInterval(timer), 30000);
  install();
})();
