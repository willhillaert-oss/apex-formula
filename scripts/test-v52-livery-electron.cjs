"use strict";

const fs = require("fs");
const path = require("path");
const os = require("os");
const { app, BrowserWindow, ipcMain } = require("electron");

const root = path.resolve(__dirname, "..");
const gameFile = path.join(root, "game", "APEX_FORMULA_CURRENT.html");
const assetDirectory = path.join(root, "game", "assets-runtime");
const manifest = JSON.parse(fs.readFileSync(path.join(assetDirectory, "manifest.json"), "utf8"));
let finished = false;

app.setPath("userData", path.join(os.tmpdir(), "apex-formula-v521-livery-test"));

ipcMain.handle("apex:app-info", () => ({
  appVersion: "0.52.1",
  packaged: false,
  platform: process.platform,
  updateState: { state: "development", message: "Test livrées V52.1", progress: 0 },
}));
ipcMain.handle("apex:read-game-asset", async (_event, id) => {
  const entry = manifest.assets?.[String(id || "")];
  if (!entry || !/^[a-z0-9._-]+$/i.test(entry.file)) throw new Error(`Ressource inconnue : ${id}`);
  const data = await fs.promises.readFile(path.join(assetDirectory, entry.file));
  return data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength);
});
ipcMain.handle("apex:preload-track-assets", async (_event, track) => ({
  track,
  assets: [],
  bytes: 0,
  deferred: [],
  deferredBytes: 0,
  cacheBytes: 0,
}));
ipcMain.handle("apex:asset-cache-report", async () => ({
  bytes: 0,
  limitBytes: 36 * 1024 * 1024,
  itemLimitBytes: 24 * 1024 * 1024,
  assets: [],
  inflight: [],
}));

function finish(code, message) {
  if (finished) return;
  finished = true;
  (code ? console.error : console.log)(message);
  app.exit(code);
}

app.whenReady().then(async () => {
  const window = new BrowserWindow({
    show: false,
    webPreferences: {
      preload: path.join(root, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
    },
  });
  window.webContents.on("did-fail-load", (_event, code, description) => {
    finish(1, `Échec Electron ${code} : ${description}`);
  });
  await window.loadFile(gameFile);

  const deadline = Date.now() + 15000;
  const timer = setInterval(async () => {
    try {
      const ready = await window.webContents.executeJavaScript(
        "Boolean(window.__APEX_FORMULA__ && window.__APEX_MENU_GARAGE_V52__?.report?.().installed)",
        true,
      );
      if (!ready && Date.now() < deadline) return;
      clearInterval(timer);
      if (!ready) return finish(1, "Le garage V52.1 n’est pas prêt.");

      const result = await window.webContents.executeJavaScript(`(async () => {
        const api = window.__APEX_MENU_GARAGE_V52__;
        const opened = await api.openGarage();
        if (!opened) return { opened: false };
        const manager = APEX_V20_GARAGE_MANAGER;
        const state = APEX_V20_LIVERY_STATE;
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = 16;
        const context = canvas.getContext("2d");
        context.fillStyle = "#ff00ff";
        context.fillRect(0, 0, 16, 16);
        state.canvas = canvas;
        state.dataUrl = canvas.toDataURL("image/png");
        state.name = "TEST CUSTOM";
        state.active = true;
        state.selected = true;
        apexV20LiverySelectCustom(true);
        manager._createPreview();
        let customBefore = 0;
        manager.preview?.mesh?.traverse?.((object) => {
          for (const material of (Array.isArray(object.material) ? object.material : [object.material]).filter(Boolean)) {
            if (material.userData?.apexV20CustomLivery) customBefore += 1;
          }
        });
        const applied = api.applyBuiltInLivery("azure");
        let customAfter = 0;
        manager.preview?.mesh?.traverse?.((object) => {
          for (const material of (Array.isArray(object.material) ? object.material : [object.material]).filter(Boolean)) {
            if (material.userData?.apexV20CustomLivery) customAfter += 1;
          }
        });
        const selected = document.querySelector("#livery-options [data-value].selected")?.dataset?.value;
        const report = api.report();
        manager.reset();
        manager.close();
        return {
          opened,
          applied,
          selected,
          customBefore,
          customAfter,
          customStillSaved: state.active,
          customSelected: state.selected,
          fixInstalled: report.garage.builtInLiveryAppliedToCar,
          shadowMapSize: report.garage.shadowMapSize,
        };
      })()`, true);

      if (!result.opened || !result.applied) return finish(1, `Livrée non appliquée : ${JSON.stringify(result)}`);
      if (result.customBefore < 1) return finish(1, "La livrée personnalisée de contrôle n’a pas été créée.");
      if (result.customAfter !== 0) return finish(1, "La livrée personnalisée recouvre encore la livrée proposée.");
      if (result.selected !== "azure" || result.customSelected) {
        return finish(1, `Sélection Azure incorrecte : ${JSON.stringify(result)}`);
      }
      if (!result.fixInstalled || result.shadowMapSize > 1024) {
        return finish(1, `Optimisation du garage absente : ${JSON.stringify(result)}`);
      }
      finish(0, `Test V52.1 réussi : Azure appliquée, overlay personnalisé retiré, ombres ${result.shadowMapSize}px.`);
    } catch (error) {
      clearInterval(timer);
      finish(1, error?.stack || String(error));
    }
  }, 250);
});

setTimeout(() => finish(1, "Le test des livrées V52.1 a dépassé 16 secondes."), 16000);
