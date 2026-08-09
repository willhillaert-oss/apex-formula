/* APEX FORMULA V52.11 — adhérence, pneus et contacts réalistes sur PC.
 *
 * Cette couche est volontairement additive : les modèles V22/V23/V34 restent
 * les fournisseurs de base (freins, dégâts, collisions visibles et pit-stop),
 * puis cette passe consolide leurs valeurs à la fin de chaque mise à jour de
 * voiture. Aucun renderer, worker, réseau ou boucle de rendu supplémentaire
 * n'est créé.
 */
(() => {
  "use strict";

  const root = typeof window !== "undefined" ? window : globalThis;
  const VERSION = "52.11";
  const COMPOUNDS = Object.freeze({
    soft:   Object.freeze({ grip: 1.055, wear: 1.38, heat: 1.10, ideal: 96, wet: .46 }),
    medium: Object.freeze({ grip: 1.025, wear: 1.00, heat: 1.00, ideal: 94, wet: .49 }),
    hard:   Object.freeze({ grip: .995,  wear: .70, heat: .91, ideal: 92, wet: .53 }),
    inter:  Object.freeze({ grip: .965,  wear: 1.12, heat: .88, ideal: 78, wet: .92 }),
    wet:    Object.freeze({ grip: .925,  wear: 1.25, heat: .82, ideal: 66, wet: 1.04 }),
  });
  const WHEELS = Object.freeze(["fl", "fr", "rl", "rr"]);
  const stats = {
    updates: 0,
    vehicles: 0,
    cornerCorrections: 0,
    tyreHeatUpdates: 0,
    tyreWearUpdates: 0,
    wallContacts: 0,
    pairContacts: 0,
    finiteGuards: 0,
    movementClamps: 0,
    errors: 0,
  };
  const states = new WeakMap();
  const now = () => Number(root.performance?.now?.() ?? Date.now());
  const finite = (value, fallback = 0) => Number.isFinite(Number(value)) ? Number(value) : fallback;
  const clamp = (value, minimum = 0, maximum = 1) =>
    Math.max(minimum, Math.min(maximum, finite(value, minimum)));
  const damp = (current, target, rate, delta) => {
    const amount = 1 - Math.exp(-Math.max(0, rate) * clamp(delta, 0, .12));
    return finite(current, target) + (finite(target, current) - finite(current, target)) * amount;
  };
  const compoundName = (vehicle) => {
    const name = String(vehicle?.tyreCompound || "medium").toLowerCase();
    return COMPOUNDS[name] ? name : "medium";
  };
  const compoundFor = (vehicle) => COMPOUNDS[compoundName(vehicle)];
  const wetnessFor = (vehicle, game) => clamp(
    vehicle?.trackWetness ?? vehicle?.wetness ?? game?.world?._v17Wetness ?? game?.player?.trackWetness ?? 0,
    0, 1,
  );
  const normalizeAngle = (angle) => {
    let value = finite(angle);
    while (value > Math.PI) value -= Math.PI * 2;
    while (value < -Math.PI) value += Math.PI * 2;
    return value;
  };

  function remember(error) {
    stats.errors += 1;
    try { root.gameDoctor?.breadcrumb?.("physics.v5211-error", { message: String(error?.message || error) }); } catch (_) { /* diagnostics facultatifs */ }
  }

  function stateFor(vehicle) {
    if (!vehicle || typeof vehicle !== "object") return null;
    let state = states.get(vehicle);
    if (state) return state;
    const compound = compoundFor(vehicle);
    state = {
      version: VERSION,
      compound: compoundName(vehicle),
      wear: clamp(vehicle.tyreWear, 0, 1),
      temperatureC: finite(vehicle.tireTemp ?? vehicle.tyreTemperature, compound.ideal),
      grip: clamp(vehicle.tyreGrip ?? compound.grip, .34, 1.09),
      wetness: 0,
      corner: {
        curvature: 0,
        lateralDemand: 0,
        targetSpeed: null,
        overload: 0,
        penalty: 0,
      },
      controls: { throttle: 0, brake: 0, steer: 0 },
      lastPitStopCount: Math.max(0, Math.floor(finite(vehicle.pitStopCount))),
      serviceState: String(vehicle.pitServiceState || "idle"),
      wallCooldown: 0,
      pairClock: new WeakMap(),
      lastWarningAt: -Infinity,
      lastPosition: {
        x: finite(vehicle.position?.x),
        y: finite(vehicle.position?.y),
        z: finite(vehicle.position?.z),
      },
      lastHeading: finite(vehicle.heading),
      lastSpeed: finite(vehicle.speed),
    };
    states.set(vehicle, state);
    vehicle.__apexV5211Physics = state;
    return state;
  }

  function controlsFor(vehicle, input) {
    const source = input && typeof input === "object" ? input : vehicle;
    const left = finite(source?.left, 0);
    const right = finite(source?.right, 0);
    const steerValue = Number.isFinite(Number(source?.steer))
      ? finite(source.steer)
      : left - right;
    return {
      throttle: clamp(source?.throttle ?? vehicle?.throttle, 0, 1),
      brake: clamp(source?.brake ?? vehicle?.brake, 0, 1),
      steer: clamp(steerValue, -1, 1),
    };
  }

  function trackFrame(vehicle) {
    const track = vehicle?.track || root.__APEX_FORMULA__?.world?.circuit;
    if (!track?.frameAt || !Number.isFinite(Number(vehicle?.progress))) return null;
    try { return track.frameAt(vehicle.progress, finite(vehicle.lateral, vehicle.lane)); }
    catch (error) { remember(error); return null; }
  }

  function curvatureFor(vehicle, frame) {
    const direct = Number(frame?.curvature);
    if (Number.isFinite(direct) && Math.abs(direct) > 1e-7) return direct;
    const track = vehicle?.track;
    if (!track?.frameAt || !Number.isFinite(Number(vehicle?.progress))) return 0;
    const length = Math.max(80, finite(track.length, 1000));
    const step = 7 / length;
    try {
      const before = track.frameAt(vehicle.progress - step);
      const after = track.frameAt(vehicle.progress + step);
      const headingDelta = normalizeAngle(finite(after?.heading) - finite(before?.heading));
      const distance = Math.max(.5, 14);
      return headingDelta / distance;
    } catch (error) { remember(error); return 0; }
  }

  function cornerModel(vehicle, state, gripOverride = state.grip) {
    const frame = trackFrame(vehicle);
    const curvature = Math.abs(curvatureFor(vehicle, frame));
    const speed = Math.abs(finite(vehicle?.speed));
    const wetness = state.wetness;
    const grip = clamp(gripOverride, .34, 1.09);
    const aeroFactor = 1 + clamp(speed / 95, 0, 1) * .22;
    // 1.35 g de base, puis un léger gain d'appui à haute vitesse.
    const lateralLimit = 13.25 * grip * aeroFactor * (1 - wetness * .12);
    const lateralDemand = speed * speed * curvature;
    const overload = curvature > .0012
      ? clamp((lateralDemand - lateralLimit) / Math.max(1, lateralLimit), 0, 1.4)
      : 0;
    let targetSpeed = null;
    if (curvature > .0012) {
      const curvatureTarget = Math.sqrt(lateralLimit / Math.max(curvature, .0001));
      const advertised = finite(frame?.targetSpeed, curvatureTarget);
      // targetSpeed est exprimé en m/s dans le moteur; ne jamais reprendre la
      // valeur de secours 88 quand le circuit ne fournit pas de cible utile.
      targetSpeed = clamp(Math.min(curvatureTarget, advertised > 1 ? advertised * 1.08 : curvatureTarget), 8, 95);
    }
    const penalty = targetSpeed == null ? 0 : clamp((speed - targetSpeed) / Math.max(8, targetSpeed), 0, 1);
    state.corner = { curvature, lateralDemand, targetSpeed, overload, penalty };
    return state.corner;
  }

  function serviceResetIfNeeded(vehicle, state) {
    const compound = compoundName(vehicle);
    const stops = Math.max(0, Math.floor(finite(vehicle?.pitStopCount)));
    const service = String(vehicle?.pitServiceState || "idle");
    const completed = stops > state.lastPitStopCount ||
      (state.compound !== compound && (service === "servicing" || service === "complete" || vehicle?._v12PitServiced));
    if (!completed) return false;
    const profile = COMPOUNDS[compound];
    state.compound = compound;
    state.wear = 0;
    state.temperatureC = profile.ideal;
    state.grip = profile.grip;
    state.lastPitStopCount = stops;
    return true;
  }

  function updateTyres(vehicle, state, delta, corner) {
    const profile = compoundFor(vehicle);
    const speed = Math.abs(finite(vehicle?.speed));
    const controls = state.controls;
    state.wetness = wetnessFor(vehicle, root.__APEX_FORMULA__);
    serviceResetIfNeeded(vehicle, state);
    const servicing = String(vehicle?.pitServiceState || "idle") === "servicing";
    if (servicing) {
      state.temperatureC = damp(state.temperatureC, profile.ideal, 2.8, delta);
      state.wear = clamp(Math.max(0, state.wear - delta * .08), 0, 1);
      state.grip = profile.grip;
      vehicle.tyreWear = state.wear;
      vehicle.tireTemp = state.temperatureC;
      vehicle.tyreTemperature = state.temperatureC;
      return;
    }
    const lateralLoad = clamp(corner.lateralDemand / 9.81, 0, 3.2);
    const longitudinalLoad = controls.brake * .42 + controls.throttle * .18;
    const slip = clamp(corner.overload * .72 + Math.abs(controls.steer) * speed / 125 + longitudinalLoad, 0, 1.8);
    const workload = clamp(speed / 95 * .33 + lateralLoad * .42 + longitudinalLoad + slip * .55, 0, 1.8);
    const ambient = state.wetness > .55 ? 18 : 28;
    const targetTemperature = ambient + (profile.ideal - ambient) * clamp(.30 + workload * .76, .30, 1.68);
    const thermalRate = .68 + speed * .011 + profile.heat * .12;
    state.temperatureC = clamp(damp(state.temperatureC, targetTemperature, thermalRate, delta), ambient, 142);
    const overheat = clamp((state.temperatureC - profile.ideal - 8) / 32, 0, 1.2);
    const cold = clamp((profile.ideal - 18 - state.temperatureC) / 42, 0, .8);
    const externalWear = clamp(vehicle?.tyreWear, 0, 1);
    const distance = speed * delta;
    const wearRate = distance * .0000135 * profile.wear * (1 + slip * 2.45 + overheat * 1.4) + delta * .00006 * profile.wear;
    state.wear = clamp(Math.max(state.wear, externalWear) + wearRate, 0, .995);
    const wearFactor = clamp(1 - state.wear * .43 - Math.max(0, state.wear - .68) * .75, .38, 1);
    const heatFactor = clamp(1 - overheat * .34 - cold * .16, .53, 1.02);
    const wetFactor = profile.wet > .85
      ? clamp(.78 + state.wetness * .27 - Math.abs(state.wetness - .68) * .08, .70, 1.03)
      : clamp(1 - Math.pow(state.wetness, 1.08) * profile.wet * .94, .38, 1);
    const damageFactor = clamp(
      1 - finite(vehicle?.damageParts?.suspension) / 100 * .16 - finite(vehicle?.damageParts?.floor) / 100 * .10,
      .66, 1,
    );
    state.grip = clamp(profile.grip * wearFactor * heatFactor * wetFactor * damageFactor, .34, 1.08);
    vehicle.tyreWear = state.wear;
    vehicle.tireTemp = state.temperatureC;
    vehicle.tyreTemperature = state.temperatureC;
    vehicle.tyreOverheated = state.temperatureC > profile.ideal + 18;
    vehicle.tyreGrip = state.grip;
    vehicle._v5211Tyres = {
      compound: state.compound,
      wear: state.wear,
      temperatureC: state.temperatureC,
      idealTemperatureC: profile.ideal,
      grip: state.grip,
      heatFactor,
      wearFactor,
      wetFactor,
      overloaded: corner.overload > .02,
      overheated: !!vehicle.tyreOverheated,
    };
    // Les couches historiques lisent ces quatre enregistrements pour l'HUD,
    // l'antipatinage et les dégâts. On les synchronise sans les recréer.
    const legacy = vehicle.__apexV37Physics;
    for (const collection of [legacy?.tyres, legacy?.tires, vehicle.__apexV23Physics?.tires]) {
      if (!collection) continue;
      for (const wheel of WHEELS) if (collection[wheel]) {
        collection[wheel].wear = state.wear;
        collection[wheel].temperatureC = state.temperatureC;
        collection[wheel].tempC = state.temperatureC;
        collection[wheel].grip = state.grip;
      }
      if (collection.averageWear !== undefined) collection.averageWear = state.wear;
      if (collection.averageTemperature !== undefined) collection.averageTemperature = state.temperatureC;
    }
    stats.tyreHeatUpdates += 1;
    stats.tyreWearUpdates += 1;
    if (vehicle.tyreOverheated && now() - state.lastWarningAt > 10000) {
      state.lastWarningAt = now();
      try { root.__APEX_FORMULA__?.ui?.showMessage?.("PNEUS EN SURCHAUFFE · RALENTISSEZ", "warning", 1800); } catch (_) { /* HUD facultatif */ }
    }
  }

  function applyCornerCorrection(vehicle, state, delta, result) {
    const corner = cornerModel(vehicle, state, state.grip);
    const target = corner.targetSpeed;
    if (target == null || corner.penalty <= .015 || vehicle?.pitServiceState === "servicing" || vehicle?.inPitLane) return result;
    const speed = Math.abs(finite(vehicle.speed));
    const gap = Math.max(0, speed - target);
    const deceleration = clamp(gap * 3.1 + 6.5 + corner.overload * 4.0, 0, 27);
    const corrected = Math.max(target, speed - deceleration * clamp(delta, 1 / 300, .05));
    if (corrected < speed - .0001) {
      vehicle.speed = Math.sign(finite(vehicle.speed, 1)) * corrected;
      vehicle._v5211CornerSpeedTarget = target;
      vehicle._v5211CornerPenalty = corner.penalty;
      vehicle._v5211CornerSlip = corner.overload;
      if (Number.isFinite(Number(vehicle.throttle))) vehicle.throttle = Math.min(vehicle.throttle, clamp(1 - corner.penalty * .78, 0, 1));
      if (result && typeof result === "object") {
        result.cornerSpeedTarget = target;
        result.cornerGripPenalty = corner.penalty;
      }
      stats.cornerCorrections += 1;
    } else {
      vehicle._v5211CornerSpeedTarget = target;
      vehicle._v5211CornerPenalty = corner.penalty;
      vehicle._v5211CornerSlip = corner.overload;
    }
    return result;
  }

  function velocityOf(vehicle) {
    const heading = finite(vehicle?.heading);
    const forward = { x: Math.sin(heading), z: Math.cos(heading) };
    const speed = finite(vehicle?.speed);
    return {
      x: forward.x * speed + finite(vehicle?.externalVelocity?.x),
      z: forward.z * speed + finite(vehicle?.externalVelocity?.z),
      forward,
    };
  }

  function settleWallContact(vehicle, state, result) {
    const field = vehicle?.track?._v25VisibleCollision || root.__APEX_FORMULA__?.world?._v25VisibleCollision;
    if (!field?.contact || vehicle?.inPitLane || vehicle?.pitServiceState === "servicing") return result;
    let contact = null;
    try { contact = field.contact(vehicle); } catch (error) { remember(error); return result; }
    if (!contact || !contact.normal || !Number.isFinite(Number(contact.penetration))) return result;
    const penetration = clamp(contact.penetration, 0, .68);
    const alreadyHandled = result?.visibleCollision === true;
    const normalLength = Math.hypot(finite(contact.normal.x), finite(contact.normal.z)) || 1;
    const normal = { x: finite(contact.normal.x) / normalLength, z: finite(contact.normal.z) / normalLength };
    if (!alreadyHandled || penetration > .16) {
      const push = clamp(penetration + .055, .055, .42);
      vehicle.position.x += normal.x * push;
      vehicle.position.z += normal.z * push;
    }
    const velocity = velocityOf(vehicle);
    const normalSpeed = velocity.x * normal.x + velocity.z * normal.z;
    const into = Math.min(0, normalSpeed);
    const resolvedX = velocity.x - normal.x * into * 1.08;
    const resolvedZ = velocity.z - normal.z * into * 1.08;
    const speed = clamp(resolvedX * velocity.forward.x + resolvedZ * velocity.forward.z, -9, Math.max(94, finite(vehicle.maxSpeed, 94)));
    vehicle.speed = speed;
    vehicle.externalVelocity?.set?.(
      (resolvedX - velocity.forward.x * speed) * .32,
      0,
      (resolvedZ - velocity.forward.z * speed) * .32,
    );
    vehicle.yawRate = finite(vehicle.yawRate) * .38;
    vehicle.collisionCooldown = Math.max(finite(vehicle.collisionCooldown), .24);
    state.wallCooldown = .24;
    stats.wallContacts += 1;
    if (result && typeof result === "object") {
      result.collisionStrength = Math.max(finite(result.collisionStrength), clamp(Math.abs(finite(vehicle.speed)) / 70 + penetration, .08, 1));
      result.v5211WallResolved = true;
      result.collisionSource = result.collisionSource || contact.segment?.sourceName || "visible-barrier";
    }
    vehicle._syncVisual?.(0);
    return result;
  }

  function finiteAndSweepGuard(vehicle, state, delta) {
    const valid = Number.isFinite(Number(vehicle?.speed)) && Number.isFinite(Number(vehicle?.heading)) &&
      Number.isFinite(Number(vehicle?.position?.x)) && Number.isFinite(Number(vehicle?.position?.y)) &&
      Number.isFinite(Number(vehicle?.position?.z));
    if (!valid) {
      stats.finiteGuards += 1;
      const pose = state.lastPosition;
      vehicle.position?.set?.(pose.x, pose.y, pose.z);
      vehicle.heading = state.lastHeading;
      vehicle.speed = 0;
      vehicle.yawRate = 0;
      vehicle.externalVelocity?.set?.(0, 0, 0);
      vehicle.resetToSafe?.();
      return;
    }
    const current = vehicle.position;
    const dx = current.x - state.lastPosition.x;
    const dz = current.z - state.lastPosition.z;
    const distance = Math.hypot(dx, dz);
    const teleport = distance > 24 && Math.abs(finite(vehicle.speed)) < 1;
    const maximum = Math.max(3.5, Math.abs(finite(vehicle.speed)) * clamp(delta, 1 / 300, .05) * 2.8 + 2.2);
    if (distance > maximum && !teleport && !vehicle.inPitLane && vehicle.pitServiceState !== "servicing") {
      const factor = maximum / Math.max(distance, .001);
      current.x = state.lastPosition.x + dx * factor;
      current.z = state.lastPosition.z + dz * factor;
      vehicle.speed *= .35;
      vehicle.externalVelocity?.multiplyScalar?.(.25);
      vehicle.yawRate = finite(vehicle.yawRate) * .35;
      stats.movementClamps += 1;
    }
    state.lastPosition = { x: finite(current.x), y: finite(current.y), z: finite(current.z) };
    state.lastHeading = finite(vehicle.heading);
    state.lastSpeed = finite(vehicle.speed);
  }

  function settlePairContact(vehicle, state, other, result) {
    if (!other || other === vehicle || !result || finite(result) <= 0) return;
    const last = state.pairClock.get(other) ?? -Infinity;
    const clock = now() / 1000;
    if (clock - last < .13) return;
    state.pairClock.set(other, clock);
    stats.pairContacts += 1;
    const dx = finite(vehicle.position?.x) - finite(other.position?.x);
    const dz = finite(vehicle.position?.z) - finite(other.position?.z);
    const distance = Math.hypot(dx, dz);
    if (distance < .08 || distance > 5.8) return;
    const nx = dx / distance, nz = dz / distance;
    const push = clamp((2.5 - distance) * .24, 0, .38);
    vehicle.position.x += nx * push;
    vehicle.position.z += nz * push;
    other.position.x -= nx * push;
    other.position.z -= nz * push;
    vehicle.externalVelocity?.multiplyScalar?.(.55);
    other.externalVelocity?.multiplyScalar?.(.72);
  }

  function wrapVehicle(vehicle, game) {
    if (!vehicle || typeof vehicle.update !== "function") return false;
    const state = stateFor(vehicle);
    if (vehicle.update.apexV5211Physics) return true;
    const originalUpdate = vehicle.update;
    const wrappedUpdate = function apexV5211VehicleUpdate(delta, input, ...rest) {
      const dt = clamp(delta, 1 / 300, .05);
      state.controls = controlsFor(this, input);
      state.wallCooldown = Math.max(0, state.wallCooldown - dt);
      const priorCompound = state.compound;
      const priorGrip = state.grip;
      serviceResetIfNeeded(this, state);
      if (state.compound !== priorCompound || priorGrip !== state.grip) this.tyreGrip = state.grip;
      const result = originalUpdate.call(this, delta, input, ...rest);
      try {
        const cornerBeforeTyre = cornerModel(this, state, state.grip);
        updateTyres(this, state, dt, cornerBeforeTyre);
        applyCornerCorrection(this, state, dt, result);
        settleWallContact(this, state, result);
        finiteAndSweepGuard(this, state, dt);
        stats.updates += 1;
        return result;
      } catch (error) {
        remember(error);
        finiteAndSweepGuard(this, state, dt);
        return result;
      }
    };
    wrappedUpdate.apexV5211Physics = true;
    vehicle.update = wrappedUpdate;
    if (typeof vehicle.collideWith === "function" && !vehicle.collideWith.apexV5211Physics) {
      const originalCollide = vehicle.collideWith;
      const wrappedCollide = function apexV5211VehicleCollide(other, ...args) {
        const result = originalCollide.call(this, other, ...args);
        const ownState = stateFor(this);
        settlePairContact(this, ownState, other, result);
        return result;
      };
      wrappedCollide.apexV5211Physics = true;
      vehicle.collideWith = wrappedCollide;
    }
    vehicle._v5211Game = game || null;
    stats.vehicles += 1;
    return true;
  }

  const state = {
    installed: false,
    game: null,
    timer: 0,
    startWrapped: false,
    lastError: null,
  };

  function patchVehicles(game) {
    if (!game) return 0;
    const vehicles = [game.player, ...(game.aiVehicles || [])].filter(Boolean);
    let patched = 0;
    for (const vehicle of vehicles) if (wrapVehicle(vehicle, game)) patched += 1;
    return patched;
  }

  function wrapGame(game) {
    if (!game) return false;
    state.game = game;
    patchVehicles(game);
    if (typeof game.startNewRace === "function" && !game.startNewRace.apexV5211Physics) {
      const original = game.startNewRace;
      const wrapped = function apexV5211StartNewRace(...args) {
        const result = original.apply(this, args);
        if (result && typeof result.then === "function") {
          return result.then((value) => { patchVehicles(this); return value; });
        }
        patchVehicles(this);
        return result;
      };
      wrapped.apexV5211Physics = true;
      game.startNewRace = wrapped;
      state.startWrapped = true;
    }
    return true;
  }

  function telemetry(vehicle) {
    const target = vehicle || state.game?.player;
    const model = target ? stateFor(target) : null;
    if (!model) return null;
    const profile = compoundFor(target);
    return {
      loaded: true,
      version: VERSION,
      compound: model.compound,
      wear: Number(model.wear.toFixed(4)),
      temperatureC: Number(model.temperatureC.toFixed(2)),
      idealTemperatureC: profile.ideal,
      grip: Number(model.grip.toFixed(4)),
      wetness: Number(model.wetness.toFixed(4)),
      overheated: model.temperatureC > profile.ideal + 18,
      corner: {
        curvature: Number(model.corner.curvature.toFixed(6)),
        lateralDemand: Number(model.corner.lateralDemand.toFixed(3)),
        targetSpeed: model.corner.targetSpeed == null ? null : Number(model.corner.targetSpeed.toFixed(2)),
        overload: Number(model.corner.overload.toFixed(4)),
        penalty: Number(model.corner.penalty.toFixed(4)),
      },
      collision: {
        wallContacts: stats.wallContacts,
        pairContacts: stats.pairContacts,
        movementClamps: stats.movementClamps,
        finiteGuards: stats.finiteGuards,
      },
    };
  }

  function report(game = root.__APEX_FORMULA__) {
    const player = game?.player || null;
    return {
      loaded: true,
      version: VERSION,
      installed: state.installed,
      vehicles: game ? [game.player, ...(game.aiVehicles || [])].filter(Boolean).length : 0,
      model: "curvature-limited grip + persistent tyre thermals/wear + visible-wall anti-penetration",
      systems: {
        speedSensitiveCornerGrip: true,
        curvatureTargetSpeed: true,
        tyreWear: true,
        tyreTemperature: true,
        overheatingGripLoss: true,
        wornTyreGripLoss: true,
        wetCompoundDifference: true,
        visibleWallCollisionOnly: true,
        sweptMovementGuard: true,
        pairCollisionCooldown: true,
        noInvisibleWalls: true,
        noExtraRenderer: true,
        noExtraLoop: true,
      },
      stats: { ...stats },
      telemetry: player ? telemetry(player) : null,
      lastError: state.lastError,
    };
  }

  function install() {
    if (state.installed) return true;
    const game = root.__APEX_FORMULA__;
    if (!game) return false;
    state.installed = true;
    wrapGame(game);
    state.timer = root.setInterval?.(() => {
      try { wrapGame(root.__APEX_FORMULA__ || state.game); }
      catch (error) { state.lastError = String(error?.message || error); remember(error); }
    }, 180) || 0;
    root.__APEX_PHYSICS_V5211_REPORT__ = report;
    return true;
  }

  root.__APEX_PHYSICS_V5211__ = Object.freeze({
    loaded: true,
    version: VERSION,
    install,
    report,
    telemetry,
    patchVehicles,
    stats,
  });
  root.__APEX_PHYSICS_V5211_REPORT__ = report;
  if (!install()) {
    let attempts = 0;
    const timer = root.setInterval?.(() => {
      attempts += 1;
      if (install() || attempts >= 240) root.clearInterval?.(timer);
    }, 250);
  }
})();
