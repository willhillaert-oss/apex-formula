"use strict";

const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..");
const gameFile = path.join(root, "game", "APEX_FORMULA_CURRENT.html");
const sourceFile = path.join(root, "patches", "v52-effects-audio.js");
const markerStart = '<script id="apex-v5215-effects-audio">';
const markerEnd = "</script>";
const source = fs.readFileSync(sourceFile, "utf8").trim();

if (source.toLowerCase().includes("</script")) {
  throw new Error("Le module d’effets V52.15 contient une fermeture de script interdite.");
}

let html = fs.readFileSync(gameFile, "utf8");
const block = `${markerStart}\n${source}\n${markerEnd}\n`;
const start = html.indexOf(markerStart);
if (start >= 0) {
  const end = html.indexOf(markerEnd, start);
  if (end < 0) throw new Error("Fermeture du module V52.15 introuvable.");
  let suffix = end + markerEnd.length;
  while (html[suffix] === "\r" || html[suffix] === "\n") suffix += 1;
  html = `${html.slice(0, start)}${block}${html.slice(suffix)}`;
} else {
  const closingBody = html.lastIndexOf("</body>");
  if (closingBody < 0) throw new Error("Fermeture du document introuvable.");
  html = `${html.slice(0, closingBody)}${block}${html.slice(closingBody)}`;
}

if ((html.match(/id="apex-v5215-effects-audio"/g) || []).length !== 1 ||
    !html.includes("__APEX_EFFECTS_V5215__") ||
    !html.includes("createBufferSource") ||
    !html.includes("playbackRate") ||
    !html.includes("sparksUnderFloor") ||
    !html.includes("smokeOnWheelLock")) {
  throw new Error("La couche d’effets et d’audio V52.15 est incomplète.");
}

fs.writeFileSync(gameFile, html);
console.log(`Effets V52.15 synchronisés : étincelles, fumée de blocage et son moteur RPM (${source.length.toLocaleString("fr-FR")} caractères).`);
