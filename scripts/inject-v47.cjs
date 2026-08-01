"use strict";

const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..");
const gameFile = path.join(root, "game", "APEX_FORMULA_CURRENT.html");
const sourceFile = path.join(root, "patches", "v47-weekend.js");
const marker = '<script id="apex-v47-weekend">';

const source = fs.readFileSync(sourceFile, "utf8").trim();
if (source.toLowerCase().includes("</script")) {
  throw new Error("Le module V47 contient une fermeture </script> interdite.");
}

let html = fs.readFileSync(gameFile, "utf8");
const replacements = new Map([
  ["APEX FORMULA 2026 — V46 APPLICATION", "APEX FORMULA 2026 — V47 APPLICATION"],
  ["APEX V46 • APPLICATION WINDOWS • NOUVELLE INTERFACE • WEEK-END COMPLET", "APEX V47 • APPLICATION WINDOWS • WEEK-END STANDARD ET SPRINT"],
  ["DÉMARRAGE DE L’APPLICATION — APEX V46", "DÉMARRAGE DE L’APPLICATION — APEX V47"],
]);
for (const [before, after] of replacements) {
  if (html.includes(before)) html = html.split(before).join(after);
}

const block = `${marker}\n${source}\n</script>\n`;
const existingStart = html.indexOf(marker);
if (existingStart >= 0) {
  const existingEnd = html.indexOf("</script>", existingStart);
  if (existingEnd < 0) throw new Error("Fermeture du module V47 introuvable.");
  let suffixStart = existingEnd + "</script>".length;
  while (html[suffixStart] === "\r" || html[suffixStart] === "\n") suffixStart += 1;
  html = `${html.slice(0, existingStart)}${block}${html.slice(suffixStart)}`;
} else {
  const closingBody = html.lastIndexOf("</body>");
  if (closingBody < 0) throw new Error("Fermeture </body> introuvable.");
  html = `${html.slice(0, closingBody)}${block}${html.slice(closingBody)}`;
}

fs.writeFileSync(gameFile, html);
console.log(`Module V47 synchronise : ${source.length.toLocaleString("fr-FR")} caracteres.`);
