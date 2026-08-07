"use strict";

const fs = require("fs");
const path = require("path");
const vm = require("vm");

const root = path.resolve(__dirname, "..");
const source = fs.readFileSync(path.join(root, "patches", "v52-competition.js"), "utf8").trim();
const html = fs.readFileSync(path.join(root, "game", "APEX_FORMULA_CURRENT.html"), "utf8");
const packageJson = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
const failures = [];
const expect = (condition, message) => { if (!condition) failures.push(message); };

try { new vm.Script(source, { filename: "v52-competition.js" }); }
catch (error) { failures.push(`Syntaxe V52.5 invalide : ${error.message}`); }

expect(packageJson.scripts?.["test:v52.5"] === "node scripts/test-v525.cjs", "Le test V52.5 n’est pas déclaré.");
expect((html.match(/id="apex-v525-competition"/g) || []).length === 1, "Le module V52.5 doit être injecté une seule fois.");
expect(html.includes(`<script id="apex-v525-competition">\n${source}\n</script>`), "Le module V52.5 assemblé n’est pas synchronisé.");
for (const marker of ["COMPETITION · V52.5", "rivalGap: true", "sectorFeedback: true", "sessionObjectives: true", "persistentPerformanceGrade: true", "F6", "createsPhysicsEngine: false"]) {
  expect(source.includes(marker), `Fonction V52.5 absente : ${marker}`);
}
expect(!/createElement\s*\(\s*[`'\"]canvas[`'\"]\s*\)/.test(source), "V52.5 ne doit pas créer de canvas.");
expect(!/requestAnimationFrame|\bfetch\s*\(|XMLHttpRequest|WebGLRenderer/.test(source), "V52.5 ne doit pas créer de boucle graphique, réseau ou renderer.");

try {
  const nodes = new Map();
  const storage = new Map();
  const body = { append(...items) { for (const item of items) if (item?.id) nodes.set(item.id, item); } };
  const document = {
    body,
    head: { append() {} },
    createElement(tagName) {
      return {
        tagName,
        id: "",
        className: "",
        classList: { add() {}, remove() {}, toggle() {} },
        setAttribute() {},
        addEventListener() {},
        append() {},
        querySelector() { return null; },
        innerHTML: "",
        textContent: "",
        style: {},
      };
    },
    getElementById(id) { return nodes.get(id) || null; },
    querySelector() { return null; },
  };
  const player = { speed: 30, tyreWear: .1, damage: 1, progress: .2 };
  const entrant = { id: "player", completedLaps: 0, progress: .2, bestLapMs: null, lapTimes: [] };
  const game = {
    state: "race",
    race: { phase: "racing", totalLaps: 5, entrants: [entrant] },
    player,
    entrantByVehicle: new Map([[player, entrant]]),
    ui: { showMessage() {} },
    fixedUpdate(delta) { this.delta = delta; return "fixed"; },
    updateHUD() { return "hud"; },
    startNewRace() { return "started"; },
    returnToMenu() { return "menu"; },
  };
  const context = {
    console,
    document,
    performance: { now: () => 1000 },
    localStorage: { getItem(key) { return storage.get(key) || null; }, setItem(key, value) { storage.set(key, value); } },
    window: null,
  };
  context.window = context;
  context.__APEX_FORMULA__ = game;
  context.addEventListener = () => {};
  vm.runInNewContext(source, context, { filename: "v52-competition.js" });
  expect(context.__APEX_COMPETITION_V525__?.version === "52.5", "API V52.5 absente.");
  expect(game._apexV525CompetitionWrapped === true, "Le moteur de course n’est pas instrumenté.");
  expect(game.fixedUpdate(1 / 60) === "fixed", "La boucle fixe canonique n’est pas préservée.");
  expect(context.__APEX_COMPETITION_V525__.report().architecture.createsRenderer === false, "Le module crée un renderer.");
  expect(Number.isFinite(context.__APEX_COMPETITION_V525__.report().score.current), "La note de performance n’est pas calculée.");
} catch (error) {
  failures.push(`Le test d’installation V52.5 a échoué : ${error.message}`);
}

if (failures.length) {
  console.error(failures.map((failure) => `ERREUR : ${failure}`).join("\n"));
  process.exit(1);
}
console.log("V52.5 validée : écarts, secteurs, objectifs, note de performance et architecture légère.");
