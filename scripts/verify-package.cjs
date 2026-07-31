"use strict";

const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const root = path.resolve(__dirname, "..");
const packageJson = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
const manifest = JSON.parse(fs.readFileSync(path.join(root, "game-parts", "manifest.json"), "utf8"));
const gamePath = path.join(root, "game", manifest.assembledFile);
const required = [
  "main.cjs",
  "preload.cjs",
  "package.json",
  "assets/icon.ico",
  "game-parts/manifest.json",
  ".github/workflows/build-windows.yml",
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
if (!fs.existsSync(gamePath)) {
  errors.push(`Jeu non assemblé : ${manifest.assembledFile}`);
} else {
  const bytes = fs.statSync(gamePath).size;
  const hash = crypto.createHash("sha256").update(fs.readFileSync(gamePath)).digest("hex");
  const head = fs.readFileSync(gamePath, { encoding: "utf8", flag: "r" }).slice(0, 200000);
  if (bytes !== manifest.bytes) errors.push(`Taille du jeu incorrecte : ${bytes}.`);
  if (hash !== manifest.sha256) errors.push("Empreinte SHA-256 du jeu incorrecte.");
  if (!head.includes("<!doctype html") && !head.includes("<!DOCTYPE html")) {
    errors.push("Le jeu assemblé n’est pas un document HTML reconnu.");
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
