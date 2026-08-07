"use strict";

const fs = require("fs");
const path = require("path");
const vm = require("vm");

const root = path.resolve(__dirname, "..");
const source = fs.readFileSync(path.join(root, "patches", "v52-final-polish.js"), "utf8").trim();
const html = fs.readFileSync(path.join(root, "game", "APEX_FORMULA_CURRENT.html"), "utf8");
const packageJson = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
const failures = [];
const expect = (condition, message) => { if (!condition) failures.push(message); };

try {
  new vm.Script(source, { filename: "v52-final-polish.js" });
} catch (error) {
  failures.push(`Syntaxe V52.3 invalide : ${error.message}`);
}

expect(packageJson.scripts?.["test:v52:final"] === "node scripts/test-v52-final.cjs", "Le test V52.3 n’est pas déclaré.");
expect((html.match(/id="apex-v52-final-polish"/g) || []).length === 1, "Le module V52.3 doit être injecté une seule fois.");
expect(html.includes(`script id="apex-v52-final-polish">\n${source}\n</script>`), "Le module V52.3 assemblé n’est pas synchronisé.");
for (const marker of ["RACE ENGINEER · LIVE", "F2", "createsAnimationLoop: false", "reusesCanonicalTelemetry: true", "pit-lane", "damage-critical"]) {
  expect(source.includes(marker), `Feedback V52.3 absent : ${marker}`);
}
expect(!/createElement\s*\(\s*[`'\"]canvas[`'\"]\s*\)/.test(source), "V52.3 ne doit pas créer de canvas.");
expect(!/requestAnimationFrame|\bfetch\s*\(/.test(source), "V52.3 ne doit pas créer de boucle graphique ni de requête réseau.");

try {
  const nodes = new Map();
  const listeners = new Map();
  const body = { append(...items) { for (const item of items) if (item?.id) nodes.set(item.id, item); } };
  const document = {
    body,
    head: { append() {} },
    createElement(tagName) {
      return {
        tagName,
        id: "",
        className: "",
        classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } },
        setAttribute() {},
        addEventListener() {},
        append() {},
        textContent: "",
        style: {},
      };
    },
    getElementById(id) { return nodes.get(id) || null; },
  };
  const player = { speed: 30, tyreCompound: "medium", tyreWear: .2, damage: 4, gear: 7, inPitLane: false };
  const game = {
    state: "race",
    race: { phase: "racing", totalLaps: 5, entrants: [{ id: "player", completedLaps: 1, lapTimes: [93000], bestLapMs: 93000 }] },
    player,
    world: { qualityMode: "auto" },
    entrantByVehicle: new Map(),
    fixedUpdate() { return "fixed"; },
    updateHUD() { return "hud"; },
    startNewRace() { return Promise.resolve("started"); },
    returnToMenu() { return "menu"; },
  };
  game.entrantByVehicle.set(player, game.race.entrants[0]);
  const context = {
    console,
    document,
    performance: { now: () => 1000 },
    setInterval() { return 1; },
    clearInterval() {},
    setTimeout() { return 1; },
    window: null,
  };
  context.window = context;
  context.__APEX_FORMULA__ = game;
  context.addEventListener = (name, callback) => listeners.set(name, callback);
  vm.runInNewContext(source, context, { filename: "v52-final-polish.js" });
  expect(context.__APEX_FINAL_POLISH_V52__?.version === "52.3", "API V52.3 absente.");
  expect(game._apexV523FinalWrapped === true, "Le moteur de course n’est pas instrumenté.");
  expect(game.fixedUpdate() === "fixed", "La boucle fixe canonique n’est pas préservée.");
  expect(context.__APEX_FINAL_POLISH_V52__.report().architecture.createsRenderer === false, "Le module crée un renderer.");
} catch (error) {
  failures.push(`Le test d’installation V52.3 a échoué : ${error.message}`);
}

if (failures.length) {
  console.error(failures.map((failure) => `ERREUR : ${failure}`).join("\n"));
  process.exit(1);
}
console.log("V52.3 validée : ingénieur de course, alertes contextuelles et architecture légère.");
