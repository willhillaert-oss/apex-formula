"use strict";

const fs = require("fs");
const path = require("path");
const vm = require("vm");
const signing = require("./configure-windows-signing.cjs");

const root = path.resolve(__dirname, "..");
const read = (relative) => fs.readFileSync(path.join(root, relative), "utf8");
const packageJson = JSON.parse(read("package.json"));
const provenance = JSON.parse(read("assets/build-provenance.json"));
const workflow = read(".github/workflows/build-windows.yml");
const verifier = read("scripts/verify-windows-signature.ps1");
const configurator = read("scripts/configure-windows-signing.cjs");
const publisherResolver = read("scripts/resolve-windows-publisher.ps1");
const gitignore = read(".gitignore");
const failures = [];
const expect = (condition, message) => { if (!condition) failures.push(message); };

try { new vm.Script(configurator, { filename: "configure-windows-signing.cjs" }); }
catch (error) { failures.push(`Syntaxe du configurateur de signature invalide : ${error.message}`); }

expect(packageJson.version === "0.52.16", `La version attendue est 0.52.16, trouvée ${packageJson.version}.`);
expect(packageJson.scripts?.["configure:signing"] === "node scripts/configure-windows-signing.cjs", "Le configurateur de signature n’est pas déclaré.");
expect(packageJson.scripts?.["test:v52.16"] === "node scripts/test-v5216.cjs", "Le test V52.16 n’est pas déclaré.");
expect(packageJson.scripts?.["dist:win"]?.includes("npm run configure:signing"), "La construction Windows ne rend pas la signature obligatoire.");
expect(packageJson.scripts?.["dist:win"]?.includes("npm run test:v52.16"), "Le test V52.16 n’est pas exécuté avant la construction.");
expect(packageJson.build?.forceCodeSigning === true, "electron-builder doit refuser tout exécutable non signé.");
expect(packageJson.build?.win?.executableName === "APEX FORMULA 2026", "Le nom stable de l’exécutable Windows est absent.");
expect(packageJson.build?.win?.requestedExecutionLevel === "asInvoker", "L’application ne doit pas demander de droits administrateur inutiles.");
expect(packageJson.build?.win?.verifyUpdateCodeSignature === true, "La signature des mises à jour n’est pas vérifiée.");
expect(packageJson.build?.win?.signtoolOptions?.signingHashAlgorithms?.length === 1 && packageJson.build.win.signtoolOptions.signingHashAlgorithms[0] === "sha256", "La signature SHA-256 unique n’est pas configurée.");
expect(packageJson.build?.win?.signtoolOptions?.rfc3161TimeStampServer === signing.TIMESTAMP_SERVER, "Le serveur d’horodatage RFC3161 n’est pas configuré.");
expect(packageJson.build?.extraResources?.some((entry) => entry.from === "assets/build-provenance.json" && entry.to === "build-provenance.json"), "La provenance n’est pas intégrée à l’application.");

expect(provenance.version === "0.52.16", "Le manifeste de provenance n’utilise pas la version V52.16.");
expect(provenance.authenticode?.required === true, "Le manifeste n’impose pas Authenticode.");
expect(provenance.authenticode?.digest === "SHA256" && provenance.authenticode?.timestamp === "RFC3161", "Le manifeste de provenance ne décrit pas SHA-256/RFC3161.");

for (const marker of [
  "actions/checkout@v6",
  "actions/setup-node@v6",
  "actions/attest@v4",
  "id-token: write",
  "attestations: write",
  "vars.WINDOWS_PUBLISHER_NAME",
  "secrets.WIN_CSC_LINK",
  "secrets.WIN_CSC_KEY_PASSWORD",
  "scripts/resolve-windows-publisher.ps1",
  "node scripts/configure-windows-signing.cjs",
  "scripts/verify-windows-signature.ps1",
  "dist/SIGNATURES.txt",
  "dist/SHA256SUMS.txt",
  "dist/BUILD-PROVENANCE.json",
]) {
  expect(workflow.includes(marker), `Workflow incomplet : ${marker} est absent.`);
}
const configureIndex = workflow.indexOf("Configurer l’éditeur Windows vérifié");
const resolveIndex = workflow.indexOf("Détecter l’éditeur depuis le certificat Windows");
const buildIndex = workflow.indexOf("Construire l’installateur Windows signé");
const verifyIndex = workflow.indexOf("Vérifier la signature, l’éditeur et l’horodatage");
const attestIndex = workflow.indexOf("Attester la provenance GitHub");
const releaseIndex = workflow.indexOf("Créer la version téléchargeable");
expect(resolveIndex >= 0 && resolveIndex < configureIndex, "Le CN du certificat doit être détecté avant de configurer l’éditeur.");
expect(configureIndex >= 0 && configureIndex < buildIndex, "L’éditeur doit être configuré avant la construction.");
expect(buildIndex < verifyIndex && verifyIndex < attestIndex && attestIndex < releaseIndex, "La publication doit avoir lieu après signature, vérification et attestation.");

for (const marker of [
  "Get-AuthenticodeSignature",
  "SignatureStatus]::Valid",
  "SignerCertificate.GetNameInfo",
  "-cne $ExpectedPublisher",
  "TimeStamperCertificate",
  "Get-FileHash -Algorithm SHA256",
  "BUILD-PROVENANCE.json",
]) {
  expect(verifier.includes(marker), `Vérification Authenticode incomplète : ${marker} est absent.`);
}
expect(!/Set-ExecutionPolicy|Unblock-File|Bypass/i.test(verifier), "Le contrôle ne doit pas contourner les protections Windows.");
for (const marker of [
  "WIN_CSC_LINK",
  "WIN_CSC_KEY_PASSWORD",
  "FromBase64String",
  "EphemeralKeySet",
  "HasPrivateKey",
  "1.3.6.1.5.5.7.3.3",
  "GetNameInfo",
  "GITHUB_ENV",
]) {
  expect(publisherResolver.includes(marker), `Détection automatique du certificat incomplète : ${marker} est absent.`);
}
expect(!/Set-ExecutionPolicy|Unblock-File|Bypass/i.test(publisherResolver), "La détection du certificat ne doit pas contourner Windows.");
for (const extension of ["*.pfx", "*.p12", "*.pem", "*.key"]) {
  expect(gitignore.includes(extension), `Le secret ${extension} doit être exclu de Git.`);
}

try {
  expect(signing.cleanPublisher("APEX Formula Studio") === "APEX Formula Studio", "Le nom d’éditeur valide est altéré.");
  let rejected = false;
  try { signing.cleanPublisher("unknown"); } catch { rejected = true; }
  expect(rejected, "Un nom d’éditeur générique doit être refusé.");

  const configured = signing.configurePackage(packageJson, "APEX Formula Studio");
  expect(configured.author?.name === "APEX Formula Studio", "L’éditeur n’est pas injecté dans les métadonnées.");
  expect(configured.build?.win?.signtoolOptions?.publisherName === "APEX Formula Studio", "Le CN exact du certificat n’est pas injecté.");
  expect(configured.build?.forceCodeSigning === true, "La configuration dynamique peut désactiver la signature.");
  expect(packageJson.build?.win?.signtoolOptions?.publisherName === undefined, "Le configurateur modifie son entrée au lieu de produire une copie.");

  let missingSecretRejected = false;
  try { signing.requireSigningEnvironment({ WINDOWS_PUBLISHER_NAME: "APEX Formula Studio" }); }
  catch { missingSecretRejected = true; }
  expect(missingSecretRejected, "Une construction sans certificat doit être refusée.");
  expect(signing.requireSigningEnvironment({
    WINDOWS_PUBLISHER_NAME: "APEX Formula Studio",
    WIN_CSC_LINK: "base64-placeholder",
    WIN_CSC_KEY_PASSWORD: "secret-placeholder",
  }) === "APEX Formula Studio", "Un environnement de signature complet est rejeté.");

  const generated = signing.buildProvenance(configured, "APEX Formula Studio", {
    GITHUB_REPOSITORY: "william/apex-formula",
    GITHUB_SHA: "0123456789abcdef",
    GITHUB_RUN_ID: "42",
    GITHUB_RUN_ATTEMPT: "2",
  });
  expect(generated.publisher === "APEX Formula Studio" && generated.commit === "0123456789abcdef", "La provenance ne relie pas correctement l’éditeur et le commit.");
  expect(generated.authenticode?.expectedPublisher === "APEX Formula Studio", "La provenance ne fixe pas l’éditeur Authenticode attendu.");
} catch (error) {
  failures.push(`Le test fonctionnel de signature a échoué : ${error.stack || error.message}`);
}

if (failures.length) {
  console.error(failures.map((failure) => `ERREUR : ${failure}`).join("\n"));
  process.exit(1);
}
console.log("V52.16 validée : signature Authenticode obligatoire, éditeur exact, horodatage, SHA-256 et provenance GitHub.");
