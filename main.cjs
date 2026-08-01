"use strict";

const fs = require("fs");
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
let recoveryDialogOpen = false;
let unresponsiveTimer = null;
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

function configureSessionSecurity(targetSession) {
  if (!targetSession || targetSession.__apexSecurityConfigured) return;
  Object.defineProperty(targetSession, "__apexSecurityConfigured", { value: true });
  targetSession.setPermissionRequestHandler((_webContents, _permission, callback) => callback(false));
  targetSession.setPermissionCheckHandler(() => false);
  targetSession.on("will-download", (event) => event.preventDefault());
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

app.on("before-quit", () => {
  app.isQuitting = true;
});

app.on("activate", () => {
  if (BrowserWindow.getAllWindows().length === 0) createMainWindow();
});
