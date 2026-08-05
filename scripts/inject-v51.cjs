"use strict";

const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..");
const gameFile = path.join(root, "game", "APEX_FORMULA_CURRENT.html");
const coreFile = path.join(root, "patches", "v51-zandvoort-core.js");
const polishFile = path.join(root, "patches", "v51-polish.js");
const core = fs.readFileSync(coreFile, "utf8").trim();
const polish = fs.readFileSync(polishFile, "utf8").trim();

function requireReplace(source, search, replacement, label) {
  if (!source.includes(search)) throw new Error(`Point d'injection V51 absent : ${label}.`);
  return source.replaceAll(search, replacement);
}

function replaceBlock(source, start, end, replacement) {
  const first = source.indexOf(start);
  if (first < 0) return source;
  const last = source.indexOf(end, first);
  if (last < 0) throw new Error(`Bloc V51 incomplet : ${start}.`);
  return `${source.slice(0, first)}${replacement}${source.slice(last + end.length)}`;
}

function escapeRegExp(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

let html = fs.readFileSync(gameFile, "utf8");
html = replaceBlock(html, "/* APEX V51 ZANDVOORT CORE BEGIN */", "/* APEX V51 ZANDVOORT CORE END */", "");
html = replaceBlock(html, '<script id="apex-v51-polish">', "</script>", "");
html = html.replace(/<script id="zandvoort-circuit-model-gzip"[\s\S]*?<\/script>\s*<script id="zandvoort-centerline"[\s\S]*?<\/script>\s*<script id="zandvoort-pitline"[\s\S]*?<\/script>\s*/g, "");

const silverstoneTail = "requiredObjects:[`GP_TRACK_SURFACE_5891M`,`INTERNATIONAL_PIT_LANE_1129M`,`TERRAIN_ENVIRONMENT_AGENCY_DTM_NO_EXAGGERATION`,`START_FINISH_AND_22_CAR_F1_GRID`]})\n});";
const zandvoortConfig = "requiredObjects:[`GP_TRACK_SURFACE_5891M`,`INTERNATIONAL_PIT_LANE_1129M`,`TERRAIN_ENVIRONMENT_AGENCY_DTM_NO_EXAGGERATION`,`START_FINISH_AND_22_CAR_F1_GRID`]}),\n  zandvoort:Object.freeze({id:`zandvoort`,name:`ZANDVOORT`,short:`ZAN`,length:4259,turns:14,facts:`4,259 KM • 14 VIRAGES • BANKING 18° • BOX 15`,source:`Zandvoort 3D hors ligne • dunes • banking • 34 garages`,assetId:`zandvoort-circuit-model`,centerlineId:`zandvoort-centerline`,pitlineId:`zandvoort-pitline`,asphalt:`TRACK_SURFACE_FLYING_DUTCH_4259M`,terrain:`COASTAL_DUNE_TERRAIN`,samples:4259,pitSamples:759,roadExpansion:.08,nearestYWeight:.65,pitBoxes:34,pitLength:757.721362315,pitHalf:3.5,pitApron:6,pitApronSide:1,pitSide:1,pitWallSide:-1,entryMain:.942944353135,exitMain:1.128668701573,serviceNormalized:.426470588235,serviceLateral:10.584767866,requiredObjects:[`TRACK_SURFACE_FLYING_DUTCH_4259M`,`PIT_LANE_DRIVABLE`,`COASTAL_DUNE_TERRAIN`,`STARTING_GRID_22_POSITIONS`]})\n});";
if (!html.includes("zandvoort:Object.freeze({id:`zandvoort`")) {
  html = requireReplace(html, silverstoneTail, zandvoortConfig, "configuration du circuit");
}

// The world-map router intentionally refuses to launch a circuit that has no
// canonical control in #circuit-options. Keep the fifth control present once,
// including when this injector is run again from an already patched build.
const silverstoneCircuitButton = '              <button type="button" data-value="silverstone" role="radio" aria-checked="false">SILVERSTONE</button>';
const zandvoortCircuitButton = '              <button type="button" data-value="zandvoort" role="radio" aria-checked="false">ZANDVOORT</button>';
if (!html.includes(zandvoortCircuitButton)) {
  html = requireReplace(
    html,
    silverstoneCircuitButton,
    `${silverstoneCircuitButton}\n${zandvoortCircuitButton}`,
    "contrôle canonique Zandvoort",
  );
}
html = html.replace(
  new RegExp(`(?:\\n${escapeRegExp(zandvoortCircuitButton)})+`, "g"),
  `\n${zandvoortCircuitButton}`,
);

const silverstoneCircuitColor = '      #circuit-options button[data-value=silverstone].selected{border-color:#b7d6ef;color:#eef8ff}';
const zandvoortCircuitColor = '      #circuit-options button[data-value=zandvoort].selected{border-color:#ff9a38;color:#ffd2a8}';
if (!html.includes(zandvoortCircuitColor)) {
  html = requireReplace(
    html,
    silverstoneCircuitColor,
    `${silverstoneCircuitColor}\n${zandvoortCircuitColor}`,
    "couleur du contrôle Zandvoort",
  );
}
html = html.replace(
  new RegExp(`(?:\\n${escapeRegExp(zandvoortCircuitColor)})+`, "g"),
  `\n${zandvoortCircuitColor}`,
);
html = html.replace(
  "#circuit-options{grid-template-columns:repeat(4,minmax(0,1fr));gap:5px}",
  "#circuit-options{grid-template-columns:repeat(5,minmax(0,1fr));gap:5px}",
);

html = html
  .replaceAll("`spa`,`monaco`,`monza`,`silverstone`", "`spa`,`monaco`,`monza`,`silverstone`,`zandvoort`")
  .replaceAll('"spa", "monaco", "monza", "silverstone"', '"spa", "monaco", "monza", "silverstone", "zandvoort"')
  .replaceAll('"spa","monaco","monza","silverstone"', '"spa","monaco","monza","silverstone","zandvoort"')
  .replaceAll("(spa|monaco|monza|silverstone)", "(spa|monaco|monza|silverstone|zandvoort)")
  .replaceAll("4 CIRCUITS", "5 CIRCUITS")
  .replaceAll("Quatre circuits", "Cinq circuits")
  .replaceAll("quatre circuits", "cinq circuits")
  .replaceAll("four-circuits-v29", "five-circuits-v51")
  .replaceAll("FOUR_CIRCUITS", "FIVE_CIRCUITS")
  .replaceAll("APEX FORMULA 2026 — V50 APPLICATION", "APEX FORMULA 2026 — V51 APPLICATION")
  .replaceAll("DÉMARRAGE DE L’APPLICATION — APEX V50", "DÉMARRAGE DE L’APPLICATION — APEX V51")
  .replaceAll("ERREUR DE DÉMARRAGE V50", "ERREUR DE DÉMARRAGE V51");

// The injector is deliberately rerunnable after game-parts already contain a
// V51/V52 build. Normalize one or many inherited Zandvoort suffixes so every
// inventory contains each of the five circuits exactly once.
html = html
  .replace(/`spa`,`monaco`,`monza`,`silverstone`(?:,`zandvoort`)+/g, "`spa`,`monaco`,`monza`,`silverstone`,`zandvoort`")
  .replace(/"spa", "monaco", "monza", "silverstone"(?:, "zandvoort")+/g, '"spa", "monaco", "monza", "silverstone", "zandvoort"')
  .replace(/"spa","monaco","monza","silverstone"(?:,"zandvoort")+/g, '"spa","monaco","monza","silverstone","zandvoort"');

const v30SilverstoneBlock = "    silverstone:Object.freeze({\n      id:`silverstone`,\n      name:`SILVERSTONE`,\n      short:`SIL`,\n      country:`ROYAUME-UNI`,\n      countryCode:`GB`,\n      latitude:52.0786,\n      longitude:-1.0169,\n      length:`5,891 KM`,\n      turns:`18 VIRAGES`,\n      color:`#a397ff`\n    })";
const v30ZandvoortBlock = "    zandvoort:Object.freeze({\n      id:`zandvoort`,\n      name:`ZANDVOORT`,\n      short:`ZAN`,\n      country:`PAYS-BAS`,\n      countryCode:`NL`,\n      latitude:52.3888,\n      longitude:4.5409,\n      length:`4,259 KM`,\n      turns:`14 VIRAGES`,\n      color:`#ff9a38`\n    })";
if (!html.includes(v30ZandvoortBlock)) {
  html = html.replace(v30SilverstoneBlock, `${v30SilverstoneBlock},\n${v30ZandvoortBlock}`);
}
html = html.replace(
  new RegExp(`(?:,\\n${escapeRegExp(v30ZandvoortBlock)})+`, "g"),
  `,\n${v30ZandvoortBlock}`,
);

const v30SilverstonePosition = '      silverstone:Object.freeze({"x":874.3,"y":252.5})';
const v30ZandvoortPosition = '      zandvoort:Object.freeze({"x":939.2,"y":246.7})';
if (!html.includes(v30ZandvoortPosition)) {
  html = html.replace(v30SilverstonePosition, `${v30SilverstonePosition},\n${v30ZandvoortPosition}`);
}
html = html.replace(
  new RegExp(`(?:,\\n${escapeRegExp(v30ZandvoortPosition)})+`, "g"),
  `,\n${v30ZandvoortPosition}`,
);
html = html
  .replaceAll("silverstone:`SILVERSTONE`}[id]", "silverstone:`SILVERSTONE`,zandvoort:`ZANDVOORT`}[id]")
  .replaceAll("silverstone:`SILVERSTONE`\n  });", "silverstone:`SILVERSTONE`,\n    zandvoort:`ZANDVOORT`\n  });")
  .replaceAll("silverstone:`SILVERSTONE`\n  }", "silverstone:`SILVERSTONE`,\n    zandvoort:`ZANDVOORT`\n  }")
  .replaceAll("silverstone:`SILVERSTONE • GREAT BRITAIN`", "silverstone:`SILVERSTONE • GREAT BRITAIN`,zandvoort:`ZANDVOORT • PAYS-BAS`")
  .replaceAll("silverstone:80}", "silverstone:80,zandvoort:80}")
  .replaceAll("silverstone:{limitKmh:80}}", "silverstone:{limitKmh:80},zandvoort:{limitKmh:80}}")
  .replaceAll("Spa, Monaco, Monza ou Silverstone", "Spa, Monaco, Monza, Silverstone ou Zandvoort")
  .replaceAll("quatre circuits européens", "cinq circuits européens")
  .replaceAll("<strong>04</strong><span>DESTINATIONS", "<strong>05</strong><span>DESTINATIONS")
  .replaceAll('<i style="--mini:#4ce89b"></i><i style="--mini:#a397ff"></i>', '<i style="--mini:#4ce89b"></i><i style="--mini:#a397ff"></i><i style="--mini:#ff9a38"></i>');

html = html.replace(
  "      silverstone:`ROYAUME-UNI`\n    };",
  "      silverstone:`ROYAUME-UNI`,\n      zandvoort:`PAYS-BAS`\n    };",
);

const v19SilverstoneBanner = "silverstone:`SILVERSTONE • GREAT BRITAIN`";
const v19ZandvoortBanner = "zandvoort:`ZANDVOORT • PAYS-BAS`";
html = html.replace(
  new RegExp(`${escapeRegExp(v19SilverstoneBanner)}(?:,${escapeRegExp(v19ZandvoortBanner)})+`, "g"),
  `${v19SilverstoneBanner},${v19ZandvoortBanner}`,
);
const v30MiniBase = '<i style="--mini:#4ce89b"></i><i style="--mini:#a397ff"></i>';
const v30MiniZandvoort = '<i style="--mini:#ff9a38"></i>';
html = html.replace(
  new RegExp(`(${escapeRegExp(v30MiniBase)})(?:${escapeRegExp(v30MiniZandvoort)})+`, "g"),
  `$1${v30MiniZandvoort}`,
);

// Complete the data tables used by the weekend, race engineer and V50 HUD.
html = html
  .replaceAll('    silverstone: "SILVERSTONE",\n  });', '    silverstone: "SILVERSTONE",\n    zandvoort: "ZANDVOORT",\n  });')
  .replaceAll('    silverstone: 5891,\n  });', '    silverstone: 5891,\n    zandvoort: 4259,\n  });')
  .replaceAll('    silverstone: Object.freeze({ braking: 68, tyreStress: 91, overtaking: 72, note: "Virages rapides · protège surtout le pneu avant." }),\n  });', '    silverstone: Object.freeze({ braking: 68, tyreStress: 91, overtaking: 72, note: "Virages rapides · protège surtout le pneu avant." }),\n    zandvoort: Object.freeze({ braking: 82, tyreStress: 84, overtaking: 58, note: "Fort banking · stabilité et usure de l’avant prioritaires." }),\n  });')
  .replaceAll('silverstone:Object.freeze({name:`SILVERSTONE`,country:`ROYAUME-UNI`,length:`5,891 KM`,turns:`18 VIRAGES`,color:`#a397ff`})\n  });', 'silverstone:Object.freeze({name:`SILVERSTONE`,country:`ROYAUME-UNI`,length:`5,891 KM`,turns:`18 VIRAGES`,color:`#a397ff`}),\n    zandvoort:Object.freeze({name:`ZANDVOORT`,country:`PAYS-BAS`,length:`4,259 KM`,turns:`14 VIRAGES`,color:`#ff9a38`})\n  });');

if (!html.includes("mapMarkerSvg(`zandvoort`")) {
  html = requireReplace(
    html,
    "        ${mapMarkerSvg(`silverstone`,{labelX:-22,labelY:-16,anchor:`end`,country:`ROYAUME-UNI`})}",
    "        ${mapMarkerSvg(`silverstone`,{labelX:-22,labelY:-16,anchor:`end`,country:`ROYAUME-UNI`})}\n        ${mapMarkerSvg(`zandvoort`,{labelX:22,labelY:27,country:`PAYS-BAS`})}",
    "marqueur de carte"
  );
}

const assetTags = `<script id="zandvoort-circuit-model-gzip" type="application/gzip" data-asset-kind="binary" data-track="zandvoort" data-load="on-demand" data-encoding="gzip" data-apex-packed="gzip-base64" data-source-bytes="82706525" data-source-sha256="e6493d8ffb6106e50d24455a6f8fbbec3e7cb8f5444cc87960a94670266176a4" data-packed-bytes="0" data-label="ZANDVOORT 3D"></script>\n<script id="zandvoort-centerline" type="application/octet-stream" data-asset-kind="binary" data-track="zandvoort" data-load="on-demand" data-encoding="float32-le" data-apex-packed="gzip-base64" data-source-bytes="85180" data-source-sha256="a1601cb21aa145e1847c7b988918e0ac311dcafc3ec19d4dbbc915813b78809b" data-packed-bytes="0" data-samples="4259" data-stride="5" data-label="TRAJECTOIRE ZANDVOORT"></script>\n<script id="zandvoort-pitline" type="application/octet-stream" data-asset-kind="binary" data-track="zandvoort" data-load="on-demand" data-encoding="float32-le" data-apex-packed="gzip-base64" data-source-bytes="9108" data-source-sha256="d2348940fc1ffa1232be61a4a571ee9a86faece1617b04a72ac933e7e465ad1c" data-packed-bytes="0" data-samples="759" data-stride="3" data-label="PIT-LANE ZANDVOORT"></script>\n`;
html = requireReplace(html, '<script id="apex-v42-build-manifest"', `${assetTags}<script id="apex-v42-build-manifest"`, "ressources externes");

// Use views of embedded image data instead of copying tens of megabytes before
// Blob creates each texture. The decoded pixels and rendered result are exact.
html = html.replaceAll(
  "const imageBytes=bytes.slice(binOffset+(bufferView.byteOffset||0),binOffset+(bufferView.byteOffset||0)+bufferView.byteLength)",
  "const imageBytes=bytes.subarray(binOffset+(bufferView.byteOffset||0),binOffset+(bufferView.byteOffset||0)+bufferView.byteLength)",
);

const coreAnchor = "var yu=new _u;window.__APEX_FORMULA__=yu;";
html = requireReplace(html, coreAnchor, `${core}\n${coreAnchor}`, "moteur avant démarrage");
const closingBody = html.lastIndexOf("</body>");
if (closingBody < 0) throw new Error("Fermeture HTML introuvable.");
html = `${html.slice(0, closingBody)}<script id="apex-v51-polish">\n${polish}\n</script>\n${html.slice(closingBody)}`;
html = html.replace(/\n{3,}(?=\/\* APEX V51 ZANDVOORT CORE BEGIN \*\/)/g, "\n\n");

fs.writeFileSync(gameFile, html);
console.log(`V51 intégrée : Zandvoort, cinq circuits, carte, IA, stands, week-end et qualité adaptative.`);
