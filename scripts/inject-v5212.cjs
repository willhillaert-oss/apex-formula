"use strict";

const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..");
const gameFile = path.join(root, "game", "APEX_FORMULA_CURRENT.html");
const sourceFile = path.join(root, "patches", "v52-ai-trajectory.js");
const markerStart = '<script id="apex-v5212-ai-trajectory">';
const markerEnd = "</script>";
const source = fs.readFileSync(sourceFile, "utf8").trim();

if (source.toLowerCase().includes("</script")) {
  throw new Error("Le module V52.12 contient une fermeture </script> interdite.");
}

let html = fs.readFileSync(gameFile, "utf8");
const block = `${markerStart}\n${source}\n${markerEnd}\n`;
const start = html.indexOf(markerStart);
if (start >= 0) {
  const end = html.indexOf(markerEnd, start);
  if (end < 0) throw new Error("Fermeture du module V52.12 introuvable.");
  let suffix = end + markerEnd.length;
  while (html[suffix] === "\r" || html[suffix] === "\n") suffix += 1;
  html = `${html.slice(0, start)}${block}${html.slice(suffix)}`;
} else {
  const closingBody = html.lastIndexOf("</body>");
  if (closingBody < 0) throw new Error("Fermeture </body> introuvable.");
  html = `${html.slice(0, closingBody)}${block}${html.slice(closingBody)}`;
}

if ((html.match(/id="apex-v5212-ai-trajectory"/g) || []).length !== 1 ||
    !html.includes("__APEX_AI_V5212__") ||
    !html.includes("outside-entry / inside-apex / outside-exit") ||
    !html.includes("noInstantRubberBanding: true")) {
  throw new Error("Le correctif IA V52.12 est incomplet.");
}

fs.writeFileSync(gameFile, html);
console.log(`IA V52.12 synchronisée : waypoints, trajectoires et dépassements (${source.length.toLocaleString("fr-FR")} caractères).`);
