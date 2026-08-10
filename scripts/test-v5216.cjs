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
catch (error) { failures.push(`Syntaxe du configurateur Windows invalide : ${error.message}`); }

expect(packageJson.version === "0.52.16", `La version attendue est 0.52.16, trouvée ${packageJson.version}.`);
expect(packageJson.scripts?.["configure:signing"] === "node scripts/configure-windows-signing.cjs", "Le configurateur Windows n’est pas déclaré.");
expect(packageJson.scripts?.["test:v52.16"] === "node scripts/test-v5216.cjs", "Le test V52.16 n’est pas déclaré.");
expect(packageJson.scripts?.["dist:win"]?.includes("npm run configure:signing"), "La construction Windows n’exécute pas la détection automatique de signature.");
expect(packageJson.scripts?.["dist:win"]?.includes("npm run test:v52.16"), "Le test V52.16 n’est pas exécuté avant la construction.");
expect(packageJson.build?.forceCodeSigning === false, "La configuration du dépôt doit pouvoir construire sans certificat, comme les anciennes versions.");
expect(packageJson.build?.win?.executableName === "APEX FORMULA 2026", "Le nom stable de l’exécutable Windows est absent.");
expect(packageJson.build?.win?.requestedExecutionLevel === "asInvoker", "L’application ne doit pas demander de droits administrateur inutiles.");
expect(packageJson.build?.win?.verifyUpdateCodeSignature === false, "La base non signée ne doit pas prétendre vérifier une signature absente.");
expect(packageJson.build?.win?.signtoolOptions === undefined, "La base non signée contient encore une configuration de certificat.");
expect(packageJson.build?.extraResources?.some((entry) => entry.from === "assets/build-provenance.json" && entry.to === "build-provenance.json"), "La provenance n’est pas intégrée à l’application.");

expect(provenance.version === "0.52.16", "Le manifeste de provenance n’utilise pas la version V52.16.");
expect(provenance.authenticode?.required === false, "Le manifeste de base exige encore un certificat absent.");
expect(provenance.authenticode?.status === "unsigned", "Le manifeste de base ne signale pas clairement le mode non signé.");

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
  "APEX_SIGNING_MODE == 'signed'",
  "APEX_SIGNING_MODE == 'unsigned'",
  "dist/SIGNATURES.txt",
  "dist/SHA256SUMS.txt",
  "dist/BUILD-PROVENANCE.json",
  "dist/BUILD-STATUS.txt",
]) {
  expect(workflow.includes(marker), `Workflow automatique incomplet : ${marker} est absent.`);
}
const prepareIndex = workflow.indexOf("Préparer la signature Windows en mode automatique");
const configureIndex = workflow.indexOf("Configurer la construction Windows");
const buildIndex = workflow.indexOf("Construire l’installateur Windows");
const verifyIndex = workflow.indexOf("Vérifier la signature, l’éditeur et l’horodatage");
const integrityIndex = workflow.indexOf("Créer les contrôles d’intégrité de la version non signée");
const attestIndex = workflow.indexOf("Attester la provenance GitHub");
const releaseIndex = workflow.indexOf("Créer la version téléchargeable");
expect(prepareIndex >= 0 && prepareIndex < configureIndex, "Le mode de signature doit être détecté avant la configuration.");
expect(configureIndex >= 0 && configureIndex < buildIndex, "La construction Windows doit être configurée avant son lancement.");
expect(buildIndex < verifyIndex && buildIndex < integrityIndex, "Les contrôles Windows doivent avoir lieu après la construction.");
expect(verifyIndex < attestIndex && integrityIndex < attestIndex && attestIndex < releaseIndex, "La Release doit être créée après les contrôles et l’attestation.");

for (const marker of [
  "Get-AuthenticodeSignature",
  "SignatureStatus]::Valid",
  "SignerCertificate.GetNameInfo",
  "-cne $ExpectedPublisher",
  "TimeStamperCertificate",
  "Get-FileHash -Algorithm SHA256",
  "BUILD-PROVENANCE.json",
  "BUILD-STATUS.txt",
]) {
  expect(verifier.includes(marker), `Vérification Authenticode incomplète : ${marker} est absent.`);
}
expect(!/Set-ExecutionPolicy|Unblock-File|Bypass/i.test(verifier), "Le contrôle ne doit pas contourner les protections Windows.");
for (const marker of [
  "WIN_CSC_LINK",
  "WIN_CSC_KEY_PASSWORD",
  "APEX_SIGNING_MODE",
  'Value "unsigned"',
  "exit 0",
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
  expect(signing.detectSigningMode({}) === "unsigned", "L’absence complète de certificat doit activer le mode compatible.");
  expect(signing.detectSigningMode({ WIN_CSC_LINK: "cert", WIN_CSC_KEY_PASSWORD: "secret" }) === "signed", "Un certificat complet n’active pas le mode signé.");
  let partialRejected = false;
  try { signing.detectSigningMode({ WIN_CSC_LINK: "cert" }); } catch { partialRejected = true; }
  expect(partialRejected, "Une configuration de certificat partielle doit être refusée.");

  expect(signing.cleanPublisher("APEX Formula Studio") === "APEX Formula Studio", "Le nom d’éditeur valide est altéré.");
  let genericRejected = false;
  try { signing.cleanPublisher("unknown"); } catch { genericRejected = true; }
  expect(genericRejected, "Un nom d’éditeur générique doit être refusé.");

  const unsigned = signing.configureUnsignedPackage(packageJson);
  expect(unsigned.author?.name === "William", "Le mode compatible ne conserve pas l’auteur du jeu.");
  expect(unsigned.build?.forceCodeSigning === false, "Le mode compatible exige encore un certificat.");
  expect(unsigned.build?.win?.verifyUpdateCodeSignature === false, "Le mode compatible annonce une vérification de signature absente.");
  expect(unsigned.build?.win?.signtoolOptions === undefined, "Le mode compatible conserve des options de certificat.");

  const configured = signing.configurePackage(packageJson, "APEX Formula Studio");
  expect(configured.author?.name === "APEX Formula Studio", "L’éditeur signé n’est pas injecté dans les métadonnées.");
  expect(configured.build?.win?.signtoolOptions?.publisherName === "APEX Formula Studio", "Le CN exact du certificat n’est pas injecté.");
  expect(configured.build?.forceCodeSigning === true, "Le mode signé n’impose pas la signature.");
  expect(packageJson.build?.win?.signtoolOptions === undefined, "Le configurateur modifie son entrée au lieu de produire une copie.");

  let missingSecretRejected = false;
  try { signing.requireSigningEnvironment({ WINDOWS_PUBLISHER_NAME: "APEX Formula Studio" }); }
  catch { missingSecretRejected = true; }
  expect(missingSecretRejected, "Le mode explicitement signé doit refuser un certificat absent.");
  expect(signing.requireSigningEnvironment({
    WINDOWS_PUBLISHER_NAME: "APEX Formula Studio",
    WIN_CSC_LINK: "base64-placeholder",
    WIN_CSC_KEY_PASSWORD: "secret-placeholder",
  }) === "APEX Formula Studio", "Un environnement de signature complet est rejeté.");

  const signedProvenance = signing.buildProvenance(configured, "APEX Formula Studio", {
    GITHUB_REPOSITORY: "william/apex-formula",
    GITHUB_SHA: "0123456789abcdef",
    GITHUB_RUN_ID: "42",
    GITHUB_RUN_ATTEMPT: "2",
  }, true);
  expect(signedProvenance.authenticode?.required === true && signedProvenance.authenticode?.status === "signed", "La provenance signée est incorrecte.");
  const unsignedProvenance = signing.buildProvenance(unsigned, "William (métadonnée non vérifiée)", {}, false);
  expect(unsignedProvenance.authenticode?.required === false && unsignedProvenance.authenticode?.status === "unsigned", "La provenance non signée est incorrecte.");
} catch (error) {
  failures.push(`Le test fonctionnel Windows a échoué : ${error.stack || error.message}`);
}

if (failures.length) {
  console.error(failures.map((failure) => `ERREUR : ${failure}`).join("\n"));
  process.exit(1);
}
console.log("V52.16 validée : construction automatique sans certificat, signature stricte lorsqu’un certificat complet est fourni, intégrité et provenance GitHub.");
