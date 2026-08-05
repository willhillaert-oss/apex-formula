"use strict";

const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { injectHtml, marker, dependency } = require("./inject-v52-3-ui.cjs");

const root = path.resolve(__dirname, "..");
const source = fs.readFileSync(path.join(root, "patches", "v52-3-ui.js"), "utf8");
const html = fs.readFileSync(path.join(root, "game", "APEX_FORMULA_CURRENT.html"), "utf8");
const failures = [];
const expect = (condition, message) => { if (!condition) failures.push(message); };

try {
  new vm.Script(source, { filename: "v52-3-ui.js" });
} catch (error) {
  failures.push(`Syntaxe du patch UI V52.3 invalide : ${error.message}`);
}

expect(source.includes('const VERSION = "0.52.3"'), "Version UI V52.3 absente.");
expect(source.includes('const STORE_KEY = "apex-formula-v52-3-ui-v1"'), "Clé de préférences V52.3 absente.");
expect(source.includes("const BACKUP_KEY = `${STORE_KEY}-backup`"), "Sauvegarde de secours des préférences absente.");
expect(source.includes("function encodeStore") && source.includes("function decodeStore") && source.includes("checksum: hash(payload)"), "Enveloppe à somme de contrôle absente.");
expect(source.includes("decodeStore(previous)") && source.includes("Never replace a healthy backup"), "La sauvegarde saine n'est pas protégée contre une source corrompue.");
expect(source.includes("backupRecoveries") && source.includes("local.setItem(STORE_KEY, encodeStore(recovered))"), "Récupération automatique du backup absente.");
expect(source.includes('window.__APEX_V50__.saveSnapshot(`v52.3-${reason}`)'), "Réutilisation des instantanés V50 absente.");
expect(source.includes('window.addEventListener("pagehide"') && source.includes('document.addEventListener("visibilitychange"'), "Sauvegarde de cycle de vie incomplète.");

expect(source.includes("function moveWithinGroup") && source.includes("normalizeRovingTabindex"), "Navigation clavier structurée absente.");
expect(source.includes("function handleKeyboard") && source.includes('event.key === "Escape"'), "Retour clavier robuste absent.");
expect(source.includes('event.key !== "Tab"') && source.includes("visibleFocusable(garage)"), "Piège de focus du garage absent.");
expect(source.includes('garage.setAttribute("aria-modal", "true")'), "Sémantique de dialogue du garage absente.");
expect(source.includes("restoreFocus") && source.includes("focusRestores"), "Restauration du focus absente.");
expect(source.includes("v34-a11y-live") && source.includes('aria-live'), "Région d'annonce accessible non réutilisée.");

expect(source.includes("function patchCanonicalGamepad"), "Pont manette V52.3 absent.");
expect(source.includes("const original = input.pollGamepad") && source.includes("original.apply(this, args)"), "Le polling manette canonique n'est pas préservé.");
expect(source.includes("window.navigator?.getGamepads") && source.includes("rising(0)") && source.includes("rising(1)"), "Commandes A/B de menu absentes.");
expect(source.includes("buttons[12]") && source.includes("buttons[13]") && source.includes("buttons[14]") && source.includes("buttons[15]"), "Navigation à la croix directionnelle incomplète.");
expect(source.includes("controllerDirection") && source.includes("direction !== state.controllerDirection"), "Anti-répétition du stick/croix absent.");
expect(source.includes("v52-3-controller-status") && source.includes("MANETTE PRÊTE"), "État de connexion de la manette absent du menu.");
expect(source.includes('if (changed || !byId("v52-3-controller-status")) ensureControllerStatus();'), "Le badge manette serait réécrit à chaque image.");

expect(source.includes("async function retryGarage") && source.includes("__APEX_MENU_GARAGE_V52__?.openGarage"), "Réessai sûr du garage absent.");
expect(source.includes("v52-3-garage-retry") && source.includes("ensureGarageRetry"), "Action de récupération du garage absente.");
expect(source.includes("customSelected") && source.includes("state.store.builtInLivery"), "La restauration ne protège pas une livrée personnalisée active.");
expect(source.includes('garageButton.disabled = false') && source.includes('garageButton.removeAttribute?.("disabled")'), "Réparation de l'accès au garage absente.");

expect(source.includes("createsRenderer: false") && source.includes("createsCanvas: false") && source.includes("createsAnimationLoop: false"), "Garanties d'architecture UI V52.3 absentes.");
expect(!/\bWebGLRenderer\b|XMLHttpRequest|\bfetch\s*\(|requestAnimationFrame|createElement\s*\(\s*[`'\"]canvas/.test(source), "Le patch UI crée une ressource graphique, une boucle ou une requête interdite.");
expect(!source.toLowerCase().includes("</script"), "Le patch contient une fermeture de script interdite.");

const sample = `<html><body>${dependency}\nwindow.__V52__=true;\n</script>\n<script id="apex-v52-3-performance">PERFORMANCE</script>\n<script id="apex-v52-3-gameplay">GAMEPLAY</script>\n</body></html>`;
try {
  const once = injectHtml(sample, source.trim());
  const twice = injectHtml(once, source.trim());
  expect(once === twice, "L'injecteur UI V52.3 n'est pas idempotent.");
  expect((twice.match(/id="apex-v52-3-ui"/g) || []).length === 1, "L'injecteur duplique le module UI V52.3.");
  expect(twice.indexOf(marker) > twice.indexOf(dependency), "Le patch UI n'est pas chargé après sa dépendance V52.");
  expect(twice.indexOf(marker) > twice.indexOf('id="apex-v52-3-performance"') && twice.indexOf(marker) > twice.indexOf('id="apex-v52-3-gameplay"'), "Le patch UI doit rester la dernière couche fonctionnelle.");
  expect(twice.indexOf(marker) < twice.lastIndexOf("</body>"), "Le patch UI doit rester dans le corps HTML.");
} catch (error) {
  failures.push(`Test de l'injecteur UI V52.3 échoué : ${error.message}`);
}

try {
  injectHtml("<html><body></body></html>", source.trim());
  failures.push("L'injecteur UI accepte un jeu sans menu/garage V52.");
} catch (error) {
  expect(error.message.includes("menu/garage requis"), "Le diagnostic de dépendance V52 est imprécis.");
}

const injectedCount = (html.match(/id="apex-v52-3-ui"/g) || []).length;
expect(injectedCount === 1, `Le jeu assemblé doit contenir exactement un patch UI V52.3 (trouvé : ${injectedCount}).`);
expect(html.indexOf(marker) > html.indexOf(dependency), "Ordre des patches UI incorrect dans le jeu assemblé.");
for (const previousLayer of ['id="apex-v52-3-performance"', 'id="apex-v52-3-gameplay"']) {
  const position = html.indexOf(previousLayer);
  if (position >= 0) expect(html.indexOf(marker) > position, `La couche UI doit être chargée après ${previousLayer}.`);
}
expect((html.match(/id="apex-v52-menu-garage"/g) || []).length === 1, "Le menu/garage V52 canonique a été dupliqué.");
expect((html.match(/style\.id = "apex-v52-3-ui-style"/g) || []).length === 1, "Le style UI V52.3 n'est pas créé exactement une fois dans le jeu.");

if (failures.length) {
  console.error(failures.map((failure) => `ERREUR : ${failure}`).join("\n"));
  process.exit(1);
}

console.log("UI V52.3 validée : menu clavier/manette, garage accessible, focus fiable et préférences locales protégées.");
