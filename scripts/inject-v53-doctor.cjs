"use strict";

const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..");
const gameFile = path.join(root, "game", "APEX_FORMULA_CURRENT.html");
const requiredFiles = [
  "game/charlie-game-doctor/charlie-game-doctor.js",
  "game/charlie-game-doctor/training/million-learning-profile-v4.2.js",
  "game/charlie-game-doctor/apex-formula-pc-adapter.js",
  "game/charlie-game-doctor/electron/game-doctor-main.cjs",
];
const markerStart = "<!-- APEX V53 PC GAME DOCTOR BEGIN -->";
const markerEnd = "<!-- APEX V53 PC GAME DOCTOR END -->";

for (const relative of requiredFiles) {
  if (!fs.existsSync(path.join(root, relative))) throw new Error(`Fichier Doctor absent : ${relative}`);
}

let html = fs.readFileSync(gameFile, "utf8");
html = html.replace(
  /script-src\s+(['"]?)unsafe-inline\1\s+blob:/,
  "script-src 'self' 'unsafe-inline' blob:",
);

const block = [
  markerStart,
  '<script id="apex-v53-doctor-runtime" src="charlie-game-doctor/charlie-game-doctor.js"></script>',
  '<script id="apex-v53-doctor-training" src="charlie-game-doctor/training/million-learning-profile-v4.2.js"></script>',
  '<script id="apex-v53-doctor-adapter" src="charlie-game-doctor/apex-formula-pc-adapter.js"></script>',
  markerEnd,
  "",
].join("\n");

const existingStart = html.indexOf(markerStart);
const existingEnd = html.indexOf(markerEnd);
if (existingStart >= 0 || existingEnd >= 0) {
  if (existingStart < 0 || existingEnd < existingStart) throw new Error("Bloc Doctor V53 incomplet.");
  const end = existingEnd + markerEnd.length;
  html = `${html.slice(0, existingStart)}${block}${html.slice(end).replace(/^\r?\n/, "")}`;
} else {
  const closingBody = html.lastIndexOf("</body>");
  if (closingBody < 0) throw new Error("Fermeture </body> introuvable.");
  html = `${html.slice(0, closingBody)}${block}${html.slice(closingBody)}`;
}

if ((html.match(/APEX V53 PC GAME DOCTOR BEGIN/g) || []).length !== 1 ||
    (html.match(/APEX V53 PC GAME DOCTOR END/g) || []).length !== 1) {
  throw new Error("Le moteur doit contenir exactement un bloc Doctor V53.");
}
if (!html.includes("script-src 'self' 'unsafe-inline' blob:")) {
  throw new Error("La CSP ne permet pas les scripts locaux du Doctor.");
}

fs.writeFileSync(gameFile, html);
console.log("Débogueur Charlie V4.2 intégré dans la version PC V52 (hors ligne, sans seconde scène 3D).");
