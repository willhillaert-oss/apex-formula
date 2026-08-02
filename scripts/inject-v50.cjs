"use strict";

const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..");
const gameFile = path.join(root, "game", "APEX_FORMULA_CURRENT.html");
const sourceFile = path.join(root, "patches", "v50-exceptional.js");
const marker = '<script id="apex-v50-exceptional">';
const source = fs.readFileSync(sourceFile, "utf8").trim();

if (source.toLowerCase().includes("</script")) {
  throw new Error("Le module V50 contient une fermeture </script> interdite.");
}

let html = fs.readFileSync(gameFile, "utf8");
const boundary = html.indexOf('<script id="apex-v45-polish">');
const safeBoundary = boundary >= 0 ? boundary : html.length;
let head = html.slice(0, safeBoundary);
const tail = html.slice(safeBoundary);
head = head
  .replaceAll("APEX FORMULA 2026 — V49 APPLICATION", "APEX FORMULA 2026 — V50 APPLICATION")
  .replaceAll("DÉMARRAGE DE L’APPLICATION — APEX V49", "DÉMARRAGE DE L’APPLICATION — APEX V50")
  .replaceAll("ERREUR DE DÉMARRAGE V49", "ERREUR DE DÉMARRAGE V50")
  .replaceAll("APEX FORMULA V49 · APPLICATION 0.49.4", "APEX FORMULA V50 · APPLICATION 0.50.0");
html = `${head}${tail}`;

const block = `${marker}\n${source}\n</script>\n`;
const existingStart = html.indexOf(marker);
if (existingStart >= 0) {
  const existingEnd = html.indexOf("</script>", existingStart);
  if (existingEnd < 0) throw new Error("Fermeture du module V50 introuvable.");
  let suffixStart = existingEnd + "</script>".length;
  while (html[suffixStart] === "\r" || html[suffixStart] === "\n") suffixStart += 1;
  html = `${html.slice(0, existingStart)}${block}${html.slice(suffixStart)}`;
} else {
  const closingBody = html.lastIndexOf("</body>");
  if (closingBody < 0) throw new Error("Fermeture </body> introuvable.");
  html = `${html.slice(0, closingBody)}${block}${html.slice(closingBody)}`;
}

fs.writeFileSync(gameFile, html);
console.log(`Expérience intégrée V50 synchronisée : ${source.length.toLocaleString("fr-FR")} caractères.`);
