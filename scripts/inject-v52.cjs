"use strict";

const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..");
const gameFile = path.join(root, "game", "APEX_FORMULA_CURRENT.html");
const sourceFile = path.join(root, "patches", "v52-menu-garage.js");
const marker = '<script id="apex-v52-menu-garage">';
const source = fs.readFileSync(sourceFile, "utf8").trim();

if (source.toLowerCase().includes("</script")) {
  throw new Error("Le module V52 contient une fermeture </script> interdite.");
}

let html = fs.readFileSync(gameFile, "utf8");
const boundary = html.indexOf('<script id="apex-v45-polish">');
const safeBoundary = boundary >= 0 ? boundary : html.length;
let head = html.slice(0, safeBoundary);
const tail = html.slice(safeBoundary);
head = head
  .replace(/APEX FORMULA 2026 — V(?:51|52(?:\.\d+)?) APPLICATION/g, "APEX FORMULA 2026 — V52.3 APPLICATION")
  .replace(/DÉMARRAGE DE L’APPLICATION — APEX V(?:51|52(?:\.\d+)?)/g, "DÉMARRAGE DE L’APPLICATION — APEX V52.3")
  .replace(/ERREUR DE DÉMARRAGE V(?:51|52(?:\.\d+)?)/g, "ERREUR DE DÉMARRAGE V52.3")
  .replace(/APEX FORMULA V(?:51|52(?:\.\d+)?) · APPLICATION 0\.(?:51\.0|52\.\d+)/g, "APEX FORMULA V52.3 · APPLICATION 0.52.3");
html = `${head}${tail}`;

const block = `${marker}\n${source}\n</script>\n`;
const existingStart = html.indexOf(marker);
if (existingStart >= 0) {
  const existingEnd = html.indexOf("</script>", existingStart);
  if (existingEnd < 0) throw new Error("Fermeture du module V52 introuvable.");
  let suffixStart = existingEnd + "</script>".length;
  while (html[suffixStart] === "\r" || html[suffixStart] === "\n") suffixStart += 1;
  html = `${html.slice(0, existingStart)}${block}${html.slice(suffixStart)}`;
} else {
  const closingBody = html.lastIndexOf("</body>");
  if (closingBody < 0) throw new Error("Fermeture </body> introuvable.");
  html = `${html.slice(0, closingBody)}${block}${html.slice(closingBody)}`;
}

if ((html.match(/id="apex-v52-menu-garage"/g) || []).length !== 1) {
  throw new Error("Le moteur doit contenir exactement un module V52.");
}

fs.writeFileSync(gameFile, html);
console.log(`Interface V52.3 synchronisée : menu premium, voiture V52 intacte et garage performance (${source.length.toLocaleString("fr-FR")} caractères).`);
