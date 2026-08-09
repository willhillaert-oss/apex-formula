"use strict";

const fs = require("fs");
const path = require("path");
const vm = require("vm");

const root = path.resolve(__dirname, "..");
const source = fs.readFileSync(path.join(root, "patches", "v52-external-physics.js"), "utf8").trim();
const injector = fs.readFileSync(path.join(root, "scripts", "inject-v5213.cjs"), "utf8");
const workerEntry = fs.readFileSync(path.join(root, "scripts", "v5213-worker-entry.js"), "utf8");
const workerBundlePath = path.join(root, "game", "apex-physics-v5213-worker.js");
const workerBundle = fs.readFileSync(workerBundlePath, "utf8");
const html = fs.readFileSync(path.join(root, "game", "APEX_FORMULA_CURRENT.html"), "utf8");
const packageJson = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
const failures = [];
const expect = (condition, message) => { if (!condition) failures.push(message); };

try { new vm.Script(source, { filename: "v52-external-physics.js" }); }
catch (error) { failures.push(`Syntaxe V52.13 invalide : ${error.message}`); }
try { new vm.Script(injector, { filename: "inject-v5213.cjs" }); }
catch (error) { failures.push(`Syntaxe de l’injecteur V52.13 invalide : ${error.message}`); }
try { new vm.Script(workerBundle, { filename: "apex-physics-v5213-worker.js" }); }
catch (error) { failures.push(`Syntaxe du Worker Cannon-es invalide : ${error.message}`); }

expect(/^(?:0\.52\.13|0\.52\.14|0\.52\.15|0\.52\.16)$/.test(packageJson.version), `La version attendue est 0.52.13 à 0.52.16, trouvée ${packageJson.version}.`);
expect(packageJson.dependencies?.["cannon-es"], "La dépendance cannon-es est absente.");
expect(packageJson.devDependencies?.esbuild, "esbuild est absent du projet.");
expect(packageJson.scripts?.["build:physics"] === "node scripts/build-v5213-worker.cjs", "Le build du Worker n’est pas déclaré.");
expect(packageJson.scripts?.["test:v52.13"] === "node scripts/test-v5213.cjs", "Le test V52.13 n’est pas déclaré.");
expect((html.match(/id="apex-v5213-external-physics"/g) || []).length === 1, "Le module V52.13 doit être injecté une seule fois.");
expect(html.includes("__APEX_PHYSICS_V5213__"), "L’API physique V52.13 est absente du moteur.");
expect(html.includes("worker-src 'self' blob:"), "La CSP ne permet pas le Worker local.");
expect(source.includes("cannon-es") && source.toLowerCase().includes("raycast"), "Le pont Cannon-es/raycast n’est pas déclaré.");
expect(source.includes("pacejka") && source.includes("simplified-pacejka"), "La formule de Pacejka n’est pas déclarée.");
expect(workerEntry.includes("RaycastVehicle") && workerEntry.includes("Trimesh") && workerEntry.includes("pacejka"), "Le Worker ne contient pas les trois briques physiques.");
expect(workerBundle.includes("cannon-es worker bundle") && workerBundle.length > 20_000, "Le bundle Cannon-es est absent ou trop petit.");
expect(!/requestAnimationFrame|new\s+.*Renderer|fetch\s*\(|setInterval/.test(source), "La couche physique ne doit créer ni boucle d’affichage ni réseau.");

try {
  const workerMessages = [];
  const track = {
    id: "spa",
    length: 500,
    frameAt(progress) {
      const angle = ((progress % 1) + 1) % 1 * Math.PI * 2;
      return {
        position: { x: Math.cos(angle) * 50, y: 0, z: Math.sin(angle) * 50 },
        normal: { x: Math.cos(angle), z: Math.sin(angle) },
        tangent: { x: -Math.sin(angle), z: Math.cos(angle) },
        leftWidth: 8,
        rightWidth: 8,
        targetSpeed: 65,
      };
    },
  };
  class FakeWorker {
    constructor() {
      this.onmessage = null;
      this.onerror = null;
    }
    postMessage(message) {
      workerMessages.push(message);
      if (workerMessages.length === 1) this.onmessage?.({ data: { type: "ready", engine: "cannon-es", raycastSuspension: true, pacejka: true } });
      if (message.type === "initTrack") this.onmessage?.({ data: { type: "trackReady", trackId: message.trackId } });
      if (message.type === "step") this.onmessage?.({ data: {
        type: "stepResult",
        requestId: message.requestId,
        vehicleId: message.vehicleId,
        engine: "cannon-es",
        worker: true,
        pose: { x: message.position.x, y: message.position.y, z: message.position.z, speed: 56, yawRate: .08 },
        accelerations: { targetYawRate: .08, longitudinal: 1.2, lateral: .04 },
        grip: .94,
        lateralForceN: 850,
        contactWheels: 4,
        raycast: { enabled: true, suspensionRays: 4, groundedWheels: 4 },
        pacejka: { enabled: true, model: "simplified-pacejka", averageSlipAngle: .03 },
        wheels: [],
      } });
    }
    terminate() {}
  }
  class FakeGame {
    constructor() {
      this.race = { phase: "racing" };
      this.input = { state: { throttle: 1, brake: 0, left: .12, right: 0 } };
      this.player = {
        isPlayer: true,
        track,
        position: { x: 50, y: 0, z: 0 },
        heading: 0,
        speed: 54,
        yawRate: 0,
        steerAngle: .1,
        throttle: 1,
        brake: 0,
        tyreCompound: "soft",
        tireTemp: 91,
        tyreWear: .12,
        maxSpeed: 94,
      };
      this.aiVehicles = [];
    }
    fixedUpdate() { this.player.speed = 54; }
    async startNewRace() { this.race.phase = "racing"; }
    returnToMenu() { this.race.phase = "menu"; }
  }
  const context = {
    console,
    window: null,
    document: { baseURI: "file:///APEX_FORMULA/game/APEX_FORMULA_CURRENT.html" },
    URL,
    Worker: FakeWorker,
    __APEX_FORMULA__: null,
    _u: FakeGame,
  };
  context.window = context;
  vm.runInNewContext(source, context, { filename: "v52-external-physics.js" });
  const api = context.__APEX_PHYSICS_V5213__;
  expect(api?.report, "L’API V52.13 n’est pas publiée.");
  expect(Number.isFinite(api?.pacejka?.(.08, 1800, 1, "soft")), "Le calcul Pacejka ne renvoie pas une force finie.");
  const game = new context._u();
  context.__APEX_FORMULA__ = game;
  game.fixedUpdate(1 / 60);
  game.fixedUpdate(1 / 60);
  const report = api.report(game);
  const telemetry = api.telemetry(game.player);
  expect(workerMessages.some((message) => message.type === "initTrack"), "Le circuit n’est pas envoyé au Worker.");
  expect(workerMessages.some((message) => message.type === "step"), "Aucun pas Cannon-es n’est envoyé au Worker.");
  expect(report.engine === "cannon-es" && report.worker.enabled === true, "Le Worker Cannon-es n’est pas actif.");
  expect(report.suspension.raycast === true && report.suspension.verticalRaysPerVehicle === 4, "Les quatre raycasts de suspension ne sont pas déclarés.");
  expect(report.tyres.pacejka === true, "Le rapport n’indique pas Pacejka.");
  expect(telemetry?.contactWheels === 4 && telemetry?.pacejka?.enabled === true, "La télémétrie Worker n’est pas appliquée.");
  expect(game.player.__apexV5213ExternalEngine === "cannon-es", "Le résultat externe n’est pas attaché au véhicule.");
} catch (error) {
  failures.push(`Le test d’installation V52.13 a échoué : ${error.message}`);
}

if (failures.length) {
  console.error(failures.map((failure) => `ERREUR : ${failure}`).join("\n"));
  process.exit(1);
}
console.log("V52.13 validée : Cannon-es dans un Worker, raycasts de suspension et Pacejka par roue.");
