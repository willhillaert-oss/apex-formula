"use strict";

// Regression test for the complete UI route used by a player:
// Grand Prix -> world map -> Zandvoort -> lazy race launch.
//
// The regular V51 asset test validates the model and racing line, but a valid
// circuit still cannot launch when its canonical #circuit-options control is
// missing. V30 deliberately refuses such a selection before changing the URL.

const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..");
const html = fs.readFileSync(path.join(root, "game", "APEX_FORMULA_CURRENT.html"), "utf8");
const manifest = JSON.parse(
  fs.readFileSync(path.join(root, "game", "assets-runtime", "manifest.json"), "utf8"),
);
const failures = [];

function expect(condition, message) {
  if (!condition) failures.push(message);
}

function occurrences(source, needle) {
  return source.split(needle).length - 1;
}

const circuitOptions = html.match(/<div class="segmented" id="circuit-options"[\s\S]*?<\/div>/)?.[0] || "";
const canonicalButtons = [...circuitOptions.matchAll(/<button\b[^>]*data-value="([^"]+)"[^>]*>/g)]
  .map((match) => match[1]);

expect(circuitOptions.length > 0, "Le groupe canonique #circuit-options est absent.");
expect(
  canonicalButtons.includes("zandvoort"),
  "Le contrôle canonique data-value=\"zandvoort\" est absent : realSelectTrack() bloque donc le Grand Prix.",
);
expect(
  occurrences(circuitOptions, 'data-value="zandvoort"') === 1,
  "Le contrôle canonique Zandvoort doit être présent exactement une fois.",
);
expect(
  /function realSelectTrack\(id,\{focusMarker=false,launch=true\}=\{\}\)/.test(html),
  "Le routeur de sélection Grand Prix V30 est absent.",
);
expect(
  html.includes("const control=syncCanonicalCircuit(safe);") &&
    html.includes("le contrôle canonique du circuit est absent."),
  "La garde de cohérence du routeur V30 est absente ou a changé : mets le test à jour.",
);
expect(
  occurrences(html, "mapMarkerSvg(`zandvoort`") === 1,
  "Le marqueur Zandvoort doit apparaître exactement une fois sur la carte.",
);
expect(
  html.includes("zandvoort:Object.freeze({id:`zandvoort`") &&
    html.includes("assetId:`zandvoort-circuit-model`") &&
    html.includes("centerlineId:`zandvoort-centerline`") &&
    html.includes("pitlineId:`zandvoort-pitline`"),
  "La configuration moteur Zandvoort est incomplète.",
);

for (const id of [
  "zandvoort-circuit-model-gzip",
  "zandvoort-centerline",
  "zandvoort-pitline",
]) {
  const entry = manifest.assets?.[id];
  expect(entry?.track === "zandvoort", `${id} est absent du manifeste Zandvoort.`);
  if (!entry) continue;
  const file = path.join(root, "game", "assets-runtime", entry.file);
  expect(fs.existsSync(file), `Le fichier ${entry.file} est absent.`);
  if (fs.existsSync(file)) {
    expect(fs.statSync(file).size === entry.bytes, `${entry.file} est incomplet.`);
  }
  expect(
    html.includes(`id="${id}"`) && html.includes(`data-external-asset="${id}"`),
    `Le chargeur HTML n'est pas relié à ${id}.`,
  );
}

// The on-disk payload is gzip. The runtime exposes it through a virtual,
// decompressed `zandvoort-circuit-model`; smoke tests must expect the actual
// loader id below rather than the virtual id.
expect(
  manifest.assets?.["zandvoort-circuit-model-gzip"]?.file ===
    "zandvoort-circuit-model-gzip.bin",
  "L'identifiant réel du modèle compressé Zandvoort est incorrect.",
);

if (failures.length) {
  console.error(failures.map((failure) => `ERREUR : ${failure}`).join("\n"));
  process.exit(1);
}

console.log(
  `Lancement Zandvoort validé : contrôle canonique, carte, routeur et ${3} ressources locales.`,
);
