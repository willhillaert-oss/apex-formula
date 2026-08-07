"use strict";

const fs = require("fs");
const path = require("path");
const vm = require("vm");

const root = path.resolve(__dirname, "..");
const source = fs.readFileSync(path.join(root, "patches", "v52-global-polish.js"), "utf8").trim();
const html = fs.readFileSync(path.join(root, "game", "APEX_FORMULA_CURRENT.html"), "utf8");
const fastLoading = fs.readFileSync(path.join(root, "patches", "v49-fast-loading.js"), "utf8");
const mainSource = fs.readFileSync(path.join(root, "main.cjs"), "utf8");
const packageJson = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
const failures = [];
const expect = (condition, message) => { if (!condition) failures.push(message); };

try { new vm.Script(source, { filename: "v52-global-polish.js" }); }
catch (error) { failures.push(`Syntaxe V52.7 invalide : ${error.message}`); }

expect(packageJson.scripts?.["test:v52.7"] === "node scripts/test-v527.cjs", "Le test V52.7 n’est pas déclaré.");
expect((html.match(/id="apex-v527-global-polish"/g) || []).length === 1, "Le module V52.7 doit être injecté une seule fois.");
expect(html.includes(`<script id="apex-v527-global-polish">\n${source}\n</script>`), "Le module V52.7 assemblé n’est pas synchronisé.");
for (const marker of ["webglContextRecovery: true", "fluidFallbackOnRestoreFailure: true", "createsRenderer: false"]) {
  expect(source.includes(marker), `Fonction V52.7 absente : ${marker}`);
}
expect(!/createElement\s*\(\s*[`'\"]canvas[`'\"]\s*\)/.test(source), "V52.7 ne doit pas créer de canvas.");
expect(!/requestAnimationFrame|\bfetch\s*\(|XMLHttpRequest|WebGLRenderer/.test(source), "V52.7 ne doit pas créer de boucle graphique, réseau ou renderer.");
expect(fastLoading.includes("preloadInFlight") && fastLoading.includes("queuedTrack"), "Le préchargement sérialisé des gros circuits est absent.");
expect(mainSource.includes("data.byteLength > GAME_ASSET_CACHE_LIMIT") && mainSource.includes("gameAssetCacheBytes + data.byteLength > GAME_ASSET_CACHE_LIMIT"), "La limite stricte du cache Electron est absente.");

try {
  const canvasListeners = new Map();
  const messages = [];
  const canvas = { addEventListener(type, handler) { canvasListeners.set(type, handler); } };
  const game = {
    world: { circuit: { id: "spa" }, renderer: { domElement: canvas }, qualityMode: "auto", setQuality(mode) { this.qualityMode = mode; } },
    input: { clear() {} },
    ui: { showMessage(value) { messages.push(value); } },
    fixedUpdate() { return "fixed"; },
  };
  const context = { console, window: null, document: { querySelector() { return canvas; } }, performance: { now: () => 1000 }, Event: class Event { constructor(type) { this.type = type; } }, dispatchEvent() {} };
  context.window = context;
  context.__APEX_FORMULA__ = game;
  context.addEventListener = () => {};
  vm.runInNewContext(source, context, { filename: "v52-global-polish.js" });
  expect(context.__APEX_GLOBAL_POLISH_V527__?.version === "52.7", "API V52.7 absente.");
  expect(game.fixedUpdate() === "fixed", "La boucle fixe canonique n’est pas préservée.");
  expect(canvasListeners.has("webglcontextlost"), "Le contexte WebGL n’est pas surveillé.");
  expect(canvasListeners.has("webglcontextrestored"), "La restauration WebGL n’est pas surveillée.");
  const lost = { prevented: false, preventDefault() { this.prevented = true; } };
  canvasListeners.get("webglcontextlost")(lost);
  canvasListeners.get("webglcontextrestored")();
  expect(lost.prevented, "La perte de contexte doit être rendue récupérable.");
  const report = context.__APEX_GLOBAL_POLISH_V527__.report();
  expect(report.graphicsRecovery.contextLosses === 1, "La perte WebGL n’est pas comptée.");
  expect(report.graphicsRecovery.contextRestores === 1, "La restauration WebGL n’est pas comptée.");
  expect(messages.length >= 2, "Le joueur ne reçoit pas le retour visuel de récupération.");
} catch (error) {
  failures.push(`Le test d’installation V52.7 a échoué : ${error.message}`);
}

if (failures.length) {
  console.error(failures.map((failure) => `ERREUR : ${failure}`).join("\n"));
  process.exit(1);
}
console.log("V52.7 validée : récupération WebGL, fallback Fluide et boucle PC préservée.");
