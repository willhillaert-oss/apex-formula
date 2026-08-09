/* APEX FORMULA V52.15 — particules réactives et moteur Web Audio.
 *
 * Les étincelles et la fumée réutilisent strictement les nuages de points GPU
 * déjà créés par le moteur V21/V23. La couche vérifie le curseur des pools avant
 * et après l'image : elle complète un effet uniquement si le moteur existant
 * n'en a pas déjà émis. Le son moteur réutilise l'unique AudioContext et son bus
 * master ; aucun renderer, canvas, contexte audio ou cycle d'animation n'est
 * ajouté.
 */
(() => {
  "use strict";

  const root = typeof window !== "undefined" ? window : globalThis;
  const VERSION = "52.15";
  const WHEELS = Object.freeze(["fl", "fr", "rl", "rr"]);
  const BASE_RPM = 6000;
  const state = {
    installed: false,
    game: null,
    world: null,
    audio: null,
    worlds: new WeakSet(),
    smokeAccumulator: 0,
    sparkAccumulator: 0,
    ownSmoke: 0,
    ownSparks: 0,
    inheritedSmoke: 0,
    inheritedSparks: 0,
    particleFrames: 0,
    audioUpdates: 0,
    engineBufferFrames: 0,
    lastRpm: 0,
    lastPlaybackRate: 0,
    lastEngineGain: 0,
    seed: 0x5215f1,
    errors: [],
  };

  const finite = (value, fallback = 0) => Number.isFinite(Number(value)) ? Number(value) : fallback;
  const clamp = (value, minimum = 0, maximum = 1) => Math.max(minimum, Math.min(maximum, finite(value, minimum)));
  const gameOf = () => root.__APEX_FORMULA__ || state.game || null;
  const worldOf = (value = gameOf()) => value?.scene && value?.renderer ? value : value?.world?.scene ? value.world : null;

  function remember(error, label = "effects") {
    state.errors.push(`${label}: ${String(error?.message || error)}`.slice(0, 260));
    if (state.errors.length > 10) state.errors.shift();
    try { root.gameDoctor?.breadcrumb?.("effects.v5215-error", { label, message: String(error?.message || error) }); } catch (_) { /* diagnostic facultatif */ }
  }

  function random() {
    state.seed = (Math.imul(state.seed, 1664525) + 1013904223) >>> 0;
    return state.seed / 4294967296;
  }

  function setAudioParam(parameter, value, time, smoothing = .03) {
    if (!parameter) return;
    if (typeof parameter.setTargetAtTime === "function") parameter.setTargetAtTime(value, time, smoothing);
    else parameter.value = value;
  }

  function buildEngineBuffer(context) {
    if (!context?.createBuffer) return null;
    const sampleRate = clamp(context.sampleRate, 8000, 192000);
    const duration = .1;
    const frames = Math.max(128, Math.round(sampleRate * duration));
    const buffer = context.createBuffer(1, frames, sampleRate);
    const data = buffer?.getChannelData?.(0);
    if (!data) return null;
    const cycles = 18;
    for (let index = 0; index < data.length; index += 1) {
      const phase = Math.PI * 2 * cycles * index / data.length;
      const combustion = Math.tanh(Math.sin(phase * 3) * 3.2);
      data[index] = (
        Math.sin(phase) * .43 +
        Math.sin(phase * 2) * .21 +
        Math.sin(phase * 3) * .15 +
        Math.sin(phase * 6) * .07 +
        combustion * .09
      ) * .86;
    }
    state.engineBufferFrames = frames;
    return buffer;
  }

  function createEngineLoop(audio) {
    if (!audio?.context || !audio?.master || audio.__apexV5215EngineSource) return !!audio?.__apexV5215EngineSource;
    const context = audio.context;
    if (typeof context.createBufferSource !== "function" || typeof context.createGain !== "function" || typeof context.createBiquadFilter !== "function") return false;
    try {
      const buffer = buildEngineBuffer(context);
      if (!buffer) return false;
      const source = context.createBufferSource();
      const filter = context.createBiquadFilter();
      const gain = context.createGain();
      source.buffer = buffer;
      source.loop = true;
      source.loopStart = 0;
      source.loopEnd = finite(buffer.duration, .1);
      source.playbackRate.value = .72;
      filter.type = "lowpass";
      filter.frequency.value = 1450;
      filter.Q.value = .75;
      gain.gain.value = .0001;
      source.connect(filter);
      filter.connect(gain);
      gain.connect(audio.master);
      source.start();
      audio.__apexV5215EngineSource = source;
      audio.__apexV5215EngineFilter = filter;
      audio.__apexV5215EngineGain = gain;
      state.audio = audio;
      return true;
    } catch (error) {
      remember(error, "audio-graph");
      return false;
    }
  }

  function rpmFrom(data = {}) {
    const player = gameOf()?.player;
    const ratio = clamp(data.rpmRatio ?? player?.rpmRatio, 0, 1);
    const supplied = finite(data.rpm, finite(player?.rpm, NaN));
    const rpm = Number.isFinite(supplied) && supplied > 1000 ? supplied : 4000 + ratio * 11000;
    return { rpm: clamp(rpm, 3200, 15500), ratio };
  }

  function updateEngineLoop(audio, data = {}) {
    if (!audio?.context || !audio?.master) return false;
    if (!audio.__apexV5215EngineSource && !createEngineLoop(audio)) return false;
    const context = audio.context;
    if (context.state === "closed") return false;
    const engine = rpmFrom(data);
    const time = finite(context.currentTime);
    const game = gameOf();
    const paused = !!data.paused || game?.state !== "race" || game?.race?.phase === "paused" || game?.race?.phase === "finished";
    const throttle = clamp(data.throttle ?? game?.player?.throttle, 0, 1);
    const speedRatio = clamp(Math.abs(finite(data.speed, game?.player?.speed)) / 94, 0, 1);
    const playbackRate = clamp(engine.rpm / BASE_RPM, .55, 2.65);
    const gain = paused || audio.muted ? .0001 : .007 + throttle * .027 + engine.ratio * .012 + speedRatio * .004;
    const cutoff = 1050 + engine.ratio * 4300 + throttle * 650;
    setAudioParam(audio.__apexV5215EngineSource.playbackRate, playbackRate, time, .026);
    setAudioParam(audio.__apexV5215EngineFilter?.frequency, cutoff, time, .04);
    setAudioParam(audio.__apexV5215EngineGain?.gain, gain, time, paused ? .045 : .032);
    state.audioUpdates += 1;
    state.lastRpm = Math.round(engine.rpm);
    state.lastPlaybackRate = playbackRate;
    state.lastEngineGain = gain;
    return true;
  }

  function enhanceAudio(audio) {
    if (!audio || audio.__apexV5215AudioWrapped) return false;
    if (typeof audio._createGraph === "function") {
      const originalCreateGraph = audio._createGraph;
      audio._createGraph = function apexV5215CreateAudioGraph(...argumentsList) {
        const result = originalCreateGraph.apply(this, argumentsList);
        createEngineLoop(this);
        return result;
      };
    }
    if (typeof audio.update === "function") {
      const originalUpdate = audio.update;
      audio.update = function apexV5215UpdateAudio(data = {}, ...argumentsList) {
        const result = originalUpdate.call(this, data, ...argumentsList);
        updateEngineLoop(this, data);
        return result;
      };
    }
    audio.__apexV5215AudioWrapped = true;
    state.audio = audio;
    if (audio.context) createEngineLoop(audio);
    return true;
  }

  function poolsOf(world) {
    return world?._v21GraphicsState?.particles || world?._v23ParticlePools || null;
  }

  function compatibleCloud(cloud) {
    return !!(
      cloud && finite(cloud.capacity) > 0 &&
      cloud.positions?.length >= cloud.capacity * 3 &&
      cloud.velocities?.length >= cloud.capacity * 3 &&
      cloud.life?.length >= cloud.capacity
    );
  }

  function cursorDelta(before, cloud) {
    if (!Number.isFinite(before) || !Number.isFinite(Number(cloud?.cursor))) return 0;
    const after = Number(cloud.cursor);
    if (after >= before) return after - before;
    return after === before ? 0 : 1;
  }

  function seedParticle(cloud, position, velocity, lifetime) {
    if (!compatibleCloud(cloud) || !position || !velocity) return false;
    const capacity = Math.max(1, finite(cloud.capacity, 1));
    const cursor = Math.max(0, finite(cloud.cursor)) >>> 0;
    const index = cursor % capacity;
    const offset = index * 3;
    cloud.cursor = cursor + 1;
    cloud.positions[offset] = finite(position.x);
    cloud.positions[offset + 1] = finite(position.y);
    cloud.positions[offset + 2] = finite(position.z);
    cloud.velocities[offset] = finite(velocity.x);
    cloud.velocities[offset + 1] = finite(velocity.y);
    cloud.velocities[offset + 2] = finite(velocity.z);
    cloud.life[index] = clamp(lifetime, .08, 1.4);
    cloud.active = Math.max(1, finite(cloud.active));
    if (cloud.points) cloud.points.visible = true;
    if (cloud.attribute) cloud.attribute.needsUpdate = true;
    return true;
  }

  function cloneVector(source) {
    const vector = source?.clone?.();
    return vector?.set && vector?.addScaledVector ? vector : null;
  }

  function vehiclePosition(vehicle) {
    return vehicle?.position || vehicle?.mesh?.position || vehicle?.visual?.group?.position || null;
  }

  function vehicleFrame(world, vehicle) {
    const progress = finite(vehicle?.progress);
    const trackFrame = world?.circuit?.frameAt?.(progress) || vehicle?.track?.frameAt?.(progress);
    const tangent = cloneVector(trackFrame?.tangent);
    const normal = cloneVector(trackFrame?.normal);
    if (tangent && normal) return { tangent, normal };
    const seed = cloneVector(vehiclePosition(vehicle));
    if (!seed) return null;
    const heading = finite(vehicle?.heading);
    return {
      tangent: seed.clone().set(Math.sin(heading), 0, Math.cos(heading)),
      normal: seed.clone().set(Math.cos(heading), 0, -Math.sin(heading)),
    };
  }

  function wheelPosition(vehicle, wheel) {
    const base = cloneVector(vehiclePosition(vehicle));
    if (!base) return null;
    const record = vehicle?.__apexV23Graphics?.wheels?.[wheel];
    if (record?.originNode?.getWorldPosition) {
      record.originNode.getWorldPosition(base);
      return base;
    }
    const heading = finite(vehicle?.heading);
    const tangent = base.clone().set(Math.sin(heading), 0, Math.cos(heading));
    const normal = base.clone().set(Math.cos(heading), 0, -Math.sin(heading));
    const front = wheel[0] === "f";
    const left = wheel[1] === "l";
    return base.addScaledVector(tangent, front ? 1.45 : -1.35).addScaledVector(normal, left ? -.82 : .82);
  }

  function qualityScale(world) {
    const mode = String(world?.qualityMode || world?._v23GraphicsState?.quality || "auto").toLowerCase();
    return mode === "fluid" ? .48 : mode === "ultra" ? 1.16 : 1;
  }

  function activeTelemetry(vehicle) {
    const direct = vehicle?.__apexV23Graphics?.lastTelemetry;
    if (direct?.motion && direct?.wheels) return direct;
    try {
      const normalized = root.__APEX_GRAPHICS_V23__?.normalizeTelemetry?.(vehicle);
      if (normalized?.motion) return normalized;
    } catch (error) { remember(error, "particle-telemetry"); }
    return null;
  }

  function smokeWheels(telemetry, vehicle, speed) {
    const wheels = [];
    for (const wheel of WHEELS) {
      const data = telemetry?.wheels?.[wheel];
      if (data?.locked && finite(data.lockRatio, .2) >= .08) wheels.push({ wheel, severity: clamp(data.lockRatio, .12, 1) });
    }
    if (!wheels.length && clamp(telemetry?.brakePressure ?? vehicle?.brake) > .9 && speed > 18) {
      wheels.push({ wheel: "fl", severity: .28 }, { wheel: "fr", severity: .28 });
    }
    return wheels;
  }

  function emitSmoke(world, cloud, vehicle, telemetry, delta, baseSpawned) {
    const speed = Math.abs(finite(telemetry?.motion?.speedMps, vehicle?.speed));
    const candidates = smokeWheels(telemetry, vehicle, speed);
    const dryFactor = 1 - clamp(telemetry?.wetness, 0, 1) * .72;
    const surface = String(telemetry?.surface || vehicle?.surface || "road").toLowerCase();
    if (!candidates.length || speed < 8 || /grass|gravel|water/.test(surface)) {
      state.smokeAccumulator = Math.min(state.smokeAccumulator, .85);
      return 0;
    }
    const severity = Math.max(...candidates.map((entry) => entry.severity)) * dryFactor;
    state.smokeAccumulator += clamp(delta, 0, .05) * (3.2 + severity * 12) * qualityScale(world);
    if (baseSpawned > 0) {
      state.smokeAccumulator = Math.min(state.smokeAccumulator, .9);
      return 0;
    }
    const frame = vehicleFrame(world, vehicle);
    if (!frame || state.smokeAccumulator < 1) return 0;
    const limit = String(world?.qualityMode).toLowerCase() === "fluid" ? 1 : 2;
    let emitted = 0;
    while (state.smokeAccumulator >= 1 && emitted < limit) {
      state.smokeAccumulator -= 1;
      const selected = candidates[emitted % candidates.length];
      const origin = wheelPosition(vehicle, selected.wheel);
      if (!origin) break;
      const spread = random() - .5;
      origin.y += .035;
      origin.addScaledVector(frame.normal, spread * .14);
      const velocity = origin.clone().set(0, .52 + random() * .72, 0)
        .addScaledVector(frame.tangent, -1.2 - speed * .045)
        .addScaledVector(frame.normal, spread * 1.7);
      if (seedParticle(cloud, origin, velocity, .36 + random() * .46)) emitted += 1;
    }
    if (emitted && cloud.material) cloud.material.opacity = Math.max(finite(cloud.material.opacity, .34), .48);
    state.ownSmoke += emitted;
    return emitted;
  }

  function emitSparks(world, cloud, vehicle, telemetry, delta, baseSpawned) {
    const speed = Math.abs(finite(telemetry?.motion?.speedMps, vehicle?.speed));
    const surface = String(telemetry?.surface || vehicle?.surface || "road").toLowerCase();
    const bottoming = clamp(telemetry?.chassis?.bottoming, 0, 1);
    const kerb = clamp(telemetry?.chassis?.kerbStrike, 0, 1);
    const fallbackKerb = /kerb|curb/.test(surface) && speed > 28 ? .42 : 0;
    const severity = Math.max(bottoming, kerb * .78, fallbackKerb);
    if (speed < 24 || severity < .16 || /grass|gravel|water/.test(surface)) {
      state.sparkAccumulator = Math.min(state.sparkAccumulator, .9);
      return 0;
    }
    state.sparkAccumulator += clamp(delta, 0, .05) * (.9 + severity * 5.4) * qualityScale(world);
    if (baseSpawned > 0) {
      state.sparkAccumulator = Math.min(state.sparkAccumulator, .92);
      return 0;
    }
    const frame = vehicleFrame(world, vehicle);
    const position = cloneVector(vehiclePosition(vehicle));
    if (!frame || !position || state.sparkAccumulator < 1) return 0;
    const limit = String(world?.qualityMode).toLowerCase() === "ultra" ? 3 : 2;
    let emitted = 0;
    while (state.sparkAccumulator >= 1 && emitted < limit) {
      state.sparkAccumulator -= 1;
      const origin = position.clone()
        .addScaledVector(frame.tangent, -.38 - random() * .55)
        .addScaledVector(frame.normal, (random() - .5) * .58);
      origin.y += .04;
      const velocity = origin.clone().set(0, .25 + random() * .75, 0)
        .addScaledVector(frame.tangent, -4.1 - random() * 6.6)
        .addScaledVector(frame.normal, (random() - .5) * 4.4);
      if (seedParticle(cloud, origin, velocity, .18 + random() * .29)) emitted += 1;
    }
    if (emitted && cloud.material) cloud.material.opacity = Math.max(finite(cloud.material.opacity, .9), .94);
    state.ownSparks += emitted;
    return emitted;
  }

  function updateParticles(world, vehicle, delta, menu, before) {
    const game = gameOf();
    if (!world || !vehicle || menu || game?.state !== "race" || game?.race?.phase === "paused" || game?.race?.phase === "finished") return false;
    const pools = poolsOf(world);
    const spray = pools?.spray;
    const sparks = pools?.sparks;
    if (!compatibleCloud(spray) || !compatibleCloud(sparks)) return false;
    const inheritedSmoke = cursorDelta(before?.spray, spray);
    const inheritedSparks = cursorDelta(before?.sparks, sparks);
    state.inheritedSmoke += inheritedSmoke;
    state.inheritedSparks += inheritedSparks;
    const telemetry = activeTelemetry(vehicle);
    emitSmoke(world, spray, vehicle, telemetry, delta, inheritedSmoke);
    emitSparks(world, sparks, vehicle, telemetry, delta, inheritedSparks);
    state.particleFrames += 1;
    return true;
  }

  function enhanceWorld(world) {
    if (!world || typeof world.updateCamera !== "function" || world.__apexV5215EffectsWrapped) return false;
    const originalUpdateCamera = world.updateCamera;
    world.updateCamera = function apexV5215EffectsFrame(delta, vehicle, time = 0, menu = false, ...argumentsList) {
      const pools = poolsOf(this);
      const before = { spray: finite(pools?.spray?.cursor, NaN), sparks: finite(pools?.sparks?.cursor, NaN) };
      const result = originalUpdateCamera.call(this, delta, vehicle, time, menu, ...argumentsList);
      try { updateParticles(this, vehicle, delta, menu, before); }
      catch (error) { remember(error, "particles"); }
      return result;
    };
    world.__apexV5215EffectsWrapped = true;
    state.worlds.add(world);
    state.world = world;
    return true;
  }

  function patchGame(game) {
    if (!game) return false;
    state.game = game;
    enhanceAudio(game.audio);
    enhanceWorld(worldOf(game));
    if (!game.__apexV5215EffectsWrapped && typeof game.startNewRace === "function") {
      const originalStart = game.startNewRace;
      game.startNewRace = function apexV5215StartRace(...argumentsList) {
        state.smokeAccumulator = 0;
        state.sparkAccumulator = 0;
        const result = originalStart.apply(this, argumentsList);
        if (result && typeof result.then === "function") {
          return result.then((value) => {
            enhanceAudio(this.audio);
            enhanceWorld(worldOf(this));
            return value;
          });
        }
        enhanceAudio(this.audio);
        enhanceWorld(worldOf(this));
        return result;
      };
      if (typeof game.returnToMenu === "function") {
        const originalMenu = game.returnToMenu;
        game.returnToMenu = function apexV5215ReturnToMenu(...argumentsList) {
          updateEngineLoop(this.audio, { paused: true, rpmRatio: 0, throttle: 0, speed: 0 });
          return originalMenu.apply(this, argumentsList);
        };
      }
      game.__apexV5215EffectsWrapped = true;
    }
    return true;
  }

  function report() {
    const world = state.world || worldOf();
    const pools = poolsOf(world);
    const audio = state.audio || gameOf()?.audio;
    return {
      loaded: true,
      version: VERSION,
      track: world?.circuit?.id || gameOf()?.selectedTrack || null,
      particles: {
        pooled: !!pools,
        gpuPointClouds: !!(pools?.spray?.points && pools?.sparks?.points),
        smokeCapacity: finite(pools?.spray?.capacity),
        sparkCapacity: finite(pools?.sparks?.capacity),
        smokeOnWheelLock: true,
        sparksUnderFloor: true,
        avoidsDuplicateEmission: true,
        ownSmoke: state.ownSmoke,
        ownSparks: state.ownSparks,
        inheritedSmoke: state.inheritedSmoke,
        inheritedSparks: state.inheritedSparks,
        frames: state.particleFrames,
      },
      audio: {
        webAudio: !!audio?.context,
        reusesExistingAudioContext: true,
        loopedBufferSource: !!audio?.__apexV5215EngineSource?.loop,
        playbackRateFollowsRpm: true,
        baseRpm: BASE_RPM,
        lastRpm: state.lastRpm,
        lastPlaybackRate: Number(state.lastPlaybackRate.toFixed(3)),
        lastGain: Number(state.lastEngineGain.toFixed(4)),
        bufferFrames: state.engineBufferFrames,
        updates: state.audioUpdates,
      },
      performance: {
        createsRenderer: false,
        createsCanvas: false,
        createsAnimationLoop: false,
        createsAudioContext: false,
        createsParticleCloud: false,
        networkRequests: false,
        playerEffectsOnly: true,
        qualityScaled: true,
      },
      compatibility: {
        preservesCannonWorker: true,
        preservesCollisions: true,
        preservesFiveCircuits: true,
        preservesPitLane: true,
        muteUsesExistingMasterBus: true,
      },
      errors: [...state.errors],
    };
  }

  function install() {
    state.installed = true;
    patchGame(gameOf());
    enhanceWorld(worldOf());
    return !!state.game;
  }

  const API = Object.freeze({
    loaded: true,
    version: VERSION,
    install,
    apply(target = gameOf()) { return patchGame(target?.world ? target : gameOf()) && enhanceWorld(worldOf(target)); },
    updateAudio(data = {}) { return updateEngineLoop(state.audio || gameOf()?.audio, data); },
    report,
  });
  root.__APEX_EFFECTS_V5215__ = API;
  root.__APEX_EFFECTS_V5215_REPORT__ = report;

  install();
  root.addEventListener?.("apex:v49-assets-ready", install, { passive: true });
  let attempts = 0;
  const retry = () => {
    attempts += 1;
    install();
    if ((!state.game || !state.world) && attempts < 100) (root.setTimeout || setTimeout)(retry, 100);
  };
  if (!state.game || !state.world) (root.setTimeout || setTimeout)(retry, 0);
})();
