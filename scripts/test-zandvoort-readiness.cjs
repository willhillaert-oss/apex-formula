"use strict";

const assert = require("assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const zlib = require("zlib");

const rootDirectory = path.resolve(__dirname, "..");
const originalSource = fs.readFileSync(
  path.join(rootDirectory, "patches", "v51-zandvoort-core.js"),
  "utf8",
);
const source = originalSource.replace(
  "const EXPECTED_GLB_BYTES=143317556;",
  "const EXPECTED_GLB_BYTES=28;",
);
assert.notStrictEqual(source, originalSource, "La taille du GLB de test n'a pas été adaptée.");

const glb = Buffer.alloc(28);
glb.writeUInt32LE(0x46546c67, 0);
glb.writeUInt32LE(2, 4);
glb.writeUInt32LE(glb.length, 8);
const compressed = zlib.gzipSync(glb);

const listeners = new Map();
const root = {
  setTimeout,
  clearTimeout,
  setInterval,
  clearInterval,
  addEventListener(type, callback) {
    if (!listeners.has(type)) listeners.set(type, new Set());
    listeners.get(type).add(callback);
  },
  removeEventListener(type, callback) {
    listeners.get(type)?.delete(callback);
  },
  dispatchEvent(event) {
    for (const callback of [...(listeners.get(event.type) || [])]) callback(event);
    return true;
  },
};
root.window = root;

const document = {
  getElementById(id) {
    return id === "loading-status" ? { textContent: "" } : null;
  },
  querySelector() {
    return null;
  },
};

class BaseWorld {
  constructor() {
    this.circuit = { id: "spa", group: { children: [] } };
    this.scene = { children: [] };
  }
  setQuality() {}
}

let context;
class BaseGame {
  async boot() {
    const bytes = context.apexReadEmbeddedBytes(
      "zandvoort-circuit-model",
      "Le modèle 3D de Zandvoort",
    );
    assert.strictEqual(bytes.byteLength, glb.length, "Le modèle préparé n'atteint pas le moteur.");
    this.world = {
      circuit: { id: "zandvoort", group: { children: [] } },
      scene: { children: [] },
      qualityMode: "auto",
    };
  }
  async startNewRace() {
    this.state = "race";
  }
}

context = vm.createContext({
  window: root,
  document,
  performance,
  Blob,
  Response,
  DecompressionStream,
  Uint8Array,
  DataView,
  Error,
  Date,
  Promise,
  apexReadEmbeddedBytes() {
    throw new Error("La ressource virtuelle Zandvoort n'a pas été interceptée.");
  },
  uu: BaseWorld,
  _u: BaseGame,
  APEX_V15_SELECTED_TRACK: "zandvoort",
  APEX_V15_SELECTED_CONFIG: { short: "ZAN" },
});
vm.runInContext(source, context, { filename: "v51-zandvoort-core.js" });

async function withTimeout(task, milliseconds) {
  let handle;
  const timeout = new Promise((_, reject) => {
    handle = setTimeout(
      () => reject(new Error("Le lancement différé de Zandvoort est resté bloqué.")),
      milliseconds,
    );
  });
  try {
    return await Promise.race([task, timeout]);
  } finally {
    clearTimeout(handle);
  }
}

async function main() {
  const Game = context._u;
  const game = new Game();
  const bootPromise = game.boot();

  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.strictEqual(
    root.__APEX_ZANDVOORT_V51__.report(game).zandvoort.waitingForAssets,
    true,
    "Le moteur n'attend pas le fichier Zandvoort lorsque le chargeur démarre après lui.",
  );

  root.__APEX_ASSETS__ = new Map([
    [
      "zandvoort-circuit-model-gzip",
      new Uint8Array(compressed.buffer, compressed.byteOffset, compressed.byteLength),
    ],
  ]);
  root.__APEX_DESKTOP_ASSET_REPORT__ = { error: "" };
  root.dispatchEvent({ type: "apex:v49-assets-ready" });

  await withTimeout(bootPromise, 1500);
  const report = root.__APEX_ZANDVOORT_V51__.report(game).zandvoort;
  assert.strictEqual(game.world?.circuit?.id, "zandvoort", "Le monde Zandvoort n'est pas construit.");
  assert.strictEqual(report.prepared, true, "Le modèle Zandvoort n'est pas préparé.");
  assert.strictEqual(report.released, true, "Le GLB Zandvoort n'est pas libéré après construction.");
  assert.strictEqual(report.compressedReleasedBeforeBuild, true, "Le gzip reste en mémoire pendant la construction.");
  assert.strictEqual(report.waitedForAssetLoader, true, "L'arrivée différée de l'asset n'est pas détectée.");
  assert.strictEqual(report.waitingForAssets, false, "L'attente ne se termine pas.");
  assert.strictEqual(report.error, null, `Erreur Zandvoort inattendue : ${report.error}`);
  assert.strictEqual(
    root.__APEX_ASSETS__.has("zandvoort-circuit-model-gzip"),
    false,
    "Le paquet gzip reste dans le cache après décompression.",
  );

  await withTimeout(game.startNewRace(), 500);
  assert.strictEqual(game.state, "race", "La grille Zandvoort n'atteint pas l'état course.");
  console.log(`Synchronisation Zandvoort validée : attente ${report.assetWaitMs} ms, construction et grille opérationnelles.`);
}

main().catch((error) => {
  console.error(`ERREUR : ${error.stack || error.message || error}`);
  process.exitCode = 1;
});
