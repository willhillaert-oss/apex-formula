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

expect(pkg.version === "0.52.3", `Version attendue 0.52.3, trouvée ${pkg.version}.`);
expect(html.includes("APEX FORMULA 2026 — V52.3 APPLICATION"), "Identité d’application V52.3 absente.");
expect(html.includes("ERREUR DE DÉMARRAGE V52.3"), "Diagnostic de démarrage V52.3 absent.");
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
expect(source.includes("installGarageRuntimeFixes") && source.includes("withoutStoredCustomLivery"), "Protection de la sélection des livrées absente.");
expect(source.includes("applyBuiltInLivery,") && source.includes("APPLIQUÉE À LA VOITURE"), "Application des livrées proposées incomplète.");
for (const id of ["v20-livery-file", "v20-livery-scale", "v20-livery-rotation", "v20-livery-finish", "v20-garage-use"]) {
  expect(html.includes(`id="${id}"`), `Contrôle canonique du garage absent : ${id}.`);
}

expect(!/createElement\s*\(\s*[`'\"]canvas[`'\"]\s*\)/.test(source), "V52 ne doit pas créer de canvas.");
expect(!/WebGLRenderer|requestAnimationFrame|XMLHttpRequest|\bfetch\s*\(/.test(source), "V52 ne doit pas créer de renderer, boucle graphique ou requête réseau.");
expect(source.includes("createsCanvas: false") && source.includes("createsRenderer: false") && source.includes("circuitPreload: false"), "Garanties de performance V52 absentes.");
expect(!html.includes("`spa`,`monaco`,`monza`,`silverstone`,`zandvoort`,`zandvoort`"), "Inventaire de circuits dupliqué (format compact).");
expect(!html.includes('"spa", "monaco", "monza", "silverstone", "zandvoort", "zandvoort"'), "Inventaire de circuits dupliqué (format lisible).");
expect(!html.includes('"spa","monaco","monza","silverstone","zandvoort","zandvoort"'), "Inventaire de circuits dupliqué (format JSON compact).");

const modelIds = [
  "spa-francorchamps-model", "monaco-circuit-model", "monza-circuit-model",
  "silverstone-circuit-model-gzip", "zandvoort-circuit-model-gzip",
];
for (const id of modelIds) expect(Boolean(assets.assets?.[id]), `Ressource de circuit absente : ${id}.`);
expect(assets.transport === "external-binary-on-demand-v49", "Le chargement local à la demande a été modifié.");

function mockClassList(initial = false) {
  const values = new Set(initial ? ["selected"] : []);
  return {
    add: (...names) => names.forEach((name) => values.add(name)),
    remove: (...names) => names.forEach((name) => values.delete(name)),
    contains: (name) => values.has(name),
    toggle: (name, force) => {
      const active = force === undefined ? !values.has(name) : Boolean(force);
      if (active) values.add(name); else values.delete(name);
      return active;
    },
  };
}

function testBuiltInLiverySelection() {
  const customState = {
    active: true,
    selected: true,
    canvas: { id: "custom-canvas" },
  };
  const options = ["crimson", "azure", "volt", "violet", "custom"].map((id) => ({
    dataset: { value: id },
    classList: mockClassList(id === "custom"),
    setAttribute() {},
  }));
  const presets = ["crimson", "azure", "volt", "violet"].map((id) => ({
    dataset: { v52Livery: id },
    classList: mockClassList(id === "crimson"),
  }));
  for (const option of options) {
    option.click = () => {
      for (const entry of options) entry.classList.toggle("selected", entry === option);
      customState.selected = option.dataset.value === "custom" && customState.active;
    };
  }
  let previewObservation = null;
  let status = "";
  const manager = {
    _createPreview() {
      previewObservation = {
        active: customState.active,
        canvas: customState.canvas,
        selected: options.find((option) => option.classList.contains("selected"))?.dataset?.value,
      };
    },
    _settingsChanged() {},
    _syncInterface() {},
    _setStatus(message) { status = message; },
  };
  const document = {
    documentElement: { dataset: {} },
    getElementById() { return null; },
    querySelector(selector) {
      const exact = selector.match(/^#livery-options \[data-value="([^"]+)"\]$/);
      if (exact) return options.find((option) => option.dataset.value === exact[1]) || null;
      if (selector === "#livery-options [data-value].selected") {
        return options.find((option) => option.classList.contains("selected")) || null;
      }
      return null;
    },
    querySelectorAll(selector) {
      if (selector === "#livery-options [data-value]") return options;
      if (selector === "[data-v52-livery]") return presets;
      return [];
    },
    addEventListener() {},
  };
  const window = {
    setInterval: () => 1,
    clearInterval() {},
    setTimeout: () => 1,
    addEventListener() {},
  };
  window.window = window;
  window.document = document;
  const context = vm.createContext({
    window,
    document,
    console,
    Math,
    Object,
    Error,
    Event: class {},
    MutationObserver: class {},
    APEX_V20_LIVERY_STATE: customState,
    APEX_V20_GARAGE_MANAGER: manager,
  });
  new vm.Script(source, { filename: "v52-menu-garage.dynamic.js" }).runInContext(context);
  const api = window.__APEX_MENU_GARAGE_V52__;
  expect(typeof api?.applyBuiltInLivery === "function", "API dynamique de livrée V52.3 absente.");
  expect(api?.applyBuiltInLivery?.("azure") === true, "La livrée Azure n’a pas été appliquée.");
  expect(previewObservation?.selected === "azure", "L’aperçu n’utilise pas la livrée Azure sélectionnée.");
  expect(previewObservation?.active === false && previewObservation?.canvas === null, "La livrée personnalisée recouvre encore une livrée proposée.");
  expect(customState.active === true && customState.canvas?.id === "custom-canvas", "La livrée importée mémorisée a été détruite.");
  expect(customState.selected === false, "La livrée personnalisée reste active en course après une sélection proposée.");
  expect(status.includes("AZURE PULSE") && status.includes("GARAGE ET COURSE"), "Le garage ne confirme pas la livrée appliquée.");
}

try {
  testBuiltInLiverySelection();
} catch (error) {
  failures.push(`Test dynamique des livrées échoué : ${error.message}`);
}

if (failures.length) {
  console.error(failures.map((failure) => `ERREUR : ${failure}`).join("\n"));
  process.exit(1);
}
console.log("V52.3 validée : V52 originale préservée, livrées appliquées, menu premium, 5 circuits et renderer partagé.");
