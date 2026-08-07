"use strict";

const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..");
const gameFile = path.join(root, "game", "APEX_FORMULA_CURRENT.html");
const sourceFile = path.join(root, "patches", "v52-race-ops.js");
const markerStart = '<script id="apex-v524-race-ops">';
const markerEnd = "</script>";
const source = fs.readFileSync(sourceFile, "utf8").trim();

if (source.toLowerCase().includes("</script")) {
  throw new Error("Le module V52.4 contient une fermeture </script> interdite.");
}

let html = fs.readFileSync(gameFile, "utf8");
const block = `${markerStart}\n${source}\n${markerEnd}\n`;
const existingStart = html.indexOf(markerStart);
if (existingStart >= 0) {
  const existingEnd = html.indexOf(markerEnd, existingStart);
  if (existingEnd < 0) throw new Error("Fermeture du module V52.4 introuvable.");
  let suffixStart = existingEnd + markerEnd.length;
  while (html[suffixStart] === "\r" || html[suffixStart] === "\n") suffixStart += 1;
  html = `${html.slice(0, existingStart)}${block}${html.slice(suffixStart)}`;
} else {
  const closingBody = html.lastIndexOf("</body>");
  if (closingBody < 0) throw new Error("Fermeture </body> introuvable.");
  html = `${html.slice(0, closingBody)}${block}${html.slice(closingBody)}`;
}

if ((html.match(/id="apex-v524-race-ops"/g) || []).length !== 1 ||
    !html.includes("__APEX_RACE_OPS_V524__")) {
  throw new Error("Le module V52.4 doit apparaître exactement une fois.");
}
fs.writeFileSync(gameFile, html);
console.log(`Couche V52.4 synchronisée : profils de conduite et direction de course (${source.length.toLocaleString("fr-FR")} caractères).`);
