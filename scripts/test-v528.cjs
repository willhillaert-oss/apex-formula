"use strict";

const fs = require("fs");
const path = require("path");
const vm = require("vm");

const root = path.resolve(__dirname, "..");
const html = fs.readFileSync(path.join(root, "game", "APEX_FORMULA_CURRENT.html"), "utf8");
const packageJson = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
const injector = fs.readFileSync(path.join(root, "scripts", "inject-v49.cjs"), "utf8");
const main = fs.readFileSync(path.join(root, "main.cjs"), "utf8");
const failures = [];
const expect = (condition, message) => { if (!condition) failures.push(message); };

try { new vm.Script(injector, { filename: "inject-v49.cjs" }); }
catch (error) { failures.push(`Syntaxe de l’injecteur V52.8 invalide : ${error.message}`); }

expect(/^0\.52\.(?:8|9|10|11|12|13|14|15|16)$/.test(packageJson.version), `La version attendue est V52.8 à V52.16, trouvée ${packageJson.version}.`);
expect(packageJson.scripts?.["test:v52.8"] === "node scripts/test-v528.cjs", "Le test V52.8 n’est pas déclaré.");
expect(html.includes("const APEX_V49_SEQUENTIAL_ASSET_DECODE = true;"), "Le décodage séquentiel des modèles n’est pas assemblé.");
expect(html.includes("for (let index = 0; index < selected.length; index += 1)"), "La boucle de décodage séquentiel est absente.");
expect(!html.includes("await Promise.all(selected.map((node, index)"), "Un décodage concurrent des modèles est encore présent.");
expect(main.includes("GAME_ASSET_CACHE_LIMIT") && main.includes("gameAssetCacheBytes + data.byteLength > GAME_ASSET_CACHE_LIMIT"), "Le plafond mémoire du cache Electron est absent.");
expect(html.includes("node.textContent = \"\";"), "La libération des payloads intégrés est absente.");
expect(html.length < 20 * 1024 * 1024, "Le moteur HTML dépasse le budget de 20 Mio.");

if (failures.length) {
  console.error(failures.map((failure) => `ERREUR : ${failure}`).join("\n"));
  process.exit(1);
}
console.log(`V52.8 validée sur ${packageJson.version} : décodage séquentiel, cache plafonné et payloads libérés.`);
