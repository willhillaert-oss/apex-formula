"use strict";

const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..");
const gameFile = path.join(root, "game", "APEX_FORMULA_CURRENT.html");
const sourceFile = path.join(root, "patches", "v52-stability-performance.js");
const markerStart = '<script id="apex-v52-stability-performance">';
const markerEnd = "</script>";
const source = fs.readFileSync(sourceFile, "utf8").trim();

if (source.toLowerCase().includes("</script")) {
  throw new Error("Le module de stabilité V52 contient une fermeture </script> interdite.");
}

let html = fs.readFileSync(gameFile, "utf8");
const block = `${markerStart}\n${source}\n${markerEnd}\n`;
const existingStart = html.indexOf(markerStart);
if (existingStart >= 0) {
  const existingEnd = html.indexOf(markerEnd, existingStart);
  if (existingEnd < 0) throw new Error("Fermeture du module de stabilité V52 introuvable.");
  let suffixStart = existingEnd + markerEnd.length;
  while (html[suffixStart] === "\r" || html[suffixStart] === "\n") suffixStart += 1;
  html = `${html.slice(0, existingStart)}${block}${html.slice(suffixStart)}`;
} else {
  const doctorMarker = "<!-- APEX V53 PC GAME DOCTOR BEGIN -->";
  const insertion = html.indexOf(doctorMarker);
  const closingBody = html.lastIndexOf("</body>");
  const position = insertion >= 0 ? insertion : closingBody;
  if (position < 0) throw new Error("Emplacement d’injection V52 introuvable.");
  html = `${html.slice(0, position)}${block}${html.slice(position)}`;
}

if ((html.match(/id="apex-v52-stability-performance"/g) || []).length !== 1 ||
    !html.includes("__APEX_STABILITY_V52__")) {
  throw new Error("Le module de stabilité V52 doit apparaître exactement une fois.");
}
fs.writeFileSync(gameFile, html);
console.log(`Garde de stabilité V52.1 synchronisée (${source.length.toLocaleString("fr-FR")} caractères).`);
