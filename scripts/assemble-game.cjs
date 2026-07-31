"use strict";

const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const root = path.resolve(__dirname, "..");
const partsDirectory = path.join(root, "game-parts");
const gameDirectory = path.join(root, "game");
const manifestPath = path.join(partsDirectory, "manifest.json");
const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
const target = path.join(gameDirectory, manifest.assembledFile);
const temporary = `${target}.assembling`;

function fail(message) {
  console.error(`ERREUR : ${message}`);
  process.exit(1);
}

async function assemble() {
  const parts = fs.readdirSync(partsDirectory)
    .filter((name) => /^APEX_FORMULA_CURRENT\.html\.part\d{2}$/.test(name))
    .sort();
  if (parts.length !== manifest.parts) {
    fail(`${manifest.parts} parties attendues, ${parts.length} trouvées.`);
  }

  fs.mkdirSync(gameDirectory, { recursive: true });
  if (fs.existsSync(temporary)) fs.unlinkSync(temporary);
  const output = fs.createWriteStream(temporary, { flags: "wx" });
  const hash = crypto.createHash("sha256");
  let bytes = 0;

  for (const name of parts) {
    const source = path.join(partsDirectory, name);
    await new Promise((resolve, reject) => {
      const input = fs.createReadStream(source);
      input.on("data", (chunk) => {
        bytes += chunk.length;
        hash.update(chunk);
      });
      input.on("error", reject);
      input.on("end", resolve);
      input.pipe(output, { end: false });
    });
  }

  await new Promise((resolve, reject) => {
    output.on("error", reject);
    output.end(resolve);
  });

  const digest = hash.digest("hex");
  if (bytes !== manifest.bytes || digest !== manifest.sha256) {
    fs.unlinkSync(temporary);
    fail(`Le jeu reconstitué est invalide (${bytes} octets, SHA-256 ${digest}).`);
  }
  if (fs.existsSync(target)) fs.unlinkSync(target);
  fs.renameSync(temporary, target);
  console.log(`Jeu reconstitué : ${path.relative(root, target)} (${bytes} octets).`);
}

assemble().catch((error) => fail(error.stack || error.message || String(error)));
