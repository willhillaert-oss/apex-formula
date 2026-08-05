/* APEX FORMULA V52.3 — resilient menu, garage and local preferences.
   Additive runtime: it reuses the V52 menu, V20 garage, V34 accessibility,
   V50 snapshots and the canonical input/gamepad poll. It creates no canvas,
   renderer, animation loop, vehicle, circuit, network request or audio graph. */
(() => {
  "use strict";

  const VERSION = "0.52.3";
  const STORE_KEY = "apex-formula-v52-3-ui-v1";
  const BACKUP_KEY = `${STORE_KEY}-backup`;
  const TRACKS = Object.freeze(["spa", "monaco", "monza", "silverstone", "zandvoort"]);
  const LIVERIES = Object.freeze(["crimson", "azure", "volt", "violet"]);
  const GROUP_SELECTOR = ".v52-track-list,.v52-preset-grid,.v52-viewbar,.v52-nav";
  const FOCUSABLE_SELECTOR = "button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[href],[tabindex]:not([tabindex='-1'])";
  const state = {
    installed: false,
    bound: false,
    restored: false,
    store: null,
    observer: null,
    controllerConnected: false,
    controllerName: "",
    controllerButtons: [],
    controllerDirection: "",
    returnFocus: null,
    garageOpen: false,
    mapOpen: false,
    recoveryNoticeShown: false,
    lastError: "",
    errors: [],
    counters: {
      loads: 0,
      saves: 0,
      backupRecoveries: 0,
      storageFailures: 0,
      garageRetries: 0,
      focusRestores: 0,
      gamepadActions: 0,
      keyboardActions: 0,
      snapshots: 0,
    },
  };

  const byId = (id) => document.getElementById(id);
  const query = (selector, parent = document) => parent?.querySelector?.(selector) || null;
  const queryAll = (selector, parent = document) => [...(parent?.querySelectorAll?.(selector) || [])];
  const connected = (node) => !!node && (node.isConnected !== false) && typeof node.focus === "function";
  const editable = (node) => !!node?.closest?.("input,select,textarea,[contenteditable]:not([contenteditable='false'])");

  function rememberError(error, phase = "interface") {
    const message = String(error?.message || error || "Erreur inconnue");
    state.lastError = `${phase} : ${message}`;
    state.errors.push({ phase, message, at: Date.now() });
    state.errors = state.errors.slice(-10);
    return message;
  }

  function hash(text) {
    let value = 2166136261;
    for (let index = 0; index < text.length; index += 1) {
      value ^= text.charCodeAt(index);
      value = Math.imul(value, 16777619);
    }
    return (value >>> 0).toString(16).padStart(8, "0");
  }

  function defaultStore() {
    return {
      schemaVersion: 1,
      selectedTrack: null,
      builtInLivery: null,
      lastView: "home",
      recentActions: [],
      updatedAt: Date.now(),
    };
  }

  function normalizeStore(candidate) {
    const fallback = defaultStore();
    const value = candidate && typeof candidate === "object" && !Array.isArray(candidate) ? candidate : {};
    return {
      schemaVersion: 1,
      selectedTrack: TRACKS.includes(value.selectedTrack) ? value.selectedTrack : null,
      builtInLivery: LIVERIES.includes(value.builtInLivery) ? value.builtInLivery : null,
      lastView: ["home", "grand-prix", "garage"].includes(value.lastView) ? value.lastView : fallback.lastView,
      recentActions: Array.isArray(value.recentActions)
        ? value.recentActions.filter((entry) => typeof entry === "string").slice(-8)
        : [],
      updatedAt: Number.isFinite(Number(value.updatedAt)) ? Number(value.updatedAt) : fallback.updatedAt,
    };
  }

  function encodeStore(store) {
    const payload = JSON.stringify(normalizeStore(store));
    return JSON.stringify({ schemaVersion: 1, payload, checksum: hash(payload) });
  }

  function decodeStore(raw) {
    if (!raw) return null;
    const envelope = JSON.parse(raw);
    if (envelope?.schemaVersion !== 1 || typeof envelope.payload !== "string") {
      throw Error("Format de préférences incompatible.");
    }
    if (envelope.checksum !== hash(envelope.payload)) throw Error("Contrôle d'intégrité des préférences invalide.");
    return normalizeStore(JSON.parse(envelope.payload));
  }

  function storage() {
    try { return window.localStorage || null; } catch (error) {
      rememberError(error, "stockage-indisponible");
      return null;
    }
  }

  function loadStore() {
    const local = storage();
    state.counters.loads += 1;
    if (!local) return (state.store = defaultStore());
    const recoverBackup = () => {
      const recovered = decodeStore(local.getItem(BACKUP_KEY));
      if (!recovered) return null;
      state.store = recovered;
      local.setItem(STORE_KEY, encodeStore(recovered));
      state.counters.backupRecoveries += 1;
      return state.store;
    };
    try {
      const primary = decodeStore(local.getItem(STORE_KEY));
      if (primary) {
        state.store = primary;
        return state.store;
      }
      state.store = recoverBackup() || defaultStore();
      return state.store;
    } catch (primaryError) {
      rememberError(primaryError, "préférences-principales");
      try {
        const recovered = recoverBackup();
        if (!recovered) throw Error("Aucune sauvegarde de secours disponible.");
        return recovered;
      } catch (backupError) {
        rememberError(backupError, "préférences-secours");
        state.store = defaultStore();
        state.counters.storageFailures += 1;
        return state.store;
      }
    }
  }

  function appendRecent(action) {
    if (!state.store) loadStore();
    const value = String(action || "").trim();
    if (!value) return;
    state.store.recentActions = [...state.store.recentActions.filter((entry) => entry !== value), value].slice(-8);
  }

  function selectedTrack() {
    const report = window.__APEX_MENU_GARAGE_V52__?.report?.();
    const id = String(report?.selectedTrack || query("#circuit-options .selected")?.dataset?.value || "").toLowerCase();
    return TRACKS.includes(id) ? id : null;
  }

  function selectedBuiltInLivery() {
    const id = String(query("#livery-options [data-value].selected")?.dataset?.value || "").toLowerCase();
    return LIVERIES.includes(id) ? id : null;
  }

  function visibleView() {
    if (byId("garage-screen")?.classList?.contains("is-visible")) return "garage";
    if (byId("v30-map-page")?.classList?.contains("is-visible")) return "grand-prix";
    return "home";
  }

  function saveStore(reason = "interface") {
    if (!state.store) loadStore();
    const track = selectedTrack();
    const livery = selectedBuiltInLivery();
    if (track) state.store.selectedTrack = track;
    if (livery) state.store.builtInLivery = livery;
    state.store.lastView = visibleView();
    state.store.updatedAt = Date.now();
    appendRecent(reason);
    const local = storage();
    if (!local) return false;
    try {
      const previous = local.getItem(STORE_KEY);
      if (previous) {
        try {
          decodeStore(previous);
          local.setItem(BACKUP_KEY, previous);
        } catch (_invalidPrevious) {
          // Never replace a healthy backup with an already corrupted primary.
        }
      }
      const encoded = encodeStore(state.store);
      local.setItem(STORE_KEY, encoded);
      decodeStore(local.getItem(STORE_KEY));
      state.counters.saves += 1;
      return true;
    } catch (error) {
      state.counters.storageFailures += 1;
      rememberError(error, "préférences-écriture");
      return false;
    }
  }

  function saveEverything(reason = "interface") {
    const saved = saveStore(reason);
    try {
      if (typeof window.__APEX_V50__?.saveSnapshot === "function") {
        window.__APEX_V50__.saveSnapshot(`v52.3-${reason}`);
        state.counters.snapshots += 1;
      }
    } catch (error) {
      rememberError(error, "instantané-course");
    }
    return saved;
  }

  function announce(message, assertive = false) {
    const text = String(message || "").trim();
    if (!text) return false;
    const existing = byId("v34-a11y-live");
    let region = existing || byId("apex-v52-3-live");
    if (!region) {
      region = document.createElement("span");
      region.id = "apex-v52-3-live";
      region.className = "v52-3-sr-only";
      region.setAttribute("role", "status");
      (byId("game-root") || document.body)?.append?.(region);
    }
    region.setAttribute("aria-live", assertive ? "assertive" : "polite");
    region.setAttribute("aria-atomic", "true");
    region.textContent = text;
    return true;
  }

  function showNotice(message, tone = "info", duration = 3200) {
    let notice = byId("apex-v52-3-notice");
    if (!notice) {
      notice = document.createElement("div");
      notice.id = "apex-v52-3-notice";
      notice.setAttribute("role", "status");
      notice.setAttribute("aria-live", "polite");
      (byId("game-root") || document.body)?.append?.(notice);
    }
    notice.dataset.tone = tone;
    notice.textContent = String(message || "");
    notice.classList.add("is-visible");
    window.clearTimeout(notice.__apexV523Timer);
    notice.__apexV523Timer = window.setTimeout(() => notice.classList.remove("is-visible"), duration);
    announce(message, tone === "error");
    return true;
  }

  function installStyles() {
    if (byId("apex-v52-3-ui-style")) return true;
    const style = document.createElement("style");
    style.id = "apex-v52-3-ui-style";
    style.textContent = `
      .v52-3-sr-only{position:fixed!important;width:1px!important;height:1px!important;padding:0!important;margin:-1px!important;overflow:hidden!important;clip:rect(0 0 0 0)!important;white-space:nowrap!important;border:0!important}
      #v52-3-controller-status{display:flex;align-items:center;gap:7px;min-width:74px;height:34px;padding:0 10px;border:1px solid rgba(151,219,245,.17);background:rgba(255,255,255,.025);color:#718995;font:800 7px/1 Inter,Arial,sans-serif;letter-spacing:.09em;white-space:nowrap}
      #v52-3-controller-status::before{content:"";width:6px;height:6px;border-radius:50%;background:#536671;box-shadow:0 0 0 transparent}
      #v52-3-controller-status[data-connected="true"]{color:#b9eed7;border-color:rgba(66,239,160,.28)}
      #v52-3-controller-status[data-connected="true"]::before{background:#42efa0;box-shadow:0 0 10px rgba(66,239,160,.72)}
      #v52-3-garage-retry{min-height:32px;margin-top:5px;padding:0 11px;border:1px solid rgba(255,95,112,.48);background:rgba(255,56,78,.08);color:#ffc0c8;cursor:pointer;font:850 7px/1 Inter,Arial,sans-serif;letter-spacing:.1em}
      #apex-v52-3-notice{position:fixed;z-index:10120;left:50%;bottom:max(22px,env(safe-area-inset-bottom));max-width:min(620px,calc(100vw - 28px));padding:12px 16px;transform:translate(-50%,18px);opacity:0;pointer-events:none;border:1px solid rgba(41,220,255,.32);background:rgba(4,13,21,.96);color:#dff8ff;box-shadow:0 18px 50px rgba(0,0,0,.48);font:800 9px/1.4 Inter,Arial,sans-serif;letter-spacing:.07em;transition:opacity .16s,transform .16s}
      #apex-v52-3-notice.is-visible{opacity:1;transform:translate(-50%,0)}
      #apex-v52-3-notice[data-tone="success"]{border-color:rgba(66,239,160,.48);color:#c8f8df}
      #apex-v52-3-notice[data-tone="error"]{border-color:rgba(255,82,109,.58);color:#ffc1ca}
      #garage-screen.v52-garage[aria-modal="true"]{isolation:isolate}
      html.apex-v34-high-contrast #v52-3-controller-status{border-color:rgba(255,255,255,.72);color:#fff}
      @media(max-width:900px){#v52-3-controller-status{display:none}}
      @media(prefers-reduced-motion:reduce){#apex-v52-3-notice{transition:none}}
    `;
    document.head?.append?.(style);
    return true;
  }

  function ensureControllerStatus() {
    let status = byId("v52-3-controller-status");
    if (!status) {
      const parent = byId("v30-top-actions");
      if (!parent) return null;
      status = document.createElement("span");
      status.id = "v52-3-controller-status";
      status.setAttribute("role", "status");
      status.setAttribute("aria-live", "polite");
      parent.prepend?.(status);
    }
    const connectedValue = state.controllerConnected ? "true" : "false";
    const text = state.controllerConnected ? "MANETTE PRÊTE" : "CLAVIER PRÊT";
    const title = state.controllerConnected ? state.controllerName || "Manette connectée" : "Aucune manette détectée";
    if (status.dataset.connected !== connectedValue) status.dataset.connected = connectedValue;
    if (status.textContent !== text) status.textContent = text;
    if (status.title !== title) status.title = title;
    return status;
  }

  function ensureControlHints() {
    const list = query(".v34-shortcuts");
    if (list && !query("[data-v52-3-control='gamepad']", list)) {
      const row = document.createElement("li");
      row.dataset.v52_3Control = "gamepad";
      row.setAttribute("data-v52-3-control", "gamepad");
      row.innerHTML = "<kbd>🎮</kbd><span>Croix / stick : naviguer · A : valider · B : retour</span>";
      list.append(row);
    }
    const grid = query("#controls-modal .controls-grid");
    if (grid && !query("[data-v52-3-control='menus']", grid)) {
      const row = document.createElement("div");
      row.setAttribute("data-v52-3-control", "menus");
      row.innerHTML = "<kbd>↑↓←→</kbd><span>Naviguer dans les menus · Entrée pour valider · Échap pour revenir</span>";
      grid.append(row);
    }
  }

  function ensureSemantics() {
    byId("garage-button")?.setAttribute?.("aria-haspopup", "dialog");
    byId("garage-button")?.setAttribute?.("aria-keyshortcuts", "G");
    byId("v30-open-grand-prix")?.setAttribute?.("aria-haspopup", "true");
    const garage = byId("garage-screen");
    if (garage) {
      garage.setAttribute("role", "dialog");
      garage.setAttribute("aria-modal", "true");
      garage.setAttribute("aria-label", "Garage 3D et personnalisation de la monoplace");
    }
    const map = byId("v30-map-page");
    if (map) {
      map.setAttribute("role", "region");
      map.setAttribute("aria-label", "Carte des Grands Prix");
    }
    queryAll("[data-v52-view]").forEach((button) => button.setAttribute("aria-pressed", button.classList.contains("is-active") ? "true" : "false"));
    queryAll("[data-v52-livery]").forEach((button) => button.setAttribute("aria-pressed", button.classList.contains("is-selected") ? "true" : "false"));
    ensureControlHints();
    return true;
  }

  function normalizeRovingTabindex() {
    for (const group of queryAll(GROUP_SELECTOR)) {
      const buttons = queryAll("button:not([disabled])", group);
      if (!buttons.length) continue;
      const selected = buttons.find((button) => button.classList.contains("is-selected") || button.classList.contains("is-active") || button.getAttribute("aria-pressed") === "true") || buttons[0];
      buttons.forEach((button) => { button.tabIndex = button === selected ? 0 : -1; });
    }
  }

  function visibleFocusable(parent) {
    return queryAll(FOCUSABLE_SELECTOR, parent).filter((node) => {
      if (node.hidden || node.getAttribute?.("aria-hidden") === "true") return false;
      const style = typeof window.getComputedStyle === "function" ? window.getComputedStyle(node) : null;
      return !style || (style.display !== "none" && style.visibility !== "hidden");
    });
  }

  function moveWithinGroup(event) {
    const group = event.target?.closest?.(GROUP_SELECTOR);
    if (!group || !["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End"].includes(event.key)) return false;
    const buttons = queryAll("button:not([disabled])", group);
    if (!buttons.length) return false;
    let index = Math.max(0, buttons.indexOf(event.target));
    if (event.key === "Home") index = 0;
    else if (event.key === "End") index = buttons.length - 1;
    else index = (index + (["ArrowLeft", "ArrowUp"].includes(event.key) ? -1 : 1) + buttons.length) % buttons.length;
    const next = buttons[index];
    event.preventDefault();
    next.focus?.();
    if (next.matches?.("[data-v52-track],[data-v52-livery],[data-v52-view]")) next.click?.();
    state.counters.keyboardActions += 1;
    return true;
  }

  function closeTopLayer() {
    const comfort = byId("v34-ux-panel");
    if (comfort?.classList?.contains("is-visible")) {
      byId("v34-options-close")?.click?.();
      return true;
    }
    if (byId("garage-screen")?.classList?.contains("is-visible")) {
      if (typeof window.__APEX_GARAGE_V20__?.close === "function") window.__APEX_GARAGE_V20__.close();
      else byId("v20-garage-close")?.click?.();
      syncLayers();
      return true;
    }
    if (byId("v30-map-page")?.classList?.contains("is-visible")) {
      window.__APEX_UI_V30__?.closeMap?.();
      syncLayers();
      return true;
    }
    return false;
  }

  function handleKeyboard(event) {
    if (moveWithinGroup(event)) return;
    if (event.key === "Escape" && !editable(event.target) && closeTopLayer()) {
      event.preventDefault();
      event.stopPropagation();
      state.counters.keyboardActions += 1;
      return;
    }
    const garage = byId("garage-screen");
    if (event.key !== "Tab" || !garage?.classList?.contains("is-visible")) return;
    const focusable = visibleFocusable(garage);
    if (!focusable.length) {
      event.preventDefault();
      return;
    }
    const first = focusable[0];
    const last = focusable.at(-1);
    if (!garage.contains?.(document.activeElement)) {
      event.preventDefault();
      first.focus?.();
    } else if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus?.();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus?.();
    }
  }

  function contextTargets() {
    const comfort = byId("v34-ux-panel");
    if (comfort?.classList?.contains("is-visible")) return visibleFocusable(comfort);
    const garage = byId("garage-screen");
    if (garage?.classList?.contains("is-visible")) return visibleFocusable(garage);
    const map = byId("v30-map-page");
    if (map?.classList?.contains("is-visible")) return visibleFocusable(map);
    const menu = byId("v30-home-page");
    return menu ? visibleFocusable(menu) : [];
  }

  function moveGamepadFocus(direction) {
    const targets = contextTargets();
    if (!targets.length) return false;
    const current = targets.indexOf(document.activeElement);
    const backward = direction === "left" || direction === "up";
    const nextIndex = current < 0 ? 0 : (current + (backward ? -1 : 1) + targets.length) % targets.length;
    targets[nextIndex]?.focus?.();
    state.counters.gamepadActions += 1;
    return true;
  }

  function updateController(pad) {
    const isConnected = !!pad;
    const name = String(pad?.id || "").trim().slice(0, 80);
    const changed = state.controllerConnected !== isConnected || state.controllerName !== name;
    state.controllerConnected = isConnected;
    state.controllerName = name;
    if (!isConnected) {
      state.controllerButtons = [];
      state.controllerDirection = "";
    }
    if (changed || !byId("v52-3-controller-status")) ensureControllerStatus();
    if (changed) announce(isConnected ? "Manette connectée. Navigation des menus disponible." : "Manette déconnectée. Commandes clavier actives.");
  }

  function handleGamepadSample() {
    const currentGame = window.__APEX_FORMULA__;
    const pads = [...(window.navigator?.getGamepads?.() || [])];
    const preferred = Number.isInteger(currentGame?.input?.gamepadIndex) ? pads[currentGame.input.gamepadIndex] : null;
    const pad = preferred || pads.find(Boolean) || null;
    updateController(pad);
    if (!pad) return;
    const overlayVisible = byId("garage-screen")?.classList?.contains("is-visible") || byId("v30-map-page")?.classList?.contains("is-visible") || byId("v34-ux-panel")?.classList?.contains("is-visible");
    const menuVisible = byId("menu-screen")?.classList?.contains("is-visible");
    if (!overlayVisible && (!menuVisible || currentGame?.state === "race")) return;

    const buttons = [...(pad.buttons || [])].map((button) => !!button?.pressed);
    const rising = (index) => buttons[index] === true && state.controllerButtons[index] !== true;
    const axisX = Number(pad.axes?.[0]) || 0;
    const axisY = Number(pad.axes?.[1]) || 0;
    let direction = "";
    if (buttons[14] || axisX < -0.65) direction = "left";
    else if (buttons[15] || axisX > 0.65) direction = "right";
    else if (buttons[12] || axisY < -0.65) direction = "up";
    else if (buttons[13] || axisY > 0.65) direction = "down";
    if (direction && direction !== state.controllerDirection) moveGamepadFocus(direction);
    state.controllerDirection = direction;

    if (rising(0)) {
      const targets = contextTargets();
      const active = targets.includes(document.activeElement) ? document.activeElement : targets[0];
      active?.focus?.();
      active?.click?.();
      state.counters.gamepadActions += 1;
    }
    if (rising(1) && closeTopLayer()) state.counters.gamepadActions += 1;
    state.controllerButtons = buttons;
  }

  function patchCanonicalGamepad() {
    const input = window.__APEX_FORMULA__?.input;
    if (!input || typeof input.pollGamepad !== "function") return false;
    if (input.__apexV523UiWrapped === true) return true;
    const original = input.pollGamepad;
    input.pollGamepad = function apexV523PollGamepad(...args) {
      const result = original.apply(this, args);
      try { handleGamepadSample(); } catch (error) { rememberError(error, "navigation-manette"); }
      return result;
    };
    Object.defineProperty(input, "__apexV523UiWrapped", { value: true, configurable: false, enumerable: false });
    return true;
  }

  function restoreFocus(fallbackId) {
    const target = connected(state.returnFocus) ? state.returnFocus : byId(fallbackId);
    window.setTimeout(() => {
      if (!connected(target)) return;
      target.focus();
      state.counters.focusRestores += 1;
    }, 0);
  }

  function ensureGarageRetry() {
    const status = byId("v32-home-garage-status");
    let retry = byId("v52-3-garage-retry");
    const failed = status?.dataset?.tone === "error" || /INDISPONIBLE|ERREUR/i.test(status?.textContent || "");
    if (!failed) {
      retry?.remove?.();
      return false;
    }
    if (!retry) {
      retry = document.createElement("button");
      retry.id = "v52-3-garage-retry";
      retry.type = "button";
      retry.textContent = "RÉESSAYER D'OUVRIR LE GARAGE";
      retry.setAttribute("aria-label", "Réessayer la préparation du Garage 3D");
      status?.parentElement?.append?.(retry);
    }
    return true;
  }

  async function retryGarage() {
    state.counters.garageRetries += 1;
    const retry = byId("v52-3-garage-retry");
    if (retry) retry.disabled = true;
    showNotice("Nouvelle préparation du Garage 3D…", "info", 2200);
    try {
      window.__APEX_MENU_GARAGE_V52__?.install?.();
      const opened = await window.__APEX_MENU_GARAGE_V52__?.openGarage?.();
      if (opened !== true) throw Error(window.__APEX_MENU_GARAGE_V52__?.report?.()?.lastError || "Le Garage 3D ne répond pas encore.");
      showNotice("Garage 3D prêt.", "success", 2200);
      ensureGarageRetry();
      return true;
    } catch (error) {
      const message = rememberError(error, "garage-réessai");
      showNotice(`Garage indisponible : ${message}`, "error", 5200);
      return false;
    } finally {
      if (retry?.isConnected) retry.disabled = false;
    }
  }

  function syncLayers() {
    const garageOpen = byId("garage-screen")?.classList?.contains("is-visible") === true;
    const mapOpen = byId("v30-map-page")?.classList?.contains("is-visible") === true;
    if (garageOpen && !state.garageOpen) {
      const close = byId("v20-garage-close") || query("button", byId("garage-screen"));
      window.setTimeout(() => close?.focus?.(), 0);
      announce("Garage 3D ouvert.");
    } else if (!garageOpen && state.garageOpen) {
      restoreFocus("garage-button");
      saveEverything("garage-fermé");
    }
    if (mapOpen && !state.mapOpen) {
      const focus = query("button.is-selected,[aria-pressed='true'],button", byId("v30-map-page"));
      window.setTimeout(() => focus?.focus?.(), 0);
      announce("Carte des Grands Prix ouverte.");
    } else if (!mapOpen && state.mapOpen) {
      restoreFocus("v30-open-grand-prix");
      saveStore("carte-fermée");
    }
    state.garageOpen = garageOpen;
    state.mapOpen = mapOpen;
    ensureGarageRetry();
    ensureSemantics();
    normalizeRovingTabindex();
  }

  function restorePreferences() {
    if (state.restored || !state.store || !window.__APEX_MENU_GARAGE_V52__?.report?.()?.installed) return false;
    try {
      if (TRACKS.includes(state.store.selectedTrack)) window.__APEX_MENU_GARAGE_V52__.selectTrack?.(state.store.selectedTrack);
      const customSelected = query("#livery-options [data-value='custom'].selected") !== null;
      if (!customSelected && LIVERIES.includes(state.store.builtInLivery)) {
        window.__APEX_MENU_GARAGE_V52__.applyBuiltInLivery?.(state.store.builtInLivery);
      }
      state.restored = true;
      if (state.counters.backupRecoveries > 0 && !state.recoveryNoticeShown) {
        state.recoveryNoticeShown = true;
        showNotice("Préférences locales restaurées depuis la sauvegarde de secours.", "success", 4200);
      }
      return true;
    } catch (error) {
      rememberError(error, "préférences-restauration");
      return false;
    }
  }

  function ensureUi() {
    installStyles();
    window.__APEX_MENU_GARAGE_V52__?.install?.();
    const garageButton = byId("garage-button");
    if (garageButton) {
      garageButton.disabled = false;
      garageButton.removeAttribute?.("disabled");
    }
    ensureControllerStatus();
    ensureSemantics();
    normalizeRovingTabindex();
    ensureGarageRetry();
    restorePreferences();
    syncLayers();
    return !!byId("v30-home-shell") && !!byId("garage-screen");
  }

  function bindEvents() {
    if (state.bound) return true;
    state.bound = true;
    document.addEventListener("keydown", handleKeyboard, true);
    document.addEventListener("click", (event) => {
      const action = event.target?.closest?.("[data-v52-action],#garage-button,#v30-open-grand-prix");
      if (action) state.returnFocus = action;
      if (event.target?.closest?.("#v52-3-garage-retry")) {
        event.preventDefault();
        void retryGarage();
        return;
      }
      const track = event.target?.closest?.("[data-v52-track]")?.dataset?.v52Track;
      const livery = event.target?.closest?.("[data-v52-livery]")?.dataset?.v52Livery;
      if (TRACKS.includes(track)) {
        if (!state.store) loadStore();
        state.store.selectedTrack = track;
        window.setTimeout(() => saveStore(`circuit-${track}`), 0);
      }
      if (LIVERIES.includes(livery)) {
        if (!state.store) loadStore();
        state.store.builtInLivery = livery;
        window.setTimeout(() => saveStore(`livrée-${livery}`), 0);
      }
      window.setTimeout(syncLayers, 0);
    }, true);
    window.addEventListener("apexcontrollerchange", () => window.setTimeout(handleGamepadSample, 0), { passive: true });
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) saveEverything("application-masquée");
    }, { passive: true });
    window.addEventListener("pagehide", () => saveEverything("fermeture-page"), { passive: true });
    window.addEventListener("beforeunload", () => saveEverything("fermeture-application"), { passive: true });
    return true;
  }

  function installObserver() {
    if (state.observer || typeof MutationObserver !== "function") return false;
    const targets = [byId("menu-screen"), byId("v30-home-page"), byId("v30-map-page"), byId("garage-screen")].filter(Boolean);
    if (!targets.length) return false;
    state.observer = new MutationObserver(() => syncLayers());
    targets.forEach((target) => state.observer.observe(target, { attributes: true, attributeFilter: ["class", "aria-hidden"], childList: true }));
    return true;
  }

  function install() {
    if (!state.store) loadStore();
    bindEvents();
    ensureUi();
    installObserver();
    patchCanonicalGamepad();
    state.installed = true;
    document.documentElement.dataset.apexV523Ui = "ready";
    return true;
  }

  function report() {
    const v52 = window.__APEX_MENU_GARAGE_V52__?.report?.() || {};
    return {
      loaded: true,
      version: VERSION,
      installed: state.installed,
      preferences: {
        schemaVersion: state.store?.schemaVersion || 1,
        selectedTrack: state.store?.selectedTrack || selectedTrack(),
        builtInLivery: state.store?.builtInLivery || selectedBuiltInLivery(),
        checksum: "FNV-1a",
        rollingBackup: true,
        restored: state.restored,
      },
      menu: {
        canonicalV52Preserved: v52.loaded === true,
        keyboardRovingNavigation: true,
        controllerNavigation: true,
        controllerConnected: state.controllerConnected,
        controllerName: state.controllerName || null,
        focusRestoration: true,
        visibleControllerStatus: !!byId("v52-3-controller-status"),
      },
      garage: {
        accessible: byId("garage-button")?.disabled === false,
        dialogSemantics: byId("garage-screen")?.getAttribute?.("aria-modal") === "true",
        focusTrap: true,
        retryAction: !!byId("v52-3-garage-retry"),
        canonicalRendererPreserved: v52.garage?.sharedRenderer !== false,
      },
      resilience: {
        backupRecoveries: state.counters.backupRecoveries,
        storageFailures: state.counters.storageFailures,
        boundedErrors: state.errors.length <= 10,
        visibilitySnapshots: true,
        pageHideSnapshots: true,
      },
      architecture: {
        createsRenderer: false,
        createsCanvas: false,
        createsAnimationLoop: false,
        createsInputLoop: false,
        reusesCanonicalGamepadPoll: true,
        createsAudioContext: false,
        externalRequests: false,
        mutatesVehicles: false,
        mutatesCircuits: false,
      },
      counters: { ...state.counters },
      errors: state.errors.map((entry) => ({ ...entry })),
      lastError: state.lastError || null,
    };
  }

  const api = Object.freeze({
    loaded: true,
    version: VERSION,
    install,
    report,
    retryGarage,
    restorePreferences,
    savePreferences: saveStore,
    saveEverything,
    closeTopLayer,
  });
  window.__APEX_V52_3_UI__ = api;
  window.__APEX_V52_3_UI_REPORT__ = report;

  install();
  const bootTimer = window.setInterval(() => {
    ensureUi();
    const gamepadReady = patchCanonicalGamepad();
    if (gamepadReady && window.__APEX_MENU_GARAGE_V52__?.report?.()?.installed) window.clearInterval(bootTimer);
  }, 180);
  window.setTimeout(() => window.clearInterval(bootTimer), 30000);
})();
