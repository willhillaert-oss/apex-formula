"use strict";

const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..");
const gameFile = path.join(root, "game", "APEX_FORMULA_CURRENT.html");
const sourceFile = path.join(root, "patches", "v52-external-physics.js");
const workerFile = path.join(root, "game", "apex-physics-v5213-worker.js");
const markerStart = '<script id="apex-v5213-external-physics">';
const markerEnd = "</script>";
const source = fs.readFileSync(sourceFile, "utf8").trim();

if (!fs.existsSync(workerFile) || fs.statSync(workerFile).size < 20_000) {
  throw new Error("Le bundle Worker Cannon-es V52.13 est absent ou incomplet.");
}
if (source.toLowerCase().includes("</script")) {
  throw new Error("Le module de physique V52.13 contient une fermeture </script> interdite.");
}

let html = fs.readFileSync(gameFile, "utf8");
const cspBefore = "worker-src 'none'";
const cspAfter = "worker-src 'self' blob:";
if (html.includes(cspBefore)) html = html.replace(cspBefore, cspAfter);
if (!html.includes(cspAfter)) throw new Error("La CSP ne permet pas le Worker local V52.13.");

const block = `${markerStart}\n${source}\n${markerEnd}\n`;
const start = html.indexOf(markerStart);
if (start >= 0) {
  const end = html.indexOf(markerEnd, start);
  if (end < 0) throw new Error("Fermeture du module V52.13 introuvable.");
  let suffix = end + markerEnd.length;
  while (html[suffix] === "\r" || html[suffix] === "\n") suffix += 1;
  html = `${html.slice(0, start)}${block}${html.slice(suffix)}`;
} else {
  const closingBody = html.lastIndexOf("</body>");
  if (closingBody < 0) throw new Error("Fermeture </body> introuvable.");
  html = `${html.slice(0, closingBody)}${block}${html.slice(closingBody)}`;
}

if ((html.match(/id="apex-v5213-external-physics"/g) || []).length !== 1 ||
    !html.includes("__APEX_PHYSICS_V5213__") ||
    !html.includes("cannon-es") ||
    !html.includes("worker-src 'self' blob:")) {
  throw new Error("La physique externe V52.13 est incomplète.");
}

fs.writeFileSync(gameFile, html);
console.log(`Physique externe V52.13 synchronisée : Cannon-es Worker, raycasts et Pacejka (${source.length.toLocaleString("fr-FR")} caractères).`);
