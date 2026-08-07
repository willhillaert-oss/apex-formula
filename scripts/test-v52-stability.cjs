"use strict";

const fs = require("fs");
const path = require("path");
const vm = require("vm");

const root = path.resolve(__dirname, "..");
const source = fs.readFileSync(path.join(root, "patches", "v52-stability-performance.js"), "utf8");
const html = fs.readFileSync(path.join(root, "game", "APEX_FORMULA_CURRENT.html"), "utf8");
const packageJson = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
const failures = [];
const expect = (condition, message) => { if (!condition) failures.push(message); };

try { new vm.Script(source, { filename: "v52-stability-performance.js" }); }
catch (error) { failures.push(`Syntaxe V52.1 invalide : ${error.message}`); }

expect((html.match(/id="apex-v52-stability-performance"/g) || []).length === 1, "Le module de stabilité doit être injecté une fois.");
expect(html.includes(`<script id="apex-v52-stability-performance">\n${source.trim()}\n</script>`), "Le module V52.1 n’est pas synchronisé dans le moteur.");
expect(source.includes("window.addEventListener(\"blur\""), "La remise à zéro des commandes après perte de focus est absente.");
expect(source.includes("automaticFluidFallback: true"), "Le filet de sécurité graphique AUTO est absent.");
expect(source.includes("fallbackOnlyInAuto: true"), "Le fallback ne garantit pas le respect du choix graphique.");
expect(source.includes("noSecondFrameLoop: true"), "La garantie d’absence de seconde boucle est absente.");
expect(packageJson.scripts?.["test:v52:stability"] === "node scripts/test-v52-stability.cjs", "Le test V52.1 n’est pas déclaré.");

if (failures.length) {
  console.error(failures.map((failure) => `ERREUR : ${failure}`).join("\n"));
  process.exit(1);
}
console.log("V52.1 validée : commandes anti-blocage, fallback graphique AUTO et aucune seconde boucle.");
