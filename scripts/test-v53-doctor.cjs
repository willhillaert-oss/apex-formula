"use strict";

const fs = require("fs");
const path = require("path");
const vm = require("vm");

const root = path.resolve(__dirname, "..");
const game = fs.readFileSync(path.join(root, "game", "APEX_FORMULA_CURRENT.html"), "utf8");
const required = [
  "game/charlie-game-doctor/charlie-game-doctor.js",
  "game/charlie-game-doctor/training/million-learning-profile-v4.2.js",
  "game/charlie-game-doctor/apex-formula-pc-adapter.js",
  "game/charlie-game-doctor/electron/game-doctor-main.cjs",
  "scripts/inject-v53-doctor.cjs",
];
const errors = [];
for (const relative of required) {
  if (!fs.existsSync(path.join(root, relative))) errors.push(`Fichier Doctor absent : ${relative}`);
}

if ((game.match(/APEX V53 PC GAME DOCTOR BEGIN/g) || []).length !== 1 ||
    (game.match(/APEX V53 PC GAME DOCTOR END/g) || []).length !== 1) {
  errors.push("Bloc Doctor V53 absent ou dupliqué.");
}
for (const id of ["apex-v53-doctor-runtime", "apex-v53-doctor-training", "apex-v53-doctor-adapter"]) {
  if (!game.includes(`id="${id}"`)) errors.push(`Balise Doctor absente : ${id}`);
}
if (!game.includes("script-src 'self' 'unsafe-inline' blob:")) {
  errors.push("CSP sans autorisation des scripts locaux du Doctor.");
}

function checkSyntax(relative) {
  const source = fs.readFileSync(path.join(root, relative), "utf8");
  try { new vm.Script(source, { filename: relative }); } catch (error) {
    errors.push(`${relative} : ${error.message}`);
  }
}
checkSyntax("game/charlie-game-doctor/apex-formula-pc-adapter.js");
checkSyntax("scripts/inject-v53-doctor.cjs");
checkSyntax("main.cjs");
checkSyntax("preload.cjs");

if (errors.length) {
  console.error(errors.map((error) => `ERREUR : ${error}`).join("\n"));
  process.exit(1);
}
console.log("Doctor V53 valide : runtime, profil, adaptateur PC, CSP et pont Electron présents.");
