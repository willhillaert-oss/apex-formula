"use strict";

const assert = require("assert");
const path = require("path");
const Module = require("module");
const { EventEmitter } = require("events");

const handlers = new Map();
const app = new EventEmitter();
Object.assign(app, {
  isPackaged: false,
  getVersion: () => "0.52.1",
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
  const cacheReport = handlers.get("apex:asset-cache-report");
  assert.equal(typeof preload, "function", "IPC de préchargement absent");
  assert.equal(typeof read, "function", "IPC de lecture absent");
  assert.equal(typeof cacheReport, "function", "Rapport du cache absent");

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
    assert.ok(!result.assets.includes("apex-formula-2026-model"), `${track} : monoplace lourde préchargée inutilement`);
    assert.ok(!result.assets.includes(model), `${track} : modèle lourd préchargé inutilement`);
    assert.ok(result.deferred.includes("apex-formula-2026-model"), `${track} : monoplace différée absente`);
    assert.ok(result.deferred.includes(model), `${track} : modèle différé absent`);
    assert.ok(result.assets.includes("spa-francorchamps-centerline"), `${track} : trajectoire partagée non préchargée`);
    for (const [otherTrack, otherModel] of Object.entries(models)) {
      if (otherTrack !== track) assert.ok(!result.deferred.includes(otherModel), `${track} prépare aussi ${otherTrack}`);
    }
  }
  assert.ok(result.cacheBytes < 2 * 1024 * 1024, "Le préchargement léger utilise trop de mémoire");

  const car = await read(null, "apex-formula-2026-model");
  assert.ok(car instanceof ArrayBuffer, "La lecture IPC ne renvoie pas un ArrayBuffer");
  assert.equal(car.byteLength, 17927044, "Taille de la monoplace optimisée incorrecte");
  const cache = await cacheReport();
  assert.ok(cache.bytes <= cache.limitBytes, "Le cache dépasse sa limite stricte");
  assert.equal(cache.limitBytes, 36 * 1024 * 1024, "Budget mémoire V52.1 incorrect");
  assert.ok(cache.assets.includes("apex-formula-2026-model"), "La monoplace récente devrait rester disponible");
  await assert.rejects(() => read(null, "../fichier-interdit"), /inconnue/);
  console.log(`Processus principal validé : 5 circuits différés, cache borné à ${cache.limitBytes} octets.`);
}

run().catch((error) => {
  console.error(error?.stack || error);
  process.exit(1);
});
