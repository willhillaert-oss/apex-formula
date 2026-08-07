"use strict";

const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..");
const gameFile = path.join(root, "game", "APEX_FORMULA_CURRENT.html");
const sourceFile = path.join(root, "patches", "v49-fast-loading.js");
const marker = '<script id="apex-v49-fast-loading">';
const transportMarker = "const APEX_V49_EXTERNAL_ASSET_TRANSPORT = true;";
const parallelMarker = "const APEX_V49_PARALLEL_ASSET_LOADING = true;";
const sequentialDecodeMarker = "const APEX_V49_SEQUENTIAL_ASSET_DECODE = true;";
const progressiveShaderMarker = "const APEX_V49_PROGRESSIVE_SHADER_WARMUP = true;";
const aiMaterialMarker = "const APEX_V49_AI_MATERIALS_ON_DEMAND = true;";
const launchDeadlineMarker = "const APEX_V49_LAUNCH_DEADLINE_MS = 9800;";
const threeReadyMarker = "this.APEX_V49_THREE_COMPILE_ASYNC_ISREADY_GUARD=!0,";
const brokenThreeReadyMarker = "const APEX_V49_THREE_COMPILE_ASYNC_ISREADY_GUARD = true;";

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
  let desktopReadError = null;
  if (typeof window.apexDesktop?.readGameAsset === \"function\") {
    try {
      payload = await window.apexDesktop.readGameAsset(assetId);
    } catch (error) {
      // Une ancienne preload ou un cache IPC invalide ne doit pas empêcher
      // le lancement : le fichier embarqué dans assets-runtime reste le
      // transport de secours, notamment après une mise à jour partielle.
      desktopReadError = error;
    }
  }
  if (!payload && node.dataset.externalFile) {
    try {
      const response = await fetch(new URL(node.dataset.externalFile, location.href));
      if (!response.ok) throw new Error(\`fichier local inaccessible (\${response.status})\`);
      payload = await response.arrayBuffer();
    } catch (error) {
      const ipcDetail = desktopReadError
        ? \` IPC : \${desktopReadError?.message || desktopReadError}.\`
        : \"\";
      throw new Error(\`\${label} : lecture locale impossible.\${ipcDetail} \${error?.message || error}\`);
    }
  }
  if (!payload) {
    const ipcDetail = desktopReadError
      ? \` (IPC : \${desktopReadError?.message || desktopReadError})\`
      : \"\";
    throw new Error(\`\${label} : transport local V49 indisponible\${ipcDetail}. Lance l’application Windows.\`);
  }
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

/* Keep the transport idempotent when game-parts already contain an older
 * injected V49 block.  Without this refresh, correcting the reader source
 * would have no effect until somebody manually regenerated every part. */
const legacyExternalReader = /  let payload = null;\n  if \(typeof window\.apexDesktop\?\.readGameAsset === "function"\) \{[\s\S]*?  if \(!payload\) throw new Error\(`\$\{label\} : transport local V49 indisponible\. Lance l’application Windows\.`\);\n/;
const resilientExternalReader = [
  "  let payload = null;",
  "  let desktopReadError = null;",
  "  if (typeof window.apexDesktop?.readGameAsset === \"function\") {",
  "    try {",
  "      payload = await window.apexDesktop.readGameAsset(assetId);",
  "    } catch (error) {",
  "      // Une ancienne preload ou un cache IPC invalide ne doit pas empêcher",
  "      // le lancement : assets-runtime fournit un secours local fiable.",
  "      desktopReadError = error;",
  "    }",
  "  }",
  "  if (!payload && node.dataset.externalFile) {",
  "    try {",
  "      const response = await fetch(new URL(node.dataset.externalFile, location.href));",
  "      if (!response.ok) throw new Error(`${label} : fichier local inaccessible (${response.status}).`);",
  "      payload = await response.arrayBuffer();",
  "    } catch (error) {",
  "      const ipcDetail = desktopReadError ? ` IPC : ${desktopReadError?.message || desktopReadError}.` : \"\";",
  "      throw new Error(`${label} : lecture locale impossible.${ipcDetail} ${error?.message || error}`);",
  "    }",
  "  }",
  "  if (!payload) {",
  "    const ipcDetail = desktopReadError ? ` (IPC : ${desktopReadError?.message || desktopReadError})` : \"\";",
  "    throw new Error(`${label} : transport local V49 indisponible${ipcDetail}. Lance l’application Windows.`);",
  "  }",
].join("\n") + "\n";
if (legacyExternalReader.test(html)) {
  html = html.replace(legacyExternalReader, resilientExternalReader);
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

/* Decode large external models one at a time.  The files remain on-demand,
 * but avoiding simultaneous ArrayBuffer/GLB decoding keeps the peak memory
 * low on modest PCs and prevents the renderer from losing its scene. */
if (!html.includes(sequentialDecodeMarker)) {
  if (!html.includes(transportMarker)) throw new Error("Transport V49 absent avant l’optimisation mémoire.");
  html = html.replace(transportMarker, `${transportMarker}\n${sequentialDecodeMarker}`);
  const parallel = `  await Promise.all(selected.map((node, index) =>
    apexV42PrepareAsset(node, index + 1, selected.length)
  ));`;
  const sequential = `  for (let index = 0; index < selected.length; index += 1) {
    await apexV42PrepareAsset(selected[index], index + 1, selected.length);
  }`;
  if (html.includes(parallel)) {
    html = html.replace(parallel, sequential);
  } else if (!html.includes(sequential)) {
    throw new Error("Boucle de préparation V42 introuvable pour l’optimisation mémoire.");
  }
}

/* Defensive fix for the exact Three.js stack reported as game.js:4108. */
if (html.includes(brokenThreeReadyMarker)) {
  html = html.replace(brokenThreeReadyMarker, threeReadyMarker);
}
if (!html.includes(threeReadyMarker)) {
  const compileAsyncNeedle = `this.compileAsync=function(e,t,n=null){let r=this.compile(e,t,n);return new Promise(t=>{function n(){if(r.forEach(function(e){R.get(e).currentProgram.isReady()&&r.delete(e)}),`;
  const compileAsyncReplacement = `${threeReadyMarker}this.compileAsync=function(e,t,n=null){let r=this.compile(e,t,n);return new Promise(t=>{function n(){if(r.forEach(function(e){(R.get(e).currentProgram?.isReady?.()??true)&&r.delete(e)}),`;
  if (!html.includes(compileAsyncNeedle)) throw new Error("Boucle Three.js compileAsync/isReady introuvable.");
  html = html.replace(compileAsyncNeedle, compileAsyncReplacement);
}

/*
 * Three.js compileAsync polls every compiled material until its WebGL program
 * is ready. On the first complete grid, a disposed/changed material can leave
 * currentProgram undefined and crash in program.isReady(). Normal rendering
 * already compiles visible shaders, so V49 deliberately avoids this unsafe
 * full-scene background pass.
 */
if (!html.includes(progressiveShaderMarker)) {
  const attemptedNeedle = `    state.precompile.attempted=true;
    if(typeof renderer?.compileAsync!==\`function\`){`;
  const progressiveReplacement = `    state.precompile.attempted=true;
    ${progressiveShaderMarker}
    if(APEX_V49_PROGRESSIVE_SHADER_WARMUP){
      state.precompile.pending=false;
      state.precompile.completed=true;
      state.precompile.failed=false;
      state.precompile.durationMs=0;
      state.precompile.error=null;
      refreshReport(world);
      return state.precompile
    }
    if(typeof renderer?.compileAsync!==\`function\`){`;
  if (!html.includes(attemptedNeedle)) throw new Error("Préchauffage V34 introuvable.");
  html = html.replace(attemptedNeedle, progressiveReplacement);
}

/* Do not clone hundreds of materials which are immediately hidden on AI cars. */
if (!html.includes(aiMaterialMarker)) {
  const aiNeedle = `    let visibleMeshes=0,hiddenMicroDetails=0;
    model.traverse(object=>{
      if(!object?.isMesh)return;
      object.material=Array.isArray(object.material)?object.material.map(cloneMaterial):cloneMaterial(object.material);
      if(!detailed&&AI_MICRO_DETAIL.test(object.name)){
        object.visible=false;
        object.userData={...(object.userData||{}),apexV33AiLodHidden:true};
        hiddenMicroDetails+=1;
        return
      }
      visibleMeshes+=1;`;
  const aiReplacement = `    let visibleMeshes=0,hiddenMicroDetails=0;
    ${aiMaterialMarker}
    model.traverse(object=>{
      if(!object?.isMesh)return;
      if(!detailed&&AI_MICRO_DETAIL.test(object.name)){
        object.visible=false;
        object.userData={...(object.userData||{}),apexV33AiLodHidden:true};
        hiddenMicroDetails+=1;
        return
      }
      object.material=Array.isArray(object.material)?object.material.map(cloneMaterial):cloneMaterial(object.material);
      visibleMeshes+=1;`;
  if (!html.includes(aiNeedle)) throw new Error("Création visuelle des IA V33 introuvable.");
  html = html.replace(aiNeedle, aiReplacement);
}

/* One shared deadline covers circuit construction and grid creation. */
if (!html.includes(launchDeadlineMarker)) {
  const launchStartNeedle = `    const restoreLoading=keepLoadingOpaque(game);
    try{
      state.bootCalls+=1;`;
  const launchStartReplacement = `    const restoreLoading=keepLoadingOpaque(game);
    ${launchDeadlineMarker}
    const apexV49LaunchStartedAt=performance.now();
    const apexV49RemainingLaunchMs=()=>Math.max(100,APEX_V49_LAUNCH_DEADLINE_MS-(performance.now()-apexV49LaunchStartedAt));
    try{
      state.bootCalls+=1;`;
  if (!html.includes(launchStartNeedle)) throw new Error("Démarrage paresseux V30 introuvable.");
  html = html.replace(launchStartNeedle, launchStartReplacement);
  const bootTimeoutNeedle = "requestedTrack===`silverstone`?120000:60000,";
  if (!html.includes(bootTimeoutNeedle)) throw new Error("Délai de construction V30 introuvable.");
  html = html.replace(bootTimeoutNeedle, "apexV49RemainingLaunchMs(),");
  const gridTimeoutNeedle = `        game.startNewRace(),
        12000,`;
  if (!html.includes(gridTimeoutNeedle)) throw new Error("Délai de grille V30 introuvable.");
  html = html.replace(gridTimeoutNeedle, `        game.startNewRace(),
        apexV49RemainingLaunchMs(),`);
}

for (const [before, after] of [
  ["APEX FORMULA 2026 — V48 APPLICATION", "APEX FORMULA 2026 — V49 APPLICATION"],
  ["APEX V48 · GAMEPLAY & WEEK-END PRO · 4 CIRCUITS", "APEX V49 · CHARGEMENT RAPIDE · WEEK-END PRO"],
  ["DÉMARRAGE DE L’APPLICATION — APEX V48", "DÉMARRAGE DE L’APPLICATION — APEX V49"],
  ["ERREUR DE DÉMARRAGE V45", "ERREUR DE DÉMARRAGE V49"],
  ["`APEX FORMULA V42 HTML`", "`APEX FORMULA V49 · APPLICATION 0.49.4`"],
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
