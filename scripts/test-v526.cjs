"use strict";

const fs = require("fs");
const path = require("path");
const vm = require("vm");

const root = path.resolve(__dirname, "..");
const source = fs.readFileSync(path.join(root, "patches", "v52-reliability.js"), "utf8").trim();
const html = fs.readFileSync(path.join(root, "game", "APEX_FORMULA_CURRENT.html"), "utf8");
const packageJson = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
const failures = [];
const expect = (condition, message) => { if (!condition) failures.push(message); };

try { new vm.Script(source, { filename: "v52-reliability.js" }); }
catch (error) { failures.push(`Syntaxe V52.6 invalide : ${error.message}`); }

expect(packageJson.scripts?.["test:v52.6"] === "node scripts/test-v526.cjs", "Le test V52.6 n’est pas déclaré.");
expect((html.match(/id="apex-v526-reliability"/g) || []).length === 1, "Le module V52.6 doit être injecté une seule fois.");
expect(html.includes(`<script id="apex-v526-reliability">\n${source}\n</script>`), "Le module V52.6 assemblé n’est pas synchronisé.");
for (const marker of ["duplicateStartGuard: true", "optionalHudIsolation: true", "safeMenuReturn: true", "createsPhysicsEngine: false"]) {
  expect(source.includes(marker), `Fonction V52.6 absente : ${marker}`);
}
expect(!/createElement\s*\(\s*[`'\"]canvas[`'\"]\s*\)/.test(source), "V52.6 ne doit pas créer de canvas.");
expect(!/requestAnimationFrame|\bfetch\s*\(|XMLHttpRequest|WebGLRenderer/.test(source), "V52.6 ne doit pas créer de boucle graphique, réseau ou renderer.");

let asyncCheck = Promise.resolve();
try {
  const nodes = new Map();
  const messages = [];
  let starts = 0;
  let resolveStart;
  const body = { append(...items) { for (const item of items) if (item?.id) nodes.set(item.id, item); } };
  const document = { body, head: { append() {} }, createElement() { return { id: "", classList: { remove() {} } }; }, getElementById(id) { return nodes.get(id) || null; } };
  const game = {
    ui: { showMessage(value) { messages.push(value); } },
    startNewRace() { starts += 1; return new Promise((resolve) => { resolveStart = resolve; }); },
    returnToMenu() { this.state = "menu"; return "menu"; },
  };
  const context = { console, document, performance: { now: () => 1000 }, window: null, Promise };
  context.window = context;
  context.__APEX_FORMULA__ = game;
  context.addEventListener = () => {};
  vm.runInNewContext(source, context, { filename: "v52-reliability.js" });
  expect(context.__APEX_RELIABILITY_V526__?.version === "52.6", "API V52.6 absente.");
  const first = game.startNewRace();
  const second = game.startNewRace();
  expect(first === second, "Deux clics rapides doivent partager le même démarrage.");
  expect(starts === 1, "Le démarrage canonique ne doit être appelé qu’une fois.");
  resolveStart?.("ok");
  asyncCheck = Promise.resolve(first).then(() => {
    expect(context.__APEX_RELIABILITY_V526__.report().counters.duplicateStarts === 1, "Le doublon de démarrage n’est pas compté.");
    expect(game.returnToMenu() === "menu", "Le retour menu canonique est cassé.");
    expect(messages.length === 0, "Un démarrage réussi ne doit pas afficher d’erreur.");
  });
} catch (error) {
  failures.push(`Le test d’installation V52.6 a échoué : ${error.message}`);
}

asyncCheck.then(() => {
  if (failures.length) {
    console.error(failures.map((failure) => `ERREUR : ${failure}`).join("\n"));
    process.exit(1);
  }
  console.log("V52.6 validée : démarrage anti-doublon, retour menu sûr et garde PC légère.");
});
