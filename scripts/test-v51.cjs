"use strict";

const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const zlib = require("zlib");

const root = path.resolve(__dirname, "..");
const html = fs.readFileSync(path.join(root, "game", "APEX_FORMULA_CURRENT.html"), "utf8");
const manifest = JSON.parse(fs.readFileSync(path.join(root, "game", "assets-runtime", "manifest.json"), "utf8"));
const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
const failures = [];
const sha256 = (data) => crypto.createHash("sha256").update(data).digest("hex");
const expect = (condition, message) => { if (!condition) failures.push(message); };
const occurrences = (needle) => html.split(needle).length - 1;

expect(/^0\.(?:51|52)\.\d+$/.test(pkg.version), `Version V51/V52 attendue, trouvée ${pkg.version}.`);
expect(html.includes("zandvoort:Object.freeze({id:`zandvoort`"), "Configuration moteur Zandvoort absente.");
expect(html.includes("assetId:`zandvoort-circuit-model`"), "Modèle virtuel Zandvoort non relié.");
expect(html.includes("centerlineId:`zandvoort-centerline`"), "Trajectoire IA Zandvoort absente.");
expect(html.includes("pitlineId:`zandvoort-pitline`"), "Voie des stands Zandvoort absente.");
expect(html.includes("mapMarkerSvg(`zandvoort`"), "Zandvoort absent de la carte du monde.");
expect(html.includes("PAYS-BAS") && html.includes("52.3888") && html.includes("4.5409"), "Localisation Zandvoort incorrecte.");
expect(html.includes("/* APEX V51 ZANDVOORT CORE BEGIN */") && html.includes("__APEX_ZANDVOORT_V51__"), "Runtime Zandvoort V51 absent.");
expect(html.includes("waitForCompressedPackage") && html.includes("apex:v49-assets-ready"), "La synchronisation du lancement Zandvoort est absente.");
expect(html.includes('id="apex-v51-polish"') && html.includes("__APEX_V51_REPORT__"), "Finition V51 absente.");
expect(html.includes("`spa`,`monaco`,`monza`,`silverstone`,`zandvoort`"), "Inventaire à cinq circuits absent.");
expect(!html.includes("(spa|monaco|monza|silverstone)(?:&|$)"), "Le routeur refuse encore Zandvoort.");
expect(occurrences("/* APEX V51 ZANDVOORT CORE BEGIN */") === 1, "Le runtime Zandvoort est injecté plusieurs fois.");
expect(occurrences('id="apex-v51-polish"') === 1, "La finition V51 est injectée plusieurs fois.");
expect(occurrences("zandvoort:`ZANDVOORT • PAYS-BAS`") === 1, "Le libellé Zandvoort est dupliqué dans le moteur.");
expect(occurrences('zandvoort:Object.freeze({"x":939.2,"y":246.7})') === 1, "La position Zandvoort est dupliquée sur la carte.");
expect(occurrences('<i style="--mini:#ff9a38"></i>') === 1, "L’indicateur Zandvoort est dupliqué dans le menu.");
expect(occurrences('data-value="zandvoort" role="radio"') === 1, "Le contrôle canonique Zandvoort est absent ou dupliqué.");
expect(html.includes("bytes.subarray(binOffset+(bufferView.byteOffset||0)"), "Les textures du circuit créent encore une copie mémoire complète.");
for (const id of ["zandvoort-circuit-model-gzip", "zandvoort-centerline", "zandvoort-pitline"]) {
  expect(occurrences(`id="${id}"`) === 1, `La ressource ${id} est injectée plusieurs fois.`);
}

const expected = {
  "zandvoort-circuit-model-gzip": [82706525, "e6493d8ffb6106e50d24455a6f8fbbec3e7cb8f5444cc87960a94670266176a4"],
  "zandvoort-centerline": [85180, "a1601cb21aa145e1847c7b988918e0ac311dcafc3ec19d4dbbc915813b78809b"],
  "zandvoort-pitline": [9108, "d2348940fc1ffa1232be61a4a571ee9a86faece1617b04a72ac933e7e465ad1c"],
};
for (const [id, [bytes, hash]] of Object.entries(expected)) {
  const entry = manifest.assets?.[id];
  expect(entry?.track === "zandvoort", `${id} absent du manifeste.`);
  if (!entry) continue;
  const target = path.join(root, "game", "assets-runtime", entry.file);
  const data = fs.readFileSync(target);
  expect(data.length === bytes, `${id} : taille incorrecte.`);
  expect(sha256(data) === hash, `${id} : empreinte incorrecte.`);
  expect(data.length < 100 * 1024 * 1024, `${id} dépasse la limite GitHub.`);
}

const centerline = fs.readFileSync(path.join(root, "game", "assets-runtime", "zandvoort-centerline.bin"));
const pitline = fs.readFileSync(path.join(root, "game", "assets-runtime", "zandvoort-pitline.bin"));
expect(centerline.length / 4 / 5 === 4259, "La trajectoire principale n’a pas 4259 échantillons.");
expect(pitline.length / 4 / 3 === 759, "La pit-lane n’a pas 759 échantillons.");
let minWidth = Infinity;
for (let offset = 0; offset < centerline.length; offset += 20) {
  const width = centerline.readFloatLE(offset + 12) + centerline.readFloatLE(offset + 16);
  minWidth = Math.min(minWidth, width);
}
expect(minWidth >= 10, `Piste trop étroite : ${minWidth.toFixed(2)} m.`);

const packed = fs.readFileSync(path.join(root, "game", "assets-runtime", "zandvoort-circuit-model-gzip.bin"));
const glb = zlib.gunzipSync(packed);
expect(glb.length === 143317556, "GLB Zandvoort décompressé incomplet.");
expect(glb.toString("ascii", 0, 4) === "glTF" && glb.readUInt32LE(4) === 2, "GLB Zandvoort 2.0 invalide.");
const jsonLength = glb.readUInt32LE(12);
const gltf = JSON.parse(glb.subarray(20, 20 + jsonLength).toString("utf8"));
const names = new Set((gltf.nodes || []).map((node) => node.name));
for (const name of ["TRACK_SURFACE_FLYING_DUTCH_4259M", "PIT_LANE_DRIVABLE", "COASTAL_DUNE_TERRAIN", "STARTING_GRID_22_POSITIONS"]) {
  expect(names.has(name), `Objet Zandvoort requis absent : ${name}.`);
}
expect((gltf.meshes || []).length >= 190 && (gltf.materials || []).length >= 60, "Le décor Zandvoort détaillé semble incomplet.");

if (failures.length) {
  console.error(failures.map((failure) => `ERREUR : ${failure}`).join("\n"));
  process.exit(1);
}
console.log(`V51 validée : 5 circuits, Zandvoort ${glb.length} octets, ${gltf.meshes.length} meshes, piste min ${minWidth.toFixed(2)} m.`);
