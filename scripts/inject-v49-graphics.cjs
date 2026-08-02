"use strict";

const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..");
const gameFile = path.join(root, "game", "APEX_FORMULA_CURRENT.html");
const sourceFile = path.join(root, "patches", "v49-graphics-ultra.js");
const marker = '<script id="apex-v49-graphics">';
const source = fs.readFileSync(sourceFile, "utf8").trim();

if (source.toLowerCase().includes("</script")) {
  throw new Error("Le module graphique V49 contient une fermeture </script> interdite.");
}

let html = fs.readFileSync(gameFile, "utf8");
for (const [before, after] of [
  [
    "PERFORMANCES FAIBLES • passe en qualité FLUIDE si nécessaire",
    "MODE ALLÉGÉ CONSEILLÉ • voitures et décor essentiel resteront visibles",
  ],
  [
    "QUALITÉ ADAPTÉE • mode FLUIDE pour garder une course stable",
    "MODE ALLÉGÉ ACTIVÉ • voitures et décor essentiel conservés",
  ],
]) {
  html = html.replaceAll(before, after);
}
const block = `${marker}\n${source}\n</script>\n`;
const existingStart = html.indexOf(marker);
if (existingStart >= 0) {
  const existingEnd = html.indexOf("</script>", existingStart);
  if (existingEnd < 0) throw new Error("Fermeture du module graphique V49 introuvable.");
  let suffixStart = existingEnd + "</script>".length;
  while (html[suffixStart] === "\r" || html[suffixStart] === "\n") suffixStart += 1;
  html = `${html.slice(0, existingStart)}${block}${html.slice(suffixStart)}`;
} else {
  const closingBody = html.lastIndexOf("</body>");
  if (closingBody < 0) throw new Error("Fermeture </body> introuvable.");
  html = `${html.slice(0, closingBody)}${block}${html.slice(closingBody)}`;
}

fs.writeFileSync(gameFile, html);
console.log(`Finition graphique PBR V49 synchronisée : ${source.length} caractères.`);
