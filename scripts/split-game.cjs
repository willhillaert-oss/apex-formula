"use strict";

const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const root = path.resolve(__dirname, "..");
const source = path.join(root, "game", "APEX_FORMULA_CURRENT.html");
const partsDirectory = path.join(root, "game-parts");
const temporaryDirectory = path.join(partsDirectory, `.split-${process.pid}`);
const manifestPath = path.join(partsDirectory, "manifest.json");
const packageJson = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
const partBytes = 20 * 1024 * 1024;

if (!fs.existsSync(source)) throw new Error(`Moteur interne absent : ${source}`);
fs.mkdirSync(temporaryDirectory, { recursive: false });

const descriptor = fs.openSync(source, "r");
const buffer = Buffer.allocUnsafe(partBytes);
const hash = crypto.createHash("sha256");
let totalBytes = 0;
let part = 0;

try {
  while (true) {
    const bytesRead = fs.readSync(descriptor, buffer, 0, buffer.length, null);
    if (bytesRead <= 0) break;
    const chunk = buffer.subarray(0, bytesRead);
    hash.update(chunk);
    totalBytes += bytesRead;
    const name = `APEX_FORMULA_CURRENT.html.part${String(part).padStart(2, "0")}`;
    fs.writeFileSync(path.join(temporaryDirectory, name), chunk);
    part += 1;
  }
} finally {
  fs.closeSync(descriptor);
}

if (part < 1) throw new Error("Aucune partie n’a été créée.");
const digest = hash.digest("hex");
const gameVersion = `V${packageJson.version.split(".")[1]}`;
const manifest = {
  gameVersion,
  applicationVersion: packageJson.version,
  sourceName: `APEX_FORMULA_${gameVersion}_APPLICATION_INTERNAL.html`,
  assembledFile: "APEX_FORMULA_CURRENT.html",
  parts: part,
  partBytes,
  bytes: totalBytes,
  sha256: digest,
};

for (const name of fs.readdirSync(partsDirectory)) {
  if (/^APEX_FORMULA_CURRENT\.html\.part\d{2}$/.test(name)) {
    fs.unlinkSync(path.join(partsDirectory, name));
  }
}
for (const name of fs.readdirSync(temporaryDirectory).sort()) {
  fs.renameSync(
    path.join(temporaryDirectory, name),
    path.join(partsDirectory, name),
  );
}
fs.rmdirSync(temporaryDirectory);

const temporaryManifest = `${manifestPath}.new`;
fs.writeFileSync(temporaryManifest, `${JSON.stringify(manifest, null, 2)}\n`, "utf8");
fs.renameSync(temporaryManifest, manifestPath);
console.log(
  `${gameVersion} découpée en ${part} parties — ${totalBytes} octets — SHA-256 ${digest}`,
);
