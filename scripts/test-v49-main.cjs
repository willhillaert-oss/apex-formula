"use strict";

const assert = require("assert");
const path = require("path");
const Module = require("module");
const { EventEmitter } = require("events");

const handlers = new Map();
const app = new EventEmitter();
Object.assign(app, {
  isPackaged: false,
  getVersion: () => "0.52.3",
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
  assert.equal(typeof cacheReport, "function", "IPC de diagnostic mémoire absent");

  const startup = await preload(null, null);
  assert.deepEqual(startup.loadedAssets, [], "Le démarrage précharge encore une ressource lourde");
  assert.deepEqual(startup.deferredAssets, ["apex-formula-2026-model"], "La voiture V52 n’est pas différée au démarrage");
  assert.equal(startup.cacheBytes, 0, "Le démarrage occupe encore le cache des modèles");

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
    assert.ok(result.assets.includes("apex-formula-2026-model"), `${track} : monoplace non déclarée`);
    assert.ok(result.assets.includes(model), `${track} : modèle non déclaré`);
    assert.ok(result.assets.includes("spa-francorchamps-centerline"), `${track} : trajectoire partagée non déclarée`);
    assert.ok(result.deferredAssets.includes("apex-formula-2026-model"), `${track} : la monoplace lourde reste préchargée`);
    assert.ok(result.deferredAssets.includes(model), `${track} : le circuit lourd reste préchargé`);
    assert.ok(!result.loadedAssets.includes("apex-formula-2026-model"), `${track} : copie mémoire inutile de la monoplace`);
    assert.ok(!result.loadedAssets.includes(model), `${track} : copie mémoire inutile du circuit`);
    assert.ok(result.loadedBytes < 1024 * 1024, `${track} : trop de données réellement préchargées`);
    assert.equal(result.bytes, result.loadedBytes, `${track} : le compteur de préchargement est trompeur`);
    assert.ok(result.requestedBytes > result.loadedBytes, `${track} : les ressources différées ne sont pas mesurées`);
    for (const [otherTrack, otherModel] of Object.entries(models)) {
      if (otherTrack !== track) assert.ok(!result.assets.includes(otherModel), `${track} charge aussi ${otherTrack}`);
    }
  }
  assert.ok(result.cacheBytes > 0, "Les petites trajectoires ne sont pas mises en cache");
  assert.ok(result.cacheBytes < 1024 * 1024, "Le cache conserve encore des modèles lourds");

  const car = await read(null, "apex-formula-2026-model");
  assert.ok(car instanceof ArrayBuffer, "La lecture IPC ne renvoie pas un ArrayBuffer");
  assert.equal(car.byteLength, 34539384, "Taille de la monoplace incorrecte");
  const memory = await cacheReport();
  assert.equal(memory.cacheLimitBytes, 4 * 1024 * 1024, "La limite du cache n’est pas bornée à 4 Mio");
  assert.equal(memory.entryLimitBytes, 1024 * 1024, "Une grosse ressource peut encore entrer dans le cache");
  assert.equal(memory.cacheBytes, result.cacheBytes, "La lecture de la monoplace augmente encore le cache");
  assert.ok(!memory.cachedAssets.includes("apex-formula-2026-model"), "La monoplace est dupliquée dans le processus principal");
  assert.ok(Object.values(models).every((id) => !memory.cachedAssets.includes(id)), "Un circuit lourd est dupliqué dans le processus principal");
  await assert.rejects(() => read(null, "../fichier-interdit"), /inconnue/);
  console.log(`Processus principal validé : 5 circuits différés, cache léger ${memory.cacheBytes} octets.`);
}

run().catch((error) => {
  console.error(error?.stack || error);
  process.exit(1);
});
