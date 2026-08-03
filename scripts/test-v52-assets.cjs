"use strict";

const fs = require("fs");
const path = require("path");
const zlib = require("zlib");

const root = path.resolve(__dirname, "..");
const directory = path.join(root, "game", "assets-runtime");
const manifest = JSON.parse(fs.readFileSync(path.join(directory, "manifest.json"), "utf8"));
const failures = [];
const expect = (condition, message) => { if (!condition) failures.push(message); };

const models = {
  "apex-formula-2026-model": { gzip: false, nodes: 560, meshes: 540, required: "BODY_CHASSIS_CORE_CONTINUOUS" },
  "spa-francorchamps-model": { gzip: false, nodes: 340, meshes: 260, required: "TRACK_SURFACE_ASPHALT" },
  "monaco-circuit-model": { gzip: false, nodes: 49, meshes: 49, required: "TERRAIN_MONACO_RELIEF" },
  "monza-circuit-model": { gzip: false, nodes: 49, meshes: 49, required: "TRACK_SURFACE_2024_ASPHALT" },
  "silverstone-circuit-model-gzip": { gzip: true, nodes: 210, meshes: 200, required: "GP_TRACK_SURFACE_5891M" },
  "zandvoort-circuit-model-gzip": { gzip: true, nodes: 240, meshes: 190, required: "TRACK_SURFACE_FLYING_DUTCH_4259M" },
};

let decodedBytes = 0;
for (const [id, rule] of Object.entries(models)) {
  const entry = manifest.assets?.[id];
  if (!entry) {
    failures.push(`Modèle absent : ${id}.`);
    continue;
  }
  const packed = fs.readFileSync(path.join(directory, entry.file));
  let glb;
  try {
    glb = rule.gzip ? zlib.gunzipSync(packed) : packed;
  } catch (error) {
    failures.push(`${id} : décompression impossible (${error.message}).`);
    continue;
  }
  decodedBytes += glb.length;
  expect(glb.toString("ascii", 0, 4) === "glTF", `${id} : signature GLB absente.`);
  expect(glb.readUInt32LE(4) === 2, `${id} : version glTF 2.0 absente.`);
  expect(glb.readUInt32LE(8) === glb.length, `${id} : longueur GLB incorrecte.`);
  const jsonLength = glb.readUInt32LE(12);
  expect(glb.readUInt32LE(16) === 0x4e4f534a, `${id} : bloc JSON GLB absent.`);
  let gltf = null;
  try {
    gltf = JSON.parse(glb.subarray(20, 20 + jsonLength).toString("utf8"));
  } catch (error) {
    failures.push(`${id} : JSON glTF invalide (${error.message}).`);
    continue;
  }
  const names = new Set((gltf.nodes || []).map((node) => node.name));
  expect((gltf.nodes || []).length >= rule.nodes, `${id} : objets 3D manquants.`);
  expect((gltf.meshes || []).length >= rule.meshes, `${id} : meshes manquants.`);
  expect(names.has(rule.required), `${id} : objet essentiel absent (${rule.required}).`);
  expect((gltf.extensionsRequired || []).includes("KHR_mesh_quantization"), `${id} : compression GPU standard absente.`);
}

expect(manifest.totalBytes === 120277433, `Poids optimisé inattendu : ${manifest.totalBytes} octets.`);
expect(manifest.totalBytes < 125 * 1024 * 1024, "Le budget compact de 125 Mio est dépassé.");

if (failures.length) {
  console.error(failures.map((failure) => `ERREUR : ${failure}`).join("\n"));
  process.exit(1);
}
console.log(`Modèles V52.1 validés : 6 GLB, ${manifest.totalBytes} octets stockés, ${decodedBytes} octets décodés.`);
