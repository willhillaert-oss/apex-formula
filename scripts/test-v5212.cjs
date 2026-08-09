"use strict";

const fs = require("fs");
const path = require("path");
const vm = require("vm");

const root = path.resolve(__dirname, "..");
const source = fs.readFileSync(path.join(root, "patches", "v52-ai-trajectory.js"), "utf8").trim();
const injector = fs.readFileSync(path.join(root, "scripts", "inject-v5212.cjs"), "utf8");
const html = fs.readFileSync(path.join(root, "game", "APEX_FORMULA_CURRENT.html"), "utf8");
const packageJson = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
const failures = [];
const expect = (condition, message) => { if (!condition) failures.push(message); };

try { new vm.Script(source, { filename: "v52-ai-trajectory.js" }); }
catch (error) { failures.push(`Syntaxe V52.12 invalide : ${error.message}`); }
try { new vm.Script(injector, { filename: "inject-v5212.cjs" }); }
catch (error) { failures.push(`Syntaxe de l’injecteur V52.12 invalide : ${error.message}`); }

expect(/^(?:0\.52\.12|0\.52\.13|0\.52\.14|0\.52\.15|0\.52\.16)$/.test(packageJson.version), `La version attendue est 0.52.12 à 0.52.16, trouvée ${packageJson.version}.`);
expect(packageJson.scripts?.["test:v52.12"] === "node scripts/test-v5212.cjs", "Le test V52.12 n’est pas déclaré.");
expect((html.match(/id="apex-v5212-ai-trajectory"/g) || []).length === 1, "Le module V52.12 doit être injecté une seule fois.");
expect(html.includes("__APEX_AI_V5212__"), "L’API IA V52.12 est absente du moteur.");
expect(source.includes("buildTrajectory") && source.includes("lineOffset"), "Les waypoints de trajectoire sont absents.");
expect(source.includes("chooseManeuver") && source.includes("laneFree"), "La logique de dépassement est absente.");
expect(source.includes("updatePlayerLevel") && source.includes("noInstantRubberBanding"), "L’adaptation de rythme au joueur est absente.");
expect(!/requestAnimationFrame|new\s+Worker|fetch\s*\(|new\s+.*Renderer|setInterval/.test(source), "La couche IA ne doit créer ni boucle, ni worker, ni réseau, ni renderer.");

function frameFor(progress, lane = 0) {
  const inCorner = .17 < ((progress % 1) + 1) % 1 && ((progress % 1) + 1) % 1 < .33;
  return {
    position: { x: lane, y: 0, z: progress * 1000 },
    tangent: { x: 0, z: 1 },
    normal: { x: 1, z: 0 },
    heading: 0,
    curvature: inCorner ? .006 : 0,
    targetSpeed: 55,
    leftWidth: 7.5,
    rightWidth: 7.5,
  };
}

try {
  const track = { id: "test", length: 1000, frameAt: frameFor };
  class FakeAi {
    constructor(trackValue, options = {}) {
      this.track = trackValue;
      this.id = options.id || "ai";
      this.progress = Number(options.progress || 0);
      this.lane = Number(options.lane || 0);
      this.baseLane = this.lane;
      this.skill = Number(options.skill || 1);
      this.speed = Number(options.speed || 50);
      this.finished = false;
      this.inPitLane = false;
      this.position = { x: 0, y: 0, z: this.progress * 1000 };
    }
    update(delta, difficulty) {
      const target = 55 * this.skill * Number(difficulty || 1);
      this.speed += (target - this.speed) * Math.min(1, delta * 5);
      this.progress = (this.progress + this.speed / this.track.length * delta) % 1;
      this._syncVisual();
      return {};
    }
    _syncVisual() {
      const frame = this.track.frameAt(this.progress, this.lane);
      this.position.x = frame.position.x;
      this.position.z = frame.position.z;
    }
  }
  const game = {
    settings: { difficulty: "pro" },
    simulationTimeMs: 0,
    race: { phase: "racing" },
    player: { track, progress: .27, speed: 78, surface: "road", inPitLane: false },
    aiVehicles: [],
    world: { circuit: track },
    entrantByVehicle: new Map(),
  };
  const context = {
    console,
    window: null,
    performance: { now: () => 0 },
    __APEX_FORMULA__: game,
    Zl: FakeAi,
  };
  context.window = context;
  vm.runInNewContext(source, context, { filename: "v52-ai-trajectory.js" });
  const api = context.__APEX_AI_V5212__;
  expect(api?.report, "L’API V52.12 n’est pas publiée.");
  const trajectory = api?.trajectory?.(track);
  expect(trajectory?.count >= 100, "La trajectoire ne contient pas assez de waypoints.");
  expect(trajectory?.waypoints?.some((point) => Math.abs(point.lineOffset) > .1), "La ligne idéale ne quitte jamais le centre de la piste.");
  const target = new context.Zl(track, { id: "target", progress: .215, lane: 0, speed: 28, skill: 1 });
  const challenger = new context.Zl(track, { id: "challenger", progress: .2, lane: 0, speed: 52, skill: 1.08 });
  game.aiVehicles = [challenger, target];
  for (let step = 0; step < 160; step += 1) {
    game.simulationTimeMs += 1000 / 120;
    challenger.update(1 / 120, .98, [game.player, challenger, target]);
  }
  const aiState = challenger.__apexV5212Ai;
  expect(aiState?.lineSamples > 0, "L’IA ne consomme pas les waypoints.");
  expect(aiState?.desiredLane !== undefined, "L’IA ne possède pas de ligne cible.");
  expect(aiState?.maneuver || api.report(game).stats.passRequests > 0, "L’IA ne déclenche aucune tentative de dépassement dans un espace libre.");
  const beforePace = api.report(game).adaptivePace.paceScale;
  for (let step = 0; step < 260; step += 1) {
    game.simulationTimeMs += 1000 / 120;
    challenger.update(1 / 120, .98, [game.player, challenger, target]);
  }
  const afterPace = api.report(game).adaptivePace.paceScale;
  expect(Number.isFinite(afterPace), "Le rythme adaptatif n’est pas fini.");
  expect(afterPace >= beforePace - .002, "Le rythme adaptatif ne suit pas un joueur rapide.");
  expect(api.report(game).adaptivePace.noInstantRubberBanding === true, "Le rapport ne confirme pas la limitation du rythme adaptatif.");
} catch (error) {
  failures.push(`Le test d’installation V52.12 a échoué : ${error.message}`);
}

if (failures.length) {
  console.error(failures.map((failure) => `ERREUR : ${failure}`).join("\n"));
  process.exit(1);
}
console.log("V52.12 validée : waypoints de course, dépassements sûrs et rythme adaptatif au joueur.");
