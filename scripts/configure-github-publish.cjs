"use strict";

const fs = require("fs");
const path = require("path");

const repository = String(process.env.GITHUB_REPOSITORY || "");
const [owner, repo] = repository.split("/");
if (!owner || !repo) {
  console.error("GITHUB_REPOSITORY est absent. Ce script doit être lancé par GitHub Actions.");
  process.exit(1);
}

const packagePath = path.resolve(__dirname, "..", "package.json");
const packageJson = JSON.parse(fs.readFileSync(packagePath, "utf8"));
packageJson.build.publish = [{
  provider: "github",
  owner,
  repo,
  releaseType: "release"
}];
fs.writeFileSync(packagePath, `${JSON.stringify(packageJson, null, 2)}\n`, "utf8");
console.log(`Canal de mise à jour configuré pour ${owner}/${repo}.`);
