"use strict";

const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..");
const gameFile = path.join(root, "game", "APEX_FORMULA_CURRENT.html");
const sourceFile = path.join(root, "patches", "v52-performance-recovery.js");
const markerStart = '<script id="apex-v5210-performance-recovery">';
const markerEnd = "</script>";
const source = fs.readFileSync(sourceFile, "utf8").trim();

if (source.toLowerCase().includes("</script")) {
  throw new Error("Le module V52.10 contient une fermeture </script> interdite.");
}

let html = fs.readFileSync(gameFile, "utf8");
const raceNeedle = `        scanMaterials(this.world);
        configureQuality(this.world,this.world.qualityMode||\`auto\`);
        precompile(this.world)`;
const raceReplacement = `        /* APEX_V5210_RACE_SCAN_DISABLED — la scène est déjà préparée au boot;
           une nouvelle traversée synchrone de tous les matériaux bloquait la course. */
        state.precompile.attempted=true;
        state.precompile.pending=false;
        state.precompile.completed=true;
        state.precompile.failed=false`;
if (!html.includes("APEX_V5210_RACE_SCAN_DISABLED")) {
  const occurrence = html.indexOf(raceNeedle);
  if (occurrence < 0) throw new Error("Rescan V34 du démarrage de course introuvable.");
  html = `${html.slice(0, occurrence)}${raceReplacement}${html.slice(occurrence + raceNeedle.length)}`;
}

const block = `${markerStart}\n${source}\n${markerEnd}\n`;
const start = html.indexOf(markerStart);
if (start >= 0) {
  const end = html.indexOf(markerEnd, start);
  if (end < 0) throw new Error("Fermeture du module V52.10 introuvable.");
  let suffix = end + markerEnd.length;
  while (html[suffix] === "\r" || html[suffix] === "\n") suffix += 1;
  html = `${html.slice(0, start)}${block}${html.slice(suffix)}`;
} else {
  const closingBody = html.lastIndexOf("</body>");
  if (closingBody < 0) throw new Error("Fermeture </body> introuvable.");
  html = `${html.slice(0, closingBody)}${block}${html.slice(closingBody)}`;
}

if ((html.match(/id="apex-v5210-performance-recovery"/g) || []).length !== 1 ||
    !html.includes("__APEX_PERFORMANCE_V5210__") ||
    !html.includes("APEX_V5210_RACE_SCAN_DISABLED")) {
  throw new Error("Le correctif performance V52.10 est incomplet.");
}

fs.writeFileSync(gameFile, html);
console.log(`Récupération performance V52.10 synchronisée : scans de course différés et mode fluide direct (${source.length.toLocaleString("fr-FR")} caractères).`);
