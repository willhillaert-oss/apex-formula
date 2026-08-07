"use strict";

const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..");
const gameFile = path.join(root, "game", "APEX_FORMULA_CURRENT.html");
const sourceFile = path.join(root, "patches", "v52-menu-garage.js");
const marker = '<script id="apex-v52-menu-garage">';
const packageJson = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
const applicationVersion = String(packageJson.version || "0.52.9");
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
  .replaceAll("APEX FORMULA 2026 — V51 APPLICATION", "APEX FORMULA 2026 — V52 APPLICATION")
  .replaceAll("DÉMARRAGE DE L’APPLICATION — APEX V51", "DÉMARRAGE DE L’APPLICATION — APEX V52")
  .replaceAll("ERREUR DE DÉMARRAGE V51", "ERREUR DE DÉMARRAGE V52")
  .replaceAll("APEX FORMULA V51 · APPLICATION 0.51.0", `APEX FORMULA V52 · APPLICATION ${applicationVersion}`);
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
console.log(`Interface V52 synchronisée : menu premium et garage performance (${source.length.toLocaleString("fr-FR")} caractères).`);
