"use strict";

const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const zlib = require("zlib");

const root = path.resolve(__dirname, "..");
const assetDirectory = path.join(root, "game", "assets-runtime");
const runtimeManifestPath = path.join(assetDirectory, "manifest.json");
const lockPath = path.join(assetDirectory, "v52-original-assets.lock.json");
const expectedLockSha256 = "0302154dfe8fe0c7587bea2bfba76c2e223fc75c5a07849322898123f50ae461";
const originalCar = Object.freeze({
  id: "apex-formula-2026-model",
  file: "apex-formula-2026-model.bin",
  bytes: 34539384,
  sha256: "5407fce59fddea3fae251a04b4a8a8e2c71a956ca459f80f57a4422990bd36dd",
});
const expectedCircuits = Object.freeze(["spa", "monaco", "monza", "silverstone", "zandvoort"]);
const failures = [];

function fail(message) {
  failures.push(message);
}

function sha256(data) {
  return crypto.createHash("sha256").update(data).digest("hex");
}

function sameMembers(actual, expected) {
  return actual.length === expected.length && actual.every((value, index) => value === expected[index]);
}

function readJson(file, label) {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch (error) {
    fail(`${label} illisible : ${error.message}`);
    return null;
  }
}

function inspectGlb(data, label) {
  if (data.length < 20 || data.toString("ascii", 0, 4) !== "glTF") {
    fail(`${label} n’est pas un fichier GLB.`);
    return null;
  }
  const version = data.readUInt32LE(4);
  const declaredBytes = data.readUInt32LE(8);
  if (version !== 2) fail(`${label} utilise GLB ${version} au lieu de GLB 2.`);
  if (declaredBytes !== data.length) {
    fail(`${label} déclare ${declaredBytes} octets mais en contient ${data.length}.`);
  }

  let offset = 12;
  let json = null;
  let jsonChunkBytes = 0;
  let binaryChunkBytes = 0;
  while (offset + 8 <= data.length) {
    const chunkBytes = data.readUInt32LE(offset);
    const chunkType = data.readUInt32LE(offset + 4);
    const chunkStart = offset + 8;
    const chunkEnd = chunkStart + chunkBytes;
    if (chunkEnd > data.length) {
      fail(`${label} contient un bloc GLB tronqué.`);
      return null;
    }
    if (chunkType === 0x4e4f534a) {
      jsonChunkBytes = chunkBytes;
      try {
        json = JSON.parse(data.toString("utf8", chunkStart, chunkEnd).replace(/[\u0000\u0020]+$/g, ""));
      } catch (error) {
        fail(`${label} contient un bloc JSON GLB invalide : ${error.message}`);
      }
    } else if (chunkType === 0x004e4942) {
      binaryChunkBytes = chunkBytes;
    }
    offset = chunkEnd;
  }
  if (offset !== data.length) fail(`${label} contient ${data.length - offset} octets GLB non décrits.`);
  if (!json) fail(`${label} ne contient pas de bloc JSON GLB.`);
  if (!binaryChunkBytes) fail(`${label} ne contient pas de bloc binaire GLB.`);

  return {
    version,
    jsonChunkBytes,
    binaryChunkBytes,
    nodes: json?.nodes?.length || 0,
    meshes: json?.meshes?.length || 0,
    materials: json?.materials?.length || 0,
    textures: json?.textures?.length || 0,
    images: json?.images?.length || 0,
  };
}

function compareGlbStructure(actual, expected, label) {
  if (!actual) return;
  for (const key of [
    "version", "jsonChunkBytes", "binaryChunkBytes", "nodes", "meshes",
    "materials", "textures", "images",
  ]) {
    if (actual[key] !== expected[key]) {
      fail(`${label} : structure ${key} modifiée (${actual[key]} au lieu de ${expected[key]}).`);
    }
  }
}

if (!fs.existsSync(lockPath)) fail("Manifeste de garde V52 originale absent.");
if (!fs.existsSync(runtimeManifestPath)) fail("Manifeste des ressources d’exécution absent.");

const lockBuffer = fs.existsSync(lockPath) ? fs.readFileSync(lockPath) : Buffer.alloc(0);
if (sha256(lockBuffer) !== expectedLockSha256) {
  fail("Le manifeste de garde V52 originale a été modifié.");
}
const lock = readJson(lockPath, "Manifeste de garde V52");
const runtimeManifest = readJson(runtimeManifestPath, "Manifeste d’exécution");

if (lock) {
  if (lock.guard !== "APEX_FORMULA_V52_ORIGINAL_ASSETS_BYTE_LOCK") fail("Identité de la garde V52 invalide.");
  if (lock.baseline?.applicationVersion !== "0.52.0") fail("La référence ne pointe plus vers la V52 originale.");
  if (lock.policy?.mustRemainByteIdentical !== true) fail("La règle d’identité binaire a été désactivée.");
  if (lock.policy?.binaryAssetAdditionsAllowed !== false) fail("Les ajouts binaires ne sont plus interdits.");
  if (lock.policy?.binaryAssetRemovalsAllowed !== false) fail("Les suppressions binaires ne sont plus interdites.");
  if (lock.policy?.carReplacementAllowed !== false) fail("Le remplacement de la voiture n’est plus interdit.");
  if (lock.policy?.carAssetId !== originalCar.id) fail("L’identifiant de la voiture protégée a été modifié.");
  if (!sameMembers(lock.circuits || [], expectedCircuits)) fail("L’inventaire des cinq circuits V52 a été modifié.");

  const entries = Object.entries(lock.assets || {});
  const expectedFiles = entries.map(([, entry]) => entry.file).sort();
  const actualFiles = fs.readdirSync(assetDirectory).filter((name) => name.endsWith(".bin")).sort();
  if (!sameMembers(actualFiles, expectedFiles)) {
    fail(`Inventaire binaire modifié. Attendu : ${expectedFiles.join(", ")}. Trouvé : ${actualFiles.join(", ")}.`);
  }

  let totalStoredBytes = 0;
  const modelCircuits = new Set();
  for (const [id, entry] of entries) {
    const assetPath = path.join(assetDirectory, entry.file || "");
    if (!entry.file || path.basename(entry.file) !== entry.file) {
      fail(`${id} possède un chemin de fichier non sûr.`);
      continue;
    }
    if (!fs.existsSync(assetPath)) {
      fail(`${id} est absent : ${entry.file}.`);
      continue;
    }
    const raw = fs.readFileSync(assetPath);
    totalStoredBytes += raw.length;
    if (raw.length !== entry.bytes) fail(`${entry.file} : taille modifiée (${raw.length} au lieu de ${entry.bytes}).`);
    if (sha256(raw) !== entry.sha256) fail(`${entry.file} : octets ou empreinte SHA-256 modifiés.`);

    if (entry.role === "circuit-model") modelCircuits.add(entry.circuit);
    if (entry.format === "glb-2") {
      compareGlbStructure(inspectGlb(raw, entry.file), entry.glb, entry.file);
    } else if (entry.format === "gzip-glb-2") {
      if (raw[0] !== 0x1f || raw[1] !== 0x8b || raw[2] !== 0x08) {
        fail(`${entry.file} n’a plus de signature gzip valide.`);
        continue;
      }
      let decoded;
      try {
        decoded = zlib.gunzipSync(raw);
      } catch (error) {
        fail(`${entry.file} ne peut plus être décompressé : ${error.message}`);
        continue;
      }
      if (decoded.length !== entry.decodedBytes) fail(`${entry.file} : taille GLB décompressée modifiée.`);
      if (sha256(decoded) !== entry.decodedSha256) fail(`${entry.file} : contenu GLB décompressé modifié.`);
      compareGlbStructure(inspectGlb(decoded, `${entry.file} décompressé`), entry.glb, entry.file);
    } else if (entry.format === "float32-le") {
      if (raw.length % 4 !== 0 || raw.length / 4 !== entry.floatCount) {
        fail(`${entry.file} n’a plus le nombre de valeurs Float32 attendu.`);
      } else {
        for (let offset = 0; offset < raw.length; offset += 4) {
          if (!Number.isFinite(raw.readFloatLE(offset))) {
            fail(`${entry.file} contient une valeur Float32 invalide à l’octet ${offset}.`);
            break;
          }
        }
      }
    } else {
      fail(`${entry.file} possède un format de garde inconnu : ${entry.format}.`);
    }
  }

  if (totalStoredBytes !== lock.totalStoredBytes) {
    fail(`Poids binaire V52 modifié : ${totalStoredBytes} au lieu de ${lock.totalStoredBytes} octets.`);
  }
  if (!sameMembers([...modelCircuits].sort(), [...expectedCircuits].sort())) {
    fail("Un modèle de circuit V52 est absent ou un modèle imprévu a été ajouté.");
  }

  const car = lock.assets?.[originalCar.id];
  if (!car || car.file !== originalCar.file || car.bytes !== originalCar.bytes || car.sha256 !== originalCar.sha256) {
    fail("La référence stricte de la belle monoplace V52 a été remplacée.");
  }
}

if (lock && runtimeManifest) {
  if (runtimeManifest.transport !== "external-binary-on-demand-v49") {
    fail("Le transport local à la demande des ressources V52 a été modifié.");
  }
  const lockIds = Object.keys(lock.assets || {}).sort();
  const runtimeIds = Object.keys(runtimeManifest.assets || {}).sort();
  if (!sameMembers(runtimeIds, lockIds)) fail("Le manifeste d’exécution ne référence plus exactement les ressources V52 originales.");
  if (runtimeManifest.totalBytes !== lock.totalStoredBytes) fail("Le total du manifeste d’exécution ne correspond plus à la V52 originale.");

  for (const [id, expected] of Object.entries(lock.assets || {})) {
    const actual = runtimeManifest.assets?.[id];
    if (!actual) continue;
    if (actual.file !== expected.file || actual.bytes !== expected.bytes || actual.sha256 !== expected.sha256) {
      fail(`${id} n’est plus synchronisé avec la référence V52 originale.`);
    }
    if ((actual.track ?? null) !== (expected.circuit ?? null)) fail(`${id} est rattaché au mauvais circuit.`);
    const expectedLoad = expected.role === "vehicle-model" ? "always" : "on-demand";
    if (actual.load !== expectedLoad) fail(`${id} utilise le mode de chargement ${actual.load} au lieu de ${expectedLoad}.`);
  }
}

if (failures.length) {
  console.error(failures.map((message) => `ERREUR : ${message}`).join("\n"));
  process.exit(1);
}

console.log("Garde V52.2 validée : 15 binaires et 227 831 230 octets strictement identiques à la V52 originale.");
console.log("Voiture V52 protégée : 34 539 384 octets, SHA-256 5407fce59fddea3fae251a04b4a8a8e2c71a956ca459f80f57a4422990bd36dd.");
console.log("Formats validés : 4 GLB directs, 2 GLB gzip et 9 trajectoires Float32 LE, sur 5 circuits.");
