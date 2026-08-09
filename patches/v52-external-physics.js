/* APEX FORMULA V52.13 — Cannon-es + Worker + raycast + Pacejka.
 *
 * Le module ne remplace pas brutalement les garde-fous déjà présents : Cannon
 * devient la source externe des contacts de suspension, des charges de roue et
 * des forces latérales, tandis que le fixed-step canonique applique ses
 * résultats sans créer une seconde boucle de rendu. Si Worker est bloqué ou
 * indisponible, la V52.11 reste le secours local et le jeu continue hors ligne.
 */
(() => {
  "use strict";

  const root = typeof window !== "undefined" ? window : globalThis;
  const VERSION = "52.13";
  const WORKER_FILE = "apex-physics-v5213-worker.js";
  const TRACKS = Object.freeze(["spa", "monaco", "monza", "silverstone", "zandvoort"]);
  const COMPOUND_GRIP = Object.freeze({ soft: 1.04, medium: 1, hard: .965, inter: .82, wet: .69 });
  const stats = {
    workerRequested: false,
    workerReady: false,
    workerFailures: 0,
    workerMessages: 0,
    stepsSent: 0,
    stepsDropped: 0,
    resultsApplied: 0,
    fallbackSteps: 0,
    raycastSamples: 0,
    pacejkaSamples: 0,
    errors: [],
  };

  const finite = (value, fallback = 0) => Number.isFinite(Number(value)) ? Number(value) : fallback;
  const clamp = (value, minimum = 0, maximum = 1) => Math.max(minimum, Math.min(maximum, finite(value, minimum)));
  const damp = (current, target, rate, delta) => {
    const amount = 1 - Math.exp(-Math.max(0, finite(rate)) * clamp(delta, 0, .12));
    return finite(current, target) + (finite(target, current) - finite(current, target)) * amount;
  };
  const text = (value) => String(value ?? "").trim().toLowerCase();

  function remember(error) {
    stats.errors.push(String(error?.message || error).slice(0, 240));
    if (stats.errors.length > 8) stats.errors.shift();
    try { root.gameDoctor?.breadcrumb?.("physics.v5213-error", { message: String(error?.message || error) }); } catch (_) { /* facultatif */ }
  }

  // Simplified Pacejka Magic Formula, also exposed for the telemetry panel and tests.
  function pacejka(slipAngle, loadN, grip = 1, compound = "medium") {
    const B = 9.6;
    const C = 1.34;
    const D = Math.max(0, finite(loadN)) * clamp(grip, .05, 1.2) * (COMPOUND_GRIP[text(compound)] || 1);
    const E = .97;
    const x = B * finite(slipAngle);
    return D * Math.sin(C * Math.atan(x - E * (x - Math.atan(x))));
  }

  function trackIdFor(track) {
    return text(track?.id || track?.name || "circuit").replace(/[^a-z0-9_-]/g, "-") || "circuit";
  }

  function sampleTrack(track) {
    if (!track?.frameAt) return [];
    const length = Math.max(100, finite(track.length, 5000));
    const count = clamp(Math.round(length / 22), 256, 768);
    const samples = [];
    for (let index = 0; index < count; index += 1) {
      const frame = track.frameAt(index / count, 0);
      if (!frame?.position) continue;
      samples.push({
        x: finite(frame.position.x),
        y: finite(frame.position.y),
        z: finite(frame.position.z),
        normalX: finite(frame.normal?.x, 1),
        normalZ: finite(frame.normal?.z, 0),
        leftWidth: clamp(frame.leftWidth, 2, 20),
        rightWidth: clamp(frame.rightWidth, 2, 20),
      });
    }
    return samples;
  }

  function workerUrl() {
    const base = root.document?.baseURI || root.location?.href;
    if (!base || typeof URL !== "function") return null;
    try { return new URL(WORKER_FILE, base); } catch (error) { remember(error); return null; }
  }

  class CannonWorkerBridge {
    constructor() {
      this.worker = null;
      this.enabled = false;
      this.ready = false;
      this.lastError = null;
      this.nextRequestId = 1;
      this.pendingByVehicle = new WeakMap();
      this.lastResult = new WeakMap();
      this.vehicleState = new WeakMap();
      this.sentTracks = new WeakSet();
      this.sentTrackIds = new Set();
      this.trackSamples = new Map();
      this.liveVehicles = new Set();
      this._create();
    }

    _create() {
      const WorkerCtor = root.Worker || globalThis.Worker;
      if (typeof WorkerCtor !== "function") {
        this.lastError = "Web Worker indisponible dans ce contexte.";
        return;
      }
      const url = workerUrl();
      if (!url) {
        this.lastError = "URL locale du worker introuvable.";
        return;
      }
      try {
        stats.workerRequested = true;
        this.worker = new WorkerCtor(url);
        this.enabled = true;
        this.worker.onmessage = (event) => this._message(event?.data || {});
        this.worker.onerror = (event) => {
          this.enabled = false;
          this.ready = false;
          this.lastError = String(event?.message || "Erreur Worker de physique.");
          stats.workerFailures += 1;
          remember(this.lastError);
        };
      } catch (error) {
        this.enabled = false;
        this.lastError = String(error?.message || error);
        stats.workerFailures += 1;
        remember(error);
      }
    }

    _message(message) {
      stats.workerMessages += 1;
      if (message.type === "ready") {
        this.ready = true;
        stats.workerReady = true;
        return;
      }
      if (message.type === "error") {
        this.lastError = message.message || "Erreur Cannon-es.";
        stats.workerFailures += 1;
        if (message.vehicleId) this.pendingByVehicle.delete?.(message.vehicleId);
        remember(this.lastError);
        return;
      }
      if (message.type !== "stepResult") return;
      const vehicle = [...this.liveVehicles].find((candidate) => this.vehicleState.get(candidate)?.id === message.vehicleId);
      if (!vehicle) return;
      this.pendingByVehicle.delete(vehicle);
      this.lastResult.set(vehicle, message);
      stats.raycastSamples += finite(message.raycast?.suspensionRays);
      stats.pacejkaSamples += 1;
    }

    _ensureTrack(track) {
      if (!track?.frameAt || !this.enabled) return null;
      const id = trackIdFor(track);
      let samples = this.trackSamples.get(track);
      if (!samples) {
        samples = sampleTrack(track);
        this.trackSamples.set(track, samples);
      }
      if (!this.sentTracks.has(track) && samples.length >= 8) {
        try {
          this.worker.postMessage({ type: "initTrack", trackId: id, samples });
          this.sentTracks.add(track);
          this.sentTrackIds.add(id);
        } catch (error) { remember(error); }
      }
      return { id, samples };
    }

    _vehicleState(vehicle, track) {
      let state = this.vehicleState.get(vehicle);
      if (!state) {
        state = { id: vehicle.isPlayer ? "player" : String(vehicle.id || `ai-${this.liveVehicles.size}`), track, steps: 0, synced: false };
        this.vehicleState.set(vehicle, state);
      }
      state.track = track;
      this.liveVehicles.add(vehicle);
      return state;
    }

    _inputFor(vehicle, game) {
      if (vehicle.isPlayer) {
        const input = game?.input?.state || {};
        return {
          throttle: finite(vehicle.throttle, finite(input.throttle)),
          brake: finite(vehicle.brake, finite(input.brake)),
          steerAngle: finite(vehicle.steerAngle, (finite(input.left) - finite(input.right)) * .45),
        };
      }
      const frame = vehicle.track?.frameAt?.(finite(vehicle.progress) + Math.max(12, Math.abs(finite(vehicle.speed)) * .35) / Math.max(1, finite(vehicle.track.length, 1)));
      const target = finite(frame?.targetSpeed, 70) * finite(vehicle.skill, 1);
      return {
        throttle: vehicle.speed < target - 1 ? 1 : 0,
        brake: vehicle.speed > target + 4 ? clamp((vehicle.speed - target) / 18, 0, 1) : 0,
        steerAngle: clamp((finite(vehicle.lane) - finite(vehicle.baseLane)) * .13, -.45, .45),
      };
    }

    step(vehicle, delta, game) {
      if (!vehicle || !this.enabled || !vehicle.track) {
        stats.fallbackSteps += 1;
        return;
      }
      const track = this._ensureTrack(vehicle.track);
      if (!track) return;
      const state = this._vehicleState(vehicle, vehicle.track);
      if (this.pendingByVehicle.has(vehicle)) {
        stats.stepsDropped += 1;
        return;
      }
      const input = this._inputFor(vehicle, game);
      const requestId = this.nextRequestId++;
      const shouldSync = !state.synced || state.steps % 24 === 0;
      state.steps += 1;
      state.synced = true;
      try {
        this.pendingByVehicle.set(vehicle, requestId);
        this.worker.postMessage({
          type: "step",
          requestId,
          vehicleId: state.id,
          trackId: track.id,
          trackSamples: this.sentTrackIds.has(track.id) ? undefined : track.samples,
          sync: shouldSync,
          delta,
          mass: finite(vehicle.mass, 798),
          position: {
            x: finite(vehicle.position?.x),
            y: finite(vehicle.position?.y),
            z: finite(vehicle.position?.z),
          },
          heading: finite(vehicle.heading),
          speed: finite(vehicle.speed),
          yawRate: finite(vehicle.yawRate),
          throttle: input.throttle,
          brake: input.brake,
          steerAngle: input.steerAngle,
          compound: text(vehicle.tyreCompound || vehicle.compound || "medium"),
          tireTemp: finite(vehicle.tireTemp, finite(vehicle.tyreTemperature, 88)),
          tyreWear: finite(vehicle.tyreWear, finite(vehicle.wear)),
        });
        stats.stepsSent += 1;
      } catch (error) {
        this.pendingByVehicle.delete(vehicle);
        this.enabled = false;
        this.lastError = String(error?.message || error);
        stats.workerFailures += 1;
        remember(error);
      }
    }

    apply(vehicle, delta) {
      const result = this.lastResult.get(vehicle);
      if (!result) return null;
      const blend = vehicle.isPlayer ? .22 : .12;
      const pose = result.pose;
      if (pose && Number.isFinite(Number(pose.speed))) {
        const maximum = finite(vehicle.maxSpeed, 94);
        vehicle.speed = clamp(damp(finite(vehicle.speed), finite(pose.speed), 2.2 * blend, delta), -9, maximum);
        if (Number.isFinite(Number(result.accelerations?.targetYawRate))) {
          vehicle.yawRate = damp(finite(vehicle.yawRate), finite(result.accelerations.targetYawRate), 2.5 * blend, delta);
        }
      }
      vehicle.__apexV5213External = result;
      vehicle.__apexV5213ExternalEngine = "cannon-es";
      stats.resultsApplied += 1;
      return result;
    }

    telemetry(vehicle) {
      const result = this.lastResult.get(vehicle);
      if (!result) return null;
      return {
        version: VERSION,
        engine: result.engine,
        worker: result.worker,
        grip: finite(result.grip),
        lateralForceN: finite(result.lateralForceN),
        contactWheels: finite(result.contactWheels),
        raycast: result.raycast,
        pacejka: result.pacejka,
        wheels: result.wheels,
      };
    }

    report() {
      return {
        loaded: true,
        version: VERSION,
        engine: "cannon-es",
        worker: {
          requested: stats.workerRequested,
          available: !!this.worker,
          enabled: this.enabled,
          ready: this.ready,
          lastError: this.lastError,
        },
        suspension: {
          raycast: true,
          verticalRaysPerVehicle: 4,
          roadMesh: "cannon-es Trimesh",
        },
        tyres: {
          pacejka: true,
          model: "simplified-pacejka",
          compounds: Object.keys(COMPOUND_GRIP),
          thermalAndWearInputs: true,
        },
        fallback: {
          v5211Preserved: true,
          usedWhenWorkerUnavailable: !this.enabled,
        },
        architecture: {
          sharedFixedStep: true,
          createsRenderer: false,
          createsCanvas: false,
          createsAnimationLoop: false,
          networkRequests: false,
        },
        stats: { ...stats, errors: [...stats.errors] },
      };
    }

    shutdown() {
      try { this.worker?.terminate?.(); } catch (_) { /* déjà arrêté */ }
      this.worker = null;
      this.enabled = false;
      this.ready = false;
    }
  }

  let bridge = null;
  function getBridge() {
    if (!bridge) bridge = new CannonWorkerBridge();
    return bridge;
  }

  if (typeof _u === "function") {
    const GameBase = _u;
    _u = class extends GameBase {
      constructor(...argumentsList) {
        super(...argumentsList);
        this.__apexV5213Physics = getBridge();
      }
      fixedUpdate(delta) {
        const result = super.fixedUpdate(delta);
        if (this.race?.phase !== "racing") return result;
        const physics = this.__apexV5213Physics || getBridge();
        const vehicles = [this.player, ...(this.aiVehicles || [])].filter(Boolean);
        for (const vehicle of vehicles) physics.apply(vehicle, delta);
        for (const vehicle of vehicles) physics.step(vehicle, delta, this);
        return result;
      }
      async startNewRace(...argumentsList) {
        const result = await super.startNewRace(...argumentsList);
        this.__apexV5213Physics = getBridge();
        return result;
      }
      returnToMenu(...argumentsList) {
        const result = super.returnToMenu(...argumentsList);
        this.__apexV5213Physics?.liveVehicles?.clear?.();
        return result;
      }
    };
  }

  root.__APEX_PHYSICS_V5213__ = Object.freeze({
    loaded: true,
    version: VERSION,
    engine: "cannon-es",
    worker: true,
    raycastSuspension: true,
    pacejka: true,
    getBridge,
    pacejka,
    telemetry(vehicle = root.__APEX_FORMULA__?.player) { return getBridge().telemetry(vehicle); },
    report(target = root.__APEX_FORMULA__) {
      const report = getBridge().report();
      report.track = target?.world?.circuit?.id || null;
      report.telemetry = target?.player ? getBridge().telemetry(target.player) : null;
      return report;
    },
    shutdown() { return getBridge().shutdown(); },
  });
  root.__APEX_PHYSICS_V5213_REPORT__ = root.__APEX_PHYSICS_V5213__.report;
})();
