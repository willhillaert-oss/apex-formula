"use strict";

const assert = require("assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");

class ClassList {
  constructor() { this.values = new Set(); }
  add(...names) { names.forEach((name) => this.values.add(name)); }
  remove(...names) { names.forEach((name) => this.values.delete(name)); }
  contains(name) { return this.values.has(name); }
  toggle(name, force) {
    const next = force === undefined ? !this.values.has(name) : !!force;
    if (next) this.values.add(name); else this.values.delete(name);
    return next;
  }
}

const registry = new Map();
class Element {
  constructor(tagName = "div") {
    this.tagName = tagName.toUpperCase();
    this.children = [];
    this.dataset = {};
    this.style = { setProperty: (name, value) => { this.style[name] = value; } };
    this.classList = new ClassList();
    this.listeners = new Map();
    this.textContent = "";
    this.hidden = false;
    this.disabled = false;
  }
  set id(value) { this._id = value; if (value) registry.set(value, this); }
  get id() { return this._id || ""; }
  set className(value) { this._className = value; String(value).split(/\s+/).filter(Boolean).forEach((name) => this.classList.add(name)); }
  get className() { return this._className || ""; }
  set innerHTML(value) {
    this._innerHTML = String(value);
    for (const match of this._innerHTML.matchAll(/id="([^"]+)"/g)) {
      if (!registry.has(match[1])) { const child = new Element("div"); child.id = match[1]; this.children.push(child); }
    }
  }
  get innerHTML() { return this._innerHTML || ""; }
  append(...children) { this.children.push(...children); }
  prepend(...children) { this.children.unshift(...children); }
  addEventListener(type, listener) { this.listeners.set(type, listener); }
  setAttribute() {}
  querySelector() { return null; }
  focus() {}
}

const documentElement = new Element("html");
const head = new Element("head");
const body = new Element("body");
const hud = new Element("section"); hud.id = "hud";
const hub = new Element("section"); hub.id = "apex-v47-weekend-hub"; hub.classList.add("is-visible");
const side = new Element("aside"); side.className = "apex-v47-side"; hub.append(side);
const label = new Element("div"); label.className = "runtime-build-label"; label.textContent = "APEX V47";

const document = {
  head,
  body,
  documentElement,
  title: "APEX FORMULA V47",
  createElement: (tag) => new Element(tag),
  getElementById: (id) => registry.get(id) || null,
  querySelector: (selector) => {
    if (selector === "#apex-v47-weekend-hub .apex-v47-side") return side;
    if (selector === ".runtime-build-label") return label;
    return null;
  },
};

const local = new Map();
const localStorage = {
  getItem: (key) => local.has(key) ? local.get(key) : null,
  setItem: (key, value) => local.set(key, String(value)),
};

let reportState = {
  stage: "hub",
  track: "silverstone",
  session: null,
  nextSession: "fp1",
  schedule: [
    { id: "fp1", short: "FP1", kind: "practice" },
    { id: "sq1", short: "SQ1", kind: "qualifying", dryCompound: "medium" },
    { id: "race", short: "GP", kind: "race" },
  ],
  completedSessions: [],
  weather: { current: null, forecast: { fp1: { start: "dry", end: "dry" }, sq1: { start: "dry", end: "dry" }, race: { start: "dry", end: "damp", changeAt: 0.6 } } },
  storage: { revision: 1 },
};
const weekendState = {
  settings: { totalLaps: 5, startingTyre: "medium" },
  results: { fp1: [], sq1: [], race: [] },
  practicePrograms: {},
};
let appliedTyre = null;
const weekendApi = {
  report: () => JSON.parse(JSON.stringify(reportState)),
  getState: () => JSON.parse(JSON.stringify(weekendState)),
  setStartingTyre: (compound) => { appliedTyre = compound; return true; },
  simulate: () => true,
};

const entrant = { id: "player", completedLaps: 0, lapTimes: [], bestLapMs: null, penaltySeconds: 0 };
const player = {
  speed: 42,
  steer: 0,
  brake: 1,
  driveMode: "sport",
  surface: "road",
  inPitLane: false,
  damage: 0,
  _v17CollisionModel: {},
  getStrategyTelemetry: () => ({ compound: "medium", wear: 0.12, damage: 0, brakeTemperature: 650, pitStops: 0 }),
};
const messages = [];
const game = {
  _apexV47WeekendWrapped: true,
  player,
  aiVehicles: [{ id: "ai-1", skill: 1 }],
  entrantByVehicle: new Map([[player, entrant]]),
  race: { phase: "racing", entrants: [entrant] },
  input: { state: { brake: true } },
  settings: { drivingMode: "sport" },
  ui: { showMessage: (message) => messages.push(message) },
  fixedUpdate() { player.speed -= 0.1; },
  updateHUD() {},
  returnToMenu() {},
};

const window = {
  __APEX_FORMULA__: game,
  __APEX_WEEKEND_V47__: weekendApi,
  addEventListener() {},
};

const context = vm.createContext({
  window,
  document,
  localStorage,
  console,
  performance,
  setTimeout,
  clearTimeout,
  setInterval,
  clearInterval,
  confirm: () => true,
});
const source = fs.readFileSync(path.resolve(__dirname, "..", "patches", "v48-gameplay-weekend.js"), "utf8");
vm.runInContext(source, context, { filename: "v48-gameplay-weekend.js" });

assert.equal(typeof window.__APEX_V48_REPORT__, "function", "API V48 absente");
assert.equal(game._apexV48GameplayWrapped, true, "Moteur non enveloppé");
assert.ok(registry.has("apex-v48-hub"), "Briefing V48 absent du hub");
assert.ok(registry.has("apex-v48-engineer"), "HUD ingénieur absent");

reportState = { ...reportState, stage: "active", session: "fp1", nextSession: "fp1", weather: { ...reportState.weather, current: "dry" } };
game.fixedUpdate(1 / 60);
assert.equal(player._v17CollisionModel.type, "body-fitted-fallback-v49", "Collision de secours V49 non appliquée");
assert.equal(player._v17CollisionModel.halfWidth, 0.98, "Hitbox de secours trop large");
assert.ok(messages.length >= 1, "Briefing ingénieur non déclenché");
assert.equal(window.__APEX_V48_REPORT__().lastError, null, "Erreur runtime V48");

const applyButton = registry.get("apex-v48-apply");
applyButton.dataset.compound = "medium";
window.__APEX_GAMEPLAY_V48__.applyRecommendedStrategy();
assert.equal(appliedTyre, "medium", "Stratégie pneus non appliquée");

const result = window.__APEX_V48_REPORT__();
assert.equal(result.gameplay.preservesV23Physics, true);
assert.equal(result.gameplay.collisionModel.type, "eleven-part-body-fitted");
assert.equal(result.gameplay.collisionModel.paddingMeters, 0);
assert.equal(result.architecture.externalRequests, false);
console.log("V48 runtime : briefing, HUD, stratégie, collisions et directeur validés.");
process.exit(0);
