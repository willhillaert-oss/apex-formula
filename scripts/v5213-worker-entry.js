import {
  Body,
  Box,
  ContactMaterial,
  Material,
  NaiveBroadphase,
  Plane,
  Quaternion,
  RaycastVehicle,
  Trimesh,
  Vec3,
  World,
} from "cannon-es";

/*
 * APEX FORMULA V52.13 — worker de physique Cannon-es.
 *
 * Le renderer ne reçoit que des snapshots et des résultats finis. Le monde
 * Cannon, les quatre raycasts de suspension et la formule de Pacejka vivent
 * ici, dans un Web Worker, afin de ne jamais monopoliser le thread d'affichage.
 */
const VERSION = "52.13";
const GRAVITY = -9.81;
const WHEEL_LAYOUT = Object.freeze([
  { name: "fl", x: -0.88, z: 1.48, front: true },
  { name: "fr", x: 0.88, z: 1.48, front: true },
  { name: "rl", x: -0.88, z: -1.42, front: false },
  { name: "rr", x: 0.88, z: -1.42, front: false },
]);
const COMPOUND_GRIP = Object.freeze({ soft: 1.04, medium: 1, hard: 0.965, inter: 0.82, wet: 0.69 });

const finite = (value, fallback = 0) => Number.isFinite(Number(value)) ? Number(value) : fallback;
const clamp = (value, minimum, maximum) => Math.max(minimum, Math.min(maximum, finite(value, minimum)));
const normalize = (x, z) => {
  const length = Math.hypot(finite(x), finite(z)) || 1;
  return { x: finite(x) / length, z: finite(z) / length };
};
const forwardFor = (heading) => ({ x: Math.sin(finite(heading)), z: Math.cos(finite(heading)) });

const world = new World({ gravity: new Vec3(0, GRAVITY, 0) });
world.broadphase = new NaiveBroadphase();
world.solver.iterations = 5;
world.solver.tolerance = 0.001;
world.allowSleep = false;
const roadMaterial = new Material("apex-road");
const tyreMaterial = new Material("apex-tyre");
world.addContactMaterial(new ContactMaterial(roadMaterial, tyreMaterial, {
  friction: 1.15,
  restitution: 0,
  contactEquationStiffness: 1e7,
  contactEquationRelaxation: 3,
}));

const tracks = new Map();
const vehicles = new Map();
let activeTrackId = null;
let nextRequest = 1;

function makeFallbackGround() {
  const ground = new Body({ mass: 0, material: roadMaterial });
  ground.addShape(new Plane());
  ground.position.set(0, -120, 0);
  ground.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
  world.addBody(ground);
}

makeFallbackGround();

function buildTrack(trackId, samples) {
  const id = String(trackId || "circuit");
  if (activeTrackId === id && tracks.has(id)) return tracks.get(id);
  for (const track of tracks.values()) world.removeBody(track.body);
  tracks.clear();
  const source = Array.isArray(samples) ? samples.filter((sample) => sample && Number.isFinite(Number(sample.x))) : [];
  if (source.length < 8) return null;
  const vertices = [];
  const indices = [];
  for (const sample of source) {
    const normal = normalize(sample.normalX, sample.normalZ);
    const leftWidth = clamp(sample.leftWidth, 2, 20);
    const rightWidth = clamp(sample.rightWidth, 2, 20);
    vertices.push(
      finite(sample.x) + normal.x * leftWidth,
      finite(sample.y),
      finite(sample.z) + normal.z * leftWidth,
      finite(sample.x) - normal.x * rightWidth,
      finite(sample.y),
      finite(sample.z) - normal.z * rightWidth,
    );
  }
  for (let index = 0; index < source.length; index += 1) {
    const next = (index + 1) % source.length;
    const a = index * 2;
    const b = next * 2;
    const ar = a + 1;
    const br = b + 1;
    // Counter-clockwise from above: Cannon's Trimesh ray tests then return the
    // upward road normal instead of treating the ribbon as a back face.
    indices.push(a, ar, b, b, ar, br);
  }
  const shape = new Trimesh(vertices, indices);
  const body = new Body({ mass: 0, material: roadMaterial });
  body.addShape(shape);
  world.addBody(body);
  const descriptor = { id, body, samples: source.length };
  tracks.set(id, descriptor);
  activeTrackId = id;
  return descriptor;
}

function makeVehicle(id, mass = 798) {
  const chassisBody = new Body({
    mass: clamp(mass, 500, 1100),
    material: tyreMaterial,
    linearDamping: 0.03,
    angularDamping: 0.32,
    allowSleep: false,
  });
  chassisBody.addShape(new Box(new Vec3(1.05, 0.36, 2.5)));
  const raycastVehicle = new RaycastVehicle({
    chassisBody,
    indexRightAxis: 0,
    indexUpAxis: 1,
    indexForwardAxis: 2,
  });
  for (const wheel of WHEEL_LAYOUT) {
    raycastVehicle.addWheel({
      chassisConnectionPointLocal: new Vec3(wheel.x, 0.08, wheel.z),
      directionLocal: new Vec3(0, -1, 0),
      axleLocal: new Vec3(-1, 0, 0),
      suspensionRestLength: 0.28,
      maxSuspensionTravel: 0.18,
      radius: 0.34,
      suspensionStiffness: 52,
      dampingCompression: 4.8,
      dampingRelaxation: 5.6,
      frictionSlip: 4.25,
      maxSuspensionForce: 798 * 9.81 * 2.6,
      rollInfluence: 0.065,
      isFrontWheel: wheel.front,
      useCustomSlidingRotationalSpeed: true,
      customSlidingRotationalSpeed: 8,
    });
  }
  raycastVehicle.addToWorld(world);
  const state = { id: String(id), body: chassisBody, vehicle: raycastVehicle, initialized: false, heading: 0, lastStep: 0 };
  vehicles.set(String(id), state);
  return state;
}

function syncBody(state, snapshot) {
  const heading = finite(snapshot.heading);
  const position = snapshot.position || {};
  const body = state.body;
  body.position.set(finite(position.x), finite(position.y) + 0.52, finite(position.z));
  body.quaternion.setFromEuler(0, heading, 0);
  const forward = forwardFor(heading);
  body.velocity.set(forward.x * finite(snapshot.speed), 0, forward.z * finite(snapshot.speed));
  body.angularVelocity.set(0, finite(snapshot.yawRate), 0);
  body.force.set(0, 0, 0);
  body.torque.set(0, 0, 0);
  state.heading = heading;
  state.initialized = true;
}

function pacejka(slipAngle, load, grip, compound) {
  const b = 9.6;
  const c = 1.34;
  const d = Math.max(0, load) * Math.max(0.05, grip) * (COMPOUND_GRIP[compound] || 1);
  const e = 0.97;
  const x = b * finite(slipAngle);
  const force = d * Math.sin(c * Math.atan(x - e * (x - Math.atan(x))));
  return { force, slipAngle: finite(slipAngle), B: b, C: c, D: d, E: e };
}

function wheelTelemetry(state, snapshot, wheel, index) {
  const result = wheel.raycastResult;
  const heading = finite(snapshot.heading, state.heading);
  const steering = wheel.isFrontWheel ? finite(wheel.steering) : 0;
  const wheelHeading = heading + steering;
  const forward = forwardFor(wheelHeading);
  const side = { x: Math.cos(wheelHeading), z: -Math.sin(wheelHeading) };
  const bodyVelocity = state.body.velocity;
  const longitudinalVelocity = bodyVelocity.x * forward.x + bodyVelocity.z * forward.z;
  const lateralVelocity = bodyVelocity.x * side.x + bodyVelocity.z * side.z;
  const slipAngle = Math.atan2(lateralVelocity, Math.max(1, Math.abs(longitudinalVelocity)));
  const load = Math.max(0, finite(wheel.suspensionForce, state.body.mass * 9.81 / 4));
  const tyreTemperature = clamp(snapshot.tireTemp ?? snapshot.tyreTemperature, 50, 145);
  const wear = clamp(snapshot.tyreWear ?? snapshot.wear, 0, 1);
  const thermalGrip = 1 - (tyreTemperature < 72 ? (72 - tyreTemperature) * 0.004 : tyreTemperature > 105 ? (tyreTemperature - 105) * 0.006 : 0);
  const grip = clamp((1 - wear * 0.34) * thermalGrip, 0.42, 1.08);
  const curve = pacejka(slipAngle, load, grip, String(snapshot.compound || "medium").toLowerCase());
  return {
    wheel: WHEEL_LAYOUT[index]?.name || `wheel-${index}`,
    contact: !!wheel.isInContact,
    suspensionLength: finite(wheel.suspensionLength, wheel.suspensionRestLength),
    compression: clamp(1 - finite(wheel.suspensionLength, wheel.suspensionRestLength) / wheel.suspensionRestLength, -1, 1),
    loadN: load,
    slipAngle: curve.slipAngle,
    lateralForceN: curve.force,
    hitPoint: result?.hitPointWorld ? {
      x: finite(result.hitPointWorld.x),
      y: finite(result.hitPointWorld.y),
      z: finite(result.hitPointWorld.z),
    } : null,
    hitNormal: result?.hitNormalWorld ? {
      x: finite(result.hitNormalWorld.x),
      y: finite(result.hitNormalWorld.y),
      z: finite(result.hitNormalWorld.z),
    } : null,
    pacejka: curve,
  };
}

function stepVehicle(message) {
  const id = String(message.vehicleId || "player");
  const state = vehicles.get(id) || makeVehicle(id, message.mass);
  if (!tracks.has(String(message.trackId))) buildTrack(message.trackId, message.trackSamples);
  if (!state.initialized || message.sync) syncBody(state, message);

  const delta = clamp(message.delta, 1 / 240, 1 / 30);
  const throttle = clamp(message.throttle, 0, 1);
  const brake = clamp(message.brake, 0, 1);
  const steerAngle = clamp(message.steerAngle, -0.62, 0.62);
  const engineForce = throttle * state.body.mass * 10.2;
  const brakeForce = brake * state.body.mass * 13.5;
  for (let index = 0; index < state.vehicle.wheelInfos.length; index += 1) {
    const wheel = state.vehicle.wheelInfos[index];
    state.vehicle.setSteeringValue(index < 2 ? steerAngle : 0, index);
    state.vehicle.applyEngineForce(index >= 2 ? engineForce : 0, index);
    state.vehicle.setBrake(brakeForce, index);
    wheel.frictionSlip = clamp(4.25 * (COMPOUND_GRIP[String(message.compound || "medium").toLowerCase()] || 1), 2.1, 6.4);
  }

  world.step(delta);
  const body = state.body;
  const forward = new Vec3(0, 0, 1);
  body.vectorToWorldFrame(forward, forward);
  const speed = body.velocity.x * forward.x + body.velocity.z * forward.z;
  const euler = new Vec3();
  body.quaternion.toEuler(euler);
  state.heading = euler.y;
  const wheels = state.vehicle.wheelInfos.map((wheel, index) => wheelTelemetry(state, message, wheel, index));
  const lateralForce = wheels.reduce((sum, wheel) => sum + finite(wheel.lateralForceN), 0);
  const contactCount = wheels.reduce((sum, wheel) => sum + (wheel.contact ? 1 : 0), 0);
  const averageGrip = wheels.reduce((sum, wheel) => sum + finite(wheel.pacejka?.D) / Math.max(1, wheel.loadN), 0) / Math.max(1, wheels.length);
  const targetYawRate = clamp(lateralForce * 3.35 / (body.mass * Math.max(6, Math.abs(speed) + 1)), -1.8, 1.8);
  const longitudinalAcceleration = (speed - finite(message.speed)) / delta;
  state.lastStep += delta;
  return {
    type: "stepResult",
    version: VERSION,
    requestId: Number(message.requestId),
    vehicleId: id,
    pose: {
      x: finite(body.position.x),
      y: finite(body.position.y) - 0.52,
      z: finite(body.position.z),
      heading: finite(state.heading),
      speed: finite(speed),
      yawRate: finite(body.angularVelocity.y),
    },
    accelerations: {
      longitudinal: finite(longitudinalAcceleration),
      lateral: finite(lateralForce / Math.max(1, body.mass)),
      targetYawRate: finite(targetYawRate),
    },
    grip: clamp(averageGrip, 0.25, 1.2),
    lateralForceN: finite(lateralForce),
    contactWheels: contactCount,
    wheels,
    raycast: {
      enabled: true,
      suspensionRays: wheels.length,
      groundedWheels: contactCount,
    },
    pacejka: {
      enabled: true,
      model: "simplified-pacejka",
      averageSlipAngle: wheels.reduce((sum, wheel) => sum + Math.abs(finite(wheel.slipAngle)), 0) / Math.max(1, wheels.length),
    },
    engine: "cannon-es",
    worker: true,
  };
}

self.onmessage = (event) => {
  const message = event?.data || {};
  try {
    if (message.type === "initTrack") {
      const track = buildTrack(message.trackId, message.samples);
      self.postMessage({ type: "trackReady", version: VERSION, trackId: String(message.trackId), samples: track?.samples || 0 });
      return;
    }
    if (message.type === "initVehicle") {
      const state = vehicles.get(String(message.vehicleId)) || makeVehicle(message.vehicleId, message.mass);
      self.postMessage({ type: "vehicleReady", version: VERSION, vehicleId: state.id });
      return;
    }
    if (message.type === "step") {
      const result = stepVehicle(message);
      self.postMessage(result);
    }
  } catch (error) {
    self.postMessage({
      type: "error",
      version: VERSION,
      requestId: Number(message.requestId) || 0,
      vehicleId: String(message.vehicleId || ""),
      message: String(error?.message || error),
    });
  }
};

self.postMessage({
  type: "ready",
  version: VERSION,
  engine: "cannon-es",
  raycastSuspension: true,
  pacejka: true,
});
