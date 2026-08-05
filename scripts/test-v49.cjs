"use strict";

const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const root = path.resolve(__dirname, "..");
const gamePath = path.join(root, "game", "APEX_FORMULA_CURRENT.html");
const manifestPath = path.join(root, "game", "assets-runtime", "manifest.json");
const html = fs.readFileSync(gamePath, "utf8");
const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
const packageJson = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
const required = [
  "apex-formula-2026-model",
  "spa-francorchamps-model",
  "monaco-circuit-model",
  "monza-circuit-model",
  "silverstone-circuit-model-gzip",
  "zandvoort-circuit-model-gzip",
];
const failures = [];

for (const id of required) {
  const entry = manifest.assets?.[id];
  if (!entry) {
    failures.push(`Ressource absente du manifeste : ${id}`);
    continue;
  }
  const assetPath = path.join(root, "game", "assets-runtime", entry.file);
  if (!fs.existsSync(assetPath)) {
    failures.push(`Fichier externe absent : ${entry.file}`);
    continue;
  }
  const bytes = fs.readFileSync(assetPath);
  const hash = crypto.createHash("sha256").update(bytes).digest("hex");
  if (bytes.length !== entry.bytes) failures.push(`Taille incorrecte : ${entry.file}`);
  if (hash !== entry.sha256) failures.push(`Empreinte incorrecte : ${entry.file}`);
  const node = new RegExp(`<script[^>]+id="${id}"[^>]+data-external-asset="${id}"[^>]*><\\/script>`);
  if (!node.test(html)) failures.push(`Balise externe V49 absente : ${id}`);
}

if (!html.includes("const APEX_V49_EXTERNAL_ASSET_TRANSPORT = true;")) {
  failures.push("Le transport externe V49 n’est pas intégré au moteur.");
}
if (!html.includes("const APEX_V49_PARALLEL_ASSET_LOADING = true;") ||
    !html.includes("await Promise.all(selected.map((node, index)")) {
  failures.push("La préparation parallèle V49 n’est pas intégrée au moteur.");
}
const progressiveShaderMarker = html.indexOf("const APEX_V49_PROGRESSIVE_SHADER_WARMUP = true;");
const unsafeCompileCall = html.indexOf("renderer.compileAsync(world.scene,world.camera)");
if (progressiveShaderMarker < 0 || unsafeCompileCall < 0 || progressiveShaderMarker > unsafeCompileCall) {
  failures.push("La compilation progressive V49 ne neutralise pas le préchauffage instable.");
}
if (!html.includes("this.APEX_V49_THREE_COMPILE_ASYNC_ISREADY_GUARD=!0,") ||
    html.includes("currentProgram.isReady()&&r.delete(e)")) {
  failures.push("La protection directe de Three.js contre currentProgram indéfini est absente.");
}
if (!html.includes("const APEX_V49_AI_MATERIALS_ON_DEMAND = true;")) {
  failures.push("L’optimisation des matériaux des IA est absente.");
}
if (!html.includes("const APEX_V49_LAUNCH_DEADLINE_MS = requestedTrack===`zandvoort`?45000:9800;") ||
    (html.match(/apexV49RemainingLaunchMs\(\)/g) || []).length < 2) {
  failures.push("La limite globale de 10 secondes n’est pas appliquée au circuit et à la grille.");
}
const weekendSource = fs.readFileSync(path.join(root, "patches", "v47-weekend.js"), "utf8");
if (!weekendSource.includes("const LOAD_TIMEOUT_MS = 10000;") ||
    weekendSource.includes("depasse 45 secondes")) {
  failures.push("Le délai des sessions de week-end n’est pas limité à 10 secondes.");
}
const main = fs.readFileSync(path.join(root, "main.cjs"), "utf8");
const preload = fs.readFileSync(path.join(root, "preload.cjs"), "utf8");
if (!main.includes('ipcMain.handle("apex:read-game-asset"') ||
    !main.includes('ipcMain.handle("apex:preload-track-assets"') ||
    !main.includes("external-binary-on-demand-v49") ||
    !main.includes("GAME_ASSET_CACHE_LIMIT") ||
    !main.includes("gameAssetInflight") ||
    !main.includes('createHash("sha256")')) {
  failures.push("Le processus principal ne fournit pas les circuits locaux V49.");
}
if (!preload.includes('readGameAsset: (assetId) => ipcRenderer.invoke("apex:read-game-asset"')) {
  failures.push("Le pont sécurisé de lecture V49 est absent.");
}
if (!preload.includes('preloadTrackAssets: (trackId) => ipcRenderer.invoke("apex:preload-track-assets"')) {
  failures.push("Le préchargement sécurisé des circuits V49 est absent.");
}
if (!main.includes('ipcMain.handle("apex:asset-cache-report"') ||
    !main.includes("GAME_ASSET_CACHE_ENTRY_LIMIT") ||
    !main.includes("data.byteOffset === 0 && data.byteLength === data.buffer.byteLength") ||
    main.includes("preloadGameAssets(null).catch")) {
  failures.push("Le processus principal conserve encore des copies ou un préchargement lourd inutile.");
}
if (!preload.includes('getAssetCacheReport: () => ipcRenderer.invoke("apex:asset-cache-report"')) {
  failures.push("Le diagnostic sécurisé du cache léger est absent.");
}
if (!/^0\.(?:49|50|51|52)\.\d+$/.test(packageJson.version)) {
  failures.push(`La version ${packageJson.version} n’est pas compatible avec la base V49.`);
}

for (const track of ["spa", "monaco", "monza", "silverstone", "zandvoort"]) {
  const selected = Object.values(manifest.assets).filter(
    (entry) => entry.load === "always" || entry.track === track || entry.id === "spa-francorchamps-centerline",
  );
  const foreignModel = selected.some(
    (entry) => entry.track && entry.track !== track && entry.id.includes("circuit-model"),
  );
  if (foreignModel) failures.push(`${track} prépare le modèle d’un autre circuit.`);
  if (!selected.some((entry) => entry.id === "apex-formula-2026-model")) {
    failures.push(`${track} ne prépare pas la monoplace.`);
  }
}
if (!html.includes('id="apex-v49-fast-loading"') || !html.includes("__APEX_APPLICATION_V49__")) {
  failures.push("Le module V49 est absent du moteur assemblé.");
}
if (!html.includes("ERREUR DE DÉMARRAGE V52.3")) {
  failures.push("Le diagnostic de démarrage n’affiche pas la bonne révision V52.3.");
}
if (!html.includes('id="apex-v49-graphics"') ||
    !html.includes("__APEX_GRAPHICS_V49__") ||
    !html.includes("__APEX_V49_GRAPHICS_REPORT__")) {
  failures.push("La finition graphique adaptative V49 est absente du moteur assemblé.");
}
if (html.length > 20 * 1024 * 1024) {
  failures.push(`Le document principal reste trop lourd : ${html.length} caractères.`);
}
if (manifest.totalBytes < 100 * 1024 * 1024) {
  failures.push("Le paquet externe semble incomplet.");
}

if (failures.length) {
  console.error(failures.map((failure) => `ERREUR : ${failure}`).join("\n"));
  process.exit(1);
}

console.log(
  `V49 validée : HTML ${Buffer.byteLength(html)} octets, ${Object.keys(manifest.assets).length} ressources locales, ${manifest.totalBytes} octets externes.`,
);
