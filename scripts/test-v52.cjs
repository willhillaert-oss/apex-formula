"use strict";

const fs = require("fs");
const path = require("path");
const vm = require("vm");

const root = path.resolve(__dirname, "..");
const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
const source = fs.readFileSync(path.join(root, "patches", "v52-menu-garage.js"), "utf8").trim();
const html = fs.readFileSync(path.join(root, "game", "APEX_FORMULA_CURRENT.html"), "utf8");
const assets = JSON.parse(fs.readFileSync(path.join(root, "game", "assets-runtime", "manifest.json"), "utf8"));
const failures = [];
const expect = (condition, message) => { if (!condition) failures.push(message); };

try {
  new vm.Script(source, { filename: "v52-menu-garage.js" });
} catch (error) {
  failures.push(`Syntaxe V52 invalide : ${error.message}`);
}

try {
  const selected = new Set(["crimson"]);
  const options = ["crimson", "azure", "volt", "violet", "custom"].map((id) => ({
    dataset: { value: id },
    classList: {
      toggle(name, active) {
        if (name !== "selected") return;
        if (active) selected.add(id);
        else selected.delete(id);
      },
    },
    setAttribute() {},
    click() {
      selected.clear();
      selected.add(id);
    },
  }));
  const livery = { active: true, selected: true, name: "CUSTOM TEST" };
  const previewActiveStates = [];
  let statusMessage = "";
  let persistCalls = 0;
  const manager = {
    scene: null,
    _createPreview() { previewActiveStates.push(livery.active); },
    _settingsChanged() {},
    _buildScene() {},
    _syncInterface() {},
    _setStatus(message) { statusMessage = message; },
  };
  const documentMock = {
    title: "",
    documentElement: { dataset: {}, classList: { toggle() {} } },
    head: { appendChild() {} },
    getElementById() { return null; },
    querySelector(selector) {
      const exact = /#livery-options \[data-value="([^"]+)"\]/.exec(selector);
      if (exact) return options.find((option) => option.dataset.value === exact[1]) || null;
      if (selector === "#livery-options [data-value].selected") {
        return options.find((option) => selected.has(option.dataset.value)) || null;
      }
      return null;
    },
    querySelectorAll(selector) {
      if (selector === "#livery-options [data-value]") return options;
      return [];
    },
  };
  const context = {
    console,
    navigator: { deviceMemory: 4, hardwareConcurrency: 4 },
    document: documentMock,
    APEX_V20_GARAGE_MANAGER: manager,
    APEX_V20_LIVERY_STATE: livery,
    apexV20LiveryPersist() { persistCalls += 1; },
    Event: class {},
  };
  context.window = {
    setInterval: () => 1,
    clearInterval() {},
    setTimeout: () => 1,
    clearTimeout() {},
    __APEX_GARAGE_V20__: { getActiveLivery: () => ({ ...livery }) },
  };
  vm.createContext(context);
  new vm.Script(source, { filename: "v52-menu-garage.js" }).runInContext(context);
  const applied = context.window.__APEX_MENU_GARAGE_V52__.applyBuiltInLivery("azure");
  expect(applied === true, "La livrée Azure ne peut pas être appliquée.");
  expect(selected.has("azure") && selected.size === 1, "La sélection Azure n’est pas exclusive.");
  expect(livery.active === true && livery.selected === false, "La livrée personnalisée doit rester sauvegardée mais inactive.");
  expect(previewActiveStates.at(-1) === false, "Le revêtement personnalisé recouvre encore l’aperçu officiel.");
  expect(statusMessage.includes("AZURE PULSE APPLIQUÉE"), "La confirmation Azure est absente.");
  expect(persistCalls >= 1, "Le choix de livrée officielle n’est pas mémorisé.");
} catch (error) {
  failures.push(`Test fonctionnel des livrées V52.1 impossible : ${error.stack || error.message}`);
}

expect(pkg.version === "0.52.1", `Version attendue 0.52.1, trouvée ${pkg.version}.`);
expect(html.includes("APEX FORMULA 2026 — V52.1 APPLICATION"), "Identité d’application V52.1 absente.");
expect(html.includes("ERREUR DE DÉMARRAGE V52.1"), "Diagnostic de démarrage V52.1 absent.");
expect((html.match(/id="apex-v52-menu-garage"/g) || []).length === 1, "Le module V52 doit être injecté exactement une fois.");
expect(html.includes(`<script id="apex-v52-menu-garage">\n${source}\n</script>`), "Le module V52 assemblé n’est pas synchronisé exactement.");
expect(source.includes("__APEX_APPLICATION_V52__") && source.includes("__APEX_MENU_GARAGE_V52__") && source.includes("__APEX_V52_REPORT__"), "API et rapport V52 incomplets.");

for (const track of ["spa", "monaco", "monza", "silverstone", "zandvoort"]) {
  expect(source.includes(`${track}: Object.freeze({`), `Circuit ${track} absent du menu V52.`);
}
expect(source.includes("CIRCUITS · 08 PILOTES") && source.includes("FP1–FP3 · Q1–Q3 · COURSE"), "Résumé de saison V52 incomplet.");
expect(source.includes("v52-weekend-flow") && source.includes("is-qualifying") && source.includes("is-race"), "Chronologie du week-end absente du menu.");
expect(source.includes("data-v52-action=\"garage\"") && source.includes("async function openGarage()"), "Accès direct au garage absent.");
expect(source.includes("boot.prepare(game)") && source.includes("8000"), "Préparation fiable et bornée du garage absente.");
expect(source.includes("v52-perfect-fit") && source.includes("applyPerfectFit"), "Réglage Perfect Fit absent.");
expect(source.includes("data-v52-view=\"front\"") && source.includes("data-v52-view=\"side\"") && source.includes("data-v52-view=\"rear\""), "Angles de vue du garage incomplets.");
for (const livery of ["crimson", "azure", "volt", "violet"]) {
  expect(source.includes(`${livery}: Object.freeze({`), `Livrée officielle absente : ${livery}.`);
}
expect(source.includes("VALIDER ET RETOURNER AU MENU"), "Validation et retour au menu absents du garage.");
expect(source.includes("runWithoutCustomOverlay") && source.includes("custom.selected = false"), "Les livrées proposées ne remplacent pas fiablement la livrée personnalisée.");
expect(source.includes("APPLIQUÉE À LA VOITURE · GARAGE ET COURSE"), "Confirmation d’application des livrées absente.");
for (const id of ["v20-livery-file", "v20-livery-scale", "v20-livery-rotation", "v20-livery-finish", "v20-garage-use"]) {
  expect(html.includes(`id="${id}"`), `Contrôle canonique du garage absent : ${id}.`);
}

expect(!/createElement\s*\(\s*[`'\"]canvas[`'\"]\s*\)/.test(source), "V52 ne doit pas créer de canvas.");
expect(!/WebGLRenderer|requestAnimationFrame|XMLHttpRequest|\bfetch\s*\(/.test(source), "V52 ne doit pas créer de renderer, boucle graphique ou requête réseau.");
expect(source.includes("createsCanvas: false") && source.includes("createsRenderer: false") && source.includes("circuitPreload: false"), "Garanties de performance V52 absentes.");
expect(source.includes("lightweightAssetCache: true") && source.includes("garageShadowSize"), "Mode léger V52.1 incomplet.");
expect(!html.includes("`spa`,`monaco`,`monza`,`silverstone`,`zandvoort`,`zandvoort`"), "Inventaire de circuits dupliqué (format compact).");
expect(!html.includes('"spa", "monaco", "monza", "silverstone", "zandvoort", "zandvoort"'), "Inventaire de circuits dupliqué (format lisible).");
expect(!html.includes('"spa","monaco","monza","silverstone","zandvoort","zandvoort"'), "Inventaire de circuits dupliqué (format JSON compact).");

const modelIds = [
  "spa-francorchamps-model", "monaco-circuit-model", "monza-circuit-model",
  "silverstone-circuit-model-gzip", "zandvoort-circuit-model-gzip",
];
for (const id of modelIds) expect(Boolean(assets.assets?.[id]), `Ressource de circuit absente : ${id}.`);
expect(assets.transport === "external-binary-on-demand-v49", "Le chargement local à la demande a été modifié.");
expect(assets.totalBytes <= 125 * 1024 * 1024, `Les modèles restent trop lourds : ${assets.totalBytes} octets.`);
expect(assets.totalBytes >= 110 * 1024 * 1024, "Les ressources 3D semblent incomplètes.");
expect(assets.assets?.["apex-formula-2026-model"]?.bytes === 17927044, "La monoplace optimisée n’est pas installée.");

if (failures.length) {
  console.error(failures.map((failure) => `ERREUR : ${failure}`).join("\n"));
  process.exit(1);
}
console.log("V52.1 validée : livrées appliquées, modèles allégés, garage optimisé et cinq circuits complets.");
