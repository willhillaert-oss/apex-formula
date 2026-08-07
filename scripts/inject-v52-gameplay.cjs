"use strict";

const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..");
const gameFile = path.join(root, "game", "APEX_FORMULA_CURRENT.html");
const sourceFile = path.join(root, "patches", "v52-gameplay-enhancement.js");
const markerStart = "/* APEX V52.2 GAMEPLAY BEGIN */";
const markerEnd = "/* APEX V52.2 GAMEPLAY END */";
const source = fs.readFileSync(sourceFile, "utf8").trim();

if (source.toLowerCase().includes("</script")) {
  throw new Error("Le module gameplay V52.2 contient une fermeture </script> interdite.");
}

function removeExisting(html) {
  const start = html.indexOf(markerStart);
  if (start < 0) return html;
  const end = html.indexOf(markerEnd, start);
  if (end < 0) throw new Error("Bloc gameplay V52.2 incomplet.");
  return `${html.slice(0, start)}${html.slice(end + markerEnd.length)}`;
}

let html = removeExisting(fs.readFileSync(gameFile, "utf8"));
const anchor = "var yu=new _u;window.__APEX_FORMULA__=yu;";
const position = html.indexOf(anchor);
if (position < 0) throw new Error("Point d’injection gameplay V52.2 introuvable.");

const block = `${markerStart}\n${source}\n${markerEnd}\n`;
html = `${html.slice(0, position)}${block}${html.slice(position)}`;

if ((html.match(/APEX V52\.2 GAMEPLAY BEGIN/g) || []).length !== 1 ||
    (html.match(/APEX V52\.2 GAMEPLAY END/g) || []).length !== 1 ||
    !html.includes("__APEX_GAMEPLAY_V52__")) {
  throw new Error("Le module gameplay V52.2 doit apparaître exactement une fois.");
}

fs.writeFileSync(gameFile, html);
console.log(`Gameplay V52.2 synchronisé : contrôle progressif, racecraft IA et directeur de course (${source.length.toLocaleString("fr-FR")} caractères).`);
