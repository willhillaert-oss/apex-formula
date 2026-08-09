"use strict";

const fs = require("fs");
const path = require("path");
const esbuild = require("esbuild");

const root = path.resolve(__dirname, "..");
const entry = path.join(__dirname, "v5213-worker-entry.js");
const output = path.join(root, "game", "apex-physics-v5213-worker.js");
fs.mkdirSync(path.dirname(output), { recursive: true });

esbuild.buildSync({
  entryPoints: [entry],
  bundle: true,
  format: "iife",
  platform: "browser",
  target: "es2020",
  minify: true,
  legalComments: "none",
  outfile: output,
  banner: { js: "/* APEX FORMULA V52.13 — cannon-es worker bundle; generated offline. */" },
});

const bytes = fs.statSync(output).size;
if (bytes < 20_000 || bytes > 2_000_000) {
  throw new Error(`Bundle Cannon-es inattendu : ${bytes} octets.`);
}
console.log(`Worker Cannon-es V52.13 construit : ${bytes} octets.`);
