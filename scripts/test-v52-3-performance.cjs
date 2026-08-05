"use strict";

const assert = require("assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const root = path.resolve(__dirname, "..");
const source = fs.readFileSync(path.join(root, "patches", "v52-3-performance.js"), "utf8");
const weekendSource = fs.readFileSync(path.join(root, "patches", "v47-weekend.js"), "utf8");
const html = fs.readFileSync(path.join(root, "game", "APEX_FORMULA_CURRENT.html"), "utf8");

const timeoutFunctionSource = weekendSource.match(/function launchTimeoutForTrack\(currentGame = runtime\.game\) \{[\s\S]*?\n  \}/)?.[0];
assert.ok(timeoutFunctionSource, "Fonction de délai adaptatif V47 absente");
const timeoutForTrack = vm.runInNewContext(`(() => {
  const LOAD_TIMEOUT_MS = 10000;
  const LOAD_TIMEOUT_ZANDVOORT_MS = 45000;
  const runtime = { game: { id: "spa" } };
  const currentTrackId = (currentGame) => currentGame?.id;
  return (${timeoutFunctionSource});
})()`);
assert.equal(timeoutForTrack({ id: "spa" }), 10000, "Spa ne conserve pas le budget de 10 secondes");
assert.equal(timeoutForTrack({ id: "monaco" }), 10000, "Monaco ne conserve pas le budget de 10 secondes");
assert.equal(timeoutForTrack({ id: "monza" }), 10000, "Monza ne conserve pas le budget de 10 secondes");
assert.equal(timeoutForTrack({ id: "silverstone" }), 10000, "Silverstone ne conserve pas le budget de 10 secondes");
assert.equal(timeoutForTrack({ id: "zandvoort" }), 45000, "Le premier week-end Zandvoort reste limité à 10 secondes");

assert.equal((html.match(/id="apex-v52-3-performance"/g) || []).length, 1, "Module performance V52.3 absent ou dupliqué");
assert.equal((html.match(/const LOAD_TIMEOUT_ZANDVOORT_MS = 45000;/g) || []).length, 1, "Délai Zandvoort adaptatif absent");
assert.ok(html.includes("milliseconds = launchTimeoutForTrack()"), "Le week-end utilise encore un délai fixe");
assert.ok(html.includes('currentTrackId(currentGame) === "zandvoort" ? LOAD_TIMEOUT_ZANDVOORT_MS : LOAD_TIMEOUT_MS'), "Sélection du délai par circuit absente");
assert.equal((html.match(/const APEX_V52_3_GRAPHICS_SCAN_SCHEDULER = new WeakMap\(\);/g) || []).length, 1, "Ordonnanceur graphique absent ou dupliqué");
assert.ok(!html.includes("for (const delay of [250, 900, 2400, 6000])"), "Les quatre rescans graphiques redondants sont encore actifs");

function classList() {
  const values = new Set(["is-visible"]);
  return {
    add(...names) { names.forEach((name) => values.add(name)); },
    remove(...names) { names.forEach((name) => values.delete(name)); },
    contains(name) { return values.has(name); },
  };
}

const documentListeners = new Map();
const windowListeners = new Map();
const canvasListeners = new Map();
const loading = { classList: classList() };
const store = new Map([
  ["apex-formula-2026-model", new Uint8Array(128)],
  ["zandvoort-circuit-model-gzip", new Uint8Array(256)],
]);

const bodyParent = { visible: false, parent: null };
const body = {
  isMesh: true,
  name: "BODY_CHASSIS_CORE_CONTINUOUS_MESH",
  visible: false,
  parent: bodyParent,
  geometry: { exact: true },
  material: { exact: true },
};
const wheel = {
  isMesh: true,
  name: "WHEEL_FL_TIRE_MESH",
  visible: true,
  parent: bodyParent,
};
const carRoot = {
  visible: false,
  parent: null,
  traverse(callback) { [body, wheel].forEach(callback); },
};
bodyParent.parent = carRoot;
const circuitRoot = { visible: false, parent: null };
const scene = { visible: true, parent: null };
circuitRoot.parent = scene;

let renderListFlushes = 0;
let rendererResets = 0;
const canvas = {
  addEventListener(name, callback) { canvasListeners.set(name, callback); },
};
const renderer = {
  domElement: canvas,
  renderLists: { dispose() { renderListFlushes += 1; } },
  info: { reset() {} },
  resetState() { rendererResets += 1; },
};
let now = 1000;
let starts = 0;
let returns = 0;
let pauses = 0;
let inputClears = 0;
let startReject = false;
let scans = 0;
let qualityCalls = 0;
const world = {
  circuit: { id: "zandvoort", group: circuitRoot },
  scene,
  renderer,
  qualityMode: "auto",
  resize() {},
  setQuality() { qualityCalls += 1; },
  updateCamera() { return "camera"; },
};
const player = { mesh: carRoot };
const game = {
  state: "menu",
  world,
  player,
  aiVehicles: [],
  race: null,
  accumulator: 3,
  lastFrameTime: 0,
  input: { clear() { inputClears += 1; } },
  ui: { showMessage() {}, showMenu() {} },
  startNewRace() {
    starts += 1;
    if (startReject) return Promise.reject(new Error("launch-test"));
    this.state = "race";
    this.race = { phase: "racing" };
    return Promise.resolve("started");
  },
  returnToMenu() {
    returns += 1;
    this.state = "menu";
    this.race = null;
    return "menu";
  },
  createMenuCar() { return "car"; },
  togglePause() { pauses += 1; },
};

const document = {
  hidden: false,
  addEventListener(name, callback) { documentListeners.set(name, callback); },
  getElementById(id) { return id === "loading-screen" ? loading : null; },
};
const context = {
  console,
  document,
  performance: { now: () => { now += 300; return now; } },
  Promise,
  Uint8Array,
  Map,
  WeakMap,
  WeakSet,
  setInterval() { return 1; },
  clearInterval() {},
  window: null,
};
context.window = context;
context.addEventListener = (name, callback) => windowListeners.set(name, callback);
context.__APEX_FORMULA__ = game;
context.__APEX_ASSETS__ = store;
context.__APEX_DESKTOP_ASSET_REPORT__ = { activeAsset: null, progress: 100, error: "" };
context.__APEX_GRAPHICS_V49__ = { scan() { scans += 1; } };
context.__APEX_V52_3_GRAPHICS_SCAN_STATS__ = { requests: 3, immediate: 3, deferred: 1, cancelled: 2 };

vm.runInNewContext(source, context, { filename: "v52-3-performance.js" });
assert.equal(typeof context.__APEX_V52_3_PERFORMANCE__?.report, "function", "API performance V52.3 absente");
assert.equal(store.size, 0, "Les gros octets bruts restent retenus après construction du monde");
assert.equal(body.geometry.exact, true, "La géométrie exacte de la voiture a été modifiée");
assert.equal(body.material.exact, true, "Le matériau exact de la voiture a été modifié");
assert.equal(carRoot.visible, true, "La racine de la voiture reste invisible");
assert.equal(bodyParent.visible, true, "Un parent de carrosserie reste invisible");
assert.equal(body.visible, true, "La carrosserie essentielle reste invisible");
assert.equal(circuitRoot.visible, true, "La racine du circuit reste invisible");
assert.ok(renderListFlushes >= 0, "Nettoyage des render lists invalide");

async function run() {
  const first = game.startNewRace();
  const second = game.startNewRace();
  assert.strictEqual(first, second, "Deux lancements concurrents ne partagent pas la même promesse");
  assert.equal(await first, "started");
  assert.equal(starts, 1, "Le moteur a lancé deux grilles concurrentes");
  assert.ok(renderListFlushes >= 1, "Les références de rendu de l’ancienne grille ne sont pas purgées");

  let prevented = false;
  canvasListeners.get("webglcontextlost")?.({ preventDefault() { prevented = true; } });
  assert.equal(prevented, true, "La restauration du contexte WebGL n’est pas autorisée");
  assert.equal(pauses, 1, "La course n’est pas mise en pause lors d’une perte GPU");
  canvasListeners.get("webglcontextrestored")?.({});
  assert.equal(rendererResets, 1, "L’état du renderer n’est pas resynchronisé");
  assert.equal(qualityCalls, 1, "Le profil graphique n’est pas restauré");
  assert.equal(scans, 1, "Le PBR n’est pas rescanné après restauration GPU");

  document.hidden = true;
  documentListeners.get("visibilitychange")?.();
  assert.equal(game.accumulator, 0, "L’accumulateur conserve un retard après masquage");
  document.hidden = false;
  documentListeners.get("visibilitychange")?.();
  windowListeners.get("focus")?.();
  assert.ok(inputClears >= 3, "Les commandes restent bloquées après changement de fenêtre");

  game.state = "menu";
  startReject = true;
  await assert.rejects(game.startNewRace(), /launch-test/);
  assert.equal(loading.classList.contains("is-visible"), false, "L’écran de chargement reste bloqué après erreur");
  const report = context.__APEX_V52_3_PERFORMANCE_REPORT__();
  assert.equal(report.loading.adaptiveWeekendTimeoutMs, 45000);
  assert.equal(report.loading.cancelledRedundantScans, 2);
  assert.equal(report.memory.rawBytesReleased, 384);
  assert.equal(report.rendering.carParentVisibilityGuard, true);
  assert.equal(report.rendering.contextLost, 1);
  assert.equal(report.rendering.contextRestored, 1);
  assert.equal(report.lifecycle.launchRecoveries, 1);
  assert.equal(report.architecture.createsRenderer, false);
  assert.equal(report.architecture.createsAnimationLoop, false);
  assert.equal(report.preservation.exactCarAsset, true);
  assert.equal(report.lastError, "launch-test");
  console.log("Performance V52.3 validée : délai Zandvoort, mémoire brute, visibilité, GPU, focus et reprise après erreur.");
}

run().catch((error) => {
  console.error(error?.stack || error);
  process.exit(1);
});
