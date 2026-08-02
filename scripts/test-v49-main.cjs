"use strict";

const assert = require("assert");
const path = require("path");
const Module = require("module");
const { EventEmitter } = require("events");

const handlers = new Map();
const app = new EventEmitter();
Object.assign(app, {
  isPackaged: false,
  getVersion: () => "0.51.0",
  requestSingleInstanceLock: () => false,
  quit() {},
  exit() {},
  relaunch() {},
});
const ipcMain = {
  handle(name, handler) {
    handlers.set(name, handler);
  },
};
const autoUpdater = new EventEmitter();
Object.assign(autoUpdater, {
  checkForUpdates: async () => null,
  downloadUpdate: async () => null,
  quitAndInstall() {},
});

const originalLoad = Module._load;
Module._load = function apexV49MockLoad(request, parent, isMain) {
  if (request === "electron") {
    return { app, BrowserWindow: class {}, ipcMain, dialog: {} };
  }
  if (request === "electron-updater") return { autoUpdater };
  return originalLoad.call(this, request, parent, isMain);
};

require(path.resolve(__dirname, "..", "main.cjs"));
Module._load = originalLoad;

async function run() {
  const preload = handlers.get("apex:preload-track-assets");
  const read = handlers.get("apex:read-game-asset");
  assert.equal(typeof preload, "function", "IPC de préchargement absent");
  assert.equal(typeof read, "function", "IPC de lecture absent");

  const models = {
    spa: "spa-francorchamps-model",
    monaco: "monaco-circuit-model",
    monza: "monza-circuit-model",
    silverstone: "silverstone-circuit-model-gzip",
    zandvoort: "zandvoort-circuit-model-gzip",
  };
  let result = null;
  for (const [track, model] of Object.entries(models)) {
    result = await preload(null, track);
    assert.equal(result.track, track);
    assert.ok(result.assets.includes("apex-formula-2026-model"), `${track} : monoplace non préchargée`);
    assert.ok(result.assets.includes(model), `${track} : modèle non préchargé`);
    assert.ok(result.assets.includes("spa-francorchamps-centerline"), `${track} : trajectoire partagée non préchargée`);
    for (const [otherTrack, otherModel] of Object.entries(models)) {
      if (otherTrack !== track) assert.ok(!result.assets.includes(otherModel), `${track} charge aussi ${otherTrack}`);
    }
  }
  assert.ok(result.cacheBytes > 45 * 1024 * 1024, "Cache V49 incomplet");

  const car = await read(null, "apex-formula-2026-model");
  assert.ok(car instanceof ArrayBuffer, "La lecture IPC ne renvoie pas un ArrayBuffer");
  assert.equal(car.byteLength, 34539384, "Taille de la monoplace incorrecte");
  await assert.rejects(() => read(null, "../fichier-interdit"), /inconnue/);
  console.log(`Processus principal validé : 5 circuits isolés, cache final ${result.cacheBytes} octets.`);
}

run().catch((error) => {
  console.error(error?.stack || error);
  process.exit(1);
});
