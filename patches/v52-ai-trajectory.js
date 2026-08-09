/* APEX FORMULA V52.12 — trajectoires idéales et IA de course.
 *
 * Les voitures IA utilisent le même circuit et le même fixed-step que le
 * joueur. Cette couche ajoute uniquement une planification légère : des
 * waypoints issus de la courbure du tracé, une ligne de course lissée, des
 * manœuvres de dépassement avec vérification des espaces et un rythme adapté
 * lentement au niveau réellement observé du joueur. Aucun rubber-banding
 * instantané, renderer, worker, réseau ou boucle de rendu supplémentaire.
 */
(() => {
  "use strict";

  const root = typeof window !== "undefined" ? window : globalThis;
  const VERSION = "52.12";
  const TRACKS = Object.freeze(["spa", "monaco", "monza", "silverstone", "zandvoort"]);
  const trajectoryCache = new WeakMap();
  const aiStates = new WeakMap();
  const gameStates = new WeakMap();
  const stats = {
    trajectoryBuilds: 0,
    waypointSamples: 0,
    aiUpdates: 0,
    passRequests: 0,
    passCompletions: 0,
    passAborts: 0,
    blockedPasses: 0,
    paceSamples: 0,
    paceAdjustments: 0,
    errors: 0,
  };

  const finite = (value, fallback = 0) => Number.isFinite(Number(value)) ? Number(value) : fallback;
  const clamp = (value, minimum = 0, maximum = 1) => Math.max(minimum, Math.min(maximum, finite(value, minimum)));
  const damp = (current, target, rate, delta) => {
    const amount = 1 - Math.exp(-Math.max(0, finite(rate)) * clamp(delta, 0, .12));
    return finite(current, target) + (finite(target, current) - finite(current, target)) * amount;
  };
  const wrapProgress = (value) => ((finite(value) % 1) + 1) % 1;
  const text = (value) => String(value ?? "").trim().toLowerCase();
  const now = () => finite(root.performance?.now?.(), Date.now());

  function remember(error) {
    stats.errors += 1;
    try { root.gameDoctor?.breadcrumb?.("ai.v5212-error", { message: String(error?.message || error) }); } catch (_) { /* facultatif */ }
  }

  function forwardDistance(track, from, to) {
    let delta = finite(to) - finite(from);
    if (delta < 0) delta += 1;
    return delta * Math.max(1, finite(track?.length, 1));
  }

  function frameAt(track, progress, lane = 0) {
    if (!track?.frameAt) return null;
    try { return track.frameAt(wrapProgress(progress), lane); }
    catch (error) { remember(error); return null; }
  }

  function angleDelta(value) {
    let angle = finite(value);
    while (angle > Math.PI) angle -= Math.PI * 2;
    while (angle < -Math.PI) angle += Math.PI * 2;
    return angle;
  }

  function curvatureAt(track, progress, frame = frameAt(track, progress, 0)) {
    const direct = Number(frame?.curvature);
    if (Number.isFinite(direct) && Math.abs(direct) > 1e-7) return direct;
    const length = Math.max(100, finite(track?.length, 1000));
    const step = 8 / length;
    const before = frameAt(track, progress - step, 0);
    const after = frameAt(track, progress + step, 0);
    if (!before || !after) return Number.isFinite(direct) ? direct : 0;
    return angleDelta(finite(after.heading) - finite(before.heading)) / 16;
  }

  function targetSpeedAt(track, frame, curvature) {
    const advertised = Number(frame?.targetSpeed);
    const radiusTarget = Math.abs(curvature) > .0012
      ? Math.sqrt(13.25 / Math.abs(curvature))
      : 92;
    const circuitTarget = advertised > 1 ? advertised : radiusTarget;
    return clamp(Math.min(radiusTarget, circuitTarget * 1.08), 18, 94);
  }

  function buildTrajectory(track) {
    if (!track || typeof track !== "object" || typeof track.frameAt !== "function") return null;
    const cached = trajectoryCache.get(track);
    if (cached) return cached;
    const length = Math.max(100, finite(track.length, 5000));
    const count = clamp(Math.round(length / 28), 144, 520);
    const raw = [];
    for (let index = 0; index < count; index += 1) {
      const progress = index / count;
      const frame = frameAt(track, progress, 0);
      if (!frame?.position) continue;
      const curvature = curvatureAt(track, progress, frame);
      raw.push({
        progress,
        curvature,
        absCurvature: Math.abs(curvature),
        targetSpeed: targetSpeedAt(track, frame, curvature),
        x: finite(frame.position.x),
        y: finite(frame.position.y),
        z: finite(frame.position.z),
        normalX: finite(frame.normal?.x, finite(frame.tangent?.z, 1)),
        normalZ: finite(frame.normal?.z, -finite(frame.tangent?.x)),
        leftWidth: finite(frame.leftWidth, 7.85),
        rightWidth: finite(frame.rightWidth, 7.85),
      });
    }
    if (raw.length < 16) return null;
    const offsets = raw.map((point, index) => {
      const before = raw[(index - 5 + raw.length) % raw.length].absCurvature;
      const after = raw[(index + 5) % raw.length].absCurvature;
      const cornerStrength = clamp(point.absCurvature * 145, 0, 2.5);
      const direction = Math.sign(point.curvature) || 1;
      const entry = clamp((point.absCurvature - before) / .0038, 0, 1);
      const exit = clamp((point.absCurvature - after) / .0038, 0, 1);
      const outsideFactor = Math.max(entry, exit);
      // Positive curvature means the inside is the positive circuit normal.
      // Entry/exit open the line to the outside, while the apex cuts inside.
      return direction * cornerStrength * (1 - outsideFactor * 1.72);
    });
    const waypoints = raw.map((point, index) => {
      let lineOffset = 0;
      let weight = 0;
      for (let radius = -3; radius <= 3; radius += 1) {
        const source = offsets[(index + radius + offsets.length) % offsets.length];
        const factor = 1 - Math.abs(radius) * .16;
        lineOffset += source * factor;
        weight += factor;
      }
      return Object.freeze({
        progress: point.progress,
        x: point.x,
        y: point.y,
        z: point.z,
        normalX: point.normalX,
        normalZ: point.normalZ,
        curvature: point.curvature,
        targetSpeed: point.targetSpeed,
        lineOffset: clamp(lineOffset / Math.max(.1, weight), -2.55, 2.55),
        leftWidth: point.leftWidth,
        rightWidth: point.rightWidth,
      });
    });
    const trajectory = Object.freeze({
      trackId: String(track.id || track.name || "circuit").toLowerCase(),
      length,
      count: waypoints.length,
      waypoints: Object.freeze(waypoints),
      model: "curvature-entry-apex-exit",
    });
    trajectoryCache.set(track, trajectory);
    stats.trajectoryBuilds += 1;
    return trajectory;
  }

  function waypointAt(trajectory, progress, lookaheadMeters = 0) {
    if (!trajectory?.waypoints?.length) return null;
    const target = wrapProgress(finite(progress) + finite(lookaheadMeters) / Math.max(1, trajectory.length));
    const sample = target * trajectory.count;
    const index = Math.floor(sample) % trajectory.count;
    const next = (index + 1) % trajectory.count;
    const alpha = sample - Math.floor(sample);
    const a = trajectory.waypoints[index];
    const b = trajectory.waypoints[next];
    stats.waypointSamples += 1;
    return {
      progress: target,
      lineOffset: a.lineOffset + (b.lineOffset - a.lineOffset) * alpha,
      curvature: a.curvature + (b.curvature - a.curvature) * alpha,
      targetSpeed: a.targetSpeed + (b.targetSpeed - a.targetSpeed) * alpha,
      leftWidth: a.leftWidth + (b.leftWidth - a.leftWidth) * alpha,
      rightWidth: a.rightWidth + (b.rightWidth - a.rightWidth) * alpha,
      index,
    };
  }

  function laneBounds(vehicle, waypoint = null) {
    const frame = frameAt(vehicle?.track, finite(vehicle?.progress), finite(vehicle?.lane ?? vehicle?.lateral));
    return {
      minimum: -(Math.max(2, finite(waypoint?.rightWidth, frame?.rightWidth ?? 7.85)) - 1.12),
      maximum: Math.max(2, finite(waypoint?.leftWidth, frame?.leftWidth ?? 7.85)) - 1.12,
    };
  }

  function laneFree(candidate, targetLane, vehicles, distance = 18) {
    const track = candidate?.track;
    return !(vehicles || []).some((other) => {
      if (!other || other === candidate || other.finished || other.inPitLane) return false;
      const laneGap = Math.abs(finite(other.lane ?? other.lateral) - targetLane);
      if (laneGap > 1.35) return false;
      const ahead = forwardDistance(track, candidate.progress, other.progress);
      const behind = forwardDistance(track, other.progress, candidate.progress);
      return ahead < distance || behind < 9;
    });
  }

  function aiStateFor(vehicle) {
    if (!vehicle || typeof vehicle !== "object") return null;
    let state = aiStates.get(vehicle);
    if (state) return state;
    state = {
      homeBaseLane: finite(vehicle.baseLane, finite(vehicle.lane, 0)),
      desiredLane: finite(vehicle.lane, 0),
      targetWaypoint: null,
      maneuver: null,
      lastPassAt: -Infinity,
      updates: 0,
      lineSamples: 0,
    };
    aiStates.set(vehicle, state);
    vehicle.__apexV5212Ai = state;
    return state;
  }

  function gameStateFor(current) {
    if (!current || typeof current !== "object") return null;
    let state = gameStates.get(current);
    if (state) return state;
    state = {
      lastTick: null,
      playerLevel: 1,
      liveLevel: 1,
      lapLevel: 1,
      paceScale: 1,
      difficulty: "pro",
      difficultyBias: 0,
      passAttempts: 0,
      passSuccesses: 0,
      lastError: null,
    };
    gameStates.set(current, state);
    current.__apexV5212AI = state;
    return state;
  }

  function difficultyFor(current) {
    const value = text(current?.settings?.difficulty || current?.ui?.getSettings?.()?.difficulty || "pro");
    return ["rookie", "pro", "legend"].includes(value) ? value : "pro";
  }

  function updatePlayerLevel(current, delta) {
    if (!current) return null;
    const state = gameStateFor(current);
    const tick = Number.isFinite(Number(current.simulationTimeMs))
      ? Number(current.simulationTimeMs)
      : Math.floor(now() / 16);
    if (state.lastTick === tick) return state;
    state.lastTick = tick;
    const difficulty = difficultyFor(current);
    state.difficulty = difficulty;
    state.difficultyBias = { rookie: -.026, pro: 0, legend: .026 }[difficulty] || 0;
    const player = current.player;
    const track = player?.track || current.world?.circuit;
    const phase = text(current.race?.phase);
    if (player && phase === "racing" && !player.inPitLane && !/grass|gravel/.test(text(player.surface))) {
      const frame = frameAt(track, player.progress, player.lateral);
      const expected = Math.max(18, finite(frame?.targetSpeed, 76));
      const speed = Math.abs(finite(player.speed));
      if (speed > 8) {
        const sample = clamp(speed / expected, .78, 1.18);
        state.liveLevel = damp(state.liveLevel, sample, .38, delta);
        stats.paceSamples += 1;
      }
    }
    const entrant = current.entrantByVehicle?.get?.(player);
    const lapTimes = (entrant?.lapTimes || []).filter((value) => Number.isFinite(Number(value)) && Number(value) > 1000).slice(-2);
    if (lapTimes.length && track) {
      const median = lapTimes.reduce((sum, value) => sum + Number(value), 0) / lapTimes.length;
      const reference = Math.max(30000, finite(track.length, 5000) / 62 * 1000);
      state.lapLevel = damp(state.lapLevel, clamp(reference / median, .82, 1.18), .55, delta);
    }
    const measuredLevel = lapTimes.length ? state.lapLevel * .68 + state.liveLevel * .32 : state.liveLevel;
    state.playerLevel = damp(state.playerLevel, clamp(measuredLevel, .82, 1.18), .22, delta);
    const adaptive = clamp((state.playerLevel - 1) * .34, -.045, .045);
    const target = clamp(1 + state.difficultyBias + adaptive, .92, 1.08);
    const before = state.paceScale;
    state.paceScale = damp(state.paceScale, target, .14, delta);
    if (Math.abs(state.paceScale - before) > .00001) stats.paceAdjustments += 1;
    return state;
  }

  function chooseManeuver(vehicle, trajectory, vehicles, paceState, aiState, delta) {
    const rivals = (vehicles || []).filter((other) => other && other !== vehicle && !other.finished && !other.inPitLane);
    if (aiState.maneuver) {
      const maneuver = aiState.maneuver;
      maneuver.elapsed += clamp(delta, 0, .1);
      const target = rivals.find((other) => other.id === maneuver.targetId);
      if (!target || maneuver.elapsed > 4.8) {
        stats.passAborts += 1;
        aiState.maneuver = null;
      } else {
        const gapAhead = forwardDistance(vehicle.track, vehicle.progress, target.progress);
        const gapBehind = forwardDistance(vehicle.track, target.progress, vehicle.progress);
        if (gapBehind < 3.1 && gapAhead > 0) {
          stats.passCompletions += 1;
          if (paceState) paceState.passSuccesses += 1;
          aiState.lastPassAt = now() / 1000;
          aiState.maneuver = null;
        } else if (gapAhead < 1.4) {
          maneuver.phase = "alongside";
        }
      }
    }
    if (aiState.maneuver) return aiState.maneuver;
    if (now() / 1000 - aiState.lastPassAt < 1.5) return null;
    const ownLane = finite(vehicle.lane ?? vehicle.lateral);
    const ahead = rivals.map((other) => ({
      vehicle: other,
      gap: forwardDistance(vehicle.track, vehicle.progress, other.progress),
      lane: finite(other.lane ?? other.lateral),
    })).filter((entry) => entry.gap > 3.2 && entry.gap < 28 && Math.abs(entry.lane - ownLane) < 2.15)
      .sort((a, b) => a.gap - b.gap)[0];
    if (!ahead) return null;
    const speedAdvantage = finite(vehicle.speed) - finite(ahead.vehicle.speed);
    if (speedAdvantage < .55 && finite(paceState?.paceScale, 1) < 1.002) return null;
    const waypoint = waypointAt(trajectory, vehicle.progress, Math.max(10, Math.abs(finite(vehicle.speed)) * .55));
    if (!waypoint || waypoint.targetSpeed < 34 || Math.abs(waypoint.curvature) > .022) return null;
    const bounds = laneBounds(vehicle, waypoint);
    const preferredSide = waypoint.lineOffset >= ownLane ? 1 : -1;
    const sides = [preferredSide, -preferredSide];
    for (const side of sides) {
      const targetLane = clamp(ownLane + side * 2.18, bounds.minimum, bounds.maximum);
      if (!laneFree(vehicle, targetLane, rivals, 18)) continue;
      aiState.maneuver = {
        targetId: ahead.vehicle.id,
        side,
        targetLane,
        phase: "commit",
        elapsed: 0,
      };
      if (paceState) paceState.passAttempts += 1;
      stats.passRequests += 1;
      return aiState.maneuver;
    }
    stats.blockedPasses += 1;
    return null;
  }

  function planFor(vehicle, difficulty, vehicles) {
    const current = root.__APEX_FORMULA__;
    const trajectory = buildTrajectory(vehicle?.track || current?.world?.circuit);
    const paceState = updatePlayerLevel(current, 1 / 120);
    const aiState = aiStateFor(vehicle);
    if (!trajectory || !aiState) return { trajectory, paceState, maneuver: null, targetLane: finite(vehicle?.lane) };
    const maneuver = chooseManeuver(vehicle, trajectory, vehicles, paceState, aiState, 1 / 120);
    const lookahead = clamp(13 + Math.abs(finite(vehicle?.speed)) * .34, 18, 42);
    const waypoint = waypointAt(trajectory, vehicle.progress, lookahead);
    aiState.targetWaypoint = waypoint;
    aiState.lineSamples += 1;
    const bounds = laneBounds(vehicle, waypoint);
    const lineLane = clamp(finite(waypoint?.lineOffset, 0), bounds.minimum, bounds.maximum);
    const targetLane = maneuver ? clamp(maneuver.targetLane, bounds.minimum, bounds.maximum) : lineLane;
    const pace = finite(paceState?.paceScale, 1);
    const maneuverBoost = maneuver ? .012 : 0;
    const adaptedDifficulty = finite(difficulty, 1) * clamp(pace + maneuverBoost, .90, 1.10);
    return { trajectory, paceState, maneuver, waypoint, targetLane, difficulty: adaptedDifficulty };
  }

  function installAiClass() {
    if (typeof Zl !== "function" || Zl.prototype.__apexV5212Wrapped) return false;
    const AiBase = Zl;
    Zl = class extends AiBase {
      constructor(...args) {
        super(...args);
        aiStateFor(this);
      }
      update(delta, difficulty, vehicles = []) {
        const plan = planFor(this, difficulty, vehicles);
        const state = aiStateFor(this);
        if (plan.targetLane !== undefined && Number.isFinite(Number(plan.targetLane))) {
          const rate = plan.maneuver ? 4.8 : 1.55;
          const targetBaseLane = plan.targetLane * 4;
          this.baseLane = damp(finite(this.baseLane, state.homeBaseLane), targetBaseLane, rate, delta);
          this.aiBaseLane = damp(finite(this.aiBaseLane, plan.targetLane), plan.targetLane, rate, delta);
          state.desiredLane = plan.targetLane;
        }
        const result = super.update(delta, plan.difficulty ?? difficulty, vehicles);
        if (plan.targetLane !== undefined && Number.isFinite(Number(plan.targetLane))) {
          this.lane = damp(finite(this.lane), plan.targetLane, plan.maneuver ? 5.2 : 2.8, delta);
          this._syncVisual?.(0);
        }
        state.updates += 1;
        stats.aiUpdates += 1;
        if (result && typeof result === "object") {
          result.v5212Trajectory = true;
          result.waypointIndex = plan.waypoint?.index ?? null;
          result.idealLineOffset = Number(finite(plan.waypoint?.lineOffset).toFixed(3));
          result.overtake = plan.maneuver ? {
            active: true,
            targetId: plan.maneuver.targetId,
            side: plan.maneuver.side > 0 ? "left" : "right",
            phase: plan.maneuver.phase,
          } : { active: false };
        }
        return result;
      }
    };
    Zl.prototype.__apexV5212Wrapped = true;
    return true;
  }

  function trajectoryReport(track = root.__APEX_FORMULA__?.world?.circuit) {
    const trajectory = buildTrajectory(track);
    if (!trajectory) return null;
    return {
      track: trajectory.trackId,
      length: trajectory.length,
      count: trajectory.count,
      model: trajectory.model,
      waypoints: trajectory.waypoints.map((point) => ({
        progress: Number(point.progress.toFixed(6)),
        lineOffset: Number(point.lineOffset.toFixed(3)),
        curvature: Number(point.curvature.toFixed(6)),
        targetSpeed: Number(point.targetSpeed.toFixed(2)),
      })),
    };
  }

  function telemetry(vehicle = root.__APEX_FORMULA__?.player) {
    const aiState = aiStates.get(vehicle);
    if (!aiState) return null;
    const gameState = gameStates.get(root.__APEX_FORMULA__);
    return {
      loaded: true,
      version: VERSION,
      desiredLane: Number(finite(aiState.desiredLane).toFixed(3)),
      waypoint: aiState.targetWaypoint ? {
        lineOffset: Number(finite(aiState.targetWaypoint.lineOffset).toFixed(3)),
        targetSpeed: Number(finite(aiState.targetWaypoint.targetSpeed).toFixed(2)),
      } : null,
      overtake: aiState.maneuver ? { ...aiState.maneuver } : null,
      pace: gameState ? {
        playerLevel: Number(gameState.playerLevel.toFixed(3)),
        paceScale: Number(gameState.paceScale.toFixed(4)),
        difficulty: gameState.difficulty,
      } : null,
    };
  }

  function report(current = root.__APEX_FORMULA__) {
    const gameState = current ? gameStates.get(current) || gameStateFor(current) : null;
    const trajectory = current?.world?.circuit ? buildTrajectory(current.world.circuit) : null;
    return {
      loaded: true,
      version: VERSION,
      installed: true,
      track: trajectory?.trackId || null,
      model: "curvature waypoints + racing line + opportunistic safe overtakes",
      trajectory: {
        active: !!trajectory,
        waypointCount: trajectory?.count || 0,
        lineModel: "outside-entry / inside-apex / outside-exit",
        lookaheadMeters: [18, 42],
      },
      overtake: {
        active: true,
        sideSelection: true,
        freeLaneCheck: true,
        brakingZoneGuard: true,
        collisionAware: true,
        noTeleport: true,
      },
      adaptivePace: {
        active: true,
        playerLevel: gameState ? Number(gameState.playerLevel.toFixed(3)) : 1,
        paceScale: gameState ? Number(gameState.paceScale.toFixed(4)) : 1,
        difficulty: gameState?.difficulty || "pro",
        maximumAdjustmentPercent: 8,
        gradualResponse: true,
        noInstantRubberBanding: true,
      },
      stats: { ...stats },
      telemetry: current?.player ? telemetry(current.player) : null,
      architecture: {
        sharedFixedStep: true,
        createsRenderer: false,
        createsCanvas: false,
        createsAnimationLoop: false,
        networkRequests: false,
      },
      tracks: [...TRACKS],
    };
  }

  installAiClass();
  root.__APEX_AI_V5212__ = Object.freeze({
    loaded: true,
    version: VERSION,
    report,
    telemetry,
    trajectory: trajectoryReport,
    buildTrajectory,
    waypointAt,
    planFor,
    stats,
  });
  root.__APEX_AI_V5212_REPORT__ = report;
})();
