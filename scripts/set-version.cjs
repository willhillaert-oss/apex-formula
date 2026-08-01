"use strict";

const fs = require("fs");
const path = require("path");

const version = String(process.argv[2] || "").trim().replace(/^v/i, "");
if (!/^\d+\.\d+\.\d+$/.test(version)) {
  console.error("Utilise une version au format 0.46.0.");
  process.exit(1);
}

const packagePath = path.resolve(__dirname, "..", "package.json");
const packageLockPath = path.resolve(__dirname, "..", "package-lock.json");
const packageJson = JSON.parse(fs.readFileSync(packagePath, "utf8"));
packageJson.version = version;
fs.writeFileSync(packagePath, `${JSON.stringify(packageJson, null, 2)}\n`, "utf8");

if (fs.existsSync(packageLockPath)) {
  const packageLock = JSON.parse(fs.readFileSync(packageLockPath, "utf8"));
  packageLock.version = version;
  if (packageLock.packages?.[""]) packageLock.packages[""].version = version;
  fs.writeFileSync(packageLockPath, `${JSON.stringify(packageLock, null, 2)}\n`, "utf8");
}

console.log(`Version de construction : ${version}.`);
