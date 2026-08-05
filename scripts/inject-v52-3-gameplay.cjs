"use strict";

const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..");
const gameFile = path.join(root, "game", "APEX_FORMULA_CURRENT.html");
const sourceFile = path.join(root, "patches", "v52-3-gameplay.js");
const marker = '<script id="apex-v52-3-gameplay">';
const source = fs.readFileSync(sourceFile, "utf8").trim();

if (source.toLowerCase().includes("</script")) {
  throw new Error("Le module gameplay V52.3 contient une fermeture </script> interdite.");
}

let html = fs.readFileSync(gameFile, "utf8");
const block = `${marker}\n${source}\n</script>\n`;
const existingStart = html.indexOf(marker);
if (existingStart >= 0) {
  const existingEnd = html.indexOf("</script>", existingStart);
  if (existingEnd < 0) throw new Error("Fermeture du module gameplay V52.3 introuvable.");
  let suffixStart = existingEnd + "</script>".length;
  while (html[suffixStart] === "\r" || html[suffixStart] === "\n") suffixStart += 1;
  html = `${html.slice(0, existingStart)}${html.slice(suffixStart)}`;
}

const closingBody = html.lastIndexOf("</body>");
if (closingBody < 0) throw new Error("Fermeture </body> introuvable.");
html = `${html.slice(0, closingBody)}${block}${html.slice(closingBody)}`;

if ((html.match(/id="apex-v52-3-gameplay"/g) || []).length !== 1) {
  throw new Error("Le moteur doit contenir exactement un module gameplay V52.3.");
}

fs.writeFileSync(gameFile, html);
console.log(`Gameplay V52.3 synchronisé : freinage, stands, reprise de session et protection week-end (${source.length.toLocaleString("fr-FR")} caractères).`);
