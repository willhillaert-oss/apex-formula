"use strict";

const fs = require("fs");
const path = require("path");
const vm = require("vm");

const root = path.resolve(__dirname, "..");
const source = fs.readFileSync(path.join(root, "patches", "v52-effects-audio.js"), "utf8").trim();
const injector = fs.readFileSync(path.join(root, "scripts", "inject-v5215.cjs"), "utf8");
const html = fs.readFileSync(path.join(root, "game", "APEX_FORMULA_CURRENT.html"), "utf8");
const packageJson = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
const failures = [];
const expect = (condition, message) => { if (!condition) failures.push(message); };

try { new vm.Script(source, { filename: "v52-effects-audio.js" }); }
catch (error) { failures.push(`Syntaxe V52.15 invalide : ${error.message}`); }
try { new vm.Script(injector, { filename: "inject-v5215.cjs" }); }
catch (error) { failures.push(`Syntaxe de l’injecteur V52.15 invalide : ${error.message}`); }

expect(/^(?:0\.52\.15|0\.52\.16)$/.test(packageJson.version), `La version attendue est 0.52.15 ou 0.52.16, trouvée ${packageJson.version}.`);
expect(packageJson.scripts?.["test:v52.15"] === "node scripts/test-v5215.cjs", "Le test V52.15 n’est pas déclaré.");
expect((html.match(/id="apex-v5215-effects-audio"/g) || []).length === 1, "Le module V52.15 doit être injecté une seule fois.");
expect(html.includes("__APEX_EFFECTS_V5215__"), "L’API d’effets V52.15 est absente du moteur.");
expect(source.includes("createBufferSource") && source.includes("source.loop = true") && source.includes("playbackRate"), "La boucle moteur Web Audio pilotée par RPM est absente.");
expect(source.includes("smokeOnWheelLock: true") && source.includes("sparksUnderFloor: true"), "Les effets de fumée et d’étincelles sont absents.");
expect(source.includes("_v21GraphicsState?.particles") && source.includes("avoidsDuplicateEmission: true"), "Les pools GPU existants ne sont pas réutilisés proprement.");
expect(!/requestAnimationFrame|new\s+[A-Za-z_$]*Renderer|new\s+(?:AudioContext|webkitAudioContext)|fetch\s*\(|WebSocket|new\s+Worker/.test(source), "V52.15 ne doit créer ni boucle, renderer, AudioContext, Worker ou requête réseau.");

class FakeVector {
  constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
  clone() { return new FakeVector(this.x, this.y, this.z); }
  set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
  addScaledVector(vector, scale) { this.x += vector.x * scale; this.y += vector.y * scale; this.z += vector.z * scale; return this; }
}

class FakeAudioParam {
  constructor(value = 0) { this.value = value; this.targets = []; }
  setTargetAtTime(value, time, smoothing) { this.value = value; this.targets.push({ value, time, smoothing }); }
}

function makeAudioNode(extra = {}) {
  return { connections: [], connect(target) { this.connections.push(target); return target; }, ...extra };
}

function makeCloud(capacity) {
  return {
    capacity,
    cursor: 0,
    positions: new Float32Array(capacity * 3),
    velocities: new Float32Array(capacity * 3),
    life: new Float32Array(capacity),
    points: { visible: false },
    attribute: { needsUpdate: false },
    material: { opacity: .3 },
    active: 0,
  };
}

function run() {
  try {
    const sources = [];
    const audioContext = {
      currentTime: 0,
      sampleRate: 48000,
      state: "running",
      destination: {},
      createBuffer(channels, frames, sampleRate) {
        const values = new Float32Array(frames);
        return { channels, length: frames, sampleRate, duration: frames / sampleRate, getChannelData() { return values; } };
      },
      createBufferSource() {
        const node = makeAudioNode({ playbackRate: new FakeAudioParam(1), loop: false, loopStart: 0, loopEnd: 0, started: false, start() { this.started = true; } });
        sources.push(node);
        return node;
      },
      createBiquadFilter() { return makeAudioNode({ type: "lowpass", frequency: new FakeAudioParam(0), Q: new FakeAudioParam(0) }); },
      createGain() { return makeAudioNode({ gain: new FakeAudioParam(0) }); },
    };
    const audio = {
      context: audioContext,
      master: makeAudioNode({ gain: new FakeAudioParam(.55) }),
      muted: false,
      _createGraph() {},
      update() { this.baseUpdates = (this.baseUpdates || 0) + 1; },
    };
    const spray = makeCloud(32);
    const sparks = makeCloud(24);
    let baseEmits = false;
    const world = {
      scene: {},
      renderer: {},
      qualityMode: "auto",
      circuit: { id: "spa", frameAt() { return { tangent: new FakeVector(0, 0, 1), normal: new FakeVector(1, 0, 0) }; } },
      _v21GraphicsState: { particles: { spray, sparks } },
      updateCamera() {
        if (baseEmits) {
          spray.cursor += 1;
          sparks.cursor += 1;
        }
      },
    };
    const wheelRecord = (x) => ({ originNode: { getWorldPosition(target) { target.set(x, .32, 0); } } });
    const vehicle = {
      isPlayer: true,
      position: new FakeVector(0, 0, 0),
      heading: 0,
      progress: .2,
      speed: 61,
      brake: 1,
      surface: "road",
      __apexV23Graphics: {
        wheels: { fl: wheelRecord(-.8), fr: wheelRecord(.8), rl: wheelRecord(-.8), rr: wheelRecord(.8) },
        lastTelemetry: {
          motion: { speedMps: 61 },
          chassis: { bottoming: .95, kerbStrike: .82 },
          brakePressure: 1,
          wetness: 0,
          surface: "road",
          wheels: {
            fl: { locked: true, lockRatio: .92 },
            fr: { locked: true, lockRatio: .88 },
            rl: { locked: false, lockRatio: 0 },
            rr: { locked: false, lockRatio: 0 },
          },
        },
      },
    };
    const game = { state: "race", race: { phase: "racing" }, world, player: vehicle, audio, startNewRace() { return Promise.resolve(true); }, returnToMenu() { this.state = "menu"; } };
    const context = {
      console,
      window: null,
      globalThis: null,
      __APEX_FORMULA__: game,
      addEventListener() {},
      setTimeout() { return 1; },
      clearTimeout() {},
    };
    context.window = context;
    context.globalThis = context;
    vm.runInNewContext(source, context, { filename: "v52-effects-audio.js" });
    const api = context.__APEX_EFFECTS_V5215__;
    expect(api?.version === "52.15", "L’API V52.15 n’est pas publiée.");
    expect(sources.length === 1 && sources[0].loop && sources[0].started, "La source moteur bouclée n’est pas démarrée sur le bus existant.");

    audioContext.currentTime = 1;
    audio.update({ rpmRatio: .12, throttle: .2, speed: 15, paused: false });
    const slowRate = sources[0].playbackRate.value;
    audioContext.currentTime = 2;
    audio.update({ rpmRatio: .96, throttle: 1, speed: 88, paused: false });
    const fastRate = sources[0].playbackRate.value;
    expect(fastRate > slowRate && fastRate > 2, "Le playbackRate du moteur ne monte pas avec le régime RPM.");
    expect(audio.baseUpdates === 2, "La mise à jour audio historique n’est pas préservée.");

    for (let frame = 0; frame < 36; frame += 1) world.updateCamera(.05, vehicle, frame * .05, false);
    const ownReport = api.report();
    expect(ownReport.particles.ownSmoke > 0 && spray.points.visible, "La fumée de pneus n’est pas émise lors du blocage.");
    expect(ownReport.particles.ownSparks > 0 && sparks.points.visible, "Les étincelles sous le fond plat ne sont pas émises.");
    const ownSmokeBeforeBase = ownReport.particles.ownSmoke;
    const ownSparksBeforeBase = ownReport.particles.ownSparks;
    baseEmits = true;
    for (let frame = 0; frame < 20; frame += 1) world.updateCamera(.05, vehicle, 2 + frame * .05, false);
    const dedupeReport = api.report();
    expect(dedupeReport.particles.ownSmoke === ownSmokeBeforeBase && dedupeReport.particles.ownSparks === ownSparksBeforeBase, "V52.15 duplique les émissions déjà produites par le moteur historique.");
    expect(dedupeReport.particles.inheritedSmoke >= 20 && dedupeReport.particles.inheritedSparks >= 20, "Les émissions existantes ne sont pas détectées.");
    expect(dedupeReport.performance.createsRenderer === false && dedupeReport.performance.createsAudioContext === false, "Le contrat de performance V52.15 n’est pas respecté.");
  } catch (error) {
    failures.push(`Le test d’exécution V52.15 a échoué : ${error.stack || error.message}`);
  }
}

run();
if (failures.length) {
  console.error(failures.map((failure) => `ERREUR : ${failure}`).join("\n"));
  process.exit(1);
}
console.log("V52.15 validée : fumée et étincelles poolées, audio Web Audio bouclé et playbackRate piloté par RPM.");
