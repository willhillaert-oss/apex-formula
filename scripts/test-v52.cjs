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

expect(/^0\.52\.\d+$/.test(pkg.version), `Version V52.x attendue, trouvée ${pkg.version}.`);
expect(html.includes("APEX FORMULA 2026 — V52 APPLICATION"), "Identité d’application V52 absente.");
expect(html.includes("ERREUR DE DÉMARRAGE V52"), "Diagnostic de démarrage V52 absent.");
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

if (failures.length) {
  console.error(failures.map((failure) => `ERREUR : ${failure}`).join("\n"));
  process.exit(1);
}
console.log("V52 validée : menu premium, 5 circuits, garage accessible, livrées, Perfect Fit et renderer partagé.");
