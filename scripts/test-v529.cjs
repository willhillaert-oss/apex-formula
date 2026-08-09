"use strict";

const fs = require("fs");
const path = require("path");
const vm = require("vm");

const root = path.resolve(__dirname, "..");
const source = fs.readFileSync(path.join(root, "patches", "v52-scenery-2d.js"), "utf8").trim();
const injector = fs.readFileSync(path.join(root, "scripts", "inject-v529.cjs"), "utf8");
const html = fs.readFileSync(path.join(root, "game", "APEX_FORMULA_CURRENT.html"), "utf8");
const packageJson = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
const failures = [];
const expect = (condition, message) => { if (!condition) failures.push(message); };

try { new vm.Script(source, { filename: "v52-scenery-2d.js" }); }
catch (error) { failures.push(`Syntaxe V52.9 invalide : ${error.message}`); }
try { new vm.Script(injector, { filename: "inject-v529.cjs" }); }
catch (error) { failures.push(`Syntaxe de l’injecteur V52.9 invalide : ${error.message}`); }

expect(/^0\.52\.(?:9|10|11|12|13|14|15|16)$/.test(packageJson.version), `La version attendue est V52.9 à V52.16, trouvée ${packageJson.version}.`);
expect(packageJson.scripts?.["test:v52.9"] === "node scripts/test-v529.cjs", "Le test V52.9 n’est pas déclaré.");
expect((html.match(/id="apex-v529-scenery-2d"/g) || []).length === 1, "Le module V52.9 doit être injecté une seule fois.");
expect(html.includes("__APEX_SCENERY_V529__"), "L’API panorama V52.9 est absente du moteur.");
expect(html.includes("decorMode: \"panorama-2d\""), "Le mode panorama 2D n’est pas assemblé.");
expect(html.includes("alpha:!0,powerPreference:`high-performance`"), "Le renderer transparent n’est pas activé.");
expect(source.includes("spa:") && source.includes("monaco:") && source.includes("monza:") && source.includes("silverstone:") && source.includes("zandvoort:"), "Les cinq panoramas ne sont pas définis.");
expect(source.includes("TRACK[_ -]?SURFACE") && source.includes("PIT[_ -]?") && source.includes("BARRIER"), "La piste et les éléments de sécurité ne sont pas protégés.");
expect(source.includes("geometry.dispose?.()") && source.includes("disposalPending") && source.includes("apexShared"), "La libération progressive des ressources du décor masqué est absente.");
expect(source.includes("createsRenderer: false") && source.includes("createsAnimationLoop: false") && source.includes("externalRequests: false"), "Le patch doit rester sans renderer, boucle ni réseau.");
expect(!/fetch\s*\(|XMLHttpRequest|requestAnimationFrame|new\s+.*Renderer|createElement\s*\(\s*[`'\"]canvas/.test(source), "Le panorama ne doit pas créer de réseau, canvas ou boucle graphique.");

try {
  const walk = (object, callback) => {
    callback(object);
    for (const child of object.children || []) walk(child, callback);
  };
  const makeNode = (properties = {}, children = []) => {
    const node = { children, parent: null, userData: {}, ...properties };
    for (const child of children) child.parent = node;
    node.traverse = (callback) => walk(node, callback);
    return node;
  };
  const disposed = { geometries: 0, materials: 0, textures: 0 };
  const buildingMaterial = { name: "BuildingFacade", dispose() { disposed.materials += 1; } };
  const buildingGeometry = { type: "BoxGeometry", parameters: {}, dispose() { disposed.geometries += 1; } };
  const trackMaterial = { name: "Asphalt", dispose() { disposed.materials += 1; } };
  const trackGeometry = { type: "PlaneGeometry", parameters: {}, dispose() { disposed.geometries += 1; } };
  const building = makeNode({ isMesh: true, name: "OSM_BUILDING_WALLS", geometry: buildingGeometry, material: buildingMaterial });
  const track = makeNode({ isMesh: true, name: "TRACK_SURFACE_ASPHALT", geometry: trackGeometry, material: trackMaterial });
  const circuit = makeNode({ name: "Test Circuit", children: [building, track] });
  const sky = makeNode({ isMesh: true, geometry: { type: "SphereGeometry", parameters: { radius: 780 } }, material: { uniforms: { topColor: { value: {} } } } });
  const scene = makeNode({ name: "Scene", children: [circuit, sky] });
  const host = { classList: { values: [], add(value) { this.values.push(value); } }, style: { setProperty() {} } };
  const renderer = { setClearColor() {}, setClearAlpha() {}, getContextAttributes() { return { alpha: true }; } };
  const world = { scene, renderer, container: host, circuit: { id: "spa", group: circuit }, vehicleGroup: makeNode({ name: "Race vehicles" }), render() { return "rendered"; }, updateCamera() { return "camera"; } };
  const game = { world, selectedTrack: "spa" };
  const context = {
    console,
    window: null,
    document: { head: { appendChild() {} }, getElementById() { return host; }, createElement() { return { setAttribute() {}, textContent: "" }; } },
    __APEX_FORMULA__: game,
    addEventListener() {},
  };
  context.window = context;
  vm.runInNewContext(source, context, { filename: "v52-scenery-2d.js" });
  const report = context.__APEX_SCENERY_V529__?.report?.();
  expect(report?.decorMode === "panorama-2d", "Le mode panorama ne s’installe pas dans une scène minimale.");
  expect(building.visible === false && track.visible !== false, "Le décor n’est pas masqué ou la piste a été masquée.");
  expect(sky.visible === false, "Le ciel 3D canonique masque encore le panorama.");
  expect(host.classList.values.includes("apex-v529-panorama"), "Le conteneur n’a pas reçu le panorama.");
  expect(report?.hiddenMeshes === 1 && report?.preserves?.pitLane === true, "Le rapport V52.9 est incohérent.");
  expect(world.render() === "rendered" && building.visible === false, "La garde de visibilité n’est pas réappliquée au rendu.");
} catch (error) {
  failures.push(`Le test d’installation V52.9 a échoué : ${error.message}`);
}

if (failures.length) {
  console.error(failures.map((failure) => `ERREUR : ${failure}`).join("\n"));
  process.exit(1);
}
console.log("V52.9 validée : décor panoramique 2D, piste/pit-lane préservées et ressources graphiques libérées.");
