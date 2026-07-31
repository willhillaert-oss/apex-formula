"use strict";

const path = require("path");
const { fileURLToPath } = require("url");
const {
  app,
  BrowserWindow,
  ipcMain,
  dialog,
} = require("electron");
const { autoUpdater } = require("electron-updater");

const GAME_FILE = path.join(__dirname, "game", "APEX_FORMULA_CURRENT.html");
const UPDATE_INTERVAL_MS = 6 * 60 * 60 * 1000;

let mainWindow = null;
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
  try {
    return await autoUpdater.checkForUpdates();
  } catch (error) {
    if (!silent) {
      sendUpdateState({
        state: "error",
        message: "Impossible de joindre le serveur de mises à jour pour le moment.",
        error: String(error?.message || error),
      });
    }
    return null;
  }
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

function createMainWindow() {
  mainWindow = new BrowserWindow({
    width: 1600,
    height: 900,
    minWidth: 1100,
    minHeight: 650,
    backgroundColor: "#05080c",
    show: false,
    autoHideMenuBar: true,
    title: "APEX FORMULA 2026",
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      spellcheck: false,
    },
  });

  mainWindow.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  mainWindow.webContents.on("will-navigate", (event, url) => {
    if (!isAllowedGameNavigation(url)) event.preventDefault();
  });

  mainWindow.webContents.on("did-fail-load", (_event, code, description) => {
    dialog.showErrorBox(
      "APEX FORMULA n’a pas pu démarrer",
      `Le fichier du jeu n’a pas été chargé.\n\nErreur ${code} : ${description}`,
    );
  });

  mainWindow.once("ready-to-show", () => {
    mainWindow.maximize();
    mainWindow.show();
  });

  mainWindow.loadFile(GAME_FILE);
  mainWindow.on("closed", () => {
    mainWindow = null;
  });
}

ipcMain.handle("apex:app-info", () => ({
  appVersion: app.getVersion(),
  packaged: app.isPackaged,
  platform: process.platform,
  updateState,
}));

ipcMain.handle("apex:check-update", () => checkForUpdates({ silent: false }));

ipcMain.handle("apex:download-update", async () => {
  if (updateState.state !== "available") return updateState;
  await autoUpdater.downloadUpdate();
  return updateState;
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

app.on("activate", () => {
  if (BrowserWindow.getAllWindows().length === 0) createMainWindow();
});
