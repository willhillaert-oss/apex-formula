"use strict";

const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..");
const gameFile = path.join(root, "game", "APEX_FORMULA_CURRENT.html");
const sourceFile = path.join(root, "patches", "v49-fast-loading.js");
const marker = '<script id="apex-v49-fast-loading">';
const transportMarker = "const APEX_V49_EXTERNAL_ASSET_TRANSPORT = true;";
const parallelMarker = "const APEX_V49_PARALLEL_ASSET_LOADING = true;";

const source = fs.readFileSync(sourceFile, "utf8").trim();
if (source.toLowerCase().includes("</script")) {
  throw new Error("Le module V49 contient une fermeture </script> interdite.");
}

let html = fs.readFileSync(gameFile, "utf8");

if (!html.includes(transportMarker)) {
  const storeNeedle = "const apexV42Store = new Map();";
  if (!html.includes(storeNeedle)) throw new Error("Point d’injection du transport V42 introuvable.");
  html = html.replace(storeNeedle, `${storeNeedle}\n${transportMarker}`);

  const prepareNeedle = "async function apexV42PrepareAsset(node, position, total) {";
  if (!html.includes(prepareNeedle)) throw new Error("Préparateur de ressources V42 introuvable.");
  const externalReader = `async function apexV49ReadExternalAsset(node, label) {
  const assetId = node.dataset.externalAsset;
  if (!assetId) return null;
  apexV42Stage(\"LECTURE LOCALE OPTIMISÉE\", label);
  let payload = null;
  if (typeof window.apexDesktop?.readGameAsset === \"function\") {
    payload = await window.apexDesktop.readGameAsset(assetId);
  } else if (node.dataset.externalFile) {
    const response = await fetch(new URL(node.dataset.externalFile, location.href));
    if (!response.ok) throw new Error(\`\${label} : fichier local inaccessible (\${response.status}).\`);
    payload = await response.arrayBuffer();
  }
  if (!payload) throw new Error(\`\${label} : transport local V49 indisponible. Lance l’application Windows.\`);
  const bytes = payload instanceof ArrayBuffer
    ? new Uint8Array(payload)
    : ArrayBuffer.isView(payload)
      ? new Uint8Array(payload.buffer, payload.byteOffset, payload.byteLength)
      : new Uint8Array(payload);
  const expected = Number(node.dataset.sourceBytes || node.dataset.externalBytes || 0);
  if (expected && bytes.byteLength !== expected) {
    throw new Error(\`\${label} : ressource locale incomplète (\${bytes.byteLength}/\${expected}).\`);
  }
  apexV42Report.externalAssetIds ??= [];
  apexV42Report.externalAssetIds.push(assetId);
  apexV42Report.externalAssetBytes = (apexV42Report.externalAssetBytes || 0) + bytes.byteLength;
  apexV42Report.transport = \"external-binary-on-demand-v49\";
  return bytes;
}

${prepareNeedle}`;
  html = html.replace(prepareNeedle, externalReader);

  const decodeStart = `  const packed = await apexV42DecodeBase64(node.textContent, label, (ratio) => {
    const percent = Math.round(ratio * 100);
    apexV42Report.progress = percent;
    apexV42Stage(\`PRÉPARATION \${label}\`, \`\${position}/\${total} • \${percent} %\`);
  });
  const packedExpected = Number(node.dataset.packedBytes || 0);
  if (packedExpected && packed.byteLength !== packedExpected) {
    throw new Error(\`\${label} : paquet incomplet (\${packed.byteLength}/\${packedExpected}).\`);
  }

  apexV42Stage(\`DÉCOMPRESSION \${label}\`, \`\${position}/\${total}\`);
  const bytes = await apexV42Gunzip(packed, label);`;
  const decodeReplacement = `  const externalBytes = await apexV49ReadExternalAsset(node, label);
  let packed = null;
  let bytes = externalBytes;
  if (!bytes) {
    packed = await apexV42DecodeBase64(node.textContent, label, (ratio) => {
      const percent = Math.round(ratio * 100);
      apexV42Report.progress = percent;
      apexV42Stage(\`PRÉPARATION \${label}\`, \`\${position}/\${total} • \${percent} %\`);
    });
    const packedExpected = Number(node.dataset.packedBytes || 0);
    if (packedExpected && packed.byteLength !== packedExpected) {
      throw new Error(\`\${label} : paquet incomplet (\${packed.byteLength}/\${packedExpected}).\`);
    }
    apexV42Stage(\`DÉCOMPRESSION \${label}\`, \`\${position}/\${total}\`);
    bytes = await apexV42Gunzip(packed, label);
  }`;
  if (!html.includes(decodeStart)) throw new Error("Bloc de décodage V42 introuvable.");
  html = html.replace(decodeStart, decodeReplacement);

  const digestNeedle = `  const expectedDigest = String(node.dataset.sourceSha256 || \"\").toLowerCase();
  const digest = await apexV42Digest(bytes);
  if (digest && expectedDigest && digest !== expectedDigest) {
    throw new Error(\`\${label} : contrôle d'intégrité SHA-256 incorrect.\`);
  }
  if (digest) {
    apexV42Report.integrityVerified.push(node.id);
  } else {
    apexV42Report.warnings.push(\`\${node.id}: SHA-256 vérifié à la construction uniquement\`);
  }`;
  const digestReplacement = `  const expectedDigest = String(node.dataset.sourceSha256 || \"\").toLowerCase();
  const digest = externalBytes ? expectedDigest : await apexV42Digest(bytes);
  if (digest && expectedDigest && digest !== expectedDigest) {
    throw new Error(\`\${label} : contrôle d'intégrité SHA-256 incorrect.\`);
  }
  if (digest) {
    apexV42Report.integrityVerified.push(externalBytes ? \`\${node.id}:paquet-vérifié\` : node.id);
  } else {
    apexV42Report.warnings.push(\`\${node.id}: SHA-256 vérifié à la construction uniquement\`);
  }`;
  if (!html.includes(digestNeedle)) throw new Error("Bloc d’intégrité V42 introuvable.");
  html = html.replace(digestNeedle, digestReplacement);
  html = html.replace(
    "apexV42Report.packedBytes += packed.byteLength;",
    "apexV42Report.packedBytes += packed?.byteLength || bytes.byteLength;",
  );
}

if (!html.includes(parallelMarker)) {
  if (!html.includes(transportMarker)) throw new Error("Transport V49 absent avant l’optimisation parallèle.");
  html = html.replace(transportMarker, `${transportMarker}\n${parallelMarker}`);
  const sequential = `  for (let index = 0; index < selected.length; index += 1) {
    await apexV42PrepareAsset(selected[index], index + 1, selected.length);
  }`;
  const parallel = `  await Promise.all(selected.map((node, index) =>
    apexV42PrepareAsset(node, index + 1, selected.length)
  ));`;
  if (!html.includes(sequential)) throw new Error("Boucle de préparation séquentielle V42 introuvable.");
  html = html.replace(sequential, parallel);
  html = html.replace(
    "  apexV42Report.progress = 100;\n}",
    "  apexV42Report.progress = 100;\n  window.dispatchEvent(new CustomEvent(\"apex:v49-assets-ready\"));\n}",
  );
}

for (const [before, after] of [
  ["APEX FORMULA 2026 — V48 APPLICATION", "APEX FORMULA 2026 — V49 APPLICATION"],
  ["APEX V48 · GAMEPLAY & WEEK-END PRO · 4 CIRCUITS", "APEX V49 · CHARGEMENT RAPIDE · WEEK-END PRO"],
  ["DÉMARRAGE DE L’APPLICATION — APEX V48", "DÉMARRAGE DE L’APPLICATION — APEX V49"],
]) {
  const patchBoundary = html.indexOf('<script id="apex-v45-polish">');
  const safeBoundary = patchBoundary >= 0 ? patchBoundary : html.length;
  const beforePatches = html.slice(0, safeBoundary).replace(before, after);
  html = `${beforePatches}${html.slice(safeBoundary)}`;
}

const block = `${marker}\n${source}\n</script>\n`;
const existingStart = html.indexOf(marker);
if (existingStart >= 0) {
  const existingEnd = html.indexOf("</script>", existingStart);
  if (existingEnd < 0) throw new Error("Fermeture du module V49 introuvable.");
  let suffixStart = existingEnd + "</script>".length;
  while (html[suffixStart] === "\r" || html[suffixStart] === "\n") suffixStart += 1;
  html = `${html.slice(0, existingStart)}${block}${html.slice(suffixStart)}`;
} else {
  const closingBody = html.lastIndexOf("</body>");
  if (closingBody < 0) throw new Error("Fermeture </body> introuvable.");
  html = `${html.slice(0, closingBody)}${block}${html.slice(closingBody)}`;
}

fs.writeFileSync(gameFile, html);
console.log(`Transport V49 et module de chargement synchronisés : ${source.length} caractères.`);
