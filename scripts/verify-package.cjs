"use strict";

const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const normalizeText = (value) => String(value).replace(/\r\n?/g, "\n");

const root = path.resolve(__dirname, "..");
const packageJson = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
const packageLock = JSON.parse(fs.readFileSync(path.join(root, "package-lock.json"), "utf8"));
const manifest = JSON.parse(fs.readFileSync(path.join(root, "game-parts", "manifest.json"), "utf8"));
const gamePath = path.join(root, "game", manifest.assembledFile);
const assetDirectory = path.join(root, "game", "assets-runtime");
const assetManifestPath = path.join(assetDirectory, "manifest.json");
const iconPngPath = path.join(root, "assets", "icon.png");
const iconIcoPath = path.join(root, "assets", "icon.ico");
const expectedIconPngSha256 = "1b43249b3d5b5db0e5f521603e14e9cdf02b6a54c8d4b6f4a809dda62feea73a";
const required = [
  "main.cjs",
  "preload.cjs",
  "package.json",
  "assets/icon.ico",
  "assets/icon.png",
  "game-parts/manifest.json",
  ".github/workflows/build-windows.yml",
  "patches/v45-polish.js",
  "patches/v46-menu.js",
  "patches/v47-weekend.js",
  "patches/v48-gameplay-weekend.js",
  "patches/v49-fast-loading.js",
  "patches/v49-graphics-ultra.js",
  "patches/v50-exceptional.js",
  "patches/v51-zandvoort-core.js",
  "patches/v51-polish.js",
  "patches/v52-menu-garage.js",
  "patches/v52-3-performance.js",
  "patches/v52-3-gameplay.js",
  "patches/v52-3-ui.js",
  "scripts/inject-v47.cjs",
  "scripts/inject-v48.cjs",
  "scripts/test-v48.cjs",
  "scripts/inject-v49.cjs",
  "scripts/inject-v49-graphics.cjs",
  "scripts/inject-v50.cjs",
  "scripts/inject-v51.cjs",
  "scripts/inject-v52.cjs",
  "scripts/inject-v52-3-performance.cjs",
  "scripts/inject-v52-3-gameplay.cjs",
  "scripts/inject-v52-3-ui.cjs",
  "scripts/import-zandvoort.cjs",
  "scripts/externalize-assets.cjs",
  "scripts/test-v49.cjs",
  "scripts/test-v49-main.cjs",
  "scripts/test-v49-graphics.cjs",
  "scripts/test-v50.cjs",
  "scripts/test-v51.cjs",
  "scripts/test-zandvoort-launch.cjs",
  "scripts/test-zandvoort-readiness.cjs",
  "scripts/test-v52.cjs",
  "scripts/test-v52-3-performance.cjs",
  "scripts/test-v52-3-gameplay.cjs",
  "scripts/test-v52-3-ui.cjs",
  "scripts/test-v52-3-release.cjs",
  "scripts/test-v52-original-assets.cjs",
  "scripts/audit-packaged-runtime.cjs",
  "scripts/smoke-v49-electron.cjs",
  "game/assets-runtime/manifest.json",
  "game/assets-runtime/v52-original-assets.lock.json",
  "MISE_A_JOUR_V49_GITKRAKEN.md",
  "MISE_A_JOUR_V50_GITKRAKEN.md",
  "MISE_A_JOUR_V51_GITKRAKEN.md",
  "MISE_A_JOUR_V52_GITKRAKEN.md",
  "MISE_A_JOUR_V52_2_GITKRAKEN.md",
  "MISE_A_JOUR_V52_3_GITKRAKEN.md",
  "SOURCES_WEEKEND_V48.md",
];

const errors = [];
for (const relative of required) {
  if (!fs.existsSync(path.join(root, relative))) errors.push(`Fichier absent : ${relative}`);
}
if (packageJson.build?.appId !== "com.apexformula.game") {
  errors.push("L’appId stable a été modifié.");
}
if (packageJson.build?.win?.icon !== "assets/icon.ico") {
    errors.push("L’icône Windows V49 n’est pas configurée.");
}
for (const key of ["installerIcon", "uninstallerIcon", "installerHeaderIcon"]) {
  if (packageJson.build?.nsis?.[key] !== "assets/icon.ico") {
    errors.push(`L’icône NSIS ${key} n’est pas configurée.`);
  }
}
if (!packageJson.build?.files?.includes("assets/icon.ico")) {
  errors.push("L’icône d’exécution n’est pas incluse dans l’application.");
}
if (!/^\d+\.\d+\.\d+$/.test(packageJson.version)) {
  errors.push(`Version invalide : ${packageJson.version}`);
}
if (!/^0\.52\.\d+$/.test(packageJson.version)) {
  errors.push(`Cette branche doit rester en V52 (0.52.x), version trouvée : ${packageJson.version}.`);
}
if (packageLock.version !== packageJson.version || packageLock.packages?.[""]?.version !== packageJson.version) {
  errors.push("package-lock.json n’utilise pas le même numéro de version.");
}
const expectedGameVersion = `V${packageJson.version.split(".")[1]}`;
if (manifest.gameVersion !== expectedGameVersion) {
  errors.push(`Manifest moteur incorrect : ${manifest.gameVersion || "version absente"}.`);
}
if (manifest.applicationVersion !== packageJson.version) {
  errors.push(`Version d’application du manifeste incorrecte : ${manifest.applicationVersion || "absente"}.`);
}

if (fs.existsSync(iconPngPath)) {
  const png = fs.readFileSync(iconPngPath);
  const signature = png.subarray(0, 8).toString("hex");
  if (signature !== "89504e470d0a1a0a" || png.length < 24) {
    errors.push("assets/icon.png n’est pas un PNG valide.");
  } else {
    const width = png.readUInt32BE(16);
    const height = png.readUInt32BE(20);
    if (width !== 1254 || height !== 1254) {
      errors.push(`L’affiche V50 doit mesurer 1254 × 1254 px, taille trouvée : ${width} × ${height}.`);
    }
    const hash = crypto.createHash("sha256").update(png).digest("hex");
    if (hash !== expectedIconPngSha256) {
      errors.push("L’affiche 2026 intégrée ne correspond pas à la ressource V50 validée.");
    }
  }
}

if (fs.existsSync(iconIcoPath)) {
  const ico = fs.readFileSync(iconIcoPath);
  if (ico.length < 6 || ico.readUInt16LE(0) !== 0 || ico.readUInt16LE(2) !== 1) {
    errors.push("assets/icon.ico n’est pas une icône Windows valide.");
  } else {
    const count = ico.readUInt16LE(4);
    const sizes = new Set();
    for (let index = 0; index < count && 6 + ((index + 1) * 16) <= ico.length; index += 1) {
      const offset = 6 + (index * 16);
      sizes.add(ico[offset] || 256);
    }
    for (const size of [16, 24, 32, 48, 64, 128, 256]) {
      if (!sizes.has(size)) errors.push(`Taille ${size} × ${size} absente de l’icône Windows.`);
    }
  }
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

if (fs.existsSync(assetManifestPath)) {
  const assetManifest = JSON.parse(fs.readFileSync(assetManifestPath, "utf8"));
  const requiredAssetIds = [
    "apex-formula-2026-model",
    "spa-francorchamps-model",
    "monaco-circuit-model",
    "monza-circuit-model",
    "silverstone-circuit-model-gzip",
    "zandvoort-circuit-model-gzip",
    "zandvoort-centerline",
    "zandvoort-pitline",
  ];
  if (assetManifest.transport !== "external-binary-on-demand-v49") {
    errors.push("Le transport local V49 des circuits n’est pas configuré.");
  }
  if (Number(assetManifest.totalBytes) < 180 * 1024 * 1024) {
    errors.push("Les ressources externes V49 semblent incomplètes.");
  }
  for (const id of requiredAssetIds) {
    if (!assetManifest.assets?.[id]) errors.push(`Ressource V49 absente : ${id}.`);
  }
  for (const [id, entry] of Object.entries(assetManifest.assets || {})) {
    if (!entry.file || !/^[a-z0-9._-]+$/i.test(entry.file)) {
      errors.push(`${id} possède un nom de fichier non sécurisé.`);
      continue;
    }
    const assetPath = path.join(assetDirectory, entry.file);
    if (!fs.existsSync(assetPath)) {
      errors.push(`Fichier de circuit absent : ${entry.file}.`);
      continue;
    }
    const data = fs.readFileSync(assetPath);
    const digest = crypto.createHash("sha256").update(data).digest("hex");
    if (data.length !== Number(entry.bytes)) errors.push(`Taille incorrecte : ${entry.file}.`);
    if (digest !== entry.sha256) errors.push(`Empreinte incorrecte : ${entry.file}.`);
    if (data.length > 100 * 1024 * 1024) errors.push(`${entry.file} dépasse la limite GitHub de 100 Mio.`);
  }
}

if (!fs.existsSync(gamePath)) {
  errors.push(`Jeu non assemblé : ${manifest.assembledFile}`);
} else {
  const bytes = fs.statSync(gamePath).size;
  const gameBuffer = fs.readFileSync(gamePath);
  const hash = crypto.createHash("sha256").update(gameBuffer).digest("hex");
  const head = gameBuffer.subarray(0, 200000).toString("utf8");
  const tail = normalizeText(gameBuffer.subarray(Math.max(0, gameBuffer.length - 500000)).toString("utf8"));
  if (bytes !== manifest.bytes) errors.push(`Taille du jeu incorrecte : ${bytes}.`);
  if (hash !== manifest.sha256) errors.push("Empreinte SHA-256 du jeu incorrecte.");
  if (bytes > 20 * 1024 * 1024 || bytes < 1024 * 1024) {
    errors.push(`Le moteur V52 doit être léger et complet, taille trouvée : ${bytes} octets.`);
  }
  if (!head.includes("<!doctype html") && !head.includes("<!DOCTYPE html")) {
    errors.push("Le jeu assemblé n’est pas un document HTML reconnu.");
  }
  if (!tail.includes('id="apex-v45-polish"') ||
    !tail.includes("__APEX_APPLICATION_V45__") ||
    !tail.includes("__APEX_V45_REPORT__") ||
    !tail.includes('id="apex-v46-menu"') ||
    !tail.includes("__APEX_APPLICATION_V46__") ||
    !tail.includes("__APEX_V46_REPORT__") ||
    !tail.includes('id="apex-v47-weekend"') ||
    !tail.includes("__APEX_APPLICATION_V47__") ||
    !tail.includes("__APEX_V47_REPORT__") ||
    !tail.includes('id="apex-v48-gameplay-weekend"') ||
    !tail.includes("__APEX_APPLICATION_V48__") ||
    !tail.includes("__APEX_V48_REPORT__") ||
    !tail.includes('id="apex-v49-fast-loading"') ||
    !tail.includes("__APEX_APPLICATION_V49__") ||
    !tail.includes("__APEX_V49_REPORT__") ||
    !tail.includes('id="apex-v49-graphics"') ||
    !tail.includes("__APEX_GRAPHICS_V49__") ||
    !tail.includes("__APEX_V49_GRAPHICS_REPORT__") ||
    !tail.includes('id="apex-v50-exceptional"') ||
    !tail.includes("__APEX_APPLICATION_V50__") ||
    !tail.includes("__APEX_V50_REPORT__") ||
    !tail.includes('id="apex-v51-polish"') ||
    !tail.includes("__APEX_V51_REPORT__") ||
    !tail.includes('id="apex-v52-menu-garage"') ||
    !tail.includes("__APEX_APPLICATION_V52__") ||
    !tail.includes("__APEX_MENU_GARAGE_V52__") ||
    !tail.includes("__APEX_V52_REPORT__") ||
    !tail.includes('id="apex-v52-3-performance"') ||
    !tail.includes("__APEX_V52_3_PERFORMANCE__") ||
    !tail.includes("__APEX_V52_3_PERFORMANCE_REPORT__") ||
    !tail.includes('id="apex-v52-3-gameplay"') ||
    !tail.includes("__APEX_GAMEPLAY_V52_3__") ||
    !tail.includes("__APEX_V52_3_GAMEPLAY_REPORT__") ||
    !tail.includes('id="apex-v52-3-ui"') ||
    !tail.includes("__APEX_V52_3_UI__") ||
    !tail.includes("__APEX_V52_3_UI_REPORT__")) {
    errors.push("Les modules de finition V45 à V52.3 sont absents du moteur assemblé.");
  }
  for (const [id, relative] of [
    ["apex-v45-polish", "patches/v45-polish.js"],
    ["apex-v46-menu", "patches/v46-menu.js"],
    ["apex-v47-weekend", "patches/v47-weekend.js"],
    ["apex-v48-gameplay-weekend", "patches/v48-gameplay-weekend.js"],
    ["apex-v49-fast-loading", "patches/v49-fast-loading.js"],
    ["apex-v49-graphics", "patches/v49-graphics-ultra.js"],
    ["apex-v50-exceptional", "patches/v50-exceptional.js"],
    ["apex-v51-polish", "patches/v51-polish.js"],
    ["apex-v52-menu-garage", "patches/v52-menu-garage.js"],
    ["apex-v52-3-performance", "patches/v52-3-performance.js"],
    ["apex-v52-3-gameplay", "patches/v52-3-gameplay.js"],
    ["apex-v52-3-ui", "patches/v52-3-ui.js"],
  ]) {
    const source = normalizeText(fs.readFileSync(path.join(root, relative), "utf8")).trim();
    const expectedBlock = `<script id="${id}">\n${source}\n</script>`;
    if (!tail.includes(expectedBlock)) {
      errors.push(`${relative} n’est pas synchronisé exactement dans le moteur assemblé.`);
    }
  }
}
if (fs.existsSync(gamePath)) {
  const html = fs.readFileSync(gamePath, "utf8");
  if (!html.includes("const APEX_V49_EXTERNAL_ASSET_TRANSPORT = true;")) {
    errors.push("Le lecteur local accéléré V49 est absent du moteur.");
  }
  if (!html.includes("const APEX_V49_PARALLEL_ASSET_LOADING = true;")) {
    errors.push("La préparation parallèle des ressources V49 est absente.");
  }
  if (!html.includes("const APEX_V49_PROGRESSIVE_SHADER_WARMUP = true;")) {
    errors.push("La protection contre l’erreur Three.js isReady est absente.");
  }
  if (!html.includes("this.APEX_V49_THREE_COMPILE_ASYNC_ISREADY_GUARD=!0,")) {
    errors.push("La garde directe Three.js currentProgram/isReady est absente.");
  }
  if (!html.includes("const APEX_V49_AI_MATERIALS_ON_DEMAND = true;")) {
    errors.push("L’allègement de préparation des voitures IA est absent.");
  }
  if (!html.includes("const APEX_V49_LAUNCH_DEADLINE_MS = requestedTrack===`zandvoort`?45000:9800;")) {
    errors.push("Le délai adaptatif de lancement, incluant Zandvoort détaillé, est absent.");
  }
  if (!html.includes("waitForCompressedPackage") || !html.includes("apex:v49-assets-ready")) {
    errors.push("La synchronisation du lancement de Zandvoort avec le chargeur local est absente.");
  }
  if (!html.includes('data-external-asset="apex-formula-2026-model"')) {
    errors.push("La voiture n’utilise pas le chargement local V49.");
  }
  if (html.includes("`spa`,`monaco`,`monza`,`silverstone`,`zandvoort`,`zandvoort`") ||
      html.includes('"spa", "monaco", "monza", "silverstone", "zandvoort", "zandvoort"') ||
      html.includes('"spa","monaco","monza","silverstone","zandvoort","zandvoort"')) {
    errors.push("Un inventaire interne contient Zandvoort plusieurs fois.");
  }
  if (!html.includes("VALIDER ET RETOURNER AU MENU") ||
      !html.includes("RÉGLAGE PERFECT FIT") ||
      !html.includes("GARAGE PERFORMANCE")) {
    errors.push("Les améliorations du garage V52 sont incomplètes.");
  }
  if (!html.includes("const LOAD_TIMEOUT_ZANDVOORT_MS = 45000;") ||
      !html.includes("milliseconds = launchTimeoutForTrack()")) {
    errors.push("Le délai fiable du premier week-end Zandvoort est absent.");
  }
  if (!html.includes("const APEX_V52_3_GRAPHICS_SCAN_SCHEDULER = new WeakMap();") ||
      html.includes("for (const delay of [250, 900, 2400, 6000])")) {
    errors.push("La déduplication des scans graphiques V52.3 est absente.");
  }
  const finalModules = [
    "apex-v52-menu-garage",
    "apex-v52-3-performance",
    "apex-v52-3-gameplay",
    "apex-v52-3-ui",
  ].map((id) => html.indexOf(`id="${id}"`));
  if (finalModules.some((position) => position < 0) ||
      finalModules.some((position, index) => index > 0 && position <= finalModules[index - 1])) {
    errors.push("L’ordre final menu → performance → gameplay → interface n’est pas respecté.");
  }
}
if (!packageJson.dependencies?.["electron-updater"]) {
  errors.push("electron-updater est absent.");
}
const mainSource = fs.readFileSync(path.join(root, "main.cjs"), "utf8");
const preloadSource = fs.readFileSync(path.join(root, "preload.cjs"), "utf8");
if (!mainSource.includes("if (updateCheckPromise) return updateCheckPromise") ||
    !mainSource.includes("if (updateDownloadPromise) return updateDownloadPromise")) {
  errors.push("Les requêtes concurrentes de mise à jour ne sont pas dédupliquées.");
}
if (!preloadSource.includes("`APPLICATION ${currentVersion}`") ||
    preloadSource.includes("APPLICATION V52.2")) {
  errors.push("Le panneau de mise à jour n’utilise pas la version dynamique.");
}
if (errors.length) {
  console.error(errors.map((error) => `ERREUR : ${error}`).join("\n"));
  process.exit(1);
}
console.log(`Projet valide : APEX FORMULA ${packageJson.version}, menu premium, garage performance, cinq circuits et mises à jour actifs.`);
