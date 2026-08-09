"use strict";

const fs = require("fs");
const path = require("path");
const vm = require("vm");

const root = path.resolve(__dirname, "..");
const source = fs.readFileSync(path.join(root, "patches", "v52-performance-recovery.js"), "utf8").trim();
const injector = fs.readFileSync(path.join(root, "scripts", "inject-v5210.cjs"), "utf8");
const html = fs.readFileSync(path.join(root, "game", "APEX_FORMULA_CURRENT.html"), "utf8");
const packageJson = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
const failures = [];
const expect = (condition, message) => { if (!condition) failures.push(message); };

try { new vm.Script(source, { filename: "v52-performance-recovery.js" }); }
catch (error) { failures.push(`Syntaxe V52.10 invalide : ${error.message}`); }
try { new vm.Script(injector, { filename: "inject-v5210.cjs" }); }
catch (error) { failures.push(`Syntaxe de l’injecteur V52.10 invalide : ${error.message}`); }

expect(/^0\.52\.(?:10|11|12|13|14|15|16)$/.test(packageJson.version), `La version attendue est V52.10 à V52.16, trouvée ${packageJson.version}.`);
expect(packageJson.scripts?.["test:v52.10"] === "node scripts/test-v5210.cjs", "Le test V52.10 n’est pas déclaré.");
expect((html.match(/id="apex-v5210-performance-recovery"/g) || []).length === 1, "Le module V52.10 doit être injecté une seule fois.");
expect(html.includes("__APEX_PERFORMANCE_V5210__"), "L’API de récupération V52.10 est absente du moteur.");
expect(html.includes("APEX_V5210_RACE_SCAN_DISABLED"), "Le rescan synchrone V34 du départ n’est pas désactivé.");
expect(source.includes("circuitBreakerBypassed") && source.includes("directFluidFallback"), "Le secours fluide direct est absent.");
expect(source.includes("PerformanceObserver") && source.includes("longtask"), "La surveillance des tâches longues est absente.");
expect(source.includes("progressiveSceneWork: true") && source.includes("processed < 64"), "Le découpage des décors n’est pas progressif.");
expect(source.includes("noSecondAnimationLoop: true") && source.includes("noNetwork: true"), "Le correctif doit réutiliser la boucle existante et rester hors ligne.");
expect(!/requestAnimationFrame|new\s+Worker|fetch\s*\(|new\s+.*Renderer/.test(source), "Le correctif ne doit créer ni boucle, ni worker, ni réseau, ni renderer.");

try {
  const makeNode = (properties = {}, children = []) => {
    const node = { children, parent: null, userData: {}, ...properties };
    for (const child of children) child.parent = node;
    return node;
  };
  const building = makeNode({ isMesh: true, name: "GRANDSTAND_BUILDING" });
  const track = makeNode({ isMesh: true, name: "TRACK_SURFACE_ASPHALT", userData: { apexTrack: true } });
  const scene = makeNode({ name: "Scene" }, [building, track]);
  const renderer = {
    ratio: 1,
    shadowMap: { enabled: true, autoUpdate: true, needsUpdate: true },
    getPixelRatio() { return this.ratio; },
    setPixelRatio(value) { this.ratio = value; },
  };
  const world = {
    scene,
    renderer,
    qualityMode: "auto",
    setQuality() { throw new Error("circuit breaker open"); },
    _v27GraphicsState: { post: { enabled: true, target: { samples: 4 } } },
    _v28GraphicsState: { post: { enabled: true }, postBudget: 1 },
    _v34GraphicsPerformanceState: { quality: "auto", dprCeiling: 1.2, pressure: 0 },
  };
  const game = {
    world,
    state: "race",
    race: { phase: "racing" },
    ui: { showMessage() {} },
    frame() { return "frame"; },
  };
  const context = {
    console,
    window: null,
    document: { hidden: false },
    performance: { now: () => 10 },
    setTimeout(callback) { callback(); return 1; },
    setInterval() { return 2; },
    clearInterval() {},
    __APEX_FORMULA__: game,
  };
  context.window = context;
  vm.runInNewContext(source, context, { filename: "v52-performance-recovery.js" });
  const api = context.__APEX_PERFORMANCE_V5210__;
  expect(api?.report, "L’API V52.10 n’est pas publiée.");
  expect(api?.recover?.("test"), "Le secours direct ne s’exécute pas lorsque setQuality lève une erreur.");
  expect(world.qualityMode === "fluid" && renderer.ratio <= .72, "Le mode fluide direct ne limite pas la résolution.");
  expect(world.renderer.shadowMap.enabled === false, "Les ombres coûteuses ne sont pas désactivées en secours.");
  expect(building.visible === false && track.visible !== false, "L’optimiseur masque la piste ou conserve mal le décor.");
  expect(api.report().circuitBreakerBypassed === true, "Le rapport n’indique pas le contournement du circuit breaker.");
  expect(game.frame() === "frame", "La boucle du jeu n’est pas préservée par le wrapper de mesure.");
} catch (error) {
  failures.push(`Le test d’installation V52.10 a échoué : ${error.message}`);
}

if (failures.length) {
  console.error(failures.map((failure) => `ERREUR : ${failure}`).join("\n"));
  process.exit(1);
}
console.log("V52.10 validée : récupération FPS sans circuit breaker, tâche longue découpée et renderer/boucle réutilisés.");
