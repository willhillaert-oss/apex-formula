"use strict";

const assert = require("assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const source = fs.readFileSync(
  path.resolve(__dirname, "..", "patches", "v49-graphics-ultra.js"),
  "utf8",
);
const createdElements = [];
const intervals = [];
const timeouts = [];
const listeners = new Map();
let qualityDelegations = 0;

const texture = { anisotropy: 1, needsUpdate: false };
const paint = {
  name: "Paint_Electric_Cyan",
  isMeshPhysicalMaterial: true,
  roughness: 0.6,
  metalness: 0.4,
  envMapIntensity: 0.3,
  clearcoat: 0,
  clearcoatRoughness: 0.8,
  map: texture,
  dithering: false,
  toneMapped: false,
  userData: { apexCarV33: true, sourceMaterialName: "FIA26_REBUILD_DEEP_NAVY_PAINT" },
};
const asphalt = {
  name: "TRACK_SURFACE_ASPHALT",
  roughness: 0.4,
  metalness: 0.4,
  envMapIntensity: 0.2,
  dithering: false,
  toneMapped: false,
  userData: {},
};
const grass = {
  name: "GRASS_TURF",
  roughness: 0.4,
  metalness: 0.3,
  envMapIntensity: 0.8,
  dithering: false,
  toneMapped: false,
  userData: {},
};
const building = {
  name: "SILVERSTONE_GRANDSTAND",
  roughness: 0.3,
  metalness: 0.3,
  envMapIntensity: 0.8,
  dithering: false,
  toneMapped: false,
  userData: {},
};
const objects = [
  { isMesh: true, name: "CHASSIS_MONOCOQUE", userData: { apexCarV33: true }, material: paint, geometry: { getAttribute: () => ({ count: 9000 }) }, receiveShadow: false, castShadow: true },
  { isMesh: true, name: "TRACK_SURFACE_ASPHALT", userData: {}, material: asphalt, geometry: { getAttribute: () => ({ count: 25000 }) }, receiveShadow: false, castShadow: false },
  { isMesh: true, name: "GRASS_TURF", userData: {}, material: grass, geometry: { getAttribute: () => ({ count: 1200 }) }, receiveShadow: false, castShadow: false },
  { isMesh: true, name: "SILVERSTONE_GRANDSTAND", userData: {}, material: building, geometry: { getAttribute: () => ({ count: 12000 }) }, receiveShadow: false, castShadow: false },
];
const aiBody = {
  isMesh: true,
  name: "BODY_CHASSIS_CORE_CONTINUOUS_MESH",
  userData: { apexCarV33: true, apexV34BaseVisible: false },
  visible: false,
  castShadow: false,
};
const aiTire = {
  isMesh: true,
  name: "WHEEL_FL_TIRE_MESH",
  userData: { apexCarV33: true, apexV34BaseVisible: true },
  visible: true,
  castShadow: false,
};
const aiMicroDetail = {
  isMesh: true,
  name: "NOSE_FASTENER_L_01_MESH",
  userData: { apexCarV33: true, apexV33AiLodHidden: true, apexV34BaseVisible: false },
  visible: false,
  castShadow: false,
};
const aiVehicle = {
  mesh: { traverse(callback) { [aiBody, aiTire, aiMicroDetail].forEach(callback); } },
  _v34AiLod: {
    tier: "far",
    meshes: [
      { object: aiBody, medium: false, silhouette: false },
      { object: aiTire, medium: true, silhouette: true },
      { object: aiMicroDetail, medium: true, silhouette: false },
    ],
  },
};
const post = {
  enabled: true,
  failed: false,
  uniforms: {
    uV28Clarity: { value: 0.1 },
    uBloom: { value: 0.1 },
    uV28Saturation: { value: 1 },
    uGrain: { value: 0.01 },
    uVignette: { value: 0.2 },
  },
};
const world = {
  qualityMode: "auto",
  circuit: { id: "silverstone" },
  scene: { traverse(callback) { objects.forEach(callback); } },
  renderer: {
    capabilities: { getMaxAnisotropy: () => 16 },
    getPixelRatio: () => 1.25,
    domElement: { style: {} },
    shadowMap: { enabled: true, needsUpdate: false },
  },
  _v17AsphaltMaterials: [{ material: asphalt, roughness: 0.4, metalness: 0.4, env: 0.2 }],
  _v20GraphicsState: { asphaltMaterials: [asphalt] },
  _v27GraphicsState: { post },
  _v28GraphicsState: { quality: "auto", postBudget: 1 },
  setQuality(mode) {
    this.qualityMode = mode;
    this._v28GraphicsState.quality = mode;
    this.renderer.shadowMap.enabled = mode !== "fluid";
    this._v27GraphicsState.post.enabled = mode !== "fluid";
    return mode;
  },
  updateCamera() {
    aiBody.visible = false;
    aiTire.visible = true;
    return "camera";
  },
};
const game = {
  world,
  aiVehicles: [aiVehicle],
  startNewRace: async () => "race",
  createMenuCar: () => "menu-car",
};
const document = {
  head: { append(element) { createdElements.push(element); } },
  getElementById: () => null,
  createElement(tagName) {
    createdElements.push({ tagName });
    return { tagName, id: "", textContent: "" };
  },
};
const context = {
  console,
  document,
  performance: { now: () => 1000 },
  Promise,
  setInterval(callback) { intervals.push(callback); return intervals.length; },
  clearInterval() {},
  setTimeout(callback) { timeouts.push(callback); return timeouts.length; },
  window: null,
};
context.window = context;
context.__APEX_FORMULA__ = game;
context.__APEX_GRAPHICS_V34__ = {
  configureQuality() { qualityDelegations += 1; },
  rescan() {},
};
context.addEventListener = (name, callback) => listeners.set(name, callback);

vm.runInNewContext(source, context, { filename: "v49-graphics-ultra.js" });
assert.equal(typeof context.__APEX_GRAPHICS_V49__?.install, "function", "API graphique V49 absente");
assert.equal(context.__APEX_GRAPHICS_V49__.version, "0.49.4");
assert.equal(context.__APEX_GRAPHICS_V49__.install(), true, "Installation graphique impossible");
assert.ok(qualityDelegations >= 1, "Le superviseur V34 n’est pas préservé");

assert.equal(paint.roughness, 0.205, "Peinture PBR incorrecte");
assert.equal(paint.metalness, 0.08, "Métallicité de la peinture incorrecte");
assert.equal(paint.clearcoat, 0.92, "Vernis de la peinture physique absent");
assert.equal(texture.anisotropy, 12, "Filtrage anisotrope AUTO incorrect");
assert.equal(asphalt.roughness, 0.86, "Asphalte sec incorrect");
assert.equal(world._v17AsphaltMaterials[0].roughness, 0.86, "Base météo de l’asphalte non synchronisée");
assert.equal(grass.roughness, 0.96, "Pelouse PBR incorrecte");
assert.equal(building.roughness, 0.82, "Bâtiment PBR incorrect");
assert.ok(objects.every((object) => object.receiveShadow), "Réception des ombres incomplète");
assert.equal(game.createMenuCar(), "menu-car", "La création synchrone du garage a été modifiée");
assert.equal(aiBody.userData.apexV34BaseVisible, true, "La carrosserie reste enregistrée comme masquée");
assert.equal(aiVehicle._v34AiLod.meshes[0].silhouette, true, "La carrosserie est absente du LOD lointain");
assert.equal(aiMicroDetail.userData.apexV34BaseVisible, false, "Un micro-détail inutile a été réactivé");

world.updateCamera();
assert.equal(aiBody.visible, true, "La carrosserie disparaît encore pendant la course");
assert.equal(aiMicroDetail.visible, false, "Le mode léger réactive les micro-détails coûteux");
assert.equal(post.uniforms.uV28Clarity.value, 0.235, "Clarté cinématique AUTO incorrecte");
assert.equal(post.uniforms.uV28Saturation.value, 1.02, "Étalonnage AUTO incorrect");
objects[3].visible = false;
assert.equal(world.setQuality("fluid"), "fluid", "Le mode allégé ne délègue plus au moteur");
context.__APEX_GRAPHICS_V49__.scan(world, "test-fluid");
world.updateCamera();
assert.equal(aiBody.visible, true, "La carrosserie disparaît en mode allégé");
assert.equal(objects[3].visible, true, "La tribune essentielle disparaît en mode allégé");
assert.equal(post.enabled, false, "Le post-traitement coûteux reste actif en mode allégé");
assert.equal(world.renderer.shadowMap.enabled, false, "Les ombres coûteuses restent actives en mode allégé");
assert.equal(world.setQuality("ultra"), "ultra", "Le réglage de qualité ne délègue plus au moteur");
context.__APEX_GRAPHICS_V49__.scan(world, "test-ultra");

Promise.resolve().then(() => {
  assert.equal(objects[3].castShadow, true, "Les structures ULTRA ne projettent pas d’ombre");
  assert.ok(createdElements.every((element) => element.tagName !== "canvas"), "Un second canvas a été créé");
  const report = context.__APEX_V49_GRAPHICS_REPORT__();
  assert.equal(report.preservation.physics, true);
  assert.equal(report.performance.noExtraRenderer, true);
  assert.equal(report.performance.noExtraFrameLoop, true);
  assert.equal(report.visibility.wheelsOnlyRegressionFixed, true);
  assert.ok(report.visibility.restores >= 2, "La restauration de visibilité n’a pas été mesurée");
  assert.equal(report.errors.length, 0);
  console.log(`Graphismes V49.4 validés : carrosseries et décor essentiels visibles, qualité ${report.quality}.`);
}).catch((error) => {
  console.error(error?.stack || error);
  process.exit(1);
});
