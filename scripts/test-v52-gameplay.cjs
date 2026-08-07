"use strict";

const fs = require("fs");
const path = require("path");
const vm = require("vm");

const root = path.resolve(__dirname, "..");
const source = fs.readFileSync(path.join(root, "patches", "v52-gameplay-enhancement.js"), "utf8");
const html = fs.readFileSync(path.join(root, "game", "APEX_FORMULA_CURRENT.html"), "utf8");
const packageJson = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
const failures = [];
const expect = (condition, message) => { if (!condition) failures.push(message); };

try {
  new vm.Script(source, { filename: "v52-gameplay-enhancement.js" });
} catch (error) {
  failures.push(`Syntaxe gameplay V52.2 invalide : ${error.message}`);
}

expect((html.match(/APEX V52\.2 GAMEPLAY BEGIN/g) || []).length === 1, "Le bloc gameplay V52.2 doit être injecté une fois.");
expect((html.match(/APEX V52\.2 GAMEPLAY END/g) || []).length === 1, "La fin du bloc gameplay V52.2 est absente.");
expect(html.includes(`/* APEX V52.2 GAMEPLAY BEGIN */\n${source.trim()}\n/* APEX V52.2 GAMEPLAY END */`), "Le gameplay V52.2 n’est pas synchronisé exactement dans le moteur.");
expect(source.includes("progressiveSteering: true") && source.includes("speedSensitiveSteering: true"), "Le contrôle progressif et sensible à la vitesse est absent.");
expect(source.includes("tractionAssistBySurface: true") && source.includes("pitServiceInputPreserved: true"), "La gestion de l’adhérence ou des stands est incomplète.");
expect(source.includes("const pitServiceState = text(vehicle?.pitServiceState)") &&
  source.includes("const pitLaneInput = vehicle?.inPitLane ? { ...input, boost: false } : input"),
  "La voie des stands doit rester pilotable avant l’arrêt au box.");
expect(source.includes("opportunisticOvertakes: true") && source.includes("safeFollowing: true"), "Le racecraft IA est absent.");
expect(source.includes("LIMITE DE PISTE") && source.includes("TOUR PROPRE"), "Le directeur de course et le feedback de pilotage sont absents.");
expect(source.includes("createsAnimationLoop: false") && source.includes("createsPhysicsEngine: false"), "Les garanties d’architecture sans moteur parallèle sont absentes.");
expect(packageJson.scripts?.["test:v52:gameplay"] === "node scripts/test-v52-gameplay.cjs", "Le test gameplay V52.2 n’est pas déclaré.");

// Exercise the wrapped player with a tiny deterministic base class. This
// catches the regression where entering the pit lane accidentally forced a
// full stop before the car reached its box.
try {
  class FakePlayer {
    constructor() {
      this.inPitLane = true;
      this.pitServiceState = "armed";
      this.speed = 24;
      this.surface = "road";
      this.tyreGrip = 1;
      this.trackWetness = 0;
    }
    update(_delta, input) {
      this.lastInput = input;
      return input;
    }
  }
  const context = {
    console,
    performance: { now: () => 0 },
    window: null,
    globalThis: null,
    Xl: FakePlayer,
    Zl: class {},
    _u: class {},
  };
  context.window = context;
  context.globalThis = context;
  vm.runInNewContext(source, context, { filename: "v52-gameplay-enhancement.js" });
  const player = new context.Xl();
  const pitInput = player.update(1 / 60, { throttle: 1, brake: 0, left: 0, right: 0, boost: true });
  expect(pitInput.throttle > 0.1 && pitInput.brake < 0.2 && pitInput.boost === false,
    "La conduite dans la voie des stands est bloquée avant le box.");
  player.pitServiceState = "servicing";
  const serviceInput = player.update(1 / 60, { throttle: 1, brake: 0, left: 1, right: 0, boost: true });
  expect(serviceInput.throttle === 0 && serviceInput.brake === 1 && serviceInput.left === 0 && serviceInput.right === 0,
    "Le verrouillage pendant le service au box est absent.");
} catch (error) {
  failures.push(`Le test de conduite pit-lane V52.2 a échoué : ${error.message}`);
}

if (failures.length) {
  console.error(failures.map((failure) => `ERREUR : ${failure}`).join("\n"));
  process.exit(1);
}
console.log("V52.2 validée : conduite progressive, adhérence de surface, IA racecraft et directeur de course.");
