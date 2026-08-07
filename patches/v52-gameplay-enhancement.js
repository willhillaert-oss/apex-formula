/* APEX FORMULA V52.2 — gameplay/racecraft layer.
 *
 * This layer sits on top of the existing V21–V34 physics, V24 pit system and
 * V47–V50 race director. It improves the feel of the controls and the AI
 * without creating a renderer, a canvas, a second animation loop or a second
 * physics engine. The canonical fixed-step loop remains authoritative.
 */
(() => {
  "use strict";

  const root = typeof window !== "undefined" ? window : globalThis;
  const VERSION = "52.2";
  const TRACKS = Object.freeze(["spa", "monaco", "monza", "silverstone", "zandvoort"]);
  const MODES = Object.freeze(["assisted", "sport", "pro"]);
  const state = {
    installed: false,
    playerUpdates: 0,
    aiUpdates: 0,
    assistSamples: 0,
    passRequests: 0,
    safeFollowSamples: 0,
    cleanLaps: 0,
    trackLimitWarnings: 0,
    lastContactAt: -Infinity,
    lastLap: 0,
    lastMessageAt: -Infinity,
    errors: [],
  };

  const finite = (value, fallback = 0) => Number.isFinite(Number(value)) ? Number(value) : fallback;
  const clamp = (value, minimum = 0, maximum = 1) => Math.min(maximum, Math.max(minimum, finite(value, minimum)));
  const damp = (current, target, rate, delta) => {
    const amount = 1 - Math.exp(-Math.max(0, finite(rate)) * clamp(delta, 0, 0.1));
    return finite(current, target) + (finite(target, current) - finite(current, target)) * amount;
  };
  const text = (value) => String(value ?? "").trim().toLowerCase();
  const game = () => root.__APEX_FORMULA__ || null;
  const showMessage = (message, tone = "info", duration = 1200) => {
    const current = game();
    const now = root.performance?.now?.() ?? Date.now();
    if (!current?.ui?.showMessage || now - state.lastMessageAt < 850) return false;
    state.lastMessageAt = now;
    current.ui.showMessage(message, tone, duration);
    return true;
  };

  function modeFor(vehicle) {
    const mode = text(vehicle?.driveMode || game()?.settings?.drivingMode || "sport");
    return MODES.includes(mode) ? mode : "sport";
  }

  function playerState(vehicle) {
    if (!vehicle.__apexV52Gameplay) {
      vehicle.__apexV52Gameplay = {
        steer: 0,
        throttle: 0,
        offTrackTime: 0,
        lastProgress: finite(vehicle.progress),
        lastSurface: text(vehicle.surface || "road"),
        lastDamage: finite(vehicle.damage),
        lastSlip: 0,
      };
    }
    return vehicle.__apexV52Gameplay;
  }

  function controlsFor(vehicle, input = {}, delta = 1 / 60) {
    const pitServiceState = text(vehicle?.pitServiceState);
    // Entering the pit lane must remain driveable: the native pit runtime
    // owns the 80 km/h limiter and the box approach. Only the actual service
    // window (or its short release hold) may override the driver's inputs.
    if (["servicing", "complete"].includes(pitServiceState)) {
      return { ...input, throttle: 0, brake: 1, left: 0, right: 0, boost: false };
    }
    const pitLaneInput = vehicle?.inPitLane ? { ...input, boost: false } : input;
    const mode = modeFor(vehicle);
    const stateForVehicle = playerState(vehicle);
    const rawSteer = clamp(finite(pitLaneInput.left) - finite(pitLaneInput.right), -1, 1);
    const deadzone = 0.045;
    const centredSteer = Math.abs(rawSteer) < deadzone
      ? 0
      : Math.sign(rawSteer) * clamp((Math.abs(rawSteer) - deadzone) / (1 - deadzone), 0, 1);
    const speedRatio = clamp(Math.abs(finite(vehicle.speed)) / 76, 0, 1);
    const highSpeedSensitivity = mode === "assisted" ? 0.88 : mode === "sport" ? 0.78 : 0.69;
    const speedSensitivity = 1 - (1 - highSpeedSensitivity) * Math.pow(speedRatio, 1.55);
    const steeringTarget = Math.sign(centredSteer) * Math.pow(Math.abs(centredSteer), 1.13) * speedSensitivity;
    const steerRate = mode === "assisted" ? 9.5 : mode === "sport" ? 13.5 : 17.5;
    stateForVehicle.steer = damp(stateForVehicle.steer, steeringTarget, steerRate, delta);

    const rawBrake = clamp(finite(pitLaneInput.brake));
    const shapedBrake = rawBrake >= 0.985 ? 1 : Math.pow(rawBrake, 0.78);
    const rawThrottle = clamp(finite(pitLaneInput.throttle));
    const wetness = clamp(vehicle.trackWetness ?? vehicle.__apexV21Physics?.wetness, 0, 1);
    const grip = clamp(vehicle.tyreGrip ?? vehicle.__apexV21Physics?.grip, 0.35, 1.1);
    const surface = text(vehicle.surface || "road");
    const lowGrip = clamp(1 - grip, 0, 0.65);
    const surfacePenalty = surface === "grass" ? 1 : surface === "kerb" ? 0.32 : 0;
    const assistStrength = mode === "assisted" ? 0.28 : mode === "sport" ? 0.13 : 0;
    const tractionDemand = lowGrip * 0.9 + wetness * 0.46 + surfacePenalty * 0.7;
    let throttle = rawThrottle;
    if (assistStrength > 0 && throttle > stateForVehicle.throttle && throttle > 0.46) {
      throttle *= clamp(1 - assistStrength * tractionDemand, 0.57, 1);
    }
    if (shapedBrake > 0.35) throttle *= clamp(1 - shapedBrake * 0.88, 0, 1);
    if (mode !== "pro") {
      const rampRate = mode === "assisted" ? 15 : 21;
      throttle = damp(stateForVehicle.throttle, throttle, rampRate, delta);
    }
    stateForVehicle.throttle = clamp(throttle);
    stateForVehicle.lastSlip = finite(vehicle.wheelSlip, stateForVehicle.lastSlip);
    stateForVehicle.lastSurface = surface;
    stateForVehicle.lastDamage = finite(vehicle.damage, stateForVehicle.lastDamage);
    state.assistSamples += 1;

    return {
      ...pitLaneInput,
      left: stateForVehicle.steer > 0 ? stateForVehicle.steer : 0,
      right: stateForVehicle.steer < 0 ? -stateForVehicle.steer : 0,
      brake: shapedBrake,
      throttle: stateForVehicle.throttle,
    };
  }

  function forwardDistance(track, from, to) {
    let distance = finite(to) - finite(from);
    if (distance < 0) distance += 1;
    return distance * Math.max(1, finite(track?.length, 1));
  }

  function laneBounds(vehicle) {
    const frame = vehicle?.track?.frameAt?.(finite(vehicle.progress), finite(vehicle.lane ?? vehicle.lateral));
    return {
      minimum: -(Math.max(2, finite(frame?.rightWidth, 7.85)) - 1.12),
      maximum: Math.max(2, finite(frame?.leftWidth, 7.85)) - 1.12,
    };
  }

  function laneFree(candidate, target, vehicles, distance = 15) {
    return !(vehicles || []).some((other) => {
      if (!other || other === candidate || other.finished || other.inPitLane) return false;
      const gap = Math.abs(finite(other.lane ?? other.lateral) - target);
      if (gap > 1.45) return false;
      const ahead = forwardDistance(candidate.track, candidate.progress, other.progress);
      const behind = forwardDistance(candidate.track, other.progress, candidate.progress);
      return ahead < distance || behind < 8;
    });
  }

  function racecraftFor(vehicle, difficulty, vehicles) {
    const rivals = (vehicles || []).filter((other) => other && other !== vehicle && !other.finished && !other.inPitLane);
    const nearby = rivals
      .map((other) => ({
        vehicle: other,
        distance: forwardDistance(vehicle.track, vehicle.progress, other.progress),
        lane: finite(other.lane ?? other.lateral),
      }))
      .filter((entry) => entry.distance > 0.8 && entry.distance < 23)
      .sort((a, b) => a.distance - b.distance)[0];
    if (!nearby) return { difficulty, target: null, following: false };

    const ownLane = finite(vehicle.lane ?? vehicle.lateral);
    const sameLane = Math.abs(nearby.lane - ownLane) < 1.5;
    const faster = finite(vehicle.speed) > finite(nearby.vehicle.speed) + 0.6 || finite(difficulty) > 1;
    if (!sameLane) return { difficulty, target: null, following: false };

    const bounds = laneBounds(vehicle);
    const leftTarget = clamp(Math.max(1.65, ownLane + 2.05), bounds.minimum, bounds.maximum);
    const rightTarget = clamp(Math.min(-1.65, ownLane - 2.05), bounds.minimum, bounds.maximum);
    const leftFree = laneFree(vehicle, leftTarget, rivals);
    const rightFree = laneFree(vehicle, rightTarget, rivals);
    const target = faster && nearby.distance > 4.2
      ? leftFree ? leftTarget : rightFree ? rightTarget : null
      : null;
    if (target !== null) state.passRequests += 1;
    else state.safeFollowSamples += 1;
    return {
      difficulty: sameLane ? finite(difficulty) * clamp(0.84 + nearby.distance / 82, 0.84, 1) : difficulty,
      target,
      following: true,
    };
  }

  function updateRaceDirector(current, delta) {
    const player = current?.player;
    const race = current?.race;
    if (!player || !race || race.phase !== (typeof nu !== "undefined" ? nu.RACING : "racing")) return;
    const local = playerState(player);
    const frame = player.track?.frameAt?.(finite(player.progress), finite(player.lateral));
    const width = finite(player.lateral) >= 0 ? finite(frame?.leftWidth, 7.85) : finite(frame?.rightWidth, 7.85);
    const offTrack = text(player.surface) === "grass" || Math.abs(finite(player.lateral)) > width + 0.28;
    local.offTrackTime = offTrack ? local.offTrackTime + clamp(delta, 0, 0.1) : Math.max(0, local.offTrackTime - clamp(delta, 0, 0.1) * 2);
    if (local.offTrackTime >= 0.72 && !local.limitWarned) {
      local.limitWarned = true;
      state.trackLimitWarnings += 1;
      showMessage("LIMITE DE PISTE · REVIENS SUR L’ASPHALTE", "warning", 1250);
    } else if (!offTrack) {
      local.limitWarned = false;
    }

    const entrant = current.entrantByVehicle?.get?.(player);
    const lap = Math.max(0, Math.floor(finite(entrant?.completedLaps, 0)));
    if (lap > state.lastLap) {
      if (local.offTrackTime <= 0.02 && finite(player.damage) < 8 && finite(player.wrongWaySeconds) <= 0) {
        state.cleanLaps += 1;
        showMessage(`TOUR PROPRE · ${lap}`, "success", 1050);
      }
      state.lastLap = lap;
    }

    const contact = root.__APEX_V34_PHYSICS_AI__?.getStats?.()?.lastContact;
    const contactKey = contact
      ? `${contact.type || ""}:${contact.aPart || ""}:${contact.bPart || ""}:${Math.round(finite(contact.penetration) * 100)}`
      : "";
    if (contactKey && contactKey !== state.lastContactKey && contact.type === "player-ai") {
      state.lastContactKey = contactKey;
      if (showMessage("CONTACT · GARDE LA VOITURE SOUS CONTRÔLE", "warning", 1000)) state.lastContactAt = root.performance?.now?.() ?? Date.now();
    }
  }

  if (typeof Xl === "function") {
    const PlayerBase = Xl;
    Xl = class extends PlayerBase {
      constructor(...args) {
        super(...args);
        playerState(this);
      }
      update(delta, input) {
        const controls = controlsFor(this, input || {}, delta);
        const result = super.update(delta, controls);
        const telemetry = this.__apexV21Physics;
        const local = playerState(this);
        local.lastSlip = finite(this.wheelSlip, telemetry?.sideslipAngle ?? local.lastSlip);
        state.playerUpdates += 1;
        return result;
      }
    };
  }

  if (typeof Zl === "function") {
    const AiBase = Zl;
    Zl = class extends AiBase {
      constructor(...args) {
        super(...args);
        this.__apexV52Ai = { targetLane: null };
      }
      update(delta, difficulty, vehicles = []) {
        const racecraft = racecraftFor(this, difficulty, vehicles);
        if (racecraft.target !== null && Number.isFinite(this.aiBaseLane)) {
          const bounds = laneBounds(this);
          this.aiBaseLane = damp(this.aiBaseLane, clamp(racecraft.target, bounds.minimum, bounds.maximum), 2.4, delta);
          this.__apexV52Ai.targetLane = this.aiBaseLane;
        } else {
          this.__apexV52Ai.targetLane = null;
        }
        const result = super.update(delta, racecraft.difficulty, vehicles);
        state.aiUpdates += 1;
        return result;
      }
    };
  }

  if (typeof _u === "function") {
    const GameBase = _u;
    _u = class extends GameBase {
      constructor(...args) {
        super(...args);
        this.__apexV52Gameplay = { started: false, elapsed: 0 };
      }
      async startNewRace(...args) {
        const result = await super.startNewRace(...args);
        state.lastLap = 0;
        state.lastContact = null;
        this.__apexV52Gameplay = { started: true, elapsed: 0 };
        state.lastContactKey = "";
        this.player && playerState(this.player);
        showMessage("RACECRAFT ACTIF · TRAJECTOIRES ET ADHÉRENCE ADAPTATIVES", "info", 1500);
        return result;
      }
      fixedUpdate(delta) {
        const result = super.fixedUpdate(delta);
        if (this.__apexV52Gameplay?.started) {
          this.__apexV52Gameplay.elapsed += clamp(delta, 0, 0.1);
          updateRaceDirector(this, delta);
        }
        return result;
      }
      returnToMenu(...args) {
        this.__apexV52Gameplay = { started: false, elapsed: 0 };
        return super.returnToMenu(...args);
      }
    };
  }

  function report(target = game()) {
    const player = target?.player;
    const local = player?.__apexV52Gameplay;
    return {
      loaded: true,
      version: VERSION,
      track: target?.world?.circuit?.id || null,
      mode: modeFor(player),
      race: target?.race?.phase || null,
      controls: {
        progressiveSteering: true,
        speedSensitiveSteering: true,
        analogueBrakeCurve: true,
        tractionAssistBySurface: true,
        pitServiceInputPreserved: true,
      },
      racecraft: {
        safeFollowing: true,
        opportunisticOvertakes: true,
        visibleTrackLimitFeedback: true,
        cleanLaps: state.cleanLaps,
        trackLimitWarnings: state.trackLimitWarnings,
      },
      counters: {
        playerUpdates: state.playerUpdates,
        aiUpdates: state.aiUpdates,
        assistSamples: state.assistSamples,
        passRequests: state.passRequests,
        safeFollowSamples: state.safeFollowSamples,
      },
      telemetry: local ? {
        steer: Number(finite(local.steer).toFixed(3)),
        throttle: Number(finite(local.throttle).toFixed(3)),
        surface: local.lastSurface,
        slip: Number(finite(local.lastSlip).toFixed(3)),
      } : null,
      architecture: {
        sharedFixedStep: true,
        createsRenderer: false,
        createsCanvas: false,
        createsAnimationLoop: false,
        createsPhysicsEngine: false,
        networkRequests: false,
      },
      tracks: [...TRACKS],
    };
  }

  state.installed = true;
  root.__APEX_GAMEPLAY_V52__ = Object.freeze({ loaded: true, version: VERSION, modes: MODES, tracks: TRACKS, report });
  root.__APEX_GAMEPLAY_V52_REPORT__ = report();
})();
