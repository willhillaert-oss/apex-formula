"use strict";

const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { fileURLToPath } = require("url");
const {
  app,
  BrowserWindow,
  ipcMain,
  dialog,
} = require("electron");
const { autoUpdater } = require("electron-updater");

const GAME_FILE = path.join(__dirname, "game", "APEX_FORMULA_CURRENT.html");
const GAME_ASSET_DIRECTORY = path.join(__dirname, "game", "assets-runtime");
const GAME_ASSET_MANIFEST_FILE = path.join(GAME_ASSET_DIRECTORY, "manifest.json");
const UPDATE_INTERVAL_MS = 6 * 60 * 60 * 1000;

let mainWindow = null;
let recoveryDialogOpen = false;
let unresponsiveTimer = null;
let gameAssetManifest = null;
let updateCheckPromise = null;
let updateDownloadPromise = null;
let lastUpdateCheckAt = 0;
const gameAssetCache = new Map();
const gameAssetInflight = new Map();
let gameAssetCacheBytes = 0;
// Only tiny navigation data belongs in the main-process cache. Keeping a GLB
// here after it has been sent to Three.js duplicates tens of megabytes in RAM.
const GAME_ASSET_CACHE_LIMIT = 4 * 1024 * 1024;
const GAME_ASSET_CACHE_ENTRY_LIMIT = 1024 * 1024;
let updateState = {
  state: "idle",
  message: "Mises à jour prêtes.",
  version: app.getVersion(),
  progress: 0,
};

function sendUpdateState(next = {}) {
  updateState = { ...updateState, ...next };
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send("apex:update-status", updateState);
  }
}

function configureUpdater() {
  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.allowPrerelease = false;
  autoUpdater.logger = console;

  autoUpdater.on("checking-for-update", () => {
    sendUpdateState({
      state: "checking",
      message: "Recherche d’une nouvelle version…",
      progress: 0,
    });
  });

  autoUpdater.on("update-available", (info) => {
    sendUpdateState({
      state: "available",
      version: info.version,
      message: `Version ${info.version} disponible.`,
      progress: 0,
    });
  });

  autoUpdater.on("update-not-available", (info) => {
    sendUpdateState({
      state: "current",
      version: info?.version || app.getVersion(),
      message: "Tu utilises déjà la dernière version.",
      progress: 100,
    });
  });

  autoUpdater.on("download-progress", (progress) => {
    const percent = Math.max(0, Math.min(100, Math.round(progress.percent || 0)));
    sendUpdateState({
      state: "downloading",
      message: `Téléchargement de la mise à jour : ${percent} %`,
      progress: percent,
    });
  });

  autoUpdater.on("update-downloaded", (info) => {
    sendUpdateState({
      state: "downloaded",
      version: info.version,
      message: `Version ${info.version} prête. Redémarre pour l’installer.`,
      progress: 100,
    });
  });

  autoUpdater.on("error", (error) => {
    console.error("APEX updater:", error);
    sendUpdateState({
      state: "error",
      message: "La vérification a échoué. Le jeu reste utilisable hors ligne.",
      error: String(error?.message || error),
    });
  });
}

async function checkForUpdates({ silent = false } = {}) {
  if (!app.isPackaged) {
    const state = {
      state: "development",
      version: app.getVersion(),
      message: "Mode développement : les mises à jour sont vérifiées dans l’application installée.",
      progress: 0,
    };
    sendUpdateState(state);
    return state;
  }
  if (updateCheckPromise) return updateCheckPromise;
  if (silent && Date.now() - lastUpdateCheckAt < 60_000) return updateState;
  lastUpdateCheckAt = Date.now();
  updateCheckPromise = autoUpdater.checkForUpdates().catch((error) => {
    if (!silent) {
      sendUpdateState({
        state: "error",
        message: "Impossible de joindre le serveur de mises à jour pour le moment.",
        error: String(error?.message || error),
      });
    }
    return null;
  }).finally(() => {
    updateCheckPromise = null;
  });
  return updateCheckPromise;
}

function isAllowedGameNavigation(url) {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "file:") return false;
    return path.normalize(fileURLToPath(parsed)) === path.normalize(GAME_FILE);
  } catch {
    return false;
  }
}

function configureSessionSecurity(targetSession) {
  if (!targetSession || targetSession.__apexSecurityConfigured) return;
  Object.defineProperty(targetSession, "__apexSecurityConfigured", { value: true });
  targetSession.setPermissionRequestHandler((_webContents, _permission, callback) => callback(false));
  targetSession.setPermissionCheckHandler(() => false);
  targetSession.on("will-download", (event) => event.preventDefault());
}

function readGameAssetManifest() {
  if (gameAssetManifest) return gameAssetManifest;
  const parsed = JSON.parse(fs.readFileSync(GAME_ASSET_MANIFEST_FILE, "utf8"));
  if (parsed?.transport !== "external-binary-on-demand-v49" || !parsed.assets) {
    throw new Error("Le manifeste des circuits V49 est invalide.");
  }
  gameAssetManifest = parsed;
  return parsed;
}

function gameAssetEntry(assetId) {
  const id = String(assetId || "");
  const entry = readGameAssetManifest().assets[id];
  if (!entry || typeof entry.file !== "string" || !/^[a-z0-9._-]+$/i.test(entry.file)) {
    throw new Error(`Ressource de jeu inconnue : ${id || "identifiant vide"}.`);
  }
  const target = path.resolve(GAME_ASSET_DIRECTORY, entry.file);
  if (path.dirname(target) !== path.resolve(GAME_ASSET_DIRECTORY)) {
    throw new Error("Chemin de ressource refusé.");
  }
  return { id, entry, target };
}

function cacheGameAsset(id, data) {
  const bytes = Number(data?.byteLength || 0);
  if (!bytes || bytes > GAME_ASSET_CACHE_ENTRY_LIMIT || bytes > GAME_ASSET_CACHE_LIMIT) {
    return false;
  }
  if (gameAssetCache.has(id)) return true;
  for (const [cachedId, cachedData] of gameAssetCache) {
    if (gameAssetCacheBytes + bytes <= GAME_ASSET_CACHE_LIMIT) break;
    gameAssetCache.delete(cachedId);
    gameAssetCacheBytes -= cachedData.byteLength;
  }
  gameAssetCache.set(id, data);
  gameAssetCacheBytes += bytes;
  return true;
}

function clearGameAssetCache() {
  gameAssetCache.clear();
  gameAssetInflight.clear();
  gameAssetCacheBytes = 0;
}

function getGameAssetCacheReport() {
  return {
    cacheBytes: gameAssetCacheBytes,
    cacheLimitBytes: GAME_ASSET_CACHE_LIMIT,
    entryLimitBytes: GAME_ASSET_CACHE_ENTRY_LIMIT,
    cachedAssets: [...gameAssetCache.keys()],
    inflightAssets: [...gameAssetInflight.keys()],
  };
}

async function loadGameAssetBuffer(assetId) {
  const { id, entry, target } = gameAssetEntry(assetId);
  const cached = gameAssetCache.get(id);
  if (cached) {
    gameAssetCache.delete(id);
    gameAssetCache.set(id, cached);
    return cached;
  }
  if (gameAssetInflight.has(id)) return gameAssetInflight.get(id);

  const operation = (async () => {
    const data = await fs.promises.readFile(target);
    if (Number(entry.bytes) > 0 && data.byteLength !== Number(entry.bytes)) {
      throw new Error(`${id} : fichier local incomplet.`);
    }
    if (entry.sha256) {
      const digest = crypto.createHash("sha256").update(data).digest("hex");
      if (digest !== String(entry.sha256).toLowerCase()) {
        throw new Error(`${id} : contrôle d’intégrité local incorrect.`);
      }
    }
    cacheGameAsset(id, data);
    return data;
  })();
  gameAssetInflight.set(id, operation);
  try {
    return await operation;
  } finally {
    gameAssetInflight.delete(id);
  }
}

async function readGameAsset(assetId) {
  const data = await loadGameAssetBuffer(assetId);
  // fs.readFile normally owns its complete ArrayBuffer. Reuse it instead of
  // creating a second full-size copy before Electron serializes the response.
  if (data.byteOffset === 0 && data.byteLength === data.buffer.byteLength) {
    return data.buffer;
  }
  return data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength);
}

async function preloadGameAssets(trackId = null) {
  const track = trackId == null ? null : String(trackId).toLowerCase();
  const allowed = new Set(["spa", "monaco", "monza", "silverstone", "zandvoort"]);
  if (track && !allowed.has(track)) throw new Error(`Circuit inconnu : ${track}.`);
  const entries = Object.values(readGameAssetManifest().assets)
    .filter((entry) => entry.load === "always" ||
      (track && (entry.track === track || entry.id === "spa-francorchamps-centerline")));
  const cacheableEntries = entries.filter(
    (entry) => Number(entry.bytes || 0) <= GAME_ASSET_CACHE_ENTRY_LIMIT,
  );
  await Promise.all(cacheableEntries.map((entry) => loadGameAssetBuffer(entry.id)));
  const loadedIds = new Set(cacheableEntries.map((entry) => entry.id));
  const loadedBytes = cacheableEntries.reduce((sum, entry) => sum + Number(entry.bytes || 0), 0);
  return {
    track,
    assets: entries.map((entry) => entry.id),
    bytes: loadedBytes,
    requestedBytes: entries.reduce((sum, entry) => sum + Number(entry.bytes || 0), 0),
    loadedAssets: cacheableEntries.map((entry) => entry.id),
    loadedBytes,
    deferredAssets: entries.filter((entry) => !loadedIds.has(entry.id)).map((entry) => entry.id),
    cacheBytes: gameAssetCacheBytes,
  };
}

async function offerApplicationRecovery(title, detail) {
  if (recoveryDialogOpen || app.isQuitting) return;
  recoveryDialogOpen = true;
  const options = {
    type: "error",
    title,
    message: "APEX FORMULA a rencontré un problème d’affichage.",
    detail,
    buttons: ["REDÉMARRER L’APPLICATION", "FERMER"],
    defaultId: 0,
    cancelId: 1,
    noLink: true,
  };
  try {
    const result = mainWindow && !mainWindow.isDestroyed()
      ? await dialog.showMessageBox(mainWindow, options)
      : await dialog.showMessageBox(options);
    if (result.response === 0) {
      app.relaunch();
      app.exit(0);
    } else {
      app.quit();
    }
  } finally {
    recoveryDialogOpen = false;
  }
}

function createMainWindow() {
  if (!fs.existsSync(GAME_FILE)) {
    dialog.showErrorBox(
      "Installation APEX FORMULA incomplète",
      "Le moteur du jeu est absent. Réinstalle la dernière version de l’application.",
    );
    app.quit();
    return;
  }

  mainWindow = new BrowserWindow({
    width: 1600,
    height: 900,
    minWidth: 1100,
    minHeight: 650,
    backgroundColor: "#05080c",
    show: false,
    autoHideMenuBar: true,
    title: "APEX FORMULA 2026",
    icon: path.join(__dirname, "assets", "icon.ico"),
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      spellcheck: false,
    },
  });

  mainWindow.removeMenu();
  configureSessionSecurity(mainWindow.webContents.session);
  mainWindow.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  mainWindow.webContents.on("will-attach-webview", (event) => event.preventDefault());
  mainWindow.webContents.on("will-navigate", (event, url) => {
    if (!isAllowedGameNavigation(url)) event.preventDefault();
  });

  mainWindow.webContents.on("did-fail-load", (_event, code, description) => {
    if (code === -3) return;
    dialog.showErrorBox(
      "APEX FORMULA n’a pas pu démarrer",
      `Le fichier du jeu n’a pas été chargé.\n\nErreur ${code} : ${description}`,
    );
  });

  mainWindow.webContents.on("render-process-gone", (_event, details) => {
    const reason = String(details?.reason || "inconnue");
    if (reason === "clean-exit" || app.isQuitting) return;
    clearGameAssetCache();
    offerApplicationRecovery(
      "Récupération APEX FORMULA",
      `Le moteur graphique s’est arrêté (${reason}). Tes sauvegardes locales sont conservées.`,
    );
  });

  mainWindow.on("unresponsive", () => {
    clearTimeout(unresponsiveTimer);
    unresponsiveTimer = setTimeout(async () => {
      if (!mainWindow || mainWindow.isDestroyed() || recoveryDialogOpen) return;
      const result = await dialog.showMessageBox(mainWindow, {
        type: "warning",
        title: "Chargement plus long que prévu",
        message: "APEX FORMULA ne répond pas encore.",
        detail: "Tu peux continuer d’attendre le chargement du circuit ou redémarrer proprement l’application.",
        buttons: ["CONTINUER D’ATTENDRE", "REDÉMARRER"],
        defaultId: 0,
        cancelId: 0,
        noLink: true,
      });
      if (result.response === 1) {
        app.relaunch();
        app.exit(0);
      }
    }, 12000);
  });

  mainWindow.on("responsive", () => {
    clearTimeout(unresponsiveTimer);
    unresponsiveTimer = null;
  });

  mainWindow.once("ready-to-show", () => {
    mainWindow.maximize();
    mainWindow.show();
  });

  mainWindow.loadFile(GAME_FILE).catch((error) => {
    offerApplicationRecovery(
      "Démarrage APEX FORMULA",
      `Le moteur du jeu n’a pas pu être ouvert : ${error?.message || error}`,
    );
  });
  mainWindow.on("closed", () => {
    clearTimeout(unresponsiveTimer);
    unresponsiveTimer = null;
    clearGameAssetCache();
    mainWindow = null;
  });
}

ipcMain.handle("apex:app-info", () => ({
  appVersion: app.getVersion(),
  packaged: app.isPackaged,
  platform: process.platform,
  updateState,
}));

ipcMain.handle("apex:read-game-asset", (_event, assetId) => readGameAsset(assetId));
ipcMain.handle("apex:preload-track-assets", (_event, trackId) => preloadGameAssets(trackId));
ipcMain.handle("apex:asset-cache-report", () => getGameAssetCacheReport());

ipcMain.handle("apex:check-update", () => checkForUpdates({ silent: false }));

ipcMain.handle("apex:download-update", async () => {
  if (updateState.state !== "available") return updateState;
  if (updateDownloadPromise) return updateDownloadPromise;
  updateDownloadPromise = autoUpdater.downloadUpdate()
    .then(() => updateState)
    .finally(() => {
      updateDownloadPromise = null;
    });
  return updateDownloadPromise;
});

ipcMain.handle("apex:install-update", () => {
  if (updateState.state !== "downloaded") return false;
  setImmediate(() => autoUpdater.quitAndInstall(false, true));
  return true;
});

const singleInstance = app.requestSingleInstanceLock();
if (!singleInstance) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  });

  app.whenReady().then(() => {
    app.setAppUserModelId("com.apexformula.game");
    configureUpdater();
    createMainWindow();
    setTimeout(() => checkForUpdates({ silent: true }), 12000);
    setInterval(() => checkForUpdates({ silent: true }), UPDATE_INTERVAL_MS);
  });
}

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});

app.on("before-quit", () => {
  app.isQuitting = true;
  clearGameAssetCache();
});

app.on("activate", () => {
  if (BrowserWindow.getAllWindows().length === 0) createMainWindow();
});
