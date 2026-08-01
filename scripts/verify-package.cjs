"use strict";

const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const root = path.resolve(__dirname, "..");
const packageJson = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
const packageLock = JSON.parse(fs.readFileSync(path.join(root, "package-lock.json"), "utf8"));
const manifest = JSON.parse(fs.readFileSync(path.join(root, "game-parts", "manifest.json"), "utf8"));
const gamePath = path.join(root, "game", manifest.assembledFile);
const required = [
  "main.cjs",
  "preload.cjs",
  "package.json",
  "assets/icon.ico",
  "game-parts/manifest.json",
  ".github/workflows/build-windows.yml",
  "patches/v45-polish.js",
  "patches/v46-menu.js",
  "MISE_A_JOUR_V46_GITKRAKEN.md",
];

const errors = [];
for (const relative of required) {
  if (!fs.existsSync(path.join(root, relative))) errors.push(`Fichier absent : ${relative}`);
}
if (packageJson.build?.appId !== "com.apexformula.game") {
  errors.push("L’appId stable a été modifié.");
}
if (!/^\d+\.\d+\.\d+$/.test(packageJson.version)) {
  errors.push(`Version invalide : ${packageJson.version}`);
}
if (packageLock.version !== packageJson.version || packageLock.packages?.[""]?.version !== packageJson.version) {
  errors.push("package-lock.json n’utilise pas le même numéro de version.");
}
const expectedGameVersion = `V${packageJson.version.split(".")[1]}`;
if (manifest.gameVersion !== expectedGameVersion) {
  errors.push(`Manifest moteur incorrect : ${manifest.gameVersion || "version absente"}.`);
}

const partNames = fs.readdirSync(path.join(root, "game-parts"))
  .filter((name) => /^APEX_FORMULA_CURRENT\.html\.part\d{2}$/.test(name))
  .sort();
if (partNames.length !== manifest.parts) {
  errors.push(`${manifest.parts} parties attendues, ${partNames.length} trouvées.`);
}
for (const name of partNames) {
  const bytes = fs.statSync(path.join(root, "game-parts", name)).size;
  if (bytes > 20 * 1024 * 1024) errors.push(`${name} dépasse 20 Mio.`);
  if (bytes < 1) errors.push(`${name} est vide.`);
}

if (!fs.existsSync(gamePath)) {
  errors.push(`Jeu non assemblé : ${manifest.assembledFile}`);
} else {
  const bytes = fs.statSync(gamePath).size;
  const gameBuffer = fs.readFileSync(gamePath);
  const hash = crypto.createHash("sha256").update(gameBuffer).digest("hex");
  const head = gameBuffer.subarray(0, 200000).toString("utf8");
  const tail = gameBuffer.subarray(Math.max(0, gameBuffer.length - 220000)).toString("utf8");
  if (bytes !== manifest.bytes) errors.push(`Taille du jeu incorrecte : ${bytes}.`);
  if (hash !== manifest.sha256) errors.push("Empreinte SHA-256 du jeu incorrecte.");
  if (bytes < 100 * 1024 * 1024) errors.push("Le moteur assemblé semble incomplet.");
  if (!head.includes("<!doctype html") && !head.includes("<!DOCTYPE html")) {
    errors.push("Le jeu assemblé n’est pas un document HTML reconnu.");
  }
  if (!tail.includes('id="apex-v45-polish"') ||
    !tail.includes("__APEX_APPLICATION_V45__") ||
    !tail.includes("__APEX_V45_REPORT__") ||
    !tail.includes('id="apex-v46-menu"') ||
    !tail.includes("__APEX_APPLICATION_V46__") ||
    !tail.includes("__APEX_V46_REPORT__")) {
    errors.push("Les modules de finition V45/V46 sont absents du moteur assemblé.");
  }
}
if (!packageJson.dependencies?.["electron-updater"]) {
  errors.push("electron-updater est absent.");
}
if (errors.length) {
  console.error(errors.map((error) => `ERREUR : ${error}`).join("\n"));
  process.exit(1);
}
console.log(`Projet valide : APEX FORMULA ${packageJson.version}, mise à jour automatique active.`);
