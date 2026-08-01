"use strict";

const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..");
const gameFile = path.join(root, "game", "APEX_FORMULA_CURRENT.html");
const sourceFile = path.join(root, "patches", "v46-menu.js");
const marker = '<script id="apex-v46-menu">';

const source = fs.readFileSync(sourceFile, "utf8").trim();
if (source.toLowerCase().includes("</script")) {
  throw new Error("Le module V46 contient une fermeture </script> interdite.");
}

let html = fs.readFileSync(gameFile, "utf8");
const replacements = new Map([
  [
    "APEX FORMULA V45 — application de course complète avec quatre circuits, week-end de Grand Prix, stratégie et physique avancée.",
    "APEX FORMULA V46 — application de course avec nouvelle interface, garage 3D, quatre circuits et week-end complet.",
  ],
  ["APEX FORMULA 2026 — V45 APPLICATION", "APEX FORMULA 2026 — V46 APPLICATION"],
  [
    "APEX V45 • APPLICATION WINDOWS • WEEK-END COMPLET",
    "APEX V46 • APPLICATION WINDOWS • NOUVELLE INTERFACE • WEEK-END COMPLET",
  ],
  ["DÉMARRAGE DE L’APPLICATION — APEX V45", "DÉMARRAGE DE L’APPLICATION — APEX V46"],
]);
for (const [before, after] of replacements) {
  if (html.includes(before)) html = html.split(before).join(after);
}

const block = `${marker}\n${source}\n</script>\n`;
const existingStart = html.indexOf(marker);
if (existingStart >= 0) {
  const existingEnd = html.indexOf("</script>", existingStart);
  if (existingEnd < 0) throw new Error("Fermeture du module V46 introuvable.");
  let suffixStart = existingEnd + "</script>".length;
  while (html[suffixStart] === "\r" || html[suffixStart] === "\n") suffixStart += 1;
  html = `${html.slice(0, existingStart)}${block}${html.slice(suffixStart)}`;
} else {
  const closingBody = html.lastIndexOf("</body>");
  if (closingBody < 0) throw new Error("Fermeture </body> introuvable.");
  html = `${html.slice(0, closingBody)}${block}${html.slice(closingBody)}`;
}

fs.writeFileSync(gameFile, html);
console.log(`Module V46 synchronisé : ${source.length.toLocaleString("fr-FR")} caractères.`);
