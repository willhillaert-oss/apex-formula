"use strict";

const assert = require("assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const root = path.resolve(__dirname, "..");
const source = fs.readFileSync(path.join(root, "patches", "v52-3-gameplay.js"), "utf8");
const weekendSource = fs.readFileSync(path.join(root, "patches", "v47-weekend.js"), "utf8");
const injectorSource = fs.readFileSync(path.join(root, "scripts", "inject-v52-3-gameplay.cjs"), "utf8");

assert.ok(source.includes('const VERSION = "0.52.3"'), "Version gameplay V52.3 absente");
assert.ok(!source.toLowerCase().includes("</script"), "Fermeture script interdite dans le patch");
assert.ok(source.includes("throttleBrakeConflictArbitration"), "Arbitrage frein/accélérateur absent");
assert.ok(source.includes("PIT_DEBOUNCE_MS = 360"), "Anti-double demande de stand absent");
assert.ok(source.includes("pitServiceState === \"servicing\""), "Arrêt net pendant le service absent");
assert.ok(source.includes("CHECKPOINT_KEY"), "Journal de session absent");
assert.ok(source.includes("createsAnimationLoop: false"), "Contrat de boucle unique absent");
assert.ok(injectorSource.includes('id="apex-v52-3-gameplay"'), "Marqueur d'injection V52.3 absent");

assert.ok(weekendSource.includes("collectVehicleResources"), "Protection des ressources partagées absente");
assert.ok(
  weekendSource.includes("collectVehicleResources([currentGame.player, ...retained].filter(Boolean))"),
  "Le joueur et les IA qualifiées ne sont pas protégés avant l'élagage",
);
assert.ok(
  weekendSource.includes("protectedResources.materials.has(material) || material.userData?.apexShared"),
  "Les matériaux de carrosserie partagés peuvent encore être libérés",
);

const disposalStart = weekendSource.indexOf("  function collectVehicleResources");
const disposalEnd = weekendSource.indexOf("  function buildGrid", disposalStart);
assert.ok(disposalStart >= 0 && disposalEnd > disposalStart, "Bloc d'élagage V47 introuvable");
const disposalRuntime = {
  protectedSharedResources: 0,
  disposedVehicleResources: 0,
  prunedVehicles: 0,
};
const sharedGeometry = { userData: {}, disposed: 0, dispose() { this.disposed += 1; } };
const sharedMaterial = { userData: {}, disposed: 0, dispose() { this.disposed += 1; } };
const privateGeometry = { userData: {}, disposed: 0, dispose() { this.disposed += 1; } };
const privateMaterial = { userData: {}, disposed: 0, dispose() { this.disposed += 1; } };
const mesh = (nodes) => ({ parent: { remove() {} }, traverse: (visitor) => nodes.forEach(visitor) });
const playerVehicle = { mesh: mesh([{ isMesh: true, geometry: sharedGeometry, material: sharedMaterial }]) };
const retainedVehicle = { mesh: mesh([{ isMesh: true, geometry: sharedGeometry, material: sharedMaterial }]) };
const removedVehicle = { mesh: mesh([
  { isMesh: true, geometry: sharedGeometry, material: sharedMaterial },
  { isMesh: true, geometry: privateGeometry, material: privateMaterial },
]) };
const retainedEntrant = { id: "ai-1" };
const removedEntrant = { id: "ai-2" };
const disposalGame = {
  player: playerVehicle,
  aiVehicles: [retainedVehicle, removedVehicle],
  entrantByVehicle: new Map([[retainedVehicle, retainedEntrant], [removedVehicle, removedEntrant]]),
  vehicleByEntrantId: new Map([["ai-1", retainedVehicle], ["ai-2", removedVehicle]]),
  race: { entrants: [retainedEntrant, removedEntrant], finishOrder: [removedEntrant] },
  ui: { lastLeaderboardKey: "stale" },
};
const disposalContext = vm.createContext({ runtime: disposalRuntime, disposalGame });
vm.runInContext(
  `${weekendSource.slice(disposalStart, disposalEnd)}\npruneParticipants(disposalGame,["ai-1"]);`,
  disposalContext,
  { filename: "v47-weekend-disposal-test.js" },
);
assert.equal(sharedGeometry.disposed, 0, "La géométrie partagée de la voiture a été libérée");
assert.equal(sharedMaterial.disposed, 0, "Le matériau partagé de carrosserie a été libéré");
assert.equal(privateGeometry.disposed, 1, "La géométrie privée retirée n'a pas été libérée");
assert.equal(privateMaterial.disposed, 1, "Le matériau privé retiré n'a pas été libéré");
assert.deepEqual(disposalGame.aiVehicles, [retainedVehicle], "L'IA qualifiée n'a pas été conservée");
assert.equal(disposalRuntime.prunedVehicles, 1, "Compteur d'IA élaguées incorrect");

const storage = new Map();
const localStorage = {
  getItem: (key) => storage.has(key) ? storage.get(key) : null,
  setItem: (key, value) => storage.set(key, String(value)),
  removeItem: (key) => storage.delete(key),
};

let clock = 1000;
let weekendStage = "active";
let weekendSession = "race";
const weekendState = { interruptedSessionId: null };
const weekendApi = {
  report: () => ({
    track: "zandvoort",
    format: "standard",
    stage: weekendStage,
    session: weekendSession,
    nextSession: weekendSession,
    completedSessions: [],
  }),
  getState: () => ({ ...weekendState }),
};

let preparedInput = null;
let pitCalls = 0;
let tyreCalls = 0;
const entrant = { id: "player", completedLaps: 0 };
const player = {
  position: { x: 1, y: 0, z: 2 },
  heading: 0,
  speed: 35,
  yawRate: 0,
  driveMode: "sport",
  tyreCompound: "medium",
  tyreWear: 0.2,
  damage: 4,
  pitStopRequested: false,
  pitServiceState: "idle",
  pitStopCount: 0,
  targetCompound: "medium",
  externalVelocity: { set() {} },
  update(_delta, input) { preparedInput = input; return input; },
  v24GetState: () => ({ requiredStops: 1 }),
  getStrategyTelemetry: () => ({ brakingEstimate: { stoppingDistanceM: 80 } }),
  resetToSafe() { this.position = { x: 0, y: 0, z: 0 }; },
};
const messages = [];
const game = {
  player,
  world: { circuit: { id: "zandvoort" } },
  settings: { drivingMode: "sport" },
  race: { phase: "racing", totalLaps: 5, entrants: [entrant] },
  entrantByVehicle: new Map([[player, entrant]]),
  ui: { showMessage: (message) => messages.push(message) },
  startNewRace: async () => true,
  fixedUpdate() {},
  finishRace() { weekendStage = "hub"; weekendSession = null; return true; },
  returnToMenu() { weekendStage = "hub"; weekendState.interruptedSessionId = "race"; return true; },
  requestPitStop() { pitCalls += 1; player.pitStopRequested = !player.pitStopRequested; return player.pitStopRequested; },
  selectTargetTyre(compound) { tyreCalls += 1; player.targetCompound = compound; return true; },
};
const window = {
  __APEX_FORMULA__: game,
  __APEX_WEEKEND_V47__: weekendApi,
  addEventListener() {},
};
const context = vm.createContext({
  window,
  localStorage,
  performance: { now: () => clock },
  console,
  Date,
  Math,
  JSON,
  Promise,
  setInterval: () => 1,
  clearInterval() {},
  setTimeout: () => 1,
});
vm.runInContext(source, context, { filename: "v52-3-gameplay.js" });

assert.equal(game._apexV523GameplayWrapped, true, "Moteur V52.3 non enveloppé");
assert.equal(player._apexV523GameplayWrapped, true, "Joueur V52.3 non enveloppé");

player.update(1 / 60, { throttle: 1, brake: 0.5, steer: 0 });
assert.ok(preparedInput.brake > 0.5, "Le mordant progressif du frein n'est pas appliqué");
assert.ok(preparedInput.throttle < 1, "Le conflit accélérateur/frein n'est pas arbitré");
player.driveMode = "pro";
player.update(1 / 60, { throttle: 0.7, brake: 0.5 });
assert.equal(preparedInput.brake, 0.5, "Le mode Pro ne doit pas être remappé");
assert.equal(preparedInput.throttle, 0.7, "Le mode Pro doit conserver l'accélérateur exact");
player.driveMode = "sport";

clock = 2000;
assert.equal(game.requestPitStop(), true, "Première demande de stand refusée");
clock = 2100;
assert.equal(game.requestPitStop(), true, "Le rebond doit conserver l'état demandé");
assert.equal(pitCalls, 1, "Une double demande a annulé l'arrêt");

player.pitServiceState = "servicing";
clock = 2600;
assert.equal(game.requestPitStop(), false, "La demande doit être verrouillée pendant le service");
assert.equal(pitCalls, 1, "Le moteur de stands a été rappelé pendant le service");
assert.equal(game.selectTargetTyre("soft"), false, "Le pneu ne doit pas changer pendant le service");
assert.equal(tyreCalls, 0, "La sélection de pneu verrouillée a atteint le moteur");

player.speed = 4;
entrant.completedLaps = 1;
game.fixedUpdate(1 / 60);
assert.equal(player.speed, 0, "La voiture ne s'arrête pas net au box");
assert.ok(storage.has("apex-formula-v52-3-session-checkpoint-v1"), "Checkpoint de session non écrit");

player.pitServiceState = "released";
clock = 3200;
assert.equal(game.selectTargetTyre("hard"), true, "Sélection de pneu valide refusée");
assert.equal(tyreCalls, 1, "Sélection de pneu valide non transmise");

const report = window.__APEX_V52_3_GAMEPLAY_REPORT__();
assert.equal(report.loaded, true);
assert.equal(report.version, "0.52.3");
assert.equal(report.systems.proModeUnmodified, true);
assert.equal(report.systems.v24PitFlowPreserved, true);
assert.equal(report.counters.pitDebounces, 1);
assert.equal(report.counters.serviceHardStops, 1);
assert.equal(report.architecture.createsRenderer, false);
assert.equal(report.architecture.createsAnimationLoop, false);
assert.equal(report.lastError, null);

console.log("V52.3 gameplay : freinage, anti-double stand, verrouillage pneus, hard-stop et journal validés.");
