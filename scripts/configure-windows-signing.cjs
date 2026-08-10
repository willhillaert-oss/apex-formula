"use strict";

const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..");
const packagePath = path.join(root, "package.json");
const provenancePath = path.join(root, "assets", "build-provenance.json");
const TIMESTAMP_SERVER = "http://timestamp.digicert.com";
const DEFAULT_AUTHOR = "William";

function hasValue(value) {
  return Boolean(String(value || "").trim());
}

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

function detectSigningMode(environment = process.env) {
  const hasCertificate = hasValue(environment.WIN_CSC_LINK);
  const hasPassword = hasValue(environment.WIN_CSC_KEY_PASSWORD);
  if (hasCertificate !== hasPassword) {
    throw new Error(
      "Configuration de signature incomplète : WIN_CSC_LINK et WIN_CSC_KEY_PASSWORD doivent être fournis ensemble, ou tous les deux absents."
    );
  }
  return hasCertificate ? "signed" : "unsigned";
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

function configureUnsignedPackage(packageJson) {
  const configured = JSON.parse(JSON.stringify(packageJson));
  const currentAuthor = typeof configured.author === "string"
    ? configured.author.trim()
    : String(configured.author?.name || "").trim();
  const author = !currentAuthor || currentAuthor === "CONFIGURE_PAR_GITHUB_ACTIONS"
    ? DEFAULT_AUTHOR
    : currentAuthor;
  configured.author = { name: author };
  configured.build = configured.build || {};
  configured.build.forceCodeSigning = false;
  configured.build.copyright = `Copyright © 2026 ${author}`;
  configured.build.win = configured.build.win || {};
  configured.build.win.executableName = "APEX FORMULA 2026";
  configured.build.win.requestedExecutionLevel = "asInvoker";
  configured.build.win.verifyUpdateCodeSignature = false;
  configured.build.win.legalTrademarks = "APEX FORMULA";
  delete configured.build.win.signtoolOptions;
  return configured;
}

function buildProvenance(packageJson, publisher, environment = process.env, signed = true) {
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
      required: signed,
      status: signed ? "signed" : "unsigned",
      digest: signed ? "SHA256" : null,
      timestamp: signed ? "RFC3161" : null,
      expectedPublisher: signed ? publisher : null,
    },
  };
}

function requireSigningEnvironment(environment = process.env) {
  if (detectSigningMode(environment) !== "signed") {
    throw new Error("Aucun certificat Windows n’est configuré.");
  }
  return cleanPublisher(environment.WINDOWS_PUBLISHER_NAME);
}

function run(environment = process.env) {
  const mode = detectSigningMode(environment);
  const packageJson = JSON.parse(fs.readFileSync(packagePath, "utf8"));
  let configured;
  let publisher;

  if (mode === "signed") {
    publisher = requireSigningEnvironment(environment);
    configured = configurePackage(packageJson, publisher);
  } else {
    configured = configureUnsignedPackage(packageJson);
    publisher = `${configured.author.name} (métadonnée non vérifiée)`;
  }

  const provenance = buildProvenance(configured, publisher, environment, mode === "signed");
  fs.writeFileSync(packagePath, `${JSON.stringify(configured, null, 2)}\n`, "utf8");
  fs.writeFileSync(provenancePath, `${JSON.stringify(provenance, null, 2)}\n`, "utf8");

  if (mode === "signed") {
    console.log(`Mode SIGNÉ : certificat configuré pour l’éditeur « ${publisher} ».`);
  } else {
    console.log("Mode COMPATIBLE : aucun certificat fourni, construction non signée autorisée comme dans les anciennes versions.");
  }
  console.log(`Provenance liée au commit ${provenance.commit}.`);
  return { mode, packageJson: configured, provenance };
}

if (require.main === module) {
  try { run(); }
  catch (error) {
    console.error(`ERREUR CONFIGURATION WINDOWS : ${error.message}`);
    process.exit(1);
  }
}

module.exports = {
  TIMESTAMP_SERVER,
  DEFAULT_AUTHOR,
  cleanPublisher,
  detectSigningMode,
  configurePackage,
  configureUnsignedPackage,
  buildProvenance,
  requireSigningEnvironment,
  run,
};
