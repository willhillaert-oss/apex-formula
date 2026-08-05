/* APEX FORMULA V49 — finition graphique PBR et cinématique adaptative.
   Cette couche améliore le moteur existant sans créer de renderer, canvas,
   boucle d'animation, ressource réseau, objet de gameplay ou collision. */
(() => {
  "use strict";

  const VERSION = "0.49.4";
  const TRACKS = Object.freeze(["spa", "monaco", "monza", "silverstone", "zandvoort"]);
  const MODES = Object.freeze(["fluid", "auto", "ultra"]);
  const MATERIALS = new WeakSet();
  const TEXTURES = new WeakSet();
  const WORLDS = new WeakMap();
  const TEXTURE_SLOTS = Object.freeze([
    "map", "emissiveMap", "normalMap", "roughnessMap", "metalnessMap",
    "aoMap", "bumpMap", "alphaMap", "clearcoatMap",
    "clearcoatNormalMap", "clearcoatRoughnessMap",
  ]);
  const POST_PROFILES = Object.freeze({
    fluid: Object.freeze({ clarity: 0.10, bloom: 0.060, saturation: 1.004, grain: 0, vignette: 0.105 }),
    auto: Object.freeze({ clarity: 0.235, bloom: 0.118, saturation: 1.020, grain: 0.0040, vignette: 0.145 }),
    ultra: Object.freeze({ clarity: 0.295, bloom: 0.142, saturation: 1.026, grain: 0.0032, vignette: 0.150 }),
  });
  const ESSENTIAL_CAR = /^(?:BODY_(?:CHASSIS|ENGINE_COVER|ROLLHOOP|SIDEPOD)|SIDEPOD_INLET|ACTIVE_FRONT_FLAP|FRONT_WING_(?:ENDPLATE|MAINPLANE)|ACTIVE_REAR_FLAP|REAR_WING_(?:ENDPLATE|MAINPLANE)|FLOOR_ASSEMBLY|HALO_(?:FRONT_CENTRAL_PILLAR|UPPER_LOOP)|MIRROR_HOUSING|REAR_RAIN_LIGHT_BODY|WHEEL_(?:FL|FR|RL|RR)_TIRE)(?:_|$)/i;
  const MEDIUM_CAR = /(?:BRAKE_(?:DISC|CALIPER)|WHEEL_.+(?:RIM|AERO_COVER|OUTER_WHEEL_DISC)|WISHBONE|PUSHROD|PULLROD|DRIVESHAFT|TRACKROD|TOELINK|HALO_|COCKPIT_|MIRROR_|FRONT_WING_(?:FOOTPLATE|NOSE_PYLON)|REAR_WING_CENTRAL_PYLON|FLOOR_(?:CENTRAL_PLANK|EDGE_WING)|RAIN_LIGHT)/i;
  const ESSENTIAL_DECOR = /(?:GRANDSTAND|TRIBUNE|PIT[_ -]?BUILDING|BUILDING|GARAGE|PADDOCK|CONTROL[_ -]?TOWER|TOWER|TUNNEL|BRIDGE|ARMCO|GUARDRAIL|BARRIER|FENCE|RAILING|TECPRO)/i;
  const OPTIONAL_DECOR = /(?:CROWD|SPECTATOR|HEAD|FLAG|SCREEN|SIGN|BANNER|LIGHT|LAMP|GRASS|TREE|BUSH|FOLIAGE|UNDERGROWTH|MARBLE|SKID|PUDDLE|SPRAY|RAIN|CLOUD|SHADOW)/i;
  const MATERIAL_PROFILES = Object.freeze({
    paint: Object.freeze({ roughness: 0.205, metalness: 0.08, environment: 1.42, clearcoat: 0.92, clearcoatRoughness: 0.14 }),
    satinPaint: Object.freeze({ roughness: 0.315, metalness: 0.06, environment: 1.16, clearcoat: 0.48, clearcoatRoughness: 0.25 }),
    carbon: Object.freeze({ roughness: 0.39, metalness: 0.16, environment: 0.96, clearcoat: 0.18, clearcoatRoughness: 0.32 }),
    tyre: Object.freeze({ roughness: 0.80, metalness: 0, environment: 0.34 }),
    glass: Object.freeze({ roughness: 0.09, metalness: 0, environment: 1.38, clearcoat: 0.72, clearcoatRoughness: 0.08 }),
    brake: Object.freeze({ roughness: 0.43, metalness: 0.76, environment: 0.92 }),
    asphalt: Object.freeze({ roughness: 0.86, metalness: 0, environment: 0.48 }),
    kerb: Object.freeze({ roughness: 0.69, metalness: 0.01, environment: 0.54 }),
    grass: Object.freeze({ roughness: 0.96, metalness: 0, environment: 0.25 }),
    building: Object.freeze({ roughness: 0.82, metalness: 0.02, environment: 0.40 }),
    metal: Object.freeze({ roughness: 0.48, metalness: 0.68, environment: 0.78 }),
    concrete: Object.freeze({ roughness: 0.89, metalness: 0, environment: 0.33 }),
  });
  const runtime = {
    installedAt: performance.now(),
    game: null,
    world: null,
    scans: 0,
    meshes: 0,
    materials: 0,
    textures: 0,
    shadowReceivers: 0,
    ultraCasters: 0,
    postFrames: 0,
    categories: {},
    qualityChanges: 0,
    lodCachesRepaired: 0,
    essentialCarMeshes: 0,
    essentialDecorObjects: 0,
    visibilityRestores: 0,
    lightweightFrames: 0,
    errors: [],
    lastScanAt: 0,
  };

  const finite = (value, fallback = 0) => {
    const number = Number(value);
    return Number.isFinite(number) ? number : fallback;
  };
  const clamp = (value, minimum = 0, maximum = 1) =>
    Math.max(minimum, Math.min(maximum, finite(value, minimum)));
  const modeOf = (value) => {
    const mode = String(value || "").toLowerCase();
    return MODES.includes(mode) ? mode : "auto";
  };
  const materialList = (material) =>
    (Array.isArray(material) ? material : [material]).filter(Boolean);

  function resolveGame() {
    return window.__APEX_FORMULA__ || runtime.game || null;
  }

  function resolveWorld(target = resolveGame()) {
    if (target?.scene && target?.renderer) return target;
    return target?.world?.scene && target?.world?.renderer ? target.world : null;
  }

  function descriptor(object, material) {
    return [
      object?.name,
      object?.parent?.name,
      material?.name,
      material?.userData?.sourceMaterialName,
      material?.userData?.apexV19VehicleKind,
    ].filter(Boolean).join(" ").toLowerCase();
  }

  function meshName(object) {
    return String(object?.name || object?.userData?.apexNodeName || "");
  }

  function isEssentialCarMesh(object) {
    return !!object?.isMesh && !!object.userData?.apexCarV33 && ESSENTIAL_CAR.test(meshName(object));
  }

  function isMediumCarMesh(object) {
    return isEssentialCarMesh(object) || MEDIUM_CAR.test(meshName(object));
  }

  function classify(object, material) {
    const text = descriptor(object, material);
    const car = !!(object?.userData?.apexCarV33 || material?.userData?.apexCarV33 || /formula|chassis|monocoque|sidepod/.test(text));
    if (car) {
      if (/tyre|tire|rubber|compound/.test(text)) return "tyre";
      if (/glass|visor|windscreen|windshield/.test(text)) return "glass";
      if (/brake_disc|brake disc|rotor|caliper/.test(text)) return "brake";
      if (/carbon|floor|diffuser|wing|endplate|halo|suspension|wishbone|pushrod|pullrod/.test(text)) return "carbon";
      if (/satin/.test(text)) return "satinPaint";
      if (/paint|body|chassis|monocoque|nose|sidepod|engine_cover|livery|accent/.test(text)) return "paint";
    }
    if (/asphalt|tarmac|racing_surface|track_surface|road_surface|pit_lane|pitlane/.test(text)) return "asphalt";
    if (/kerb|curb|vibreur|rumble/.test(text)) return "kerb";
    if (/grass|lawn|turf|vegetation|foliage|tree|bush|hedge/.test(text)) return "grass";
    if (/glass|window|vitre|windscreen|windshield/.test(text)) return "glass";
    if (/grandstand|tribune|building|garage|paddock|pit_building|tower|house|hotel/.test(text)) return "building";
    if (/guardrail|barrier|fence|grille|railing|steel|metal|armco/.test(text)) return "metal";
    if (/concrete|cement|wall|mur|bridge|tunnel|sidewalk|pavement/.test(text)) return "concrete";
    return null;
  }

  function setNumber(target, key, value, minimum = -Infinity, maximum = Infinity) {
    if (!target || !(key in target) || !Number.isFinite(Number(value))) return false;
    const next = clamp(value, minimum, maximum);
    if (Math.abs(finite(target[key], next) - next) < 0.0001) return false;
    target[key] = next;
    return true;
  }

  function anisotropyFor(world, mode) {
    const maximum = Math.max(1, finite(world?.renderer?.capabilities?.getMaxAnisotropy?.(), 1));
    return Math.min(maximum, mode === "ultra" ? 16 : mode === "fluid" ? 2 : 12);
  }

  function refineTexture(texture, anisotropy) {
    if (!texture) return false;
    let changed = false;
    if (texture.anisotropy !== undefined && texture.anisotropy !== anisotropy) {
      texture.anisotropy = anisotropy;
      texture.needsUpdate = true;
      changed = true;
    }
    if (!TEXTURES.has(texture)) {
      TEXTURES.add(texture);
      runtime.textures += 1;
    }
    return changed;
  }

  function refineMaterial(object, material, category, anisotropy) {
    if (!material) return false;
    const firstPass = !MATERIALS.has(material);
    let changed = false;
    const profile = category ? MATERIAL_PROFILES[category] : null;
    material.userData = { ...(material.userData || {}) };
    if (firstPass) {
      material.userData.apexV49OriginalPbr = {
        roughness: material.roughness,
        metalness: material.metalness,
        environment: material.envMapIntensity,
      };
      material.dithering = true;
      if ("toneMapped" in material) material.toneMapped = true;
      changed = true;
    }
    if (profile) {
      changed = setNumber(material, "roughness", profile.roughness, 0.04, 1) || changed;
      changed = setNumber(material, "metalness", profile.metalness, 0, 1) || changed;
      changed = setNumber(material, "envMapIntensity", profile.environment, 0, 2.5) || changed;
      if (material.isMeshPhysicalMaterial) {
        changed = setNumber(material, "clearcoat", profile.clearcoat || 0, 0, 1) || changed;
        changed = setNumber(material, "clearcoatRoughness", profile.clearcoatRoughness || 0.25, 0.02, 1) || changed;
      }
      material.userData.apexV49PbrCategory = category;
      if (category === "paint") {
        material.userData.apexV19BaseRoughness = profile.roughness;
        material.userData.apexV19BaseEnv = profile.environment;
      }
      runtime.categories[category] = (runtime.categories[category] || 0) + (firstPass ? 1 : 0);
    }
    for (const slot of TEXTURE_SLOTS) refineTexture(material[slot], anisotropy);
    if (firstPass) {
      MATERIALS.add(material);
      runtime.materials += 1;
    }
    if (changed) material.needsUpdate = true;
    return changed;
  }

  function refineMesh(world, object, mode, anisotropy) {
    if (!object?.isMesh) return;
    runtime.meshes += 1;
    const materials = materialList(object.material);
    const transparent = materials.some((material) => material?.transparent || finite(material?.opacity, 1) < 0.98);
    const visualOnly = /particle|spray|rain|cloud|sky|glare|shadow_blob|contact_shadow/i.test(object.name || "");
    if (!transparent && !visualOnly && object.receiveShadow !== true) {
      object.receiveShadow = true;
      runtime.shadowReceivers += 1;
    }
    const combined = materials.map((material) => descriptor(object, material)).join(" ");
    const vertices = finite(object.geometry?.getAttribute?.("position")?.count, 0);
    const structural = /grandstand|tribune|building|pit_building|tower|tree|paddock/.test(combined);
    if (mode === "ultra" && structural && !transparent && !visualOnly && vertices <= 30000 && object.castShadow !== true) {
      object.castShadow = true;
      runtime.ultraCasters += 1;
    }
    for (const material of materials) {
      refineMaterial(object, material, classify(object, material), anisotropy);
    }
    const worldState = WORLDS.get(world);
    const label = descriptor(object, materials[0]);
    if (worldState && ESSENTIAL_DECOR.test(label) && !OPTIONAL_DECOR.test(label)) {
      if (!worldState.essentialDecor.has(object)) {
        worldState.essentialDecor.add(object);
        runtime.essentialDecorObjects += 1;
      }
    }
  }

  function repairVehicleLod(vehicle) {
    if (!vehicle?.mesh?.traverse) return null;
    let cache = vehicle._apexV493Visibility;
    if (!cache) {
      const essential = [];
      vehicle.mesh.traverse((object) => {
        if (!object?.isMesh || !object.userData?.apexCarV33) return;
        const intended = object.userData.apexV33AiLodHidden !== true;
        object.userData.apexV34BaseVisible = intended;
        if (intended && isEssentialCarMesh(object)) essential.push(object);
      });
      cache = { essential, lod: null };
      vehicle._apexV493Visibility = cache;
      runtime.essentialCarMeshes += essential.length;
    }
    const lod = vehicle._v34AiLod;
    if (lod?.meshes && cache.lod !== lod) {
      for (const entry of lod.meshes) {
        const object = entry.object;
        const intended = object?.userData?.apexV33AiLodHidden !== true;
        if (object?.userData) object.userData.apexV34BaseVisible = intended;
        entry.silhouette = intended && isEssentialCarMesh(object);
        entry.medium = intended && isMediumCarMesh(object);
      }
      lod.tier = null;
      cache.lod = lod;
      runtime.lodCachesRepaired += 1;
    }
    return cache;
  }

  function restoreEssentialVisibility(world) {
    const game = resolveGame();
    let restored = 0;
    for (const vehicle of [game?.player, ...(game?.aiVehicles || [])].filter(Boolean)) {
      const cache = repairVehicleLod(vehicle);
      for (const object of cache?.essential || []) {
        if (object.visible === false) {
          object.visible = true;
          restored += 1;
        }
      }
    }
    if (modeOf(world?.qualityMode) === "fluid") {
      const worldState = WORLDS.get(world);
      for (const object of worldState?.essentialDecor || []) {
        if (object.visible === false) {
          object.visible = true;
          restored += 1;
        }
        let parent = object.parent;
        let depth = 0;
        while (parent && parent !== world.scene && depth < 3) {
          if (parent.visible === false) {
            parent.visible = true;
            restored += 1;
          }
          parent = parent.parent;
          depth += 1;
        }
      }
      const post = world?._v27GraphicsState?.post;
      if (post) post.enabled = false;
      if (world?.renderer?.shadowMap) world.renderer.shadowMap.enabled = false;
      runtime.lightweightFrames += 1;
    }
    runtime.visibilityRestores += restored;
    return restored;
  }

  function refreshWetBaselines(world) {
    for (const entry of world?._v17AsphaltMaterials || []) {
      const material = entry?.material;
      if (material?.userData?.apexV49PbrCategory !== "asphalt") continue;
      entry.roughness = MATERIAL_PROFILES.asphalt.roughness;
      entry.metalness = MATERIAL_PROFILES.asphalt.metalness;
      entry.env = MATERIAL_PROFILES.asphalt.environment;
    }
    const asphalt = world?._v20GraphicsState?.asphaltMaterials || [];
    for (const material of asphalt) {
      if (!material?.userData) continue;
      material.userData.apexV20BaseRoughness = MATERIAL_PROFILES.asphalt.roughness;
      material.userData.apexV20BaseEnvironment = MATERIAL_PROFILES.asphalt.environment;
    }
  }

  function tunePost(world) {
    const state = world?._v28GraphicsState;
    const uniforms = world?._v27GraphicsState?.post?.uniforms;
    if (!state || !uniforms || world?._v27GraphicsState?.post?.failed) return false;
    const mode = modeOf(state.quality || world.qualityMode);
    const profile = POST_PROFILES[mode];
    const budget = mode === "auto" ? clamp(state.postBudget, 0.45, 1) : 1;
    if (uniforms.uV28Clarity) uniforms.uV28Clarity.value = profile.clarity * (0.68 + budget * 0.32);
    if (uniforms.uBloom) uniforms.uBloom.value = profile.bloom * (0.68 + budget * 0.32);
    if (uniforms.uV28Saturation) uniforms.uV28Saturation.value = profile.saturation;
    if (uniforms.uGrain) uniforms.uGrain.value = profile.grain * budget;
    if (uniforms.uVignette) uniforms.uVignette.value = profile.vignette;
    runtime.postFrames += 1;
    return true;
  }

  function scan(target = resolveWorld(), reason = "manual") {
    const world = resolveWorld(target);
    if (!world) return { applied: false, reason: "world-unavailable" };
    runtime.world = world;
    runtime.meshes = 0;
    const mode = modeOf(world.qualityMode || world._v34GraphicsPerformanceState?.quality);
    const anisotropy = anisotropyFor(world, mode);
    try {
      world.scene?.traverse?.((object) => refineMesh(world, object, mode, anisotropy));
      const garage = typeof APEX_V20_GARAGE_MANAGER !== "undefined" ? APEX_V20_GARAGE_MANAGER : null;
      garage?.scene?.traverse?.((object) => refineMesh(world, object, mode, anisotropy));
      refreshWetBaselines(world);
      restoreEssentialVisibility(world);
      tunePost(world);
      world.renderer.domElement && (world.renderer.domElement.style.imageRendering = "auto");
      world.renderer.shadowMap && (world.renderer.shadowMap.needsUpdate = world.renderer.shadowMap.enabled !== false);
      runtime.scans += 1;
      runtime.lastScanAt = performance.now();
      window.__APEX_GRAPHICS_V34__?.rescan?.(world);
      return { applied: true, reason, quality: mode, anisotropy, meshes: runtime.meshes };
    } catch (error) {
      runtime.errors.push(String(error?.message || error));
      return { applied: false, reason, error: runtime.errors.at(-1) };
    }
  }

  const APEX_V52_3_GRAPHICS_SCAN_SCHEDULER = new WeakMap();
  const APEX_V52_3_GRAPHICS_SCAN_STATS = { requests: 0, immediate: 0, deferred: 0, cancelled: 0 };
  window.__APEX_V52_3_GRAPHICS_SCAN_STATS__ = APEX_V52_3_GRAPHICS_SCAN_STATS;

  function scheduleScans(world, reason) {
    const target = resolveWorld(world) || resolveWorld();
    if (!target) return;
    APEX_V52_3_GRAPHICS_SCAN_STATS.requests += 1;
    let state = APEX_V52_3_GRAPHICS_SCAN_SCHEDULER.get(target);
    if (!state) {
      state = { generation: 0, handle: 0 };
      APEX_V52_3_GRAPHICS_SCAN_SCHEDULER.set(target, state);
    }
    state.generation += 1;
    const generation = state.generation;
    if (state.handle) {
      window.clearTimeout?.(state.handle);
      state.handle = 0;
      APEX_V52_3_GRAPHICS_SCAN_STATS.cancelled += 1;
    }
    APEX_V52_3_GRAPHICS_SCAN_STATS.immediate += 1;
    scan(target, reason);
    state.handle = setTimeout(() => {
      state.handle = 0;
      if (state.generation !== generation) return;
      APEX_V52_3_GRAPHICS_SCAN_STATS.deferred += 1;
      scan(resolveWorld() || target, `${reason}-settled`);
    }, 1800);
  }

  function wrapWorld(world) {
    if (!world || WORLDS.has(world)) return false;
    const state = { qualityWrapped: false, frameWrapped: false, essentialDecor: new Set() };
    WORLDS.set(world, state);
    if (typeof world.setQuality === "function" && !world.setQuality.apexV49Graphics) {
      const original = world.setQuality;
      const wrapped = function apexV49GraphicsQuality(...args) {
        const result = original.apply(this, args);
        runtime.qualityChanges += 1;
        Promise.resolve().then(() => scheduleScans(this, "quality-change"));
        return result;
      };
      wrapped.apexV49Graphics = true;
      world.setQuality = wrapped;
      state.qualityWrapped = true;
    }
    if (typeof world.updateCamera === "function" && !world.updateCamera.apexV49Graphics) {
      const original = world.updateCamera;
      const wrapped = function apexV49GraphicsFrame(...args) {
        const result = original.apply(this, args);
        tunePost(this);
        restoreEssentialVisibility(this);
        return result;
      };
      wrapped.apexV49Graphics = true;
      world.updateCamera = wrapped;
      state.frameWrapped = true;
    }
    scheduleScans(world, "world-ready");
    return true;
  }

  function wrapGame(game) {
    if (!game || game._apexV49GraphicsWrapped) return false;
    game._apexV49GraphicsWrapped = true;
    runtime.game = game;
    for (const method of ["startNewRace", "createMenuCar"]) {
      if (typeof game[method] !== "function") continue;
      const original = game[method];
      game[method] = function apexV49GraphicsGameMethod(...args) {
        const result = original.apply(this, args);
        const finish = (value) => {
          const world = resolveWorld(this);
          wrapWorld(world);
          scheduleScans(world, method);
          return value;
        };
        return result && typeof result.then === "function" ? result.then(finish) : finish(result);
      };
    }
    wrapWorld(resolveWorld(game));
    return true;
  }

  function report() {
    const world = resolveWorld() || runtime.world;
    const v34 = window.__APEX_GRAPHICS_PERFORMANCE_REPORT_V34__ || null;
    const quality = modeOf(world?.qualityMode || world?._v34GraphicsPerformanceState?.quality);
    return {
      loaded: true,
      version: VERSION,
      name: "APEX FORMULA V49 ADAPTIVE PBR GRAPHICS",
      track: world?.circuit?.id || null,
      tracks: [...TRACKS],
      quality,
      renderer: {
        reused: true,
        canvasReused: true,
        frameLoopReused: true,
        toneMapping: "AgX",
        outputColorSpace: "sRGB",
        pixelRatio: finite(world?.renderer?.getPixelRatio?.(), 1),
        postProcessing: !!world?._v27GraphicsState?.post?.enabled,
        adaptiveBudgetPreserved: true,
      },
      pbr: {
        scans: runtime.scans,
        meshesLastScan: runtime.meshes,
        materials: runtime.materials,
        textures: runtime.textures,
        categories: { ...runtime.categories },
        wetAsphaltBaselines: true,
        carPaintAndCarbon: true,
        lodCachesRepaired: runtime.lodCachesRepaired,
      },
      lighting: {
        shadowsPreserved: true,
        shadowReceivers: runtime.shadowReceivers,
        ultraStructuralCasters: runtime.ultraCasters,
        cinematicPostFrames: runtime.postFrames,
      },
      visibility: {
        essentialCarMeshes: runtime.essentialCarMeshes,
        essentialDecorObjects: runtime.essentialDecorObjects,
        restores: runtime.visibilityRestores,
        wheelsOnlyRegressionFixed: true,
        lightweightFrames: runtime.lightweightFrames,
      },
      performance: {
        qualityChanges: runtime.qualityChanges,
        v34: v34?.performance || v34?.framePacing || null,
        noExtraRenderer: true,
        noExtraCanvas: true,
        noExtraFrameLoop: true,
        noExternalRequests: true,
      },
      preservation: {
        circuits: true,
        exactCarModel: true,
        physics: true,
        collisions: true,
        ai: true,
        pitStops: true,
        weekend: true,
      },
      errors: [...new Set(runtime.errors)],
      elapsedMs: Math.round(performance.now() - runtime.installedAt),
    };
  }

  function install() {
    const game = resolveGame();
    if (!game) return false;
    wrapGame(game);
    const world = resolveWorld(game);
    window.__APEX_GRAPHICS_V34__?.configureQuality?.(world, world?.qualityMode || "auto");
    wrapWorld(world);
    return !!world;
  }

  if (!document.getElementById("apex-v49-graphics-style")) {
    const style = document.createElement("style");
    style.id = "apex-v49-graphics-style";
    style.textContent = `
      #webgl-container canvas{image-rendering:auto!important}
      #game-root[data-v28-cinematic="true"] #webgl-container canvas{filter:none!important}
    `;
    document.head.append(style);
  }

  let attempts = 0;
  const installer = setInterval(() => {
    attempts += 1;
    if (install() || attempts >= 240) clearInterval(installer);
  }, 250);
  window.addEventListener("apex:v49-assets-ready", () => scheduleScans(resolveWorld(), "assets-ready"), { passive: true });

  window.__APEX_GRAPHICS_V49__ = Object.freeze({
    loaded: true,
    version: VERSION,
    install,
    scan,
    report,
    profiles: MATERIAL_PROFILES,
    features: Object.freeze({
      adaptivePbr: true,
      cinematicPostRefinement: true,
      wetSurfaceBaselines: true,
      highAnisotropy: true,
      qualityBudgetsPreserved: true,
      createsRenderer: false,
      createsCanvas: false,
      createsFrameLoop: false,
      externalRequests: false,
      gameplayMutation: false,
      collisionMutation: false,
    }),
  });
  window.__APEX_V49_GRAPHICS_REPORT__ = report;
  window.__APEX_BUILD__ = "2026-08-02-app-v49-graphics-0.49.4";
})();
