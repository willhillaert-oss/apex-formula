"use strict";

const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const zlib = require("zlib");

const root = path.resolve(__dirname, "..");
const sourcePath = path.resolve(process.argv[2] || path.join(root, "APEX_ZANDVOORT.glb"));
const outputDirectory = path.join(root, "game", "assets-runtime");
const reportPath = path.join(root, "ZANDVOORT_INTEGRATION.json");
const TRACK_SAMPLES = 4259;
const TRANSVERSE_COLUMNS = 17;
const PIT_ENTRY_METERS = 4016;
const PIT_EXIT_METERS = 548;
const PIT_BOXES = 34;
const PLAYER_BOX = 15;

const digest = (value) => crypto.createHash("sha256").update(value).digest("hex");
const distance2d = (a, b) => Math.hypot(a[0] - b[0], a[2] - b[2]);
const clamp = (value, minimum, maximum) => Math.max(minimum, Math.min(maximum, value));

if (!fs.existsSync(sourcePath)) throw new Error(`Modèle Zandvoort absent : ${sourcePath}`);
const glb = fs.readFileSync(sourcePath);
if (glb.length < 28 || glb.readUInt32LE(0) !== 0x46546c67 || glb.readUInt32LE(4) !== 2 || glb.readUInt32LE(8) !== glb.length) {
  throw new Error("APEX_ZANDVOORT.glb n’est pas un GLB 2.0 complet.");
}

const jsonLength = glb.readUInt32LE(12);
if (glb.readUInt32LE(16) !== 0x4e4f534a) throw new Error("Bloc JSON GLB invalide.");
const gltf = JSON.parse(glb.subarray(20, 20 + jsonLength).toString("utf8").replace(/\0+$/, ""));
const binaryHeader = 20 + jsonLength;
const binaryLength = glb.readUInt32LE(binaryHeader);
if (glb.readUInt32LE(binaryHeader + 4) !== 0x004e4942 || binaryHeader + 8 + binaryLength > glb.length) {
  throw new Error("Bloc binaire GLB invalide.");
}
const binaryOffset = binaryHeader + 8;

const nodeByName = (name) => gltf.nodes?.find((node) => node.name === name);
const trackNode = nodeByName("TRACK_SURFACE_FLYING_DUTCH_4259M");
const pitNode = nodeByName("PIT_LANE_DRIVABLE");
if (!trackNode || !pitNode || !Number.isInteger(trackNode.mesh) || !Number.isInteger(pitNode.mesh)) {
  throw new Error("La piste ou la pit-lane Zandvoort est absente du modèle.");
}

function positionAccessor(node) {
  const primitive = gltf.meshes?.[node.mesh]?.primitives?.[0];
  const accessorIndex = primitive?.attributes?.POSITION;
  const accessor = gltf.accessors?.[accessorIndex];
  const view = gltf.bufferViews?.[accessor?.bufferView];
  if (!accessor || !view || accessor.type !== "VEC3" || accessor.componentType !== 5126) {
    throw new Error(`${node.name} ne contient pas les positions Float32 attendues.`);
  }
  const stride = view.byteStride || 12;
  const start = binaryOffset + (view.byteOffset || 0) + (accessor.byteOffset || 0);
  const dataView = new DataView(glb.buffer, glb.byteOffset, glb.byteLength);
  return {
    count: accessor.count,
    read(index) {
      if (index < 0 || index >= accessor.count) throw new RangeError(`${node.name} : sommet ${index} hors limites.`);
      const offset = start + index * stride;
      return [dataView.getFloat32(offset, true), dataView.getFloat32(offset + 4, true), dataView.getFloat32(offset + 8, true)];
    },
  };
}

const trackPositions = positionAccessor(trackNode);
if (trackPositions.count % TRANSVERSE_COLUMNS !== 0 || trackPositions.count / TRANSVERSE_COLUMNS < TRACK_SAMPLES) {
  throw new Error(`Maillage piste incompatible : ${trackPositions.count} sommets.`);
}

const centerline = new Float32Array(TRACK_SAMPLES * 5);
const widths = [];
for (let sample = 0; sample < TRACK_SAMPLES; sample += 1) {
  const base = sample * TRANSVERSE_COLUMNS;
  const leftEdge = trackPositions.read(base);
  const centre = trackPositions.read(base + Math.floor(TRANSVERSE_COLUMNS / 2));
  const rightEdge = trackPositions.read(base + TRANSVERSE_COLUMNS - 1);
  const rightWidth = distance2d(centre, rightEdge);
  const leftWidth = distance2d(centre, leftEdge);
  const offset = sample * 5;
  centerline[offset] = centre[0];
  centerline[offset + 1] = centre[1];
  centerline[offset + 2] = centre[2];
  centerline[offset + 3] = rightWidth;
  centerline[offset + 4] = leftWidth;
  widths.push(rightWidth + leftWidth);
}

const pitPositions = positionAccessor(pitNode);
if (pitPositions.count % 2 !== 0) throw new Error(`Maillage pit-lane incompatible : ${pitPositions.count} sommets.`);
const pitSamples = pitPositions.count / 2;
const pitline = new Float32Array(pitSamples * 3);
const pitHalfWidths = [];
let pitLength = 0;
let previous = null;
for (let sample = 0; sample < pitSamples; sample += 1) {
  const a = pitPositions.read(sample * 2);
  const b = pitPositions.read(sample * 2 + 1);
  const centre = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
  pitline.set(centre, sample * 3);
  pitHalfWidths.push(distance2d(a, b) / 2);
  if (previous) pitLength += Math.hypot(centre[0] - previous[0], centre[1] - previous[1], centre[2] - previous[2]);
  previous = centre;
}

function mainFrameAt(unwrappedProgress) {
  const wrapped = ((unwrappedProgress % 1) + 1) % 1;
  const sample = wrapped * TRACK_SAMPLES;
  const index = Math.floor(sample) % TRACK_SAMPLES;
  const next = (index + 1) % TRACK_SAMPLES;
  const alpha = sample - Math.floor(sample);
  const point = (sampleIndex) => [centerline[sampleIndex * 5], centerline[sampleIndex * 5 + 1], centerline[sampleIndex * 5 + 2]];
  const before = point((index - 4 + TRACK_SAMPLES) % TRACK_SAMPLES);
  const after = point((index + 4) % TRACK_SAMPLES);
  const a = point(index);
  const b = point(next);
  const position = a.map((value, axis) => value + (b[axis] - value) * alpha);
  const tangentLength = Math.hypot(after[0] - before[0], after[2] - before[2]) || 1;
  const tangent = [(after[0] - before[0]) / tangentLength, 0, (after[2] - before[2]) / tangentLength];
  return { position, normal: [tangent[2], 0, -tangent[0]] };
}

const entryMain = PIT_ENTRY_METERS / TRACK_SAMPLES;
const exitMain = (TRACK_SAMPLES + PIT_EXIT_METERS) / TRACK_SAMPLES;
const serviceNormalized = clamp((PLAYER_BOX - 0.5) / PIT_BOXES, 0.05, 0.95);
const serviceIndex = Math.round(serviceNormalized * (pitSamples - 1));
const servicePosition = [pitline[serviceIndex * 3], pitline[serviceIndex * 3 + 1], pitline[serviceIndex * 3 + 2]];
const serviceProgress = entryMain + (exitMain - entryMain) * serviceNormalized;
const serviceFrame = mainFrameAt(serviceProgress);
const serviceDelta = servicePosition.map((value, axis) => value - serviceFrame.position[axis]);
const serviceLateral = serviceDelta[0] * serviceFrame.normal[0] + serviceDelta[2] * serviceFrame.normal[2];
const pitSide = serviceLateral >= 0 ? 1 : -1;
const average = (values) => values.reduce((sum, value) => sum + value, 0) / Math.max(1, values.length);

fs.mkdirSync(outputDirectory, { recursive: true });
const modelPath = path.join(outputDirectory, "zandvoort-circuit-model-gzip.bin");
const centerlinePath = path.join(outputDirectory, "zandvoort-centerline.bin");
const pitlinePath = path.join(outputDirectory, "zandvoort-pitline.bin");
const compressed = zlib.gzipSync(glb, { level: 9 });
fs.writeFileSync(modelPath, compressed);
fs.writeFileSync(centerlinePath, Buffer.from(centerline.buffer));
fs.writeFileSync(pitlinePath, Buffer.from(pitline.buffer));

const report = {
  version: 1,
  source: {
    file: path.basename(sourcePath),
    bytes: glb.length,
    sha256: digest(glb),
    generator: gltf.asset?.generator || null,
  },
  model: { file: path.basename(modelPath), bytes: compressed.length, sha256: digest(compressed), originalBytes: glb.length },
  centerline: { file: path.basename(centerlinePath), samples: TRACK_SAMPLES, stride: 5, bytes: centerline.byteLength, sha256: digest(Buffer.from(centerline.buffer)) },
  pitline: { file: path.basename(pitlinePath), samples: pitSamples, stride: 3, bytes: pitline.byteLength, sha256: digest(Buffer.from(pitline.buffer)) },
  circuit: {
    officialLengthMeters: TRACK_SAMPLES,
    turns: 14,
    direction: "clockwise",
    widthMeters: { minimum: Math.min(...widths), average: average(widths), maximum: Math.max(...widths) },
    pitLengthMeters: pitLength,
    pitHalfWidthMeters: average(pitHalfWidths),
    pitBoxes: PIT_BOXES,
    playerBox: PLAYER_BOX,
    entryMain,
    exitMain,
    serviceNormalized,
    serviceLateral,
    pitSide,
    pitWallSide: -pitSide,
  },
  scene: { nodes: gltf.nodes?.length || 0, meshes: gltf.meshes?.length || 0, materials: gltf.materials?.length || 0, textures: gltf.textures?.length || 0 },
};

if (compressed.length >= 100 * 1024 * 1024) throw new Error(`Le modèle compressé dépasse la limite GitHub : ${compressed.length} octets.`);
if (report.circuit.widthMeters.minimum < 8 || report.circuit.widthMeters.maximum > 24) throw new Error("Largeur de piste Zandvoort incohérente.");
if (pitLength < 650 || pitLength > 850) throw new Error(`Longueur de pit-lane incohérente : ${pitLength.toFixed(1)} m.`);

fs.writeFileSync(reportPath, `${JSON.stringify(report, null, 2)}\n`, "utf8");
console.log(`Zandvoort importé : ${TRACK_SAMPLES} points, pit-lane ${pitSamples} points, modèle gzip ${compressed.length} octets.`);
