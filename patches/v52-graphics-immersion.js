/* APEX FORMULA V52.14 — instancing, WebP lightmap et caméra TV.
 *
 * Cette couche reste visuelle : aucun maillage utilisé par la physique, les
 * stands ou les collisions n'est remplacé. Elle réutilise le constructeur
 * InstancedMesh déjà présent dans Three.js, le renderer et la boucle existants.
 * La texture WebP est embarquée en data URI afin de rester 100 % hors ligne.
 */
(() => {
  "use strict";

  const root = typeof window !== "undefined" ? window : globalThis;
  const VERSION = "52.14";
  const WEBP_DATA_URI = "data:image/webp;base64,UklGRnYAAABXRUJQVlA4WAoAAAAQAAAADwAADwAAQUxQSDcAAAABfyAkSKEdIyIyMzOgimwbKqigggoqqKCCCiqooIIKKqiggq/tENH/DEQSmUKl0RlMFpvD5fEBAFZQOCAYAAAAMAEAnQEqEAAQAAIANCWkAANwAP77/VAA";
  const DECOR_RE = /(?:BUILDING|GRANDSTAND|TRIBUNE|SEATING|TREE|FOLIAGE|VEGETATION|BUSH|HEDGE|PAVILION|HOTEL|CASINO|HARBOUR|HARBOR|YACHT|PADDOCK|HOSPITALITY)/i;
  const PRESERVE_RE = /(?:TRACK|ROAD|ASPHALT|TARMAC|RUNOFF|GRAVEL|CURB|KERB|PIT|TUNNEL|WALL|BARRIER|ARMCO|FENCE|GUARD|TECPRO|SAFER|DRAIN|CAR|WHEEL|CHASSIS|VEHICLE|COLLISION)/i;
  const MATERIAL_SLOTS = Object.freeze(["map", "emissiveMap", "normalMap", "roughnessMap", "metalnessMap", "aoMap", "bumpMap", "alphaMap", "lightMap"]);
  const state = {
    installed: false,
    game: null,
    world: null,
    track: null,
    worlds: new WeakSet(),
    batches: [],
    instances: 0,
    sourceObjects: 0,
    drawCallsSaved: 0,
    texture: null,
    texturePromise: null,
    textureFormat: "webp",
    textureStatus: "pending",
    bakedMaterials: 0,
    shadowMode: "baked-webp",
    cameraWrapped: 0,
    errors: [],
  };

  const finite = (value, fallback = 0) => Number.isFinite(Number(value)) ? Number(value) : fallback;
  const clamp = (value, minimum, maximum) => Math.max(minimum, Math.min(maximum, finite(value, minimum)));
  const materialList = (material) => (Array.isArray(material) ? material : [material]).filter(Boolean);
  const gameOf = () => root.__APEX_FORMULA__ || state.game || null;
  const worldOf = (value = gameOf()) => value?.scene && value?.renderer ? value : value?.world?.scene && value?.world?.renderer ? value.world : null;

  function inside(object, parent) {
    let current = object;
    for (let depth = 0; current && depth < 64; depth += 1) {
      if (current === parent) return true;
      current = current.parent;
    }
    return false;
  }

  function labelOf(object) {
    const labels = [];
    let current = object;
    for (let depth = 0; current && depth < 6; depth += 1) {
      for (const value of [current.name, current.userData?.apexNodeName, current.userData?.apexMeshName]) {
        if (value) labels.push(String(value));
      }
      current = current.parent;
    }
    for (const material of materialList(object?.material)) {
      if (material?.name) labels.push(String(material.name));
      if (material?.userData?.sourceMaterialName) labels.push(String(material.userData.sourceMaterialName));
    }
    return labels.join(" ").toUpperCase();
  }

  function visualDecor(object, circuitRoot) {
    if (!object?.isMesh || object.isInstancedMesh || object.userData?.apexCarV33 || inside(object, root.__APEX_FORMULA__?.world?.vehicleGroup)) return false;
    if (!inside(object, circuitRoot)) return false;
    const label = labelOf(object);
    return !!label && DECOR_RE.test(label) && !PRESERVE_RE.test(label) && object.geometry?.getAttribute?.("position") && object.material;
  }

  function instancedConstructor(world) {
    let constructor = null;
    world?.scene?.traverse?.((object) => {
      if (!constructor && object?.isInstancedMesh && typeof object.constructor === "function") constructor = object.constructor;
    });
    return constructor;
  }

  function sharedGeometry(geometry) {
    if (!geometry) return;
    geometry.userData = { ...(geometry.userData || {}), apexShared: true, apexV5214Shared: true };
  }

  function batchDecor(world) {
    if (!world?.scene?.traverse || state.world === world && world.__apexV5214Instancing) return;
    const circuitRoot = world.circuit?.group;
    const Constructor = instancedConstructor(world);
    if (!circuitRoot || !Constructor) {
      if (world) world.__apexV5214Instancing = { supported: false, batches: 0, instances: 0, reason: !circuitRoot ? "circuit-root-unavailable" : "instanced-mesh-constructor-unavailable" };
      return;
    }
    const candidates = [];
    world.scene.updateMatrixWorld?.(true);
    world.scene.traverse((object) => {
      if (candidates.length >= 512 || !visualDecor(object, circuitRoot)) return;
      object.updateMatrixWorld?.(true);
      candidates.push(object);
    });
    const groups = new Map();
    const identity = new WeakMap();
    let identityIndex = 0;
    const keyFor = (value) => {
      if (!value) return "none";
      if (value.uuid) return value.uuid;
      if (!identity.has(value)) identity.set(value, `anonymous-${identityIndex++}`);
      return identity.get(value);
    };
    for (const object of candidates) {
      const key = `${keyFor(object.geometry)}|${keyFor(object.material)}`;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(object);
    }
    const batches = [];
    for (const objects of groups.values()) {
      if (objects.length < 2) continue;
      try {
        const first = objects[0];
        const mesh = new Constructor(first.geometry, first.material, objects.length);
        mesh.name = `APEX_V5214_INSTANCED_DECOR_${batches.length + 1}`;
        mesh.userData = { ...(mesh.userData || {}), apexVisualOnly: true, apexCollision: false, apexV5214Instanced: true, sourceCount: objects.length };
        mesh.castShadow = false;
        mesh.receiveShadow = false;
        mesh.frustumCulled = true;
        const matrix = first.matrixWorld?.clone?.();
        if (!matrix || typeof mesh.setMatrixAt !== "function") continue;
        for (let index = 0; index < objects.length; index += 1) {
          const object = objects[index];
          object.updateMatrixWorld?.(true);
          matrix.copy(object.matrixWorld);
          mesh.setMatrixAt(index, matrix);
          sharedGeometry(object.geometry);
          object.userData = { ...(object.userData || {}), apexV5214Batched: true, apexVisualOnly: true };
          object.visible = false;
          object.castShadow = false;
          object.receiveShadow = false;
        }
        mesh.instanceMatrix.needsUpdate = true;
        world.scene.add(mesh);
        batches.push(mesh);
        state.instances += objects.length;
        state.sourceObjects += objects.length;
      } catch (error) {
        state.errors.push(`instancing: ${String(error?.message || error)}`);
      }
    }
    const report = {
      supported: true,
      batches: batches.length,
      instances: batches.reduce((total, mesh) => total + finite(mesh.count), 0),
      sourceObjects: candidates.length,
      drawCallsSaved: batches.reduce((total, mesh) => total + Math.max(0, finite(mesh.count) - 1), 0),
    };
    state.batches.push(...batches);
    state.drawCallsSaved += report.drawCallsSaved;
    world.__apexV5214Instancing = report;
    world.scene.userData = { ...(world.scene.userData || {}), apexV5214Instancing: report };
  }

  function findTextureConstructor(world) {
    let constructor = null;
    world?.scene?.traverse?.((object) => {
      if (constructor) return;
      for (const material of materialList(object?.material)) {
        for (const slot of MATERIAL_SLOTS) {
          const texture = material?.[slot];
          if (texture?.isTexture && typeof texture.constructor === "function") {
            constructor = texture.constructor;
            return;
          }
        }
      }
    });
    return constructor || root.THREE?.Texture || null;
  }

  function loadWebp(world) {
    if (state.texture) return Promise.resolve(state.texture);
    if (state.texturePromise && state.textureStatus === "pending") return state.texturePromise;
    state.texturePromise = new Promise((resolve) => {
      const ImageConstructor = root.Image || (typeof Image === "function" ? Image : null);
      if (!ImageConstructor) {
        state.textureStatus = "image-api-unavailable";
        state.texturePromise = null;
        resolve(null);
        return;
      }
      const image = new ImageConstructor();
      image.decoding = "async";
      image.onload = () => {
        try {
          const TextureConstructor = findTextureConstructor(world);
          if (!TextureConstructor) throw new Error("constructeur Texture Three.js indisponible");
          const texture = new TextureConstructor(image);
          texture.name = "APEX_V5214_BAKED_SHADOW_WEBP";
          texture.colorSpace = "srgb";
          texture.generateMipmaps = false;
          texture.needsUpdate = true;
          texture.userData = { ...(texture.userData || {}), apexV5214Format: "webp", apexBaked: true };
          state.texture = texture;
          state.textureStatus = "ready";
          resolve(texture);
        } catch (error) {
          state.textureStatus = "texture-constructor-error";
          state.errors.push(`texture: ${String(error?.message || error)}`);
          state.texturePromise = null;
          resolve(null);
        }
      };
      image.onerror = () => {
        state.textureStatus = "webp-decode-error";
        resolve(null);
      };
      image.src = WEBP_DATA_URI;
    });
    return state.texturePromise;
  }

  function applyBakedLightmap(world, texture) {
    if (!world?.scene || !texture || world.__apexV5214BakedLightmap) return;
    const circuitRoot = world.circuit?.group;
    if (!circuitRoot) return;
    world.scene.traverse((object) => {
      if (!inside(object, circuitRoot) || !object?.isMesh || object.isInstancedMesh || !object.geometry?.getAttribute?.("uv2")) return;
      const label = labelOf(object);
      if (!/(?:TRACK|ASPHALT|TARMAC|ROAD|RUNOFF|PIT)/i.test(label)) return;
      const apply = (material) => {
        if (!material?.clone || !("lightMap" in material)) return material;
        const clone = material.clone();
        clone.lightMap = texture;
        clone.lightMapIntensity = .18;
        clone.needsUpdate = true;
        state.bakedMaterials += 1;
        return clone;
      };
      object.material = Array.isArray(object.material) ? object.material.map(apply) : apply(object.material);
    });
    world.__apexV5214BakedLightmap = true;
  }

  function disableDynamicShadows(world) {
    const renderer = world?.renderer;
    if (renderer?.shadowMap) {
      renderer.shadowMap.enabled = false;
      renderer.shadowMap.autoUpdate = false;
      renderer.shadowMap.needsUpdate = false;
    }
    world?.scene?.traverse?.((object) => {
      if (!object) return;
      if (object.isLight) object.castShadow = false;
      if (object.isMesh) {
        object.castShadow = false;
        object.receiveShadow = false;
      }
    });
    if (world?.sunLight) world.sunLight.castShadow = false;
    if (world?.scene) world.scene.userData = { ...(world.scene.userData || {}), apexV5214ShadowMode: state.shadowMode, apexDynamicShadows: false };
  }

  function installCamera(world) {
    if (!world || world.__apexV5214CameraWrapped || typeof world.updateCamera !== "function") return;
    const original = world.updateCamera.bind(world);
    world.updateCamera = function apexV5214DynamicCamera(delta, vehicle, time = 0, menu = false) {
      const result = original(delta, vehicle, time, menu);
      if (menu || !vehicle || !this.camera || root.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches) return result;
      const speedRatio = clamp(Math.abs(finite(vehicle.speed)) / 94, 0, 1);
      const frame = this.circuit?.frameAt?.(finite(vehicle.progress)) || vehicle.track?.frameAt?.(finite(vehicle.progress));
      const curvature = finite(frame?.curvature);
      const roll = clamp(-curvature * Math.abs(finite(vehicle.speed)) * .055, -.055, .055);
      const shakeAmount = clamp((speedRatio - .58) / .42, 0, 1);
      const now = finite(time, (root.performance?.now?.() || Date.now()) / 1000);
      const vibration = .0045 * shakeAmount;
      if (this.camera.position) {
        this.camera.position.x += Math.sin(now * 29.7) * vibration;
        this.camera.position.y += Math.cos(now * 37.1) * vibration * .65;
      }
      if (this.camera.rotation) this.camera.rotation.z += roll + Math.sin(now * 11.2) * .0025 * shakeAmount;
      this.camera.userData = { ...(this.camera.userData || {}), apexV5214Dynamic: true, speedRatio, shake: vibration, roll };
      return result;
    };
    world.__apexV5214CameraWrapped = true;
    state.cameraWrapped += 1;
  }

  function wrapRendererPolicies(world) {
    if (!world || world.__apexV5214PoliciesWrapped) return;
    if (typeof world.setQuality === "function") {
      const quality = world.setQuality.bind(world);
      world.setQuality = function apexV5214SetQuality(...args) {
        const result = quality(...args);
        disableDynamicShadows(this);
        return result;
      };
    }
    if (typeof world.render === "function") {
      const render = world.render.bind(world);
      world.render = function apexV5214Render(...args) {
        const result = render(...args);
        if (this.renderer?.shadowMap) this.renderer.shadowMap.enabled = false;
        return result;
      };
    }
    world.__apexV5214PoliciesWrapped = true;
  }

  function applyWorld(value = worldOf()) {
    const world = worldOf(value);
    if (!world?.scene) return { applied: false, reason: "world-unavailable" };
    state.world = world;
    state.track = String(world.circuit?.id || gameOf()?.selectedTrack || "spa").toLowerCase();
    if (!state.worlds.has(world)) {
      state.worlds.add(world);
      batchDecor(world);
      disableDynamicShadows(world);
      installCamera(world);
      wrapRendererPolicies(world);
      loadWebp(world).then((texture) => applyBakedLightmap(world, texture));
    } else {
      disableDynamicShadows(world);
    }
    return { applied: true, track: state.track, instancing: world.__apexV5214Instancing || null, texture: state.textureStatus, shadowMode: state.shadowMode };
  }

  function patchGame(game) {
    if (!game || game.__apexV5214GraphicsWrapped) return false;
    state.game = game;
    for (const method of ["startNewRace", "createMenuCar"]) {
      if (typeof game[method] !== "function") continue;
      const original = game[method].bind(game);
      game[method] = function apexV5214GraphicsMethod(...args) {
        const result = original(...args);
        Promise.resolve(result).then(() => applyWorld(game)).catch(() => applyWorld(game));
        return result;
      };
    }
    game.__apexV5214GraphicsWrapped = true;
    applyWorld(game);
    return true;
  }

  function report() {
    const world = state.world || worldOf();
    return {
      loaded: true,
      version: VERSION,
      track: state.track || world?.circuit?.id || null,
      instancing: world?.__apexV5214Instancing || { supported: false, batches: 0, instances: 0 },
      textures: { format: state.textureFormat, source: "embedded-data-uri", status: state.textureStatus, bakedMaterials: state.bakedMaterials },
      shadows: { dynamic: false, mode: state.shadowMode },
      camera: { tvShake: true, cornerRoll: true, cameraWrapped: state.cameraWrapped, maxShakeMeters: .0045, maxRollRadians: .055 },
      architecture: { createsRenderer: false, createsCanvas: false, createsAnimationLoop: false, networkRequests: false, preservesCollisions: true, preservesPitLane: true },
      errors: [...state.errors],
    };
  }

  function install() {
    if (state.installed) return true;
    state.installed = true;
    patchGame(gameOf());
    applyWorld(worldOf());
    root.addEventListener?.("apex:v49-assets-ready", () => patchGame(gameOf()), { passive: true });
    let attempts = 0;
    const retry = () => {
      if (patchGame(gameOf()) || worldOf()) applyWorld(worldOf());
      attempts += 1;
      if (attempts < 80 && !state.world) (root.setTimeout || setTimeout)(retry, 100);
    };
    if (!state.world) (root.setTimeout || setTimeout)(retry, 0);
    root.__APEX_GRAPHICS_V5214__ = Object.freeze({ version: VERSION, install, apply: applyWorld, report, webpDataUri: WEBP_DATA_URI });
    root.__APEX_GRAPHICS_V5214_REPORT__ = report;
    return true;
  }

  install();
})();
