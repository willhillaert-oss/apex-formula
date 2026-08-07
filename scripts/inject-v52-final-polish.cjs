"use strict";

const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..");
const gameFile = path.join(root, "game", "APEX_FORMULA_CURRENT.html");
const sourceFile = path.join(root, "patches", "v52-final-polish.js");
const markerStart = '<script id="apex-v52-final-polish">';
const markerEnd = "</script>";
const source = fs.readFileSync(sourceFile, "utf8").trim();

if (source.toLowerCase().includes("</script")) {
  throw new Error("Le module de finition V52.3 contient une fermeture </script> interdite.");
}

let html = fs.readFileSync(gameFile, "utf8");
const block = `${markerStart}\n${source}\n${markerEnd}\n`;
const existingStart = html.indexOf(markerStart);
if (existingStart >= 0) {
  const existingEnd = html.indexOf(markerEnd, existingStart);
  if (existingEnd < 0) throw new Error("Fermeture du module de finition V52.3 introuvable.");
  let suffixStart = existingEnd + markerEnd.length;
  while (html[suffixStart] === "\r" || html[suffixStart] === "\n") suffixStart += 1;
  html = `${html.slice(0, existingStart)}${block}${html.slice(suffixStart)}`;
} else {
  const closingBody = html.lastIndexOf("</body>");
  if (closingBody < 0) throw new Error("Fermeture </body> introuvable.");
  html = `${html.slice(0, closingBody)}${block}${html.slice(closingBody)}`;
}

if ((html.match(/id="apex-v52-final-polish"/g) || []).length !== 1 ||
    !html.includes("__APEX_FINAL_POLISH_V52__")) {
  throw new Error("Le module de finition V52.3 doit apparaître exactement une fois.");
}
fs.writeFileSync(gameFile, html);
console.log(`Finition V52.3 synchronisée : ingénieur de course et feedback (${source.length.toLocaleString("fr-FR")} caractères).`);
