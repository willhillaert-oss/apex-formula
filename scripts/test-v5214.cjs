"use strict";

const fs = require("fs");
const path = require("path");
const vm = require("vm");

const root = path.resolve(__dirname, "..");
const source = fs.readFileSync(path.join(root, "patches", "v52-graphics-immersion.js"), "utf8").trim();
const injector = fs.readFileSync(path.join(root, "scripts", "inject-v5214.cjs"), "utf8");
const html = fs.readFileSync(path.join(root, "game", "APEX_FORMULA_CURRENT.html"), "utf8");
const packageJson = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
const failures = [];
const expect = (condition, message) => { if (!condition) failures.push(message); };

try { new vm.Script(source, { filename: "v52-graphics-immersion.js" }); }
catch (error) { failures.push(`Syntaxe V52.14 invalide : ${error.message}`); }
try { new vm.Script(injector, { filename: "inject-v5214.cjs" }); }
catch (error) { failures.push(`Syntaxe de l’injecteur V52.14 invalide : ${error.message}`); }

expect(/^(?:0\.52\.14|0\.52\.15|0\.52\.16)$/.test(packageJson.version), `La version attendue est 0.52.14 à 0.52.16, trouvée ${packageJson.version}.`);
expect(packageJson.scripts?.["test:v52.14"] === "node scripts/test-v5214.cjs", "Le test V52.14 n’est pas déclaré.");
expect((html.match(/id="apex-v5214-graphics-immersion"/g) || []).length === 1, "Le module V52.14 doit être injecté une seule fois.");
expect(html.includes("__APEX_GRAPHICS_V5214__"), "L’API graphique V52.14 est absente du moteur.");
expect(source.includes("InstancedMesh") && source.includes("setMatrixAt"), "Le regroupement InstancedMesh est absent.");
expect(source.includes("image/webp") && source.includes("apexV5214BakedLightmap"), "La texture WebP baked est absente.");
expect(source.includes("shadowMap.enabled = false") && source.includes("apexV5214ShadowMode"), "La désactivation des ombres dynamiques est absente.");
expect(source.includes("shakeAmount") && source.includes("rotation.z"), "La caméra TV dynamique est absente.");
expect(!/requestAnimationFrame|new\s+.*Renderer|fetch\s*\(|WebSocket/.test(source), "La couche graphique ne doit créer ni boucle, ni renderer, ni réseau.");

function makeMatrix(x = 0, y = 0, z = 0) {
  return {
    x, y, z,
    clone() { return makeMatrix(this.x, this.y, this.z); },
    copy(value) { this.x = value.x; this.y = value.y; this.z = value.z; return this; },
  };
}

function makeNode(properties = {}, children = []) {
  const node = { children: [], parent: null, userData: {}, matrixWorld: makeMatrix(), ...properties };
  node.add = (child) => { child.parent = node; node.children.push(child); return node; };
  node.traverse = (callback) => { callback(node); for (const child of node.children) child.traverse ? child.traverse(callback) : callback(child); };
  for (const child of children) node.add(child);
  return node;
}

class FakeTexture {
  constructor(image) { this.image = image; this.isTexture = true; this.userData = {}; this.needsUpdate = false; }
}

class FakeInstancedMesh {
  constructor(geometry, material, count) {
    this.geometry = geometry;
    this.material = material;
    this.count = count;
    this.isMesh = true;
    this.isInstancedMesh = true;
    this.instanceMatrix = { needsUpdate: false };
    this.userData = {};
    this.children = [];
    this.matrix = makeMatrix();
    this.matrixWorld = makeMatrix();
  }
  setMatrixAt(index, matrix) { (this.matrices || (this.matrices = []))[index] = matrix.clone(); }
}

async function run() {
  try {
    const geometry = (uuid) => ({ uuid, userData: {}, getAttribute(name) { return name === "position" || name === "uv2" ? {} : null; } });
    const sharedGeometry = geometry("decor-geometry");
    const texture = new FakeTexture(null);
    const decorMaterial = { uuid: "decor-material", clone() { return { ...this, clone: this.clone, lightMap: null }; } };
    const trackMaterial = { uuid: "track-material", map: texture, lightMap: null, clone() { return { ...this, clone: this.clone }; } };
    const circuit = makeNode({ name: "Circuit" });
    const buildingA = makeNode({ isMesh: true, name: "GRANDSTAND_BUILDING_A", geometry: sharedGeometry, material: decorMaterial, matrixWorld: makeMatrix(1, 0, 2) });
    const buildingB = makeNode({ isMesh: true, name: "GRANDSTAND_BUILDING_B", geometry: sharedGeometry, material: decorMaterial, matrixWorld: makeMatrix(4, 0, 5) });
    const track = makeNode({ isMesh: true, name: "TRACK_SURFACE_ASPHALT", geometry: geometry("track"), material: trackMaterial });
    circuit.add(buildingA).add(buildingB).add(track);
    const sample = new FakeInstancedMesh(geometry("sample"), decorMaterial, 1);
    const scene = makeNode({ name: "Scene" }, [circuit, sample]);
    scene.updateMatrixWorld = () => {};
    const renderer = { shadowMap: { enabled: true, autoUpdate: true, needsUpdate: true } };
    const camera = { position: { x: 0, y: 1, z: 0 }, rotation: { z: 0 }, userData: {} };
    const world = {
      scene,
      renderer,
      camera,
      circuit: { id: "spa", group: circuit, frameAt() { return { curvature: .012 }; } },
      updateCamera() {},
      setQuality() {},
      render() {},
    };
    const game = { world, selectedTrack: "spa", startNewRace() { return Promise.resolve(); } };
    const context = {
      console,
      window: null,
      globalThis: null,
      performance: { now: () => 1 },
      setTimeout(callback) { callback(); return 1; },
      clearTimeout() {},
      Image: class {
        set src(value) { this._src = value; queueMicrotask(() => this.onload?.()); }
      },
      __APEX_FORMULA__: game,
    };
    context.window = context;
    context.globalThis = context;
    vm.runInNewContext(source, context, { filename: "v52-graphics-immersion.js" });
    await new Promise((resolve) => setImmediate(resolve));
    const api = context.__APEX_GRAPHICS_V5214__;
    const report = api?.report?.();
    expect(api?.report, "L’API V52.14 n’est pas publiée.");
    expect(report?.instancing?.batches === 1 && report.instancing.instances === 2, "Les bâtiments répétitifs ne sont pas regroupés en InstancedMesh.");
    expect(report?.instancing?.drawCallsSaved >= 1, "Le gain de draw calls n’est pas calculé.");
    expect(report?.shadows?.dynamic === false, "Les ombres dynamiques ne sont pas désactivées.");
    expect(report?.camera?.tvShake === true && report.camera.cornerRoll === true, "La caméra dynamique n’est pas déclarée.");
    expect(renderer.shadowMap.enabled === false && sample.castShadow === false, "La politique d’ombres n’est pas appliquée au renderer et aux objets.");
    expect(buildingA.visible === false && buildingB.visible === false && track.visible !== false, "Le batching masque la piste ou conserve mal les décorations.");
    expect(api.webpDataUri.startsWith("data:image/webp;base64,"), "La texture WebP locale n’est pas embarquée.");
  } catch (error) {
    failures.push(`Le test d’installation V52.14 a échoué : ${error.message}`);
  }
}

run().finally(() => {
  if (failures.length) {
    console.error(failures.map((failure) => `ERREUR : ${failure}`).join("\n"));
    process.exit(1);
  }
  console.log("V52.14 validée : InstancedMesh décor, WebP baked, ombres légères et caméra TV immersive.");
});
