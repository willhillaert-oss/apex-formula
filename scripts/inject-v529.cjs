"use strict";

const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..");
const gameFile = path.join(root, "game", "APEX_FORMULA_CURRENT.html");
const sourceFile = path.join(root, "patches", "v52-scenery-2d.js");
const markerStart = '<script id="apex-v529-scenery-2d">';
const markerEnd = "</script>";
const source = fs.readFileSync(sourceFile, "utf8").trim();

if (source.toLowerCase().includes("</script")) {
  throw new Error("Le module V52.9 contient une fermeture </script> interdite.");
}

let html = fs.readFileSync(gameFile, "utf8");

/* Le canvas doit pouvoir composer avec le panorama CSS. Le renderer reste
   celui du moteur canonique : seule son option alpha est activée. */
const rendererNeedle = "this.renderer=new Tl({antialias:!0,powerPreference:`high-performance`})";
const rendererReplacement = "this.renderer=new Tl({antialias:!0,alpha:!0,powerPreference:`high-performance`})";
if (!html.includes(rendererReplacement)) {
  if (!html.includes(rendererNeedle)) {
    throw new Error("Configuration du renderer canonique introuvable pour le mode panorama.");
  }
  html = html.replace(rendererNeedle, rendererReplacement);
}

const block = `${markerStart}\n${source}\n${markerEnd}\n`;
const start = html.indexOf(markerStart);
if (start >= 0) {
  const end = html.indexOf(markerEnd, start);
  if (end < 0) throw new Error("Fermeture du module V52.9 introuvable.");
  let suffix = end + markerEnd.length;
  while (html[suffix] === "\r" || html[suffix] === "\n") suffix += 1;
  html = `${html.slice(0, start)}${block}${html.slice(suffix)}`;
} else {
  const closingBody = html.lastIndexOf("</body>");
  if (closingBody < 0) throw new Error("Fermeture </body> introuvable.");
  html = `${html.slice(0, closingBody)}${block}${html.slice(closingBody)}`;
}

if ((html.match(/id="apex-v529-scenery-2d"/g) || []).length !== 1 ||
    !html.includes("__APEX_SCENERY_V529__") ||
    !html.includes(rendererReplacement)) {
  throw new Error("Le module panorama V52.9 ou le renderer transparent est absent.");
}

fs.writeFileSync(gameFile, html);
console.log(`Panorama 2D V52.9 synchronisé : décor allégé et renderer transparent (${source.length.toLocaleString("fr-FR")} caractères).`);
