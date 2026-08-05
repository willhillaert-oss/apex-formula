"use strict";

const assert = require("assert");
const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..");
const read = (relative) => fs.readFileSync(path.join(root, relative), "utf8");
const pkg = JSON.parse(read("package.json"));
const lock = JSON.parse(read("package-lock.json"));
const workflow = read(".github/workflows/build-windows.yml");
const main = read("main.cjs");
const preload = read("preload.cjs");
const html = read("game/APEX_FORMULA_CURRENT.html");

assert.equal(pkg.version, "0.52.3", "package.json n'est pas en 0.52.3");
assert.equal(lock.version, pkg.version, "package-lock.json n'utilise pas la version de l'application");
assert.equal(lock.packages?.[""]?.version, pkg.version, "La racine du lockfile n'utilise pas la version de l'application");
assert.match(workflow, /default:\s*"0\.52\.3"/, "Le workflow GitHub ne propose pas 0.52.3");
assert.ok(pkg.scripts["dist:win"]?.startsWith("npm run sync:patches &&"), "La construction Windows ne resynchronise pas le moteur");
for (const name of ["performance", "gameplay", "ui"]) {
  assert.ok(pkg.scripts["inject:patches"].includes(`inject-v52-3-${name}.cjs`), `Injecteur V52.3 absent : ${name}`);
  assert.ok(pkg.scripts[`test:v52.3:${name}`], `Commande de test V52.3 absente : ${name}`);
  assert.equal((html.match(new RegExp(`id="apex-v52-3-${name}"`, "g")) || []).length, 1, `Module V52.3 ${name} absent ou dupliqué`);
}

assert.ok(main.includes("let updateCheckPromise = null"), "Déduplication des vérifications de mise à jour absente");
assert.ok(main.includes("let updateDownloadPromise = null"), "Déduplication des téléchargements de mise à jour absente");
assert.ok(main.includes("if (updateCheckPromise) return updateCheckPromise"), "Deux vérifications peuvent encore partir en parallèle");
assert.ok(main.includes("if (updateDownloadPromise) return updateDownloadPromise"), "Deux téléchargements peuvent encore partir en parallèle");
assert.ok(preload.includes('let currentVersion = "…"'), "Le panneau de mise à jour n'utilise pas la version dynamique");
assert.ok(preload.includes("`APPLICATION ${currentVersion}`"), "Le bouton de mise à jour garde une version codée en dur");
assert.ok(!preload.includes("APPLICATION V52.2"), "Une ancienne version reste codée dans le panneau de mise à jour");

const positions = [
  "apex-v52-menu-garage",
  "apex-v52-3-performance",
  "apex-v52-3-gameplay",
  "apex-v52-3-ui",
].map((id) => html.indexOf(`id="${id}"`));
assert.ok(positions.every((position) => position >= 0), "Un module final est absent du moteur");
for (let index = 1; index < positions.length; index += 1) {
  assert.ok(positions[index] > positions[index - 1], "L'ordre des modules V52.3 n'est pas déterministe");
}

console.log("Livraison V52.3 validée : versions, GitHub, mises à jour concurrentes et ordre des modules sont cohérents.");
