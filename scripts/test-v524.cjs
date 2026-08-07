"use strict";

const fs = require("fs");
const path = require("path");
const vm = require("vm");

const root = path.resolve(__dirname, "..");
const source = fs.readFileSync(path.join(root, "patches", "v52-race-ops.js"), "utf8").trim();
const html = fs.readFileSync(path.join(root, "game", "APEX_FORMULA_CURRENT.html"), "utf8");
const packageJson = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
const failures = [];
const expect = (condition, message) => { if (!condition) failures.push(message); };

try {
  new vm.Script(source, { filename: "v52-race-ops.js" });
} catch (error) {
  failures.push(`Syntaxe V52.4 invalide : ${error.message}`);
}

expect(packageJson.scripts?.["test:v52.4"] === "node scripts/test-v524.cjs", "Le test V52.4 n’est pas déclaré.");
expect((html.match(/id="apex-v524-race-ops"/g) || []).length === 1, "Le module V52.4 doit être injecté une seule fois.");
expect(html.includes(`<script id="apex-v524-race-ops">\n${source}\n</script>`), "Le module V52.4 assemblé n’est pas synchronisé.");
for (const marker of ["PROFIL DE CONDUITE · V52.4", "RACE CONTROL · V52.4", "TOUR INVALIDÉ", "NOUVEAU MEILLEUR TOUR", "F7", "cleanLapTracking: true", "personalBestTracking: true"]) {
  expect(source.includes(marker), `Fonction V52.4 absente : ${marker}`);
}
expect(!/createElement\s*\(\s*[`'\"]canvas[`'\"]\s*\)/.test(source), "V52.4 ne doit pas créer de canvas.");
expect(!/requestAnimationFrame|\bfetch\s*\(|XMLHttpRequest|WebGLRenderer/.test(source), "V52.4 ne doit pas créer de boucle graphique, réseau ou renderer.");
expect(source.includes("createsAnimationLoop: false") && source.includes("createsPhysicsEngine: false"), "Les garanties d’architecture légère sont absentes.");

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
        dataset: {},
        classList: { add() {}, remove() {}, toggle() {} },
        setAttribute() {},
        addEventListener() {},
        append() {},
        prepend() {},
        querySelector() { return null; },
        textContent: "",
        style: {},
      };
    },
    getElementById(id) { return nodes.get(id) || null; },
    querySelector() { return null; },
  };
  const player = { speed: 32, tyreCompound: "medium", tyreWear: .12, damage: 2, lateral: 0, surface: "road", driveMode: "sport" };
  const entrant = { id: "player", completedLaps: 0, lapTimes: [], bestLapMs: null };
  const game = {
    state: "race",
    settings: { drivingMode: "sport" },
    race: { phase: "racing", totalLaps: 4, entrants: [entrant] },
    player,
    entrantByVehicle: new Map([[player, entrant]]),
    ui: { showMessage() {} },
    fixedUpdate(delta) { this.lastDelta = delta; return "fixed"; },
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
  vm.runInNewContext(source, context, { filename: "v52-race-ops.js" });
  expect(context.__APEX_RACE_OPS_V524__?.version === "52.4", "API V52.4 absente.");
  expect(game._apexV524RaceOpsWrapped === true, "Le moteur canonique n’est pas instrumenté.");
  expect(game.fixedUpdate(1 / 60) === "fixed", "La boucle fixe canonique n’est pas préservée.");
  expect(context.__APEX_RACE_OPS_V524__.setDrivingMode("pro") === "pro" && game.settings.drivingMode === "pro", "Le profil PRO ne s’applique pas au moteur.");
  expect(context.__APEX_RACE_OPS_V524__.report().architecture.createsRenderer === false, "Le module crée un renderer.");
} catch (error) {
  failures.push(`Le test d’installation V52.4 a échoué : ${error.message}`);
}

if (failures.length) {
  console.error(failures.map((failure) => `ERREUR : ${failure}`).join("\n"));
  process.exit(1);
}
console.log("V52.4 validée : profils de conduite, direction de course, tours propres et meilleures performances.");
