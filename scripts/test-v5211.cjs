"use strict";

const fs = require("fs");
const path = require("path");
const vm = require("vm");

const root = path.resolve(__dirname, "..");
const source = fs.readFileSync(path.join(root, "patches", "v52-physics-realism.js"), "utf8").trim();
const injector = fs.readFileSync(path.join(root, "scripts", "inject-v5211.cjs"), "utf8");
const html = fs.readFileSync(path.join(root, "game", "APEX_FORMULA_CURRENT.html"), "utf8");
const packageJson = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
const failures = [];
const expect = (condition, message) => { if (!condition) failures.push(message); };

try { new vm.Script(source, { filename: "v52-physics-realism.js" }); }
catch (error) { failures.push(`Syntaxe V52.11 invalide : ${error.message}`); }
try { new vm.Script(injector, { filename: "inject-v5211.cjs" }); }
catch (error) { failures.push(`Syntaxe de l’injecteur V52.11 invalide : ${error.message}`); }

expect(/^(?:0\.52\.11|0\.52\.12|0\.52\.13|0\.52\.14|0\.52\.15|0\.52\.16)$/.test(packageJson.version), `La version attendue est 0.52.11 à 0.52.16, trouvée ${packageJson.version}.`);
expect(packageJson.scripts?.["test:v52.11"] === "node scripts/test-v5211.cjs", "Le test V52.11 n’est pas déclaré.");
expect((html.match(/id="apex-v5211-physics-realism"/g) || []).length === 1, "Le module V52.11 doit être injecté une seule fois.");
expect(html.includes("__APEX_PHYSICS_V5211__"), "L’API physique V52.11 est absente du moteur.");
expect(source.includes("speedSensitiveCornerGrip: true") && source.includes("curvatureTargetSpeed: true"), "La limite de vitesse en virage est absente.");
expect(source.includes("tyreOverheated") && source.includes("wearFactor"), "La perte d’adhérence des pneus est absente.");
expect(source.includes("sweptMovementGuard") && source.includes("settleWallContact"), "La stabilisation des barrières est absente.");
expect(!/requestAnimationFrame|new\s+Worker|fetch\s*\(|new\s+.*Renderer/.test(source), "La physique ne doit créer ni boucle de rendu, ni worker, ni réseau, ni renderer.");

function makeVector(x = 0, y = 0, z = 0) {
  return {
    x, y, z,
    set(nx, ny, nz) { this.x = nx; this.y = ny; this.z = nz; return this; },
    multiplyScalar(value) { this.x *= value; this.y *= value; this.z *= value; return this; },
  };
}

try {
  let timestamp = 0;
  const frame = {
    position: makeVector(),
    tangent: { x: 0, z: 1 },
    normal: { x: 1, z: 0 },
    heading: 0,
    curvature: .02,
    targetSpeed: 42,
    leftWidth: 7.5,
    rightWidth: 7.5,
  };
  const track = {
    length: 5000,
    frameAt() { return { ...frame, position: makeVector() }; },
    _v25VisibleCollision: {
      contact() {
        return { penetration: .21, normal: { x: 1, z: 0 }, segment: { sourceName: "VISIBLE_ARMCO" } };
      },
    },
  };
  const makeVehicle = (isPlayer) => {
    const vehicle = {
      track,
      isPlayer,
      position: makeVector(0, 0, 0),
      heading: 0,
      progress: .2,
      lateral: 0,
      speed: 86,
      maxSpeed: 94,
      throttle: 1,
      brake: 0,
      steer: .95,
      tyreCompound: "soft",
      tyreWear: 0,
      tireTemp: 96,
      damage: 0,
      damageParts: { suspension: 0, floor: 0 },
      externalVelocity: makeVector(),
      update(delta) {
        this.position.z += this.speed * delta;
        return { collisionStrength: 0, surface: "road" };
      },
      collideWith() { return 1; },
      _syncVisual() {},
    };
    return vehicle;
  };
  const player = makeVehicle(true);
  const ai = makeVehicle(false);
  const game = {
    player,
    aiVehicles: [ai],
    world: { circuit: track },
    ui: { showMessage() {} },
    startNewRace() { return Promise.resolve(); },
  };
  const context = {
    console,
    window: null,
    performance: { now: () => timestamp },
    setInterval(callback) { return callback ? 2 : 0; },
    clearInterval() {},
    __APEX_FORMULA__: game,
  };
  context.window = context;
  vm.runInNewContext(source, context, { filename: "v52-physics-realism.js" });
  const api = context.__APEX_PHYSICS_V5211__;
  expect(api?.report, "L’API V52.11 n’est pas publiée.");
  expect(api?.report()?.systems?.speedSensitiveCornerGrip, "Le rapport ne confirme pas l’adhérence liée à la vitesse.");
  for (let step = 0; step < 360; step += 1) {
    timestamp += 1000 / 120;
    player.update(1 / 120, { throttle: 1, brake: 0, left: 1, right: 0 });
  }
  const telemetry = api.telemetry(player);
  expect(Number.isFinite(player.speed) && player.speed < 86, "La vitesse n’est pas réduite dans un virage trop rapide.");
  expect(telemetry?.wear > 0, "L’usure des pneus ne progresse pas.");
  expect(Number.isFinite(telemetry?.temperatureC), "La température des pneus n’est pas finie.");
  expect(telemetry?.grip < 1.055, "La perte d’adhérence liée à l’état des pneus n’est pas visible.");
  const beforeWall = player.position.x;
  player.update(1 / 120, { throttle: .2, brake: .4, left: 0, right: 0 });
  expect(player.position.x > beforeWall, "Le contact avec la barrière visible n’est pas résolu.");
  player.position.x = NaN;
  player.update(1 / 120, { throttle: 0, brake: 1, left: 0, right: 0 });
  expect(Number.isFinite(player.position.x) && Number.isFinite(player.position.z), "Le garde-fou de pose ne récupère pas une position invalide.");
  const pairBefore = Math.abs(player.position.x - ai.position.x) + Math.abs(player.position.z - ai.position.z);
  player.collideWith(ai);
  const pairAfter = Math.abs(player.position.x - ai.position.x) + Math.abs(player.position.z - ai.position.z);
  expect(pairAfter >= pairBefore, "La séparation après un contact voiture-voiture est absente.");
} catch (error) {
  failures.push(`Le test d’installation V52.11 a échoué : ${error.message}`);
}

if (failures.length) {
  console.error(failures.map((failure) => `ERREUR : ${failure}`).join("\n"));
  process.exit(1);
}
console.log("V52.11 validée : virages dépendants de la vitesse, pneus thermiques/usés et collisions stabilisées.");
