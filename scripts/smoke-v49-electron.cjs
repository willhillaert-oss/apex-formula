"use strict";

const fs = require("fs");
const path = require("path");
const { app, BrowserWindow, ipcMain } = require("electron");

const root = path.resolve(__dirname, "..");
const gameFile = path.join(root, "game", "APEX_FORMULA_CURRENT.html");
const assetDirectory = path.join(root, "game", "assets-runtime");
const manifest = JSON.parse(fs.readFileSync(path.join(assetDirectory, "manifest.json"), "utf8"));
const track = String(process.env.APEX_SMOKE_TRACK || "monaco").toLowerCase();
const allowedTracks = new Set(["spa", "monaco", "monza", "silverstone", "zandvoort"]);

if (!allowedTracks.has(track)) throw new Error(`Circuit de test invalide : ${track}`);
app.setPath("userData", path.join(require("os").tmpdir(), "apex-formula-v50-smoke"));

ipcMain.handle("apex:app-info", () => ({
  appVersion: "0.52.1",
  packaged: false,
  platform: process.platform,
  updateState: { state: "development", message: "Test V52.1", progress: 0 },
}));
ipcMain.handle("apex:read-game-asset", async (_event, id) => {
  const entry = manifest.assets?.[String(id || "")];
  if (!entry || !/^[a-z0-9._-]+$/i.test(entry.file)) throw new Error(`Ressource inconnue : ${id}`);
  const data = await fs.promises.readFile(path.join(assetDirectory, entry.file));
  if (data.byteLength !== entry.bytes) throw new Error(`Ressource incomplète : ${id}`);
  return data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength);
});
ipcMain.handle("apex:preload-track-assets", async (_event, selectedTrack) => ({
  track: selectedTrack,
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

let finished = false;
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
    finish(1, `Échec du chargement Electron ${code} : ${description}`);
  });
  await window.loadFile(gameFile, { hash: `race=1&track=${track}` });

  const deadline = Date.now() + 10000;
  const timer = setInterval(async () => {
    try {
      const report = await window.webContents.executeJavaScript(
        "window.__APEX_HTML_V42__?.report?.() || null",
        true,
      );
      if (!report?.durationMs && Date.now() < deadline) return;
      clearInterval(timer);
      if (!report?.durationMs) return finish(1, "Le démarrage V50 a dépassé 10 secondes.");
      const required = ["apex-formula-2026-model", "spa-francorchamps-centerline"];
      if (track === "spa") required.push("spa-francorchamps-model");
      else required.push(`${track}-circuit-model${["silverstone", "zandvoort"].includes(track) ? "-gzip" : ""}`);
      for (const id of required) {
        if (!report.loaded.includes(id)) return finish(1, `Ressource attendue non chargée : ${id}`);
      }
      const foreign = ["spa", "monaco", "monza", "silverstone", "zandvoort"]
        .filter((id) => id !== track)
        .some((id) => report.loaded.some((asset) => asset.startsWith(`${id}-circuit-model`)));
      if (foreign) return finish(1, "Un circuit non sélectionné a été chargé.");
      if (report.transport !== "external-binary-on-demand-v49") {
        return finish(1, `Transport incorrect : ${report.transport}`);
      }
      finish(
        0,
        `Test Electron V52.1 réussi : ${track}, ${report.loaded.length} ressources, ${report.bytes} octets, ${report.durationMs} ms.`,
      );
    } catch (error) {
      clearInterval(timer);
      finish(1, error?.stack || String(error));
    }
  }, 250);
});

setTimeout(() => finish(1, "Le test Electron V50 n’a pas terminé en 10 secondes."), 10500);
