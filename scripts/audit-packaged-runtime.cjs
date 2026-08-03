"use strict";

const crypto = require("crypto");
const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");
const RUNTIME_PATTERNS = [
  "main.cjs",
  "preload.cjs",
  "package.json",
  "assets/icon.ico",
  "game/APEX_FORMULA_CURRENT.html",
  "game/assets-runtime/manifest.json",
  "game/assets-runtime/*.bin",
];
const REQUIRED_EXCLUSIONS = [
  "!node_modules/**/*.map",
  "!node_modules/**/*.d.ts",
  "!node_modules/**/*.flow",
  "!node_modules/**/{test,tests,__tests__,example,examples,docs,doc,coverage}/**/*",
  "!node_modules/**/.github/**/*",
  "!node_modules/**/{README,README.md,readme.md,CHANGELOG,CHANGELOG.md,HISTORY,HISTORY.md,CONTRIBUTING,CONTRIBUTING.md}",
];
const FORBIDDEN_RUNTIME_PREFIXES = [
  "game-parts/",
  "patches/",
  "scripts/",
  ".github/",
];

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

function sha256(file) {
  return crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");
}

function normalizeEntry(value) {
  return String(value).replace(/\\/g, "/").replace(/^\/+/, "");
}

function runtimeAssetFiles(assetManifest, errors) {
  const names = new Set();
  for (const [id, entry] of Object.entries(assetManifest.assets || {})) {
    const file = String(entry?.file || "");
    if (!/^[a-z0-9._-]+\.bin$/i.test(file)) {
      errors.push(`Ressource ${id} : nom de fichier runtime invalide (${file || "absent"}).`);
      continue;
    }
    if (names.has(file)) errors.push(`Ressource dupliquée dans le manifeste : ${file}.`);
    names.add(file);
  }
  return [...names].sort();
}

function productionPackagePaths(packageLock) {
  return Object.entries(packageLock.packages || {})
    .filter(([relative, metadata]) => relative.startsWith("node_modules/") && !metadata.dev)
    .map(([relative]) => normalizeEntry(relative))
    .sort();
}

function packageNameFromPath(packagePath) {
  const relative = normalizeEntry(packagePath);
  const tail = relative.slice(relative.lastIndexOf("node_modules/") + "node_modules/".length);
  const parts = tail.split("/");
  return parts[0].startsWith("@") ? `${parts[0]}/${parts[1]}` : parts[0];
}

function auditSource() {
  const errors = [];
  const packageJson = readJson(path.join(ROOT, "package.json"));
  const packageLock = readJson(path.join(ROOT, "package-lock.json"));
  const assetManifestPath = path.join(ROOT, "game", "assets-runtime", "manifest.json");
  const assetManifest = readJson(assetManifestPath);
  const build = packageJson.build || {};
  const files = Array.isArray(build.files) ? build.files : [];

  for (const pattern of RUNTIME_PATTERNS) {
    if (!files.includes(pattern)) errors.push(`Fichier runtime non déclaré : ${pattern}.`);
  }
  for (const pattern of REQUIRED_EXCLUSIONS) {
    if (!files.includes(pattern)) errors.push(`Exclusion de développement absente : ${pattern}.`);
  }
  for (const pattern of files.filter((item) => !String(item).startsWith("!"))) {
    if (!RUNTIME_PATTERNS.includes(pattern)) {
      errors.push(`Inclusion trop large ou non runtime : ${pattern}.`);
    }
  }
  if (build.compression !== "maximum") errors.push("La compression installateur doit rester sur maximum.");
  if (build.asar?.smartUnpack !== false) errors.push("ASAR doit être actif avec smartUnpack désactivé (dépendances JavaScript uniquement).");
  if (build.npmRebuild !== false) errors.push("npmRebuild doit être désactivé : aucune dépendance native n’est utilisée.");
  if (build.removePackageScripts !== true) errors.push("Les scripts npm doivent être retirés du package final.");
  if (build.removePackageKeywords !== true) errors.push("Les mots-clés npm doivent être retirés du package final.");
  if (build.afterPack !== "scripts/audit-packaged-runtime.cjs") errors.push("L’audit afterPack n’est pas activé.");
  const languages = [...(build.electronLanguages || [])].sort();
  if (JSON.stringify(languages) !== JSON.stringify(["en-US", "fr"])) {
    errors.push("Seules les locales Electron fr et en-US doivent être embarquées.");
  }

  const fixedRuntime = [
    "main.cjs",
    "preload.cjs",
    "package.json",
    "assets/icon.ico",
    "game/APEX_FORMULA_CURRENT.html",
    "game/assets-runtime/manifest.json",
  ];
  for (const relative of fixedRuntime) {
    const target = path.join(ROOT, relative);
    if (!fs.existsSync(target) || fs.statSync(target).size < 1) errors.push(`Fichier runtime absent ou vide : ${relative}.`);
  }

  const assetNames = runtimeAssetFiles(assetManifest, errors);
  let assetBytes = 0;
  for (const name of assetNames) {
    const entry = Object.values(assetManifest.assets).find((candidate) => candidate.file === name);
    const target = path.join(ROOT, "game", "assets-runtime", name);
    if (!fs.existsSync(target)) {
      errors.push(`Binaire runtime absent : ${name}.`);
      continue;
    }
    const bytes = fs.statSync(target).size;
    assetBytes += bytes;
    if (bytes !== Number(entry.bytes)) errors.push(`Taille incorrecte dans le manifeste : ${name}.`);
    if (sha256(target) !== String(entry.sha256 || "").toLowerCase()) errors.push(`Empreinte incorrecte : ${name}.`);
  }
  const diskBins = fs.readdirSync(path.join(ROOT, "game", "assets-runtime"))
    .filter((name) => name.endsWith(".bin"))
    .sort();
  if (JSON.stringify(diskBins) !== JSON.stringify(assetNames)) {
    errors.push("Le dossier runtime contient un binaire absent du manifeste, ou le manifeste référence un binaire absent.");
  }
  if (assetBytes !== Number(assetManifest.totalBytes)) {
    errors.push(`Poids runtime incohérent : ${assetBytes} octets sur disque, ${assetManifest.totalBytes} dans le manifeste.`);
  }

  if (packageJson.dependencies?.["electron-updater"] !== "6.8.9") {
    errors.push("La dépendance runtime electron-updater 6.8.9 est absente.");
  }
  for (const [relative, metadata] of Object.entries(packageLock.packages || {})) {
    if (!relative.startsWith("node_modules/") || metadata.dev) continue;
    if (metadata.hasInstallScript) {
      errors.push(`Dépendance native ou à installation dynamique incompatible avec npmRebuild=false : ${relative}.`);
    }
  }

  if (errors.length) throw new Error(`Audit du package runtime échoué :\n- ${errors.join("\n- ")}`);
  const sourceBytes = fixedRuntime.reduce((sum, relative) => sum + fs.statSync(path.join(ROOT, relative)).size, 0) + assetBytes;
  console.log(`Package runtime V52 validé : ${fixedRuntime.length + assetNames.length} fichiers de jeu, ${sourceBytes} octets, ${productionPackagePaths(packageLock).length} dépendances JavaScript.`);
  console.log("Développement exclu : sources de patch, tests, documentation, source maps et déclarations TypeScript.");
  return { assetNames, fixedRuntime, packageLock };
}

async function auditAfterPack(context) {
  const source = auditSource();
  const asar = require("@electron/asar");
  const resourcesDirectory = path.join(context.appOutDir, "resources");
  const asarPath = path.join(resourcesDirectory, "app.asar");
  if (!fs.existsSync(asarPath)) throw new Error(`Archive ASAR finale absente : ${asarPath}`);

  const entries = new Set((await asar.listPackage(asarPath)).map(normalizeEntry));
  const requiredEntries = [
    ...source.fixedRuntime,
    ...source.assetNames.map((name) => `game/assets-runtime/${name}`),
  ];
  const errors = [];
  for (const relative of requiredEntries) {
    if (!entries.has(relative)) errors.push(`Fichier runtime absent de l’ASAR : ${relative}.`);
  }
  const packagedNames = new Set([...entries]
    .filter((entry) => /(?:^|\/)node_modules\/(?:@[^/]+\/)?[^/]+\/package\.json$/.test(entry))
    .map((entry) => packageNameFromPath(entry.slice(0, -"/package.json".length))));
  for (const packagePath of productionPackagePaths(source.packageLock)) {
    const packageName = packageNameFromPath(packagePath);
    if (!packagedNames.has(packageName)) errors.push(`Dépendance runtime absente de l’ASAR : ${packageName}.`);
  }
  for (const entry of entries) {
    if (FORBIDDEN_RUNTIME_PREFIXES.some((prefix) => entry.startsWith(prefix))) {
      errors.push(`Fichier de développement présent dans l’ASAR : ${entry}.`);
    }
    if (/node_modules\/.+\.(?:map|d\.ts|flow)$/i.test(entry)) {
      errors.push(`Artefact de développement présent dans l’ASAR : ${entry}.`);
    }
    if (/^node_modules\/.+\/(?:test|tests|__tests__|example|examples|docs|doc|coverage)(?:\/|$)/i.test(entry) ||
      /^node_modules\/.+\/(?:readme|changelog|history|contributing)(?:\.[^/]*)?$/i.test(entry)) {
      errors.push(`Documentation ou test de dépendance présent dans l’ASAR : ${entry}.`);
    }
    if (entry === "game/assets-runtime/v52-original-assets.lock.json") {
      errors.push("Le garde-fou des assets originaux est un fichier de test et ne doit pas être livré dans l’application.");
    }
    if (/\.node$/i.test(entry)) errors.push(`Module natif inattendu dans l’ASAR : ${entry}.`);
  }

  const unpackedDirectory = `${asarPath}.unpacked`;
  if (fs.existsSync(unpackedDirectory)) {
    const pending = [unpackedDirectory];
    while (pending.length) {
      const current = pending.pop();
      for (const item of fs.readdirSync(current, { withFileTypes: true })) {
        const target = path.join(current, item.name);
        if (item.isDirectory()) pending.push(target);
        else errors.push(`Fichier inutilement décompressé hors ASAR : ${path.relative(unpackedDirectory, target)}.`);
      }
    }
  }

  const localeDirectory = path.join(context.appOutDir, "locales");
  const locales = fs.existsSync(localeDirectory)
    ? fs.readdirSync(localeDirectory).filter((name) => name.endsWith(".pak")).sort()
    : [];
  const allowedLocales = new Set(["en-US.pak", "fr.pak"]);
  if (!locales.includes("en-US.pak") || !locales.includes("fr.pak")) errors.push("Les locales Electron fr/en-US ne sont pas toutes présentes.");
  for (const locale of locales) {
    if (!allowedLocales.has(locale)) errors.push(`Locale Electron inutile présente : ${locale}.`);
  }

  if (errors.length) throw new Error(`Audit de l’application assemblée échoué :\n- ${errors.join("\n- ")}`);
  console.log(`ASAR final validé : ${entries.size} entrées, ${fs.statSync(asarPath).size} octets, locales ${locales.join(", ")}.`);
}

exports.default = auditAfterPack;

if (require.main === module) {
  try {
    auditSource();
  } catch (error) {
    console.error(error.message || error);
    process.exitCode = 1;
  }
}
