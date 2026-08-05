"use strict";

const fs = require("fs");
const path = require("path");
const { app, BrowserWindow, ipcMain } = require("electron");

const root = path.resolve(__dirname, "..");
const gameFile = path.join(root, "game", "APEX_FORMULA_CURRENT.html");
const assetDirectory = path.join(root, "game", "assets-runtime");
const manifest = JSON.parse(fs.readFileSync(path.join(assetDirectory, "manifest.json"), "utf8"));
const trackArgument = process.argv.find((argument) => argument.startsWith("--track="));
const track = String(process.env.APEX_SMOKE_TRACK || trackArgument?.slice(8) || "monaco").toLowerCase();
const allowedTracks = new Set(["spa", "monaco", "monza", "silverstone", "zandvoort"]);

if (!allowedTracks.has(track)) throw new Error(`Circuit de test invalide : ${track}`);
app.setPath("userData", path.join(require("os").tmpdir(), "apex-formula-v50-smoke"));

ipcMain.handle("apex:app-info", () => ({
  appVersion: "0.52.3",
  packaged: false,
  platform: process.platform,
  updateState: { state: "development", message: "Test V52.3", progress: 0 },
}));
ipcMain.handle("apex:read-game-asset", async (_event, id) => {
  const entry = manifest.assets?.[String(id || "")];
  if (!entry || !/^[a-z0-9._-]+$/i.test(entry.file)) throw new Error(`Ressource inconnue : ${id}`);
  const data = await fs.promises.readFile(path.join(assetDirectory, entry.file));
  if (data.byteLength !== entry.bytes) throw new Error(`Ressource incomplète : ${id}`);
  return data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength);
});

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

  const timeoutMs = track === "zandvoort" ? 60000 : 10000;
  const deadline = Date.now() + timeoutMs;
  const timer = setInterval(async () => {
    try {
      const runtime = await window.webContents.executeJavaScript(
        `(() => ({
          loader: window.__APEX_HTML_V42__?.report?.() || null,
          lazy: window.__APEX_LAZY_BOOT_V30__?.report?.() || null,
          track: window.__APEX_FORMULA__?.world?.circuit?.id || null,
          state: window.__APEX_FORMULA__?.state || null,
          hasRace: Boolean(window.__APEX_FORMULA__?.race),
          fatal: document.getElementById("fatal-error")?.classList?.contains("is-visible") || false,
          fatalMessage: document.getElementById("fatal-error-message")?.textContent || ""
        }))()`,
        true,
      );
      const report = runtime?.loader;
      const launched = runtime?.lazy?.mode === "race" && runtime?.state === "race" && runtime?.hasRace;
      const failed = runtime?.fatal || runtime?.lazy?.mode === "error";
      if (!failed && (!report?.durationMs || !launched) && Date.now() < deadline) return;
      clearInterval(timer);
      if (failed) return finish(1, `Lancement interrompu : ${runtime?.fatalMessage || runtime?.lazy?.error || "erreur inconnue"}`);
      if (!report?.durationMs || !launched) return finish(1, `Le démarrage de ${track} a dépassé ${Math.round(timeoutMs / 1000)} secondes.`);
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
      if (runtime.track !== track) return finish(1, `Mauvais circuit construit : ${runtime.track || "aucun"}`);
      finish(
        0,
        `Test Electron V52.3 réussi : ${track}, état course, ${report.loaded.length} ressources, ${report.bytes} octets, ${report.durationMs} ms.`,
      );
    } catch (error) {
      clearInterval(timer);
      finish(1, error?.stack || String(error));
    }
  }, 250);
});

setTimeout(
  () => finish(1, `Le test Electron V52.3 n’a pas terminé pour ${track}.`),
  (track === "zandvoort" ? 60000 : 10000) + 1500,
);
