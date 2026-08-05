"use strict";

const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..");
const gameFile = path.join(root, "game", "APEX_FORMULA_CURRENT.html");
const sourceFile = path.join(root, "patches", "v52-3-ui.js");
const marker = '<script id="apex-v52-3-ui">';
const dependency = '<script id="apex-v52-menu-garage">';
const source = fs.readFileSync(sourceFile, "utf8").trim();

function removeExistingBlock(html) {
  let result = html;
  for (;;) {
    const start = result.indexOf(marker);
    if (start < 0) return result;
    const end = result.indexOf("</script>", start);
    if (end < 0) throw new Error("Fermeture du module UI V52.3 introuvable.");
    let after = end + "</script>".length;
    while (result[after] === "\r" || result[after] === "\n") after += 1;
    result = `${result.slice(0, start)}${result.slice(after)}`;
  }
}

function injectHtml(input, moduleSource = source) {
  if (moduleSource.toLowerCase().includes("</script")) {
    throw new Error("Le module UI V52.3 contient une fermeture de script interdite.");
  }
  let html = removeExistingBlock(input);
  const block = `${marker}\n${moduleSource}\n</script>\n`;
  const dependencyStart = html.indexOf(dependency);
  if (dependencyStart < 0) throw new Error("Le module V52 menu/garage requis est absent.");
  const dependencyEnd = html.indexOf("</script>", dependencyStart);
  if (dependencyEnd < 0) throw new Error("Fermeture du module V52 menu/garage introuvable.");
  const closingBody = html.lastIndexOf("</body>");
  if (closingBody < 0) throw new Error("Fermeture HTML introuvable.");
  let prefixEnd = closingBody;
  while (prefixEnd > 0 && (html[prefixEnd - 1] === "\r" || html[prefixEnd - 1] === "\n")) prefixEnd -= 1;
  html = `${html.slice(0, prefixEnd)}\n${block}${html.slice(closingBody)}`;

  if ((html.match(/id="apex-v52-3-ui"/g) || []).length !== 1) {
    throw new Error("Le moteur doit contenir exactement un module UI V52.3.");
  }
  if (html.indexOf(marker) < html.indexOf(dependency)) {
    throw new Error("Le module UI V52.3 doit être chargé après le menu/garage V52.");
  }
  return html;
}

if (require.main === module) {
  const html = injectHtml(fs.readFileSync(gameFile, "utf8"));
  fs.writeFileSync(gameFile, html);
  console.log(`UI V52.3 synchronisée : menus clavier/manette, garage récupérable et préférences protégées (${source.length.toLocaleString("fr-FR")} caractères).`);
}

module.exports = Object.freeze({ injectHtml, marker, dependency });
