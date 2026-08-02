"use strict";

const assert = require("assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const source = fs.readFileSync(path.resolve(__dirname, "..", "patches", "v50-exceptional.js"), "utf8");
const created = [];
const storage = new Map();
const listeners = new Map();
let originalStarts = 0;
let selectedTyre = null;
let pitRequests = 0;
let quality = "auto";

function classList() {
  const values = new Set();
  return {
    add: (...names) => names.forEach((name) => values.add(name)),
    remove: (...names) => names.forEach((name) => values.delete(name)),
    contains: (name) => values.has(name),
    toggle(name, force) {
      const enabled = typeof force === "boolean" ? force : !values.has(name);
      if (enabled) values.add(name); else values.delete(name);
      return enabled;
    },
  };
}

function node(id = "") {
  return {
    id,
    textContent: "",
    dataset: {},
    style: { setProperty() {} },
    classList: classList(),
    children: [],
    append(...items) { this.children.push(...items); },
    prepend(...items) { this.children.unshift(...items); },
    replaceChildren(...items) { this.children = items; },
    setAttribute() {},
    addEventListener() {},
    querySelector() { return node(); },
    querySelectorAll() { return []; },
  };
}

const elements = new Map();
for (const id of [
  "hud", "apex-v50-race-hud", "apex-v50-strategy", "apex-v50-command-toggle",
  "apex-v50-command-centre", "v50-session", "v50-position", "v50-best", "v50-lap",
  "v50-speed", "v50-tyres", "v50-brakes", "v50-integrity", "v50-strategy-tyre",
  "v50-strategy-title", "v50-strategy-detail", "v50-command-track", "v50-command-session",
  "v50-command-loading", "v50-command-ai", "v50-command-quality", "v50-command-save",
  "v50-session-line", "v50-hub-state", "v50-hub-copy",
]) elements.set(id, node(id));

const host = node("weekend-side");
const document = {
  title: "APEX FORMULA 2026 — V49 APPLICATION",
  visibilityState: "visible",
  head: { append(item) { created.push(item); if (item.id) elements.set(item.id, item); } },
  body: { append(item) { created.push(item); if (item.id) elements.set(item.id, item); } },
  documentElement: { classList: classList() },
  createElement(tagName) { const item = node(); item.tagName = tagName; created.push(item); return item; },
  getElementById(id) { return elements.get(id) || null; },
  querySelector(selector) { return selector === "#apex-v47-weekend-hub .apex-v47-side" ? host : null; },
  querySelectorAll() { return []; },
  addEventListener(name, callback) { listeners.set(name, callback); },
};

const player = {
  speed: 62,
  tyreWear: 0.82,
  tyreCompound: "soft",
  trackWetness: 0,
  damage: 18,
  driveMode: "sport",
  pitRequested: false,
  update(_delta, input) { this.lastInput = input; return input; },
};
const playerEntrant = { id: "player", completedLaps: 3, bestLapMs: 89000, lapTimes: [91000, 90000, 89000], vehicle: player };
const aiVehicles = [
  { id: "ai-1", skill: 1, speed: 60 },
  { id: "ai-2", skill: 0.99, speed: 59 },
];
const entrants = [
  playerEntrant,
  { id: "ai-1", completedLaps: 3, bestLapMs: 92500, lapTimes: [93000], vehicle: aiVehicles[0] },
  { id: "ai-2", completedLaps: 3, bestLapMs: 93000, lapTimes: [93500], vehicle: aiVehicles[1] },
];
const game = {
  state: "race",
  player,
  aiVehicles,
  race: { phase: "racing", totalLaps: 10, entrants },
  entrantByVehicle: new Map([[player, playerEntrant]]),
  world: {
    circuit: { id: "spa" },
    qualityMode: "auto",
    setQuality(mode) { quality = mode; this.qualityMode = mode; return mode; },
  },
  settings: { drivingMode: "sport" },
  ui: { showMessage() {} },
  startNewRace() { originalStarts += 1; return Promise.resolve("started"); },
  fixedUpdate() { return "fixed"; },
  updateHUD() { return "hud"; },
  returnToMenu() { this.state = "menu"; return "menu"; },
  selectTargetTyre(compound) { selectedTyre = compound; return true; },
  requestPitStop() { pitRequests += 1; player.pitRequested = true; return true; },
};

const context = {
  console,
  document,
  performance: { now: () => 1000 },
  MutationObserver: class { constructor(callback) { this.callback = callback; } observe() {} },
  localStorage: {
    getItem(key) { return storage.get(key) || null; },
    setItem(key, value) { storage.set(key, String(value)); },
  },
  setTimeout(callback) { callback(); return 1; },
  clearTimeout() {},
  Promise,
  Date,
  window: null,
};
context.window = context;
context.addEventListener = (name, callback) => listeners.set(name, callback);
context.__APEX_FORMULA__ = game;
context.__APEX_WEEKEND_V47__ = {
  report: () => ({
    track: "spa", stage: "active", session: "race", nextSession: null,
    completedSessions: ["fp1", "fp2", "fp3", "q1", "q2", "q3"],
    schedule: ["fp1", "fp2", "fp3", "q1", "q2", "q3", "race"].map((id) => ({ id })),
  }),
  getState: () => ({ settings: { totalLaps: 10 } }),
};
context.__APEX_V34_PHYSICS_AI__ = {
  physics: {
    getTelemetry: () => ({
      tires: { averageWear: player.tyreWear },
      brakes: { averageTemperature: 770, averageFade: 0.04 },
      dynamics: { grip: { overall: 0.96 } },
      compound: player.tyreCompound,
      trackWetness: player.trackWetness,
      damage: player.damage,
    }),
  },
};

vm.runInNewContext(source, context, { filename: "v50-exceptional.js" });
assert.equal(context.__APEX_V50__?.version, "0.50.0", "API V50 absente");
assert.equal(game._apexV50Wrapped, true, "Jeu non enveloppé par V50");
assert.ok(created.every((item) => item.tagName !== "canvas"), "V50 crée un second canvas");

async function run() {
  const first = game.startNewRace();
  const second = game.startNewRace();
  assert.strictEqual(first, second, "Deux démarrages concurrents ne partagent pas la même promesse");
  await first;
  assert.equal(originalStarts, 1, "Le moteur a été lancé deux fois");

  player.update(1 / 60, { brake: 1, throttle: 0, left: 0, right: 0 });
  assert.ok(player.lastInput.brake > 0.3 && player.lastInput.brake <= 1, "Freinage progressif V50 invalide");

  const beforeSkill = aiVehicles[0].skill;
  assert.equal(context.__APEX_V50__.adjustAiBetweenLaps(game), true, "IA adaptative inactive");
  assert.ok(aiVehicles[0].skill > beforeSkill, "L’IA ne s’adapte pas au rythme plus rapide du joueur");
  assert.ok(aiVehicles[0].skill <= beforeSkill * 1.0351, "L’IA dépasse la limite de 3,5 %");

  const strategy = context.__APEX_V50__.strategy(game);
  assert.equal(strategy.pitNow, true, "Pneus critiques non détectés");
  assert.equal(context.__APEX_V50__.applyStrategy(), true, "Stratégie non appliquée");
  assert.equal(selectedTyre, "medium", "Pneu recommandé incorrect");
  assert.equal(pitRequests, 1, "Arrêt urgent non demandé");

  player.trackWetness = 0.72;
  player.tyreCompound = "inter";
  const wetStrategy = context.__APEX_V50__.strategy(game);
  assert.equal(wetStrategy.compound, "wet", "Les pneus pluie ne sont pas recommandés sous forte pluie");
  assert.equal(wetStrategy.pitNow, true, "Le passage Inter vers Wet n’est pas signalé");
  player.trackWetness = 0;
  player.tyreCompound = "hard";

  assert.equal(context.__APEX_V50__.toggleAdaptiveAi(), false, "L’IA adaptative ne se désactive pas");
  assert.equal(aiVehicles[0].skill, beforeSkill, "Le niveau IA de base n’est pas restauré");
  assert.equal(context.__APEX_V50__.toggleAdaptiveAi(), true, "L’IA adaptative ne se réactive pas");

  assert.equal(context.__APEX_V50__.setQuality("ultra"), "ultra");
  assert.equal(quality, "ultra", "Qualité non transmise au moteur");
  assert.equal(context.__APEX_V50__.saveSnapshot("test"), true, "Snapshot non sauvegardé");
  assert.ok(storage.get("apex-formula-v50-system-v1")?.includes("checksum"), "Sauvegarde sans enveloppe de contrôle");

  const report = context.__APEX_V50_REPORT__();
  assert.equal(report.launch.atomic, true);
  assert.equal(report.launch.maximumMs, 10000);
  assert.equal(report.ai.noLiveRubberBanding, true);
  assert.equal(report.ai.adjustmentPercent, 0);
  assert.equal(report.dataSafety.rollingBackup, true);
  assert.equal(report.interface.commandCentre, true);
  assert.equal(report.architecture.createsRenderer, false);
  assert.equal(report.architecture.createsFrameLoop, false);
  assert.equal(report.errors.length, 0);
  console.log("V50 validée : lancement atomique, pilotage, IA, stratégie, sauvegarde et interface.");
}

run().catch((error) => {
  console.error(error?.stack || error);
  process.exit(1);
});
