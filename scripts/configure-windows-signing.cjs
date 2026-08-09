"use strict";

const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..");
const packagePath = path.join(root, "package.json");
const provenancePath = path.join(root, "assets", "build-provenance.json");
const TIMESTAMP_SERVER = "http://timestamp.digicert.com";

function cleanPublisher(value) {
  const publisher = String(value || "").trim();
  if (publisher.length < 2 || publisher.length > 160) {
    throw new Error("WINDOWS_PUBLISHER_NAME doit contenir le nom exact du certificat (CN).");
  }
  if (/[\r\n<>]/.test(publisher) || /^(?:unknown|inconnu|test|publisher|éditeur)$/i.test(publisher)) {
    throw new Error("WINDOWS_PUBLISHER_NAME contient une valeur non fiable.");
  }
  return publisher;
}

function configurePackage(packageJson, publisher) {
  const configured = JSON.parse(JSON.stringify(packageJson));
  configured.author = { name: publisher };
  configured.build = configured.build || {};
  configured.build.forceCodeSigning = true;
  configured.build.copyright = `Copyright © 2026 ${publisher}`;
  configured.build.win = configured.build.win || {};
  configured.build.win.executableName = "APEX FORMULA 2026";
  configured.build.win.requestedExecutionLevel = "asInvoker";
  configured.build.win.verifyUpdateCodeSignature = true;
  configured.build.win.legalTrademarks = "APEX FORMULA";
  configured.build.win.signtoolOptions = {
    ...(configured.build.win.signtoolOptions || {}),
    publisherName: publisher,
    signingHashAlgorithms: ["sha256"],
    rfc3161TimeStampServer: TIMESTAMP_SERVER,
  };
  return configured;
}

function buildProvenance(packageJson, publisher, environment = process.env) {
  return {
    schemaVersion: 1,
    product: packageJson.build?.productName || "APEX FORMULA 2026",
    version: packageJson.version,
    publisher,
    repository: String(environment.GITHUB_REPOSITORY || "local").trim(),
    commit: String(environment.GITHUB_SHA || "local").trim(),
    workflowRunId: String(environment.GITHUB_RUN_ID || "local").trim(),
    workflowRunAttempt: String(environment.GITHUB_RUN_ATTEMPT || "1").trim(),
    buildPlatform: "windows-x64",
    distribution: "github-release",
    authenticode: {
      required: true,
      digest: "SHA256",
      timestamp: "RFC3161",
      expectedPublisher: publisher,
    },
  };
}

function requireSigningEnvironment(environment = process.env) {
  const publisher = cleanPublisher(environment.WINDOWS_PUBLISHER_NAME);
  if (!String(environment.WIN_CSC_LINK || "").trim()) {
    throw new Error("Secret GitHub WIN_CSC_LINK absent : aucun exécutable non signé ne sera publié.");
  }
  if (!String(environment.WIN_CSC_KEY_PASSWORD || "").trim()) {
    throw new Error("Secret GitHub WIN_CSC_KEY_PASSWORD absent : impossible d’ouvrir le certificat.");
  }
  return publisher;
}

function run(environment = process.env) {
  const publisher = requireSigningEnvironment(environment);
  const packageJson = JSON.parse(fs.readFileSync(packagePath, "utf8"));
  const configured = configurePackage(packageJson, publisher);
  const provenance = buildProvenance(configured, publisher, environment);
  fs.writeFileSync(packagePath, `${JSON.stringify(configured, null, 2)}\n`, "utf8");
  fs.writeFileSync(provenancePath, `${JSON.stringify(provenance, null, 2)}\n`, "utf8");
  console.log(`Signature Windows obligatoire configurée pour l’éditeur « ${publisher} ».`);
  console.log(`Provenance liée au commit ${provenance.commit}.`);
  return { packageJson: configured, provenance };
}

if (require.main === module) {
  try { run(); }
  catch (error) {
    console.error(`ERREUR SIGNATURE : ${error.message}`);
    process.exit(1);
  }
}

module.exports = {
  TIMESTAMP_SERVER,
  cleanPublisher,
  configurePackage,
  buildProvenance,
  requireSigningEnvironment,
  run,
};
