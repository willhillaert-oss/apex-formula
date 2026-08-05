"use strict";

const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..");
const gameFile = path.join(root, "game", "APEX_FORMULA_CURRENT.html");
const sourceFile = path.join(root, "patches", "v52-3-performance.js");
const marker = '<script id="apex-v52-3-performance">';
const weekendMarker = "const LOAD_TIMEOUT_ZANDVOORT_MS = 45000;";
const scanMarker = "const APEX_V52_3_GRAPHICS_SCAN_SCHEDULER = new WeakMap();";
const source = fs.readFileSync(sourceFile, "utf8").trim();

if (source.toLowerCase().includes("</script")) {
  throw new Error("Le module performance V52.3 contient une fermeture </script> interdite.");
}

let html = fs.readFileSync(gameFile, "utf8");
if (!html.includes(weekendMarker)) {
  throw new Error("Le patch week-end V47 canonique doit être synchronisé avant V52.3.");
}
if (!html.includes(scanMarker)) {
  throw new Error("Le patch graphique V49 canonique doit être synchronisé avant V52.3.");
}

const block = `${marker}\n${source}\n</script>\n`;
const existingStart = html.indexOf(marker);
if (existingStart >= 0) {
  const existingEnd = html.indexOf("</script>", existingStart);
  if (existingEnd < 0) throw new Error("Fermeture du module performance V52.3 introuvable.");
  let suffixStart = existingEnd + "</script>".length;
  while (html[suffixStart] === "\r" || html[suffixStart] === "\n") suffixStart += 1;
  html = `${html.slice(0, existingStart)}${block}${html.slice(suffixStart)}`;
} else {
  const closingBody = html.lastIndexOf("</body>");
  if (closingBody < 0) throw new Error("Fermeture </body> introuvable.");
  html = `${html.slice(0, closingBody)}${block}${html.slice(closingBody)}`;
}

if ((html.match(/id="apex-v52-3-performance"/g) || []).length !== 1) {
  throw new Error("Le moteur doit contenir exactement un module performance V52.3.");
}
if ((html.match(/const LOAD_TIMEOUT_ZANDVOORT_MS = 45000;/g) || []).length !== 1) {
  throw new Error("Le délai adaptatif Zandvoort doit être injecté exactement une fois.");
}
if ((html.match(/const APEX_V52_3_GRAPHICS_SCAN_SCHEDULER = new WeakMap\(\);/g) || []).length !== 1) {
  throw new Error("L’ordonnanceur graphique V52.3 doit être injecté exactement une fois.");
}

fs.writeFileSync(gameFile, html);
console.log(`Performance V52.3 synchronisée : délai Zandvoort adaptatif, scans dédupliqués, mémoire et reprise GPU (${source.length.toLocaleString("fr-FR")} caractères).`);
