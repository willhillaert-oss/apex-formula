"use strict";

const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const zlib = require("zlib");

const root = path.resolve(__dirname, "..");
const gamePath = path.join(root, "game", "APEX_FORMULA_CURRENT.html");
const assetDirectory = path.join(root, "game", "assets-runtime");
const manifestPath = path.join(assetDirectory, "manifest.json");

const digest = (value) => crypto.createHash("sha256").update(value).digest("hex");
const attribute = (attributes, name) => {
  const match = new RegExp(`\\b${name}="([^"]*)"`).exec(attributes);
  return match?.[1] || "";
};

if (!fs.existsSync(gamePath)) {
  throw new Error(`Moteur interne absent : ${gamePath}`);
}

fs.mkdirSync(assetDirectory, { recursive: true });
let html = fs.readFileSync(gamePath, "utf8");
const assets = [];
let changed = 0;

const pattern = /<script\b([^>]*\bdata-apex-packed="gzip-base64"[^>]*)>([\s\S]*?)<\/script>/g;
html = html.replace(pattern, (block, attributes, payload) => {
  const id = attribute(attributes, "id");
  if (!id) throw new Error("Une ressource compressée ne possède pas d’identifiant.");
  const fileName = `${id.replace(/[^a-z0-9._-]+/gi, "-")}.bin`;
  const relativeFile = `assets-runtime/${fileName}`;
  const target = path.join(assetDirectory, fileName);
  const expectedSourceBytes = Number(attribute(attributes, "data-source-bytes") || 0);
  const expectedSourceHash = attribute(attributes, "data-source-sha256").toLowerCase();
  const expectedPackedBytes = Number(attribute(attributes, "data-packed-bytes") || 0);
  const expectedPackedHash = attribute(attributes, "data-packed-sha256").toLowerCase();
  const clean = String(payload || "").replace(/\s+/g, "");

  let source;
  if (clean) {
    const packed = Buffer.from(clean, "base64");
    if (expectedPackedBytes && packed.length !== expectedPackedBytes) {
      throw new Error(`${id} : paquet incomplet (${packed.length}/${expectedPackedBytes}).`);
    }
    if (expectedPackedHash && digest(packed) !== expectedPackedHash) {
      throw new Error(`${id} : empreinte du paquet incorrecte.`);
    }
    source = zlib.gunzipSync(packed);
    fs.writeFileSync(target, source);
    changed += 1;
  } else if (fs.existsSync(target)) {
    source = fs.readFileSync(target);
  } else {
    throw new Error(`${id} : contenu intégré et fichier externe absents.`);
  }

  if (expectedSourceBytes && source.length !== expectedSourceBytes) {
    throw new Error(`${id} : taille externe incorrecte (${source.length}/${expectedSourceBytes}).`);
  }
  const sourceHash = digest(source);
  if (expectedSourceHash && sourceHash !== expectedSourceHash) {
    throw new Error(`${id} : empreinte externe incorrecte.`);
  }

  assets.push({
    id,
    file: fileName,
    relativeFile,
    bytes: source.length,
    sha256: sourceHash,
    track: attribute(attributes, "data-track") || null,
    load: attribute(attributes, "data-load") || "on-demand",
    label: attribute(attributes, "data-label") || id,
  });

  let nextAttributes = attributes
    .replace(/\sdata-external-asset="[^"]*"/g, "")
    .replace(/\sdata-external-file="[^"]*"/g, "")
    .replace(/\sdata-external-bytes="[^"]*"/g, "");
  nextAttributes += ` data-external-asset="${id}" data-external-file="${relativeFile}" data-external-bytes="${source.length}"`;
  return `<script${nextAttributes}></script>`;
});

if (!assets.length) throw new Error("Aucune ressource compressée n’a été trouvée.");

const keep = new Set(assets.map((asset) => asset.file));
const preservedMetadata = new Set(["manifest.json", "v52-original-assets.lock.json"]);
for (const name of fs.readdirSync(assetDirectory)) {
  if (!preservedMetadata.has(name) && !keep.has(name)) fs.unlinkSync(path.join(assetDirectory, name));
}

const manifest = {
  format: 1,
  transport: "external-binary-on-demand-v49",
  generatedAt: new Date().toISOString(),
  assets: Object.fromEntries(assets.map((asset) => [asset.id, asset])),
  totalBytes: assets.reduce((sum, asset) => sum + asset.bytes, 0),
};

fs.writeFileSync(gamePath, html, "utf8");
fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, "utf8");
console.log(
  `Ressources V49 externalisées : ${assets.length} fichiers, ${manifest.totalBytes} octets, ${changed} conversion(s).`,
);
