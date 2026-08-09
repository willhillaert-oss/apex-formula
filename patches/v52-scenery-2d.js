/* APEX FORMULA V52.9 — panorama 2D pour les décors de circuit.
 *
 * Les surfaces utiles à la conduite restent les maillages originaux : piste,
 * vibreurs, runoff, pit-lane, murs et barrières. Les éléments de décor qui
 * consomment le plus de mémoire graphique (relief, bâtiments, tribunes,
 * végétation, parkings et foule) sont masqués puis remplacés par un panorama
 * SVG très léger, généré localement. Le parcours du graphe est découpé en
 * petits lots afin que le démarrage ne monopolise jamais le thread principal.
 * Il n'y a ni téléchargement, ni second renderer, ni nouvelle boucle de rendu.
 */
(() => {
  "use strict";

  const root = typeof window !== "undefined" ? window : globalThis;
  const VERSION = "52.9";
  const TRACKS = Object.freeze(["spa", "monaco", "monza", "silverstone", "zandvoort"]);
  const DECOR_RE = /(?:TERRAIN|RELIEF|GRASS|PELOUSE|LOMBARDIA|PARCO|FOREST|FOLIAGE|VEGETATION|TREE|TRUNK|BUSH|SHRUB|HEDGE|DUNE|COASTAL|BUILDING|ROOF|FACADE|ARCHITECTURE|GRANDSTAND|TRIBUNE|SEATING|CROWD|SPECTATOR|HOTEL|FAIRMONT|CASINO|HARBOUR|HARBOR|YACHT|PARKING|SERVICE[_ -]?ROAD|RUNWAY|OVAL|WATER|PAVILION|HOSPITALITY|PADDOCK|PIT[_ -]?(?:BUILDING|GARAGE|BOX)|SIGN|BANNER|FLAG|MARSHAL|CAMERA|LIGHT[_ -]?(?:POLE|FIXTURE|POST)|CANOPY|FOUNDATION|MOUND|TERRACE|ROOFTOP|SKYLIGHT|HVAC|CONCESSION|PODIUM|LANDMARK|STONE|UNDERGROWTH|MARRAM)/i;
  const KEEP_RE = /(?:TRACK[_ -]?SURFACE|TRACK[_ -]?BASE|ASPHALT|TARMAC|ROAD[_ -]?(?:SURFACE|SHOULDER)|RUNOFF|GRAVEL[_ -]?TRAP|CURB|KERB|VIBREUR|EDGE[_ -]?LINE|START(?:[_ -]?(?:FINISH|GRID|LIGHT))?|GRID[_ -]?LINE|PIT[_ -]?(?:LANE|ROAD|SURFACE|ENTRY|EXIT|WALL)|PITLANE|TUNNEL|TUNNEL[_ -]?WALL|GUARDRAIL|ARMCO|CATCH[_ -]?FENCE|FENCE|TECPRO|BARRIER|SAFER|DRAIN|GANTRY)/i;
  const TEXTURE_SLOTS = Object.freeze([
    "map", "emissiveMap", "normalMap", "roughnessMap", "metalnessMap",
    "aoMap", "bumpMap", "alphaMap", "clearcoatMap", "clearcoatNormalMap",
    "clearcoatRoughnessMap",
  ]);

  /* Vignettes stylisées, sans photo externe : une seule petite image vectorielle
     est décodée par le navigateur, quel que soit le circuit choisi. */
  const PANORAMAS = Object.freeze({
    spa: {
      sky: ["#071525", "#3384b1", "#d8e8e4"],
      horizon: "#315c53",
      ground: "#173a2d",
      scene: "<path d=\"M0 520 Q220 410 410 500 T790 476 T1160 500 T1600 440V900H0Z\" fill=\"#1c4737\"/><path d=\"M0 594 Q250 510 510 576 T1020 564 T1600 520V900H0Z\" fill=\"#123024\"/><g fill=\"#203e34\"><path d=\"M120 590l38-94 38 94z\"/><path d=\"M260 580l42-110 42 110z\"/><path d=\"M1340 590l44-116 44 116z\"/><path d=\"M1490 580l36-92 36 92z\"/></g><g fill=\"#b9c8c3\" opacity=\".72\"><path d=\"M680 512h260v44H680z\"/><path d=\"M705 484h24v72h-24zm54 0h24v72h-24zm54 0h24v72h-24zm54 0h24v72h-24z\"/></g>",
    },
    monaco: {
      sky: ["#071526", "#2c86b6", "#e3f0e9"],
      horizon: "#376f79",
      ground: "#2f5d61",
      scene: "<path d=\"M0 500 Q160 425 320 490 T650 468 T990 500 T1320 455 T1600 475V900H0Z\" fill=\"#397b78\"/><path d=\"M0 548h1600v352H0z\" fill=\"#234f55\"/><g fill=\"#e7e4d8\" stroke=\"#aab8b3\" stroke-width=\"3\"><path d=\"M95 420h150v125H95z\"/><path d=\"M260 378h205v167H260z\"/><path d=\"M480 438h132v107H480z\"/><path d=\"M1040 402h190v143h-190z\"/><path d=\"M1250 355h225v190h-225z\"/></g><g fill=\"#436a7b\"><path d=\"M112 445h32v25h-32zm52 0h32v25h-32zm52 0h32v25h-32z\"/><path d=\"M290 408h36v27h-36zm58 0h36v27h-36zm58 0h36v27h-36z\"/><path d=\"M1280 385h38v30h-38zm62 0h38v30h-38zm62 0h38v30h-38z\"/></g><path d=\"M0 615 Q300 585 510 618 T1000 610 T1600 600V900H0Z\" fill=\"#1c4b50\"/><path d=\"M20 670h470l120 62H0z\" fill=\"#123b43\"/><g fill=\"#d9edf0\"><path d=\"M0 640h160v15H0z\"/><path d=\"M1430 630h170v15h-170z\"/></g>",
    },
    monza: {
      sky: ["#07141c", "#287da0", "#d9e6dd"],
      horizon: "#397a52",
      ground: "#1f5538",
      scene: "<path d=\"M0 510 Q180 445 360 496 T720 480 T1080 500 T1400 458 T1600 485V900H0Z\" fill=\"#286b43\"/><path d=\"M0 602 Q300 525 570 584 T1110 575 T1600 550V900H0Z\" fill=\"#17452d\"/><g fill=\"#113d2a\"><path d=\"M100 614l32-145 32 145z\"/><path d=\"M170 614l32-170 32 170z\"/><path d=\"M245 614l32-145 32 145z\"/><path d=\"M1330 605l32-160 32 160z\"/><path d=\"M1410 605l32-145 32 145z\"/><path d=\"M1490 605l32-175 32 175z\"/></g><g fill=\"#d3d8d2\" opacity=\".9\"><path d=\"M590 493h390v54H590z\"/><path d=\"M625 460h28v87h-28zm68 0h28v87h-28zm68 0h28v87h-28zm68 0h28v87h-28zm68 0h28v87h-28z\"/></g><path d=\"M420 620h730v25H420z\" fill=\"#9c302b\" opacity=\".75\"/>",
    },
    silverstone: {
      sky: ["#081522", "#437d9e", "#dbe7e0"],
      horizon: "#6d8d62",
      ground: "#355a3c",
      scene: "<path d=\"M0 514 Q220 430 420 500 T810 470 T1190 500 T1600 446V900H0Z\" fill=\"#527c52\"/><path d=\"M0 601 Q240 525 515 574 T1040 565 T1600 540V900H0Z\" fill=\"#2a5135\"/><g fill=\"#d2d8d6\" stroke=\"#818f8e\" stroke-width=\"3\"><path d=\"M210 443h275v105H210z\"/><path d=\"M515 423h195v125H515z\"/><path d=\"M1010 430h280v118h-280z\"/><path d=\"M1320 396h170v152h-170z\"/></g><g fill=\"#4d6670\"><path d=\"M242 466h36v29h-36zm58 0h36v29h-36zm58 0h36v29h-36zm58 0h36v29h-36z\"/><path d=\"M548 447h34v28h-34zm56 0h34v28h-34zm56 0h34v28h-34z\"/><path d=\"M1048 454h38v29h-38zm60 0h38v29h-38zm60 0h38v29h-38zm60 0h38v29h-38z\"/></g><path d=\"M0 682 Q380 630 690 674 T1260 660 T1600 650V900H0Z\" fill=\"#1d402b\"/>",
    },
    zandvoort: {
      sky: ["#071623", "#2b91bd", "#e0f0ed"],
      horizon: "#4d8d86",
      ground: "#a18a57",
      scene: "<rect y=\"488\" width=\"1600\" height=\"412\" fill=\"#c0a66a\"/><path d=\"M0 550 Q190 470 400 535 T820 512 T1220 538 T1600 500V900H0Z\" fill=\"#a07e4a\"/><path d=\"M0 616 Q240 550 520 604 T1040 595 T1600 574V900H0Z\" fill=\"#715c39\"/><path d=\"M0 480 Q320 430 625 481 T1120 468 T1600 454V516Q1300 536 1050 520T520 530T0 540Z\" fill=\"#347e7c\"/><g fill=\"#e2e5df\" opacity=\".9\"><path d=\"M650 469h300v57H650z\"/><path d=\"M678 440h25v86h-25zm58 0h25v86h-25zm58 0h25v86h-25zm58 0h25v86h-25z\"/></g><g fill=\"#385d54\"><path d=\"M95 625l34-122 34 122z\"/><path d=\"M220 625l33-104 33 104z\"/><path d=\"M1360 612l35-126 35 126z\"/><path d=\"M1490 612l34-104 34 104z\"/></g>",
    },
  });

  const runtime = {
    installed: false,
    game: null,
    world: null,
    track: null,
    scannedWorld: null,
    scannedTrack: null,
    hidden: [],
    backdropObjects: [],
    scans: 0,
    hiddenMeshes: 0,
    disposedGeometries: 0,
    disposedMaterials: 0,
    disposedTextures: 0,
    applied: 0,
    errors: [],
    scanToken: 0,
    scanPending: false,
    disposalPending: 0,
    originals: {},
  };

  const getGame = () => root.__APEX_FORMULA__ || runtime.game || null;
  const getWorld = (value = getGame()) => value?.scene && value?.renderer ? value : value?.world || null;
  const finite = (value, fallback = 0) => Number.isFinite(Number(value)) ? Number(value) : fallback;
  const materialList = (material) => (Array.isArray(material) ? material : [material]).filter(Boolean);
  const isInside = (object, parent) => {
    let current = object;
    let depth = 0;
    while (current && depth < 40) {
      if (current === parent) return true;
      current = current.parent;
      depth += 1;
    }
    return false;
  };

  function labelOf(object) {
    const labels = [];
    let current = object;
    let depth = 0;
    while (current && depth < 6) {
      for (const value of [current.name, current.userData?.apexNodeName, current.userData?.apexMeshName]) {
        if (value) labels.push(String(value));
      }
      current = current.parent;
      depth += 1;
    }
    for (const material of materialList(object?.material)) {
      for (const value of [material?.name, material?.userData?.sourceMaterialName]) {
        if (value) labels.push(String(value));
      }
    }
    return labels.join(" ").toUpperCase();
  }

  function shouldHide(object) {
    if (!object?.isMesh || object.userData?.apexCarV33) return false;
    const label = labelOf(object);
    if (!label || KEEP_RE.test(label) || /(?:TUNNEL|TRACK|PIT|RUNOFF|CURB|KERB|ARMCO|FENCE|BARRIER|WALL)/i.test(label) && !DECOR_RE.test(label)) return false;
    return DECOR_RE.test(label);
  }

  function svgFor(track) {
    const profile = PANORAMAS[TRACKS.includes(track) ? track : "spa"];
    const [top, middle, bottom] = profile.sky;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${top}"/><stop offset=".56" stop-color="${middle}"/><stop offset="1" stop-color="${bottom}"/></linearGradient><linearGradient id="horizon" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${profile.horizon}"/><stop offset="1" stop-color="${profile.ground}"/></linearGradient></defs><rect width="1600" height="900" fill="url(#sky)"/><rect y="438" width="1600" height="462" fill="url(#horizon)"/>${profile.scene}<rect y="0" width="1600" height="900" fill="url(#sky)" opacity=".06"/></svg>`;
  }

  function dataUri(track) {
    const svg = svgFor(track);
    try { return `url("data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}")`; }
    catch (_) { return "none"; }
  }

  function ensureStyle() {
    const document = root.document;
    if (!document?.head || document.getElementById("apex-v529-panorama-style")) return;
    const style = document.createElement("style");
    style.id = "apex-v529-panorama-style";
    style.textContent = `#webgl-container.apex-v529-panorama{background-color:#0b1a26!important;background-image:var(--apex-v529-panorama)!important;background-position:center;background-repeat:no-repeat;background-size:cover}#webgl-container.apex-v529-panorama canvas{background:transparent!important}`;
    document.head.appendChild(style);
  }

  function hideGeneratedSky(world) {
    const circuitRoot = world?.circuit?.group;
    const vehicleRoot = world?.vehicleGroup;
    if (!world?.scene?.traverse) return;
    for (const object of runtime.backdropObjects) object.visible = false;
    world.scene.traverse((object) => {
      if (!object || isInside(object, circuitRoot) || isInside(object, vehicleRoot)) return;
      const materials = materialList(object.material);
      const uniforms = materials.some((material) => material?.uniforms && (material.uniforms.topColor || material.uniforms.horizonColor));
      const sphere = object.geometry?.type === "SphereGeometry" && finite(object.geometry?.parameters?.radius) > 500;
      const mountain = object.isInstancedMesh && ["ConeGeometry", "CylinderGeometry"].includes(object.geometry?.type) && finite(object.geometry?.parameters?.height) <= 8 && finite(object.count || object.instanceCount) >= 8 && !object.name;
      const sun = object.geometry?.type === "CircleGeometry" && object.material?.fog === false && finite(object.geometry?.parameters?.radius) <= 40;
      if ((uniforms || sphere || mountain || sun) && !runtime.backdropObjects.includes(object)) {
        object.visible = false;
        runtime.backdropObjects.push(object);
      }
    });
  }

  function visibleResources(world) {
    const geometries = new Set();
    const materials = new Set();
    const textures = new Set();
    world?.scene?.traverse?.((object) => {
      if (!object?.isMesh || object.visible === false) return;
      if (object.geometry) geometries.add(object.geometry);
      for (const material of materialList(object.material)) {
        materials.add(material);
        for (const slot of TEXTURE_SLOTS) if (material[slot]) textures.add(material[slot]);
      }
    });
    return { geometries, materials, textures };
  }

  const defer = (callback) => {
    const idle = root.requestIdleCallback;
    if (typeof idle === "function") {
      idle(() => callback(), { timeout: 80 });
      return;
    }
    const timer = root.setTimeout || (typeof setTimeout === "function" ? setTimeout : null);
    if (timer) timer(callback, 0);
    else callback();
  };

  /* Materials and textures can be shared with the track. Only unshared
     geometry is released, eight resources per idle slice, so memory cleanup
     cannot create another multi-second main-thread pause. */
  function disposeHidden(world, snapshot = runtime.hidden.slice()) {
    void world;
    const geometryDone = new Set();
    let index = 0;
    runtime.disposalPending += snapshot.length;
    const step = () => {
      const start = index;
      const end = Math.min(snapshot.length, index + 8);
      for (; index < end; index += 1) {
        const geometry = snapshot[index]?.geometry;
        if (!geometry || geometryDone.has(geometry) || geometry.userData?.apexShared === true) continue;
        geometryDone.add(geometry);
        try { geometry.dispose?.(); runtime.disposedGeometries += 1; } catch (error) { runtime.errors.push(String(error?.message || error)); }
      }
      runtime.disposalPending = Math.max(0, runtime.disposalPending - (end - start));
      if (index < snapshot.length) defer(step);
      else runtime.disposalPending = 0;
    };
    if (snapshot.length) defer(step);
  }

  function scanDecor(world) {
    const group = world?.circuit?.group;
    if (!group) return 0;
    for (const object of runtime.hidden) object.visible = false;
    const token = ++runtime.scanToken;
    runtime.scanPending = true;
    const nodes = [];
    const stack = [group];
    while (stack.length) {
      const object = stack.pop();
      if (!object) continue;
      nodes.push(object);
      for (const child of object.children || []) stack.push(child);
    }
    const nextHidden = [];
    let index = 0;
    const step = () => {
      if (token !== runtime.scanToken) return;
      const end = Math.min(nodes.length, index + 64);
      for (; index < end; index += 1) {
        const object = nodes[index];
        if (!shouldHide(object)) continue;
        object.visible = false;
        object.castShadow = false;
        object.receiveShadow = false;
        object.userData = { ...(object.userData || {}), apexV529BackdropHidden: true };
        nextHidden.push(object);
      }
      if (index < nodes.length) {
        defer(step);
        return;
      }
      runtime.hidden = nextHidden;
      runtime.hiddenMeshes = nextHidden.length;
      runtime.scanPending = false;
      runtime.scans += 1;
      disposeHidden(world, nextHidden);
    };
    defer(step);
    return runtime.hiddenMeshes;
  }

  function wrapWorld(world) {
    if (!world || world._apexV529PanoramaWrapped) return;
    for (const method of ["render", "updateCamera"]) {
      if (typeof world[method] !== "function") continue;
      const original = world[method].bind(world);
      world[method] = function apexV529PanoramaMethod(...args) {
        const result = original(...args);
        enforce();
        return result;
      };
    }
    world._apexV529PanoramaWrapped = true;
  }

  function enforce() {
    for (const object of runtime.hidden) {
      object.visible = false;
      object.castShadow = false;
      object.receiveShadow = false;
    }
    for (const object of runtime.backdropObjects) object.visible = false;
  }

  function applyWorld(value = getWorld()) {
    const world = getWorld(value);
    if (!world?.scene) return { applied: false, reason: "world-unavailable" };
    runtime.game = getGame();
    runtime.world = world;
    runtime.track = String(world.circuit?.id || runtime.game?.selectedTrack || "spa").toLowerCase();
    ensureStyle();
    const host = world.container || root.document?.getElementById?.("webgl-container");
    if (host) {
      host.classList?.add?.("apex-v529-panorama");
      host.style?.setProperty?.("--apex-v529-panorama", dataUri(runtime.track));
      host.style.backgroundImage = dataUri(runtime.track);
      host.style.backgroundColor = "#0b1a26";
      host.style.backgroundSize = "cover";
      host.style.backgroundPosition = "center";
    }
    try { world.renderer?.setClearColor?.(0x000000, 0); world.renderer?.setClearAlpha?.(0); } catch (error) { runtime.errors.push(String(error?.message || error)); }
    if (world.scene.background) world.scene.background = null;
    if (world.scene.fog) world.scene.fog = null;
    hideGeneratedSky(world);
    wrapWorld(world);
    if (runtime.scannedWorld !== world || runtime.scannedTrack !== runtime.track) {
      scanDecor(world);
      runtime.scannedWorld = world;
      runtime.scannedTrack = runtime.track;
    }
    enforce();
    runtime.applied += 1;
    return { applied: true, track: runtime.track, hiddenMeshes: runtime.hiddenMeshes };
  }

  function patchGame(current) {
    if (!current || current._apexV529SceneryWrapped) return false;
    runtime.game = current;
    for (const method of ["startNewRace", "createMenuCar"]) {
      if (typeof current[method] !== "function") continue;
      const original = current[method].bind(current);
      runtime.originals[method] = original;
      current[method] = function apexV529SceneryMethod(...args) {
        const result = original(...args);
        Promise.resolve(result).then(() => applyWorld(current)).catch(() => applyWorld(current));
        return result;
      };
    }
    if (typeof current.render === "function" && !current._apexV529RenderWrapped) {
      const originalRender = current.render.bind(current);
      current.render = function apexV529Render(...args) { enforce(); return originalRender(...args); };
      current._apexV529RenderWrapped = true;
    }
    current._apexV529SceneryWrapped = true;
    applyWorld(current);
    return true;
  }

  function report() {
    const world = runtime.world || getWorld();
    const alpha = world?.renderer?.getContextAttributes?.()?.alpha;
    return {
      version: VERSION,
      installed: runtime.installed,
      track: runtime.track || world?.circuit?.id || null,
      decorMode: "panorama-2d",
      hiddenMeshes: runtime.hiddenMeshes,
      applied: runtime.applied,
      scans: runtime.scans,
      scanPending: runtime.scanPending,
      disposalPending: runtime.disposalPending,
      disposedGeometries: runtime.disposedGeometries,
      disposedMaterials: runtime.disposedMaterials,
      disposedTextures: runtime.disposedTextures,
      transparentRenderer: alpha === true || alpha === undefined,
      preserves: { track: true, barriers: true, pitLane: true, physics: true, ai: true, weekend: true },
      architecture: { createsRenderer: false, createsCanvas: false, createsAnimationLoop: false, externalRequests: false },
      lastError: runtime.errors.at(-1) || null,
    };
  }

  function install() {
    if (runtime.installed) return true;
    runtime.installed = true;
    patchGame(getGame());
    root.addEventListener?.("apex:v49-assets-ready", () => patchGame(getGame()), { passive: true });
    root.addEventListener?.("resize", () => applyWorld(runtime.world || getWorld()), { passive: true });
    root.__APEX_SCENERY_V529__ = Object.freeze({ version: VERSION, install, apply: applyWorld, report });
    root.__APEX_SCENERY_V529_REPORT__ = report;
    return true;
  }

  install();
})();
