/* APEX FORMULA V47 — week-end de Grand Prix et Sprint.
   Couche additive : elle reutilise le moteur, le circuit, la physique, les
   stands et la boucle fixedUpdate existants. Aucun second canvas, renderer,
   moteur physique, chargement reseau ou boucle d'animation n'est cree. */
(() => {
  "use strict";

  const VERSION = "0.48.0";
  const SCHEMA_VERSION = 2;
  const STORE_KEY = "apex-formula-v47-weekends-v2";
  const BACKUP_KEY = "apex-formula-v47-weekends-v2-backup";
  const LEGACY_KEY = "apex-formula-v44-weekend-v1";
  const LEGACY_MODE_KEY = "apex-formula-v44-race-format";
  const PLAYER_ID = "player";
  const TRACKS = Object.freeze(["spa", "monaco", "monza", "silverstone", "zandvoort"]);
  const TRACK_NAMES = Object.freeze({
    spa: "SPA-FRANCORCHAMPS",
    monaco: "MONACO",
    monza: "MONZA",
    silverstone: "SILVERSTONE",
    zandvoort: "ZANDVOORT",
  });
  const TRACK_LENGTHS = Object.freeze({
    spa: 7004,
    monaco: 3337,
    monza: 5793,
    silverstone: 5891,
    zandvoort: 4259,
  });
  const FORMATS = Object.freeze({
    authentic: Object.freeze({ id: "authentic", label: "FORMAT AUTHENTIQUE", sessions: null }),
    standard: Object.freeze({ id: "standard", label: "WEEK-END STANDARD", sessions: 7 }),
    sprint: Object.freeze({ id: "sprint", label: "SPRINT SILVERSTONE 2026", sessions: 9 }),
    quick: Object.freeze({ id: "quick", label: "COURSE RAPIDE", sessions: 1 }),
  });
  const STANDARD = Object.freeze([
    Object.freeze({ id: "fp1", short: "FP1", label: "ESSAIS LIBRES 1", day: "VENDREDI", kind: "practice", duration: 300, officialMinutes: 60 }),
    Object.freeze({ id: "fp2", short: "FP2", label: "ESSAIS LIBRES 2", day: "VENDREDI", kind: "practice", duration: 300, officialMinutes: 60 }),
    Object.freeze({ id: "fp3", short: "FP3", label: "ESSAIS LIBRES 3", day: "SAMEDI", kind: "practice", duration: 300, officialMinutes: 60 }),
    Object.freeze({ id: "q1", short: "Q1", label: "QUALIFICATIONS 1", day: "SAMEDI", kind: "qualifying", duration: 300, officialMinutes: 18, keep: 6, family: "q" }),
    Object.freeze({ id: "q2", short: "Q2", label: "QUALIFICATIONS 2", day: "SAMEDI", kind: "qualifying", duration: 240, officialMinutes: 15, keep: 4, family: "q" }),
    Object.freeze({ id: "q3", short: "Q3", label: "QUALIFICATIONS 3", day: "SAMEDI", kind: "qualifying", duration: 180, officialMinutes: 13, keep: 4, family: "q" }),
    Object.freeze({ id: "race", short: "GP", label: "GRAND PRIX", day: "DIMANCHE", kind: "race" }),
  ]);
  const SPRINT = Object.freeze([
    Object.freeze({ id: "fp1", short: "FP1", label: "ESSAIS LIBRES 1", day: "VENDREDI", kind: "practice", duration: 300, officialMinutes: 60 }),
    Object.freeze({ id: "sq1", short: "SQ1", label: "SPRINT QUALIFYING 1", day: "VENDREDI", kind: "qualifying", duration: 240, officialMinutes: 12, keep: 6, family: "sq", dryCompound: "medium" }),
    Object.freeze({ id: "sq2", short: "SQ2", label: "SPRINT QUALIFYING 2", day: "VENDREDI", kind: "qualifying", duration: 180, officialMinutes: 10, keep: 4, family: "sq", dryCompound: "medium" }),
    Object.freeze({ id: "sq3", short: "SQ3", label: "SPRINT QUALIFYING 3", day: "VENDREDI", kind: "qualifying", duration: 120, officialMinutes: 8, keep: 4, family: "sq", dryCompound: "soft" }),
    Object.freeze({ id: "sprint", short: "SPRINT", label: "COURSE SPRINT", day: "SAMEDI", kind: "sprint" }),
    Object.freeze({ id: "q1", short: "Q1", label: "QUALIFICATIONS 1", day: "SAMEDI", kind: "qualifying", duration: 300, officialMinutes: 18, keep: 6, family: "q" }),
    Object.freeze({ id: "q2", short: "Q2", label: "QUALIFICATIONS 2", day: "SAMEDI", kind: "qualifying", duration: 240, officialMinutes: 15, keep: 4, family: "q" }),
    Object.freeze({ id: "q3", short: "Q3", label: "QUALIFICATIONS 3", day: "SAMEDI", kind: "qualifying", duration: 180, officialMinutes: 13, keep: 4, family: "q" }),
    Object.freeze({ id: "race", short: "GP", label: "GRAND PRIX", day: "DIMANCHE", kind: "race" }),
  ]);
  const DRIVER_SKILLS = Object.freeze([1, 1.018, 1.005, 0.995, 0.987, 0.978, 0.968, 0.958]);
  const DRIVER_COLORS = Object.freeze(["#25d9ff", "#ff596b", "#ffd260", "#4ce89b", "#a397ff", "#ff8a45", "#f2f5f7", "#63a5ff"]);
  const TYRES = Object.freeze(["soft", "medium", "hard", "inter", "wet"]);
  const TYRE_LABELS = Object.freeze({ soft: "SOFT", medium: "MEDIUM", hard: "HARD", inter: "INTER", wet: "WET" });
  const STANDARD_TYRE_ALLOCATION = Object.freeze({ soft: 8, medium: 3, hard: 2, inter: 5, wet: 2 });
  const SPRINT_TYRE_ALLOCATION = Object.freeze({ soft: 6, medium: 4, hard: 2, inter: 6, wet: 2 });
  const PRACTICE_PROGRAMS = Object.freeze({
    acclimatisation: Object.freeze({ id: "acclimatisation", label: "ACCLIMATATION DU CIRCUIT", objective: "Boucler 2 tours propres et construire progressivement le rythme." }),
    raceStrategy: Object.freeze({ id: "race-strategy", label: "STRATEGIE DE COURSE", objective: "Boucler 3 tours et valider un passage par les stands." }),
    qualifyingPace: Object.freeze({ id: "qualifying-pace", label: "RYTHME QUALIFICATIONS", objective: "Signer un tour valide proche du rythme cible." }),
    sprintPreparation: Object.freeze({ id: "sprint-preparation", label: "PREPARATION SPRINT", objective: "Acclimatation, rythme de course et validation des stands en une seance." }),
  });
  const SPRINT_POINTS = Object.freeze([8, 7, 6, 5, 4, 3, 2, 1]);
  const GRAND_PRIX_POINTS = Object.freeze([25, 18, 15, 12, 10, 8, 6, 4]);
  const WEATHER = Object.freeze({
    dry: Object.freeze({ label: "SEC", wetness: 0, factor: 1 }),
    damp: Object.freeze({ label: "HUMIDE", wetness: 0.28, factor: 1.035 }),
    rain: Object.freeze({ label: "PLUIE", wetness: 0.78, factor: 1.095 }),
  });
  const LOAD_TIMEOUT_MS = 10000;
  const LOAD_TIMEOUT_ZANDVOORT_MS = 45000;

  const runtime = {
    installed: false,
    game: null,
    store: null,
    weekend: null,
    session: null,
    launching: null,
    completing: false,
    migrated: false,
    adopted: false,
    lastError: "",
    saveWrites: 0,
    transitions: 0,
    realSessions: 0,
    simulatedSessions: 0,
    weatherChanges: 0,
    tyreSetsUsed: 0,
    prunedVehicles: 0,
    protectedSharedResources: 0,
    disposedVehicleResources: 0,
    preloadedSessionId: null,
    applyingLockedSetup: false,
    originals: {},
  };

  const finite = (value, fallback = 0) => Number.isFinite(Number(value)) ? Number(value) : fallback;
  const clamp = (value, minimum, maximum) => Math.max(minimum, Math.min(maximum, finite(value, minimum)));
  const clone = (value) => value == null ? value : JSON.parse(JSON.stringify(value));
  const byId = (id) => document.getElementById(id);
  const game = () => window.__APEX_FORMULA__ || null;
  const escapeHtml = (value) => String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");

  function launchTimeoutForTrack(currentGame = runtime.game) {
    return currentTrackId(currentGame) === "zandvoort" ? LOAD_TIMEOUT_ZANDVOORT_MS : LOAD_TIMEOUT_MS;
  }

  function withTimeout(promise, message, milliseconds = launchTimeoutForTrack()) {
    let timer = null;
    return Promise.race([
      Promise.resolve(promise),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error(message)), milliseconds);
      }),
    ]).finally(() => clearTimeout(timer));
  }

  function sessionsFor(format) {
    return format === "sprint" ? SPRINT : STANDARD;
  }

  function safeId() {
    try {
      return crypto.randomUUID();
    } catch {
      return `v47-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    }
  }

  function stableNoise(text) {
    let hash = 2166136261;
    for (const character of String(text)) {
      hash ^= character.charCodeAt(0);
      hash = Math.imul(hash, 16777619);
    }
    return (hash >>> 0) / 4294967295;
  }

  function formatClock(seconds) {
    const total = Math.max(0, Math.ceil(finite(seconds)));
    return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
  }

  function formatLap(milliseconds) {
    if (!Number.isFinite(milliseconds) || milliseconds <= 0) return "AUCUN TEMPS";
    const total = Math.round(milliseconds);
    const minutes = Math.floor(total / 60000);
    const seconds = Math.floor(total % 60000 / 1000);
    const millis = total % 1000;
    return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}.${String(millis).padStart(3, "0")}`;
  }

  function currentTrackId(currentGame = runtime.game) {
    const direct = String(currentGame?.world?.circuit?.id || "").toLowerCase();
    if (TRACKS.includes(direct)) return direct;
    const hash = new URLSearchParams(String(location.hash || "").replace(/^#/, "")).get("track");
    if (TRACKS.includes(hash)) return hash;
    const selected = window.__APEX_UI_V30__?.report?.()?.selected;
    return TRACKS.includes(selected) ? selected : null;
  }

  function selectedFormat() {
    const value = runtime.store?.preferences?.format;
    return FORMATS[value] ? value : "authentic";
  }

  function formatForTrack(trackId, preferred = selectedFormat()) {
    if (preferred === "quick") return "quick";
    if (preferred === "authentic") return trackId === "silverstone" ? "sprint" : "standard";
    return preferred === "sprint" && trackId === "silverstone" ? "sprint" : "standard";
  }

  function tyreAllocationFor(format, trackId) {
    const allocation = format === "sprint" ? SPRINT_TYRE_ALLOCATION : STANDARD_TYRE_ALLOCATION;
    return { ...allocation };
  }

  function practiceProgramFor(weekend, session) {
    if (!weekend || session?.kind !== "practice") return null;
    if (weekend.format === "sprint") return PRACTICE_PROGRAMS.sprintPreparation;
    if (session.id === "fp2") return PRACTICE_PROGRAMS.raceStrategy;
    if (session.id === "fp3") return PRACTICE_PROGRAMS.qualifyingPace;
    return PRACTICE_PROGRAMS.acclimatisation;
  }

  function timingDescription(session) {
    if (!session?.duration) return "";
    return `FORMAT CONDENSE ${formatClock(session.duration)} · REFERENCE 2026 ${session.officialMinutes} MIN`;
  }

  function sprintLaps(weekend) {
    return Math.max(1, Math.ceil(finite(weekend?.settings?.totalLaps, 3) / 3));
  }

  function sessionDescription(weekend, session) {
    if (!session) return "";
    if (session.duration) return `${session.day} · ${timingDescription(session)}`;
    const laps = session.kind === "sprint" ? sprintLaps(weekend) : weekend.settings.totalLaps;
    return `${session.day} · ${laps} TOUR${laps > 1 ? "S" : ""}`;
  }

  function readJson(key) {
    try {
      return JSON.parse(localStorage.getItem(key) || "null");
    } catch {
      return null;
    }
  }

  function emptyStore() {
    return {
      schemaVersion: SCHEMA_VERSION,
      revision: 0,
      preferences: { format: "authentic" },
      weekends: {},
      updatedAt: Date.now(),
    };
  }

  function normalizeSettings(settings = {}) {
    const difficulty = ["rookie", "pro", "legend"].includes(settings.difficulty) ? settings.difficulty : "pro";
    const livery = typeof settings.livery === "string" && settings.livery ? settings.livery : "crimson";
    const drivingMode = ["assisted", "sport", "pro"].includes(settings.drivingMode) ? settings.drivingMode : "sport";
    const startingTyre = TYRES.includes(settings.startingTyre) ? settings.startingTyre : "medium";
    return {
      difficulty,
      totalLaps: clamp(Math.round(finite(settings.totalLaps, 3)), 1, 9),
      livery,
      drivingMode,
      startingTyre,
      repairDamage: settings.repairDamage !== false,
    };
  }

  function normalizeDrivers(drivers) {
    const source = Array.isArray(drivers) ? drivers : [];
    const seen = new Set();
    return source
      .filter((driver) => driver && typeof driver.id === "string" && !seen.has(driver.id) && seen.add(driver.id))
      .slice(0, 8)
      .map((driver, index) => ({
        id: driver.id,
        name: String(driver.name || (driver.id === PLAYER_ID ? "WILLIAM" : `PILOTE ${index + 1}`)),
        skill: clamp(finite(driver.skill, DRIVER_SKILLS[index] || 0.96), 0.82, 1.12),
        seed: clamp(Math.round(finite(driver.seed, index)), 0, 20),
      }));
  }

  function defaultDrivers() {
    return Array.from({ length: 8 }, (_, index) => ({
      id: index === 0 ? PLAYER_ID : `ai-${index}`,
      name: index === 0 ? "WILLIAM" : `PILOTE ${index + 1}`,
      skill: DRIVER_SKILLS[index],
      seed: index,
    }));
  }

  function makeForecast(id, schedule) {
    const choices = ["dry", "dry", "dry", "damp", "damp", "rain"];
    return Object.fromEntries(schedule.map((session, index) => {
      const start = choices[Math.floor(stableNoise(`${id}:${session.id}:start`) * choices.length) % choices.length];
      const changes = stableNoise(`${id}:${session.id}:change`) > 0.70;
      let end = start;
      if (changes) {
        const adjacent = start === "dry" ? ["damp", "rain"] : start === "rain" ? ["damp", "dry"] : ["dry", "rain"];
        end = adjacent[Math.floor(stableNoise(`${id}:${session.id}:end`) * adjacent.length) % adjacent.length];
      }
      return [session.id, {
        start,
        end,
        changeAt: changes ? clamp(0.34 + stableNoise(`${id}:${session.id}:at`) * 0.38, 0.3, 0.78) : null,
        index,
      }];
    }));
  }

  function makeWeekend(trackId, format, settings = {}, createdAt = Date.now()) {
    const safeFormat = format === "sprint" && trackId === "silverstone" ? "sprint" : "standard";
    const schedule = sessionsFor(safeFormat);
    const id = safeId();
    return {
      schemaVersion: SCHEMA_VERSION,
      id,
      trackId,
      format: safeFormat,
      stage: "new",
      currentSessionId: null,
      nextIndex: 0,
      interruptedSessionId: null,
      settings: normalizeSettings(settings),
      drivers: [],
      results: Object.fromEntries(schedule.map((session) => [session.id, []])),
      completedSessions: [],
      orders: { q1: [], q2: [], q3: [], sq1: [], sq2: [], sq3: [] },
      grids: { sprint: [], race: [] },
      points: { sprint: {}, race: {} },
      forecast: makeForecast(id, schedule),
      tyres: {
        allocation: tyreAllocationFor(safeFormat, trackId),
        used: Object.fromEntries(TYRES.map((tyre) => [tyre, 0])),
        history: [],
      },
      practicePrograms: {},
      parcFerme: { active: false, lockedAt: null, lockedSettings: null, lockedSetup: null },
      migratedFromV44: false,
      createdAt,
      updatedAt: Date.now(),
    };
  }

  function normalizeResult(row, index = 0) {
    if (!row || typeof row.id !== "string") return null;
    const totalTime = Number(row.timeMs);
    const bestLap = Number(row.bestLapMs);
    return {
      id: row.id,
      name: String(row.name || row.id),
      rank: clamp(Math.round(finite(row.rank, index + 1)), 1, 8),
      timeMs: Number.isFinite(totalTime) && totalTime > 0 ? Math.round(totalTime) : null,
      bestLapMs: Number.isFinite(bestLap) && bestLap > 0 ? Math.round(bestLap) : null,
      laps: Math.max(0, Math.round(finite(row.laps, 0))),
      status: String(row.status || ""),
      simulated: !!row.simulated,
      points: Math.max(0, finite(row.points, 0)),
      cleanLaps: Math.max(0, Math.round(finite(row.cleanLaps, 0))),
      consistency: Number.isFinite(Number(row.consistency)) ? clamp(Number(row.consistency), 0, 1) : null,
    };
  }

  function normalizeWeekend(value, trackId) {
    if (!value || value.schemaVersion !== SCHEMA_VERSION || !TRACKS.includes(value.trackId || trackId)) return null;
    const safeTrack = value.trackId || trackId;
    const format = value.format === "sprint" && safeTrack === "silverstone" ? "sprint" : "standard";
    const schedule = sessionsFor(format);
    const sessionIds = new Set(schedule.map((session) => session.id));
    const weekend = makeWeekend(safeTrack, format, value.settings, finite(value.createdAt, Date.now()));
    weekend.id = typeof value.id === "string" && value.id ? value.id : weekend.id;
    weekend.stage = ["new", "hub", "active", "complete"].includes(value.stage) ? value.stage : "hub";
    weekend.currentSessionId = sessionIds.has(value.currentSessionId) ? value.currentSessionId : null;
    weekend.nextIndex = clamp(Math.round(finite(value.nextIndex, 0)), 0, schedule.length);
    weekend.interruptedSessionId = sessionIds.has(value.interruptedSessionId) ? value.interruptedSessionId : null;
    weekend.drivers = normalizeDrivers(value.drivers);
    weekend.completedSessions = [...new Set((Array.isArray(value.completedSessions) ? value.completedSessions : []).filter((id) => sessionIds.has(id)))];
    for (const session of schedule) {
      weekend.results[session.id] = (Array.isArray(value.results?.[session.id]) ? value.results[session.id] : [])
        .map(normalizeResult).filter(Boolean).slice(0, 8);
    }
    for (const id of ["q1", "q2", "q3", "sq1", "sq2", "sq3"]) {
      const valid = new Set(weekend.drivers.map((driver) => driver.id));
      const seen = new Set();
      weekend.orders[id] = (Array.isArray(value.orders?.[id]) ? value.orders[id] : [])
        .filter((driverId) => valid.has(driverId) && !seen.has(driverId) && seen.add(driverId));
    }
    for (const id of ["sprint", "race"]) {
      const valid = new Set(weekend.drivers.map((driver) => driver.id));
      const seen = new Set();
      weekend.grids[id] = (Array.isArray(value.grids?.[id]) ? value.grids[id] : [])
        .filter((driverId) => valid.has(driverId) && !seen.has(driverId) && seen.add(driverId));
      weekend.points[id] = value.points?.[id] && typeof value.points[id] === "object" ? { ...value.points[id] } : {};
    }
    if (value.forecast && typeof value.forecast === "object") {
      for (const session of schedule) {
        const fallback = weekend.forecast[session.id];
        const stored = value.forecast[session.id];
        if (!stored || typeof stored !== "object") continue;
        const start = WEATHER[stored.start] ? stored.start : fallback.start;
        const end = WEATHER[stored.end] ? stored.end : start;
        const rawChangeAt = Number(stored.changeAt);
        weekend.forecast[session.id] = {
          start,
          end,
          changeAt: start !== end && Number.isFinite(rawChangeAt)
            ? clamp(rawChangeAt, 0.3, 0.78)
            : null,
          index: clamp(Math.round(finite(stored.index, fallback.index)), 0, schedule.length - 1),
        };
      }
    }
    const tyreAllocation = tyreAllocationFor(format, safeTrack);
    weekend.tyres = {
      allocation: tyreAllocation,
      used: Object.fromEntries(TYRES.map((tyre) => [
        tyre,
        clamp(Math.round(finite(value.tyres?.used?.[tyre], 0)), 0, tyreAllocation[tyre]),
      ])),
      history: Array.isArray(value.tyres?.history) ? value.tyres.history.slice(-40) : [],
    };
    weekend.practicePrograms = value.practicePrograms && typeof value.practicePrograms === "object"
      ? clone(value.practicePrograms)
      : {};
    const storedLockedSetup = value.parcFerme?.lockedSetup;
    const storedRideHeight = Number(storedLockedSetup?.rideHeight);
    const storedDifferential = Number(storedLockedSetup?.differential);
    const normalizedLockedSetup = Number.isFinite(storedRideHeight) && Number.isFinite(storedDifferential)
      ? {
          rideHeight: clamp(storedRideHeight, 24, 48),
          differential: clamp(storedDifferential, 40, 90),
        }
      : null;
    weekend.parcFerme = {
      active: !!value.parcFerme?.active,
      lockedAt: typeof value.parcFerme?.lockedAt === "string" ? value.parcFerme.lockedAt : null,
      lockedSettings: value.parcFerme?.lockedSettings ? normalizeSettings(value.parcFerme.lockedSettings) : null,
      lockedSetup: normalizedLockedSetup,
    };
    weekend.migratedFromV44 = !!value.migratedFromV44;
    weekend.updatedAt = finite(value.updatedAt, Date.now());
    if (weekend.stage === "active") {
      weekend.interruptedSessionId = weekend.currentSessionId || schedule[weekend.nextIndex]?.id || null;
      weekend.stage = "hub";
    }
    if (weekend.nextIndex >= schedule.length) weekend.stage = "complete";
    return weekend;
  }

  function normalizeStore(value) {
    const store = emptyStore();
    if (!value || value.schemaVersion !== SCHEMA_VERSION) return store;
    store.revision = Math.max(0, Math.round(finite(value.revision, 0)));
    store.preferences.format = FORMATS[value.preferences?.format] ? value.preferences.format : "authentic";
    for (const trackId of TRACKS) {
      const weekend = normalizeWeekend(value.weekends?.[trackId], trackId);
      if (weekend) store.weekends[trackId] = weekend;
    }
    store.updatedAt = finite(value.updatedAt, Date.now());
    return store;
  }

  function loadStore() {
    const primary = readJson(STORE_KEY);
    const backup = readJson(BACKUP_KEY);
    const candidates = [primary, backup]
      .filter((candidate) => candidate?.schemaVersion === SCHEMA_VERSION)
      .sort((a, b) => finite(b.revision) - finite(a.revision) || finite(b.updatedAt) - finite(a.updatedAt));
    runtime.store = normalizeStore(candidates[0]);
    return runtime.store;
  }

  function saveStore() {
    if (!runtime.store) runtime.store = emptyStore();
    const previousRevision = runtime.store.revision;
    runtime.store.revision += 1;
    runtime.store.updatedAt = Date.now();
    if (runtime.weekend) {
      runtime.weekend.updatedAt = Date.now();
      runtime.store.weekends[runtime.weekend.trackId] = runtime.weekend;
    }
    try {
      const previous = localStorage.getItem(STORE_KEY);
      if (previous) localStorage.setItem(BACKUP_KEY, previous);
      const encoded = JSON.stringify(runtime.store);
      localStorage.setItem(STORE_KEY, encoded);
      const verified = JSON.parse(localStorage.getItem(STORE_KEY) || "null");
      if (verified?.schemaVersion !== SCHEMA_VERSION) throw Error("Verification de sauvegarde impossible.");
      runtime.saveWrites += 1;
      return true;
    } catch (error) {
      runtime.store.revision = previousRevision;
      runtime.lastError = String(error?.message || error);
      return false;
    }
  }

  function selectedSettings(currentGame = runtime.game) {
    try {
      return normalizeSettings(currentGame?.ui?.getSettings?.() || currentGame?.settings || {});
    } catch {
      return normalizeSettings(currentGame?.settings || {});
    }
  }

  function migrateLegacy() {
    const legacy = readJson(LEGACY_KEY);
    if (!legacy || legacy.schemaVersion !== 1 || !TRACKS.includes(legacy.trackId)) return false;
    if (runtime.store.weekends[legacy.trackId]) {
      try { localStorage.removeItem(LEGACY_KEY); } catch {}
      return false;
    }
    const weekend = makeWeekend(legacy.trackId, "standard", legacy.settings || {}, finite(legacy.createdAt, Date.now()));
    weekend.id = `migrated-${weekend.id}`;
    weekend.drivers = normalizeDrivers(legacy.drivers);
    const schedule = sessionsFor("standard");
    for (const session of schedule) {
      weekend.results[session.id] = (Array.isArray(legacy.results?.[session.id]) ? legacy.results[session.id] : [])
        .map(normalizeResult).filter(Boolean).slice(0, 8);
    }
    weekend.completedSessions = [...new Set((legacy.completedSessions || []).filter((id) => schedule.some((session) => session.id === id)))];
    weekend.orders.q1 = Array.isArray(legacy.q1Order) ? [...legacy.q1Order] : [];
    weekend.orders.q2 = Array.isArray(legacy.q2Order) ? [...legacy.q2Order] : [];
    weekend.orders.q3 = Array.isArray(legacy.q3Order) ? [...legacy.q3Order] : [];
    weekend.grids.race = Array.isArray(legacy.finalGrid) ? [...legacy.finalGrid] : [];
    weekend.nextIndex = clamp(Math.round(finite(legacy.nextIndex, weekend.completedSessions.length)), 0, schedule.length);
    weekend.stage = legacy.completed || weekend.nextIndex >= schedule.length ? "complete" : "hub";
    weekend.interruptedSessionId = legacy.inSession ? schedule[clamp(Math.round(finite(legacy.currentIndex, weekend.nextIndex)), 0, schedule.length - 1)]?.id || null : null;
    weekend.migratedFromV44 = true;
    runtime.store.weekends[legacy.trackId] = weekend;
    runtime.migrated = true;
    saveStore();
    try { localStorage.removeItem(LEGACY_KEY); } catch {}
    return true;
  }

  function neutralizeLegacy() {
    try {
      localStorage.setItem(LEGACY_MODE_KEY, "quick");
      localStorage.removeItem(LEGACY_KEY);
      window.__APEX_WEEKEND_V44__?.setMode?.("quick");
    } catch {}
    document.documentElement.classList.remove("apex-v44-non-race");
  }

  function captureDrivers(currentGame, weekend) {
    const entrants = Array.isArray(currentGame?.race?.entrants) ? currentGame.race.entrants : [];
    if (entrants.length < 8) return weekend.drivers.length ? weekend.drivers : defaultDrivers();
    const drivers = entrants.slice(0, 8).map((entrant, index) => {
      const vehicle = currentGame.vehicleByEntrantId?.get?.(entrant.id);
      return {
        id: String(entrant.id),
        name: String(entrant.name || (entrant.id === PLAYER_ID ? "WILLIAM" : `PILOTE ${index + 1}`)),
        skill: entrant.id === PLAYER_ID ? 1 : clamp(finite(vehicle?.skill ?? vehicle?.profile?.skill, DRIVER_SKILLS[index] || 0.96), 0.82, 1.12),
        seed: index,
      };
    });
    weekend.drivers = normalizeDrivers(drivers);
    saveStore();
    return weekend.drivers;
  }

  function ensureWeekend(trackId, currentGame = runtime.game) {
    if (runtime.weekend?.trackId === trackId && runtime.weekend.stage !== "complete") {
      return { weekend: runtime.weekend, existing: true };
    }
    const existing = normalizeWeekend(runtime.store.weekends?.[trackId], trackId);
    if (existing && existing.stage !== "complete") {
      runtime.weekend = existing;
      runtime.store.weekends[trackId] = existing;
      return { weekend: existing, existing: true };
    }
    const format = formatForTrack(trackId);
    if (format === "quick") return { weekend: null, existing: false };
    const weekend = makeWeekend(trackId, format, selectedSettings(currentGame));
    runtime.weekend = weekend;
    runtime.store.weekends[trackId] = weekend;
    saveStore();
    return { weekend, existing: false };
  }

  function allDriverIds(weekend) {
    const ids = weekend.drivers.map((driver) => driver.id);
    return ids.length === 8 ? ids : defaultDrivers().map((driver) => driver.id);
  }

  function qualificationParticipants(weekend, session) {
    const all = allDriverIds(weekend);
    if (session.id === "q2") return weekend.orders.q1.slice(0, 6);
    if (session.id === "q3") return weekend.orders.q2.slice(0, 4);
    if (session.id === "sq2") return weekend.orders.sq1.slice(0, 6);
    if (session.id === "sq3") return weekend.orders.sq2.slice(0, 4);
    if (session.id === "sprint") return weekend.grids.sprint.length === all.length ? weekend.grids.sprint : all;
    if (session.id === "race") return weekend.grids.race.length === all.length ? weekend.grids.race : all;
    return all;
  }

  function collectVehicleResources(vehicles) {
    const resources = { geometries: new Set(), materials: new Set() };
    for (const vehicle of vehicles) {
      vehicle?.mesh?.traverse?.((object) => {
        if (!object?.isMesh) return;
        if (object.geometry) resources.geometries.add(object.geometry);
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        for (const material of materials) if (material) resources.materials.add(material);
      });
    }
    return resources;
  }

  function disposeVehicle(vehicle, protectedResources = collectVehicleResources([])) {
    const mesh = vehicle?.mesh;
    if (!mesh) return;
    mesh.parent?.remove?.(mesh);
    mesh.traverse?.((object) => {
      if (!object?.isMesh) return;
      const geometry = object.geometry;
      if (geometry) {
        const protectedGeometry = protectedResources.geometries.has(geometry) || geometry.userData?.apexShared;
        if (protectedGeometry) runtime.protectedSharedResources += 1;
        else {
          geometry.dispose?.();
          protectedResources.geometries.add(geometry);
          runtime.disposedVehicleResources += 1;
        }
      }
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      for (const material of materials) {
        if (!material) continue;
        const protectedMaterial = protectedResources.materials.has(material) || material.userData?.apexShared;
        if (protectedMaterial) runtime.protectedSharedResources += 1;
        else {
          material.dispose?.();
          protectedResources.materials.add(material);
          runtime.disposedVehicleResources += 1;
        }
      }
    });
  }

  function pruneParticipants(currentGame, participantIds) {
    const allowed = new Set(participantIds);
    const retained = [];
    const removed = [];
    for (const vehicle of currentGame.aiVehicles || []) {
      const entrant = currentGame.entrantByVehicle?.get?.(vehicle);
      if (entrant && allowed.has(entrant.id)) {
        retained.push(vehicle);
      } else {
        if (entrant) {
          currentGame.entrantByVehicle?.delete?.(vehicle);
          currentGame.vehicleByEntrantId?.delete?.(entrant.id);
        }
        removed.push(vehicle);
      }
    }
    /*
     * All car clones intentionally share part of the exact V52 material and
     * geometry graph. Disposing a removed qualifying car blindly invalidated
     * GPU resources still used by the player and the retained AI (typically
     * leaving wheels visible but making bodywork disappear). Protect every
     * resource referenced by a live car, and dispose only truly private data.
     */
    const protectedResources = collectVehicleResources([currentGame.player, ...retained].filter(Boolean));
    for (const vehicle of removed) disposeVehicle(vehicle, protectedResources);
    runtime.prunedVehicles += removed.length;
    currentGame.aiVehicles = retained;
    if (currentGame.race?.entrants) {
      currentGame.race.entrants = currentGame.race.entrants.filter((entrant) => allowed.has(entrant.id));
      currentGame.race.finishOrder = [];
    }
    if (currentGame.ui) currentGame.ui.lastLeaderboardKey = "";
  }

  function buildGrid(weekend, family) {
    const all = allDriverIds(weekend);
    const first = weekend.orders[`${family}3`] || [];
    const second = weekend.orders[`${family}2`] || [];
    const third = weekend.orders[`${family}1`] || [];
    const assembled = [...first.slice(0, 4), ...second.slice(4, 6), ...third.slice(6, 8), ...all];
    const seen = new Set();
    const grid = assembled.filter((id) => all.includes(id) && !seen.has(id) && seen.add(id)).slice(0, all.length);
    weekend.grids[family === "sq" ? "sprint" : "race"] = grid;
    return grid;
  }

  function placeGrid(currentGame, grid) {
    const length = Math.max(1, finite(currentGame.world?.circuit?.length, TRACK_LENGTHS[currentTrackId(currentGame)] || 5800));
    grid.forEach((id, index) => {
      const vehicle = currentGame.vehicleByEntrantId?.get?.(id);
      const entrant = currentGame.race?.entrants?.find?.((candidate) => candidate.id === id);
      if (!vehicle || !entrant) return;
      const progress = ((1 - (12 + index * 8.5) / length) % 1 + 1) % 1;
      const lane = index % 2 === 0 ? -2.25 : 2.25;
      if (id === PLAYER_ID) vehicle.resetTo?.(progress, lane);
      else vehicle.reset?.(progress, lane);
      entrant.progress = progress;
      entrant.previousProgress = progress;
      entrant.nextCheckpoint = progress > 0.8 ? 8 : 0;
    });
    if (currentGame.race?.entrants) {
      const positions = new Map(grid.map((id, index) => [id, index]));
      currentGame.race.entrants.sort((a, b) => finite(positions.get(a.id), 99) - finite(positions.get(b.id), 99));
    }
    if (currentGame.world) currentGame.world.cameraInitialized = false;
  }

  function applyGroup(id, value, locked = false) {
    const group = byId(id);
    if (!group) return;
    for (const button of group.querySelectorAll("[data-value]")) {
      const selected = button.dataset.value === String(value);
      button.classList.toggle("selected", selected);
      button.setAttribute("aria-checked", selected ? "true" : "false");
      if (locked) {
        button.disabled = true;
        button.setAttribute("aria-disabled", "true");
      } else {
        if (id === "livery-options") button.disabled = false;
        button.removeAttribute("aria-disabled");
      }
    }
  }

  function currentCarSetup() {
    try {
      const setup = window.__APEX_INTERFACE_V21__?.getSetup?.();
      return setup && typeof setup === "object" ? clone(setup) : null;
    } catch {
      return null;
    }
  }

  function setSetupControlsLocked(locked) {
    for (const control of document.querySelectorAll('[data-v21-setup="rideHeight"],[data-v21-setup="differential"],[data-v21-reset]')) {
      control.disabled = !!locked;
      control.setAttribute("aria-disabled", locked ? "true" : "false");
    }
    document.documentElement.classList.toggle("apex-v47-parc-ferme", !!locked);
  }

  function applyLockedSetup(weekend, currentGame = runtime.game) {
    const active = !!weekend?.parcFerme?.active;
    const locked = weekend?.parcFerme?.lockedSetup;
    setSetupControlsLocked(active);
    if (!active || !locked || runtime.applyingLockedSetup) return false;
    const api = window.__APEX_INTERFACE_V21__;
    if (typeof api?.setSetup !== "function") return false;
    runtime.applyingLockedSetup = true;
    try {
      api.setSetup(clone(weekend.parcFerme.lockedSetup), {
        persist: false,
        apply: true,
        game: currentGame,
      });
      return true;
    } catch (error) {
      runtime.lastError = String(error?.message || error);
      return false;
    } finally {
      runtime.applyingLockedSetup = false;
    }
  }

  function applyWeekendSettings(weekend) {
    const settings = weekend.parcFerme.active && weekend.parcFerme.lockedSettings
      ? weekend.parcFerme.lockedSettings
      : weekend.settings;
    applyGroup("difficulty-options", settings.difficulty);
    applyGroup("lap-options", settings.totalLaps);
    applyGroup("livery-options", settings.livery, weekend.parcFerme.active);
    applyGroup("driving-options", settings.drivingMode);
    applyGroup("tyre-options", settings.startingTyre);
    applyLockedSetup(weekend);
  }

  function lockParcFerme(weekend, session) {
    if (weekend.parcFerme.active || !["q1", "sq1"].includes(session.id)) return;
    weekend.parcFerme.active = true;
    weekend.parcFerme.lockedAt = session.id;
    weekend.parcFerme.lockedSettings = normalizeSettings(weekend.settings);
    const setup = currentCarSetup();
    weekend.parcFerme.lockedSetup = setup
      ? { rideHeight: setup.rideHeight, differential: setup.differential }
      : null;
    applyLockedSetup(weekend);
    saveStore();
  }

  function forecastFor(weekend, session) {
    return weekend.forecast?.[session.id] || { start: "dry", end: "dry", changeAt: null };
  }

  function setWeather(currentGame, condition, announce = false) {
    const safe = WEATHER[condition] ? condition : "dry";
    currentGame.world?.setWeatherCondition?.(safe);
    currentGame.player?.setTrackCondition?.(safe);
    applyGroup("weather-options", safe);
    if (runtime.session) runtime.session.weather = safe;
    if (announce) currentGame.ui?.showMessage?.(`METEO · ${WEATHER[safe].label}`, safe === "rain" ? "warning" : "info", 1800);
    return safe;
  }

  function availableTyres(weekend, compound) {
    return Math.max(0, finite(weekend.tyres.allocation[compound]) - finite(weekend.tyres.used[compound]));
  }

  function consumeTyre(weekend, compound, reason) {
    if (!TYRES.includes(compound)) return false;
    if (availableTyres(weekend, compound) <= 0) return false;
    weekend.tyres.used[compound] = finite(weekend.tyres.used[compound]) + 1;
    weekend.tyres.history.push({ compound, reason, session: runtime.session?.id || null, at: Date.now() });
    runtime.tyreSetsUsed += 1;
    saveStore();
    return true;
  }

  function weatherTyre(condition) {
    return condition === "rain" ? "wet" : condition === "damp" ? "inter" : null;
  }

  function mandatoryCompound(session, condition) {
    const wet = weatherTyre(condition);
    return wet || session.dryCompound || null;
  }

  function chooseStartTyre(weekend, session, condition) {
    const forced = mandatoryCompound(session, condition);
    const preferred = forced || weekend.settings.startingTyre;
    if (availableTyres(weekend, preferred) > 0) return preferred;
    if (forced) return forced;
    return TYRES.find((compound) => availableTyres(weekend, compound) > 0) || preferred;
  }

  function fitStartTyre(currentGame, weekend, session, condition) {
    const compound = chooseStartTyre(weekend, session, condition);
    const freshSet = consumeTyre(weekend, compound, `${session.id}-start`);
    if (runtime.session) runtime.session.startTyreReused = !freshSet;
    currentGame.player?._v12FitCompound?.(compound);
    if (currentGame.player) {
      const forcedTarget = mandatoryCompound(session, condition);
      const nextCompound = forcedTarget || ["soft", "medium", "hard"]
        .find((candidate) => candidate !== compound && availableTyres(weekend, candidate) > 0)
        || compound;
      currentGame.player.targetCompound = nextCompound;
    }
    const pitState = currentGame.player?.v24GetState?.();
    if (pitState) {
      pitState.compoundHistory = [compound];
      pitState.strategyPenaltyApplied = false;
    }
    return compound;
  }

  function enforcePitRules(currentGame, session) {
    const pitState = currentGame.player?.v24GetState?.();
    if (!pitState) return;
    const gp = session?.kind === "race";
    const wetCompoundUsed = Array.isArray(pitState.compoundHistory)
      && pitState.compoundHistory.some((compound) => ["inter", "wet"].includes(compound));
    const dryRace = !wetCompoundUsed;
    pitState.requiredStops = gp && dryRace && finite(currentGame.race?.totalLaps) >= 3 ? 1 : 0;
    if (!gp) pitState.strategyPenaltyApplied = false;
    document.documentElement.classList.remove("apex-v44-non-race");
  }

  function wrapPitTelemetry(currentGame) {
    const player = currentGame?.player;
    if (!player || player._apexV47PitTelemetryWrapped || typeof player.getStrategyTelemetry !== "function") return false;
    const original = player.getStrategyTelemetry.bind(player);
    player.getStrategyTelemetry = function apexV47StrategyTelemetry(...args) {
      const telemetry = original(...args) || {};
      const session = currentSession();
      if (!session || runtime.weekend?.stage !== "active") return telemetry;
      const history = Array.isArray(telemetry.compoundHistory)
        ? telemetry.compoundHistory
        : Array.isArray(this.__apexV24Pit?.compoundHistory) ? this.__apexV24Pit.compoundHistory : [];
      const wetCompoundUsed = history.some((compound) => ["inter", "wet"].includes(compound));
      const requiredStops = session.kind === "race" && !wetCompoundUsed && finite(currentGame.race?.totalLaps) >= 3 ? 1 : 0;
      if (this.__apexV24Pit) this.__apexV24Pit.requiredStops = requiredStops;
      return { ...telemetry, requiredStops };
    };
    player._apexV47PitTelemetryWrapped = true;
    return true;
  }

  function simulatedWeatherFactor(weekend, session) {
    const forecast = forecastFor(weekend, session);
    if (!forecast.changeAt || forecast.start === forecast.end) return WEATHER[forecast.start].factor;
    const changeAt = clamp(forecast.changeAt, 0, 1);
    return WEATHER[forecast.start].factor * changeAt + WEATHER[forecast.end].factor * (1 - changeAt);
  }

  function simulatedLap(weekend, session, driver, attempt = 0) {
    const length = TRACK_LENGTHS[weekend.trackId] || 5800;
    const sessionFactor = {
      fp1: 1.045, fp2: 1.030, fp3: 1.018,
      q1: 1.010, q2: 1.005, q3: 1,
      sq1: 1.012, sq2: 1.006, sq3: 1,
    }[session.id] || 1;
    const difficulty = driver.id === PLAYER_ID
      ? 1
      : ({ rookie: 1.045, pro: 1, legend: 0.972 }[weekend.settings.difficulty] || 1);
    const trackEvolution = Math.max(0.982, 1 - attempt * (session.kind === "qualifying" ? 0.0045 : 0.0025));
    const jitter = 0.987 + stableNoise(`${weekend.id}:${session.id}:${driver.id}:lap:${attempt}`) * 0.026;
    return Math.max(30000, Math.round(length / 69.5 * 1000 * sessionFactor * simulatedWeatherFactor(weekend, session) * difficulty * jitter * trackEvolution / clamp(driver.skill, 0.82, 1.12)));
  }

  function simulatedBestLap(weekend, session, driver) {
    const attempts = session.kind === "qualifying" ? 4 : 3;
    return Math.min(...Array.from({ length: attempts }, (_, attempt) => simulatedLap(weekend, session, driver, attempt)));
  }

  function previousRank(weekend, driverId) {
    for (const sessionId of [...weekend.completedSessions].reverse()) {
      const row = weekend.results[sessionId]?.find((candidate) => candidate.id === driverId);
      if (row) return row.rank;
    }
    return weekend.drivers.find((driver) => driver.id === driverId)?.seed ?? 99;
  }

  function timedResults(currentGame, weekend, session, participantIds, explicitSimulation = false) {
    const entrants = new Map((currentGame.race?.entrants || []).map((entrant) => [entrant.id, entrant]));
    const drivers = new Map(weekend.drivers.map((driver) => [driver.id, driver]));
    const rows = participantIds.map((id) => {
      const driver = drivers.get(id) || { id, name: id, skill: 0.96, seed: 99 };
      const entrant = entrants.get(id);
      const actual = explicitSimulation ? 0 : finite(entrant?.bestLapMs, 0);
      const maySimulate = explicitSimulation || id !== PLAYER_ID;
      const lapTimes = Array.isArray(entrant?.lapTimes)
        ? entrant.lapTimes.filter((time) => Number.isFinite(time) && time > 1000)
        : [];
      const average = lapTimes.length ? lapTimes.reduce((sum, time) => sum + time, 0) / lapTimes.length : 0;
      const spread = average && lapTimes.length > 1
        ? Math.max(...lapTimes.map((time) => Math.abs(time - average))) / average
        : null;
      const timeMs = actual > 1000 ? Math.round(actual) : maySimulate ? simulatedBestLap(weekend, session, driver) : null;
      return {
        id,
        name: driver.name,
        timeMs,
        bestLapMs: timeMs,
        laps: explicitSimulation ? (session.kind === "qualifying" ? 4 : 3) : Math.max(0, Math.round(finite(entrant?.completedLaps, 0))),
        cleanLaps: explicitSimulation ? (session.kind === "qualifying" ? 3 : 2) : lapTimes.length,
        consistency: explicitSimulation ? 0.018 + stableNoise(`${weekend.id}:${session.id}:${id}:consistency`) * 0.024 : spread,
        simulated: explicitSimulation || !(actual > 1000) && id !== PLAYER_ID,
        previousRank: previousRank(weekend, id),
        seed: driver.seed,
      };
    });
    rows.sort((a, b) => {
      const aValid = Number.isFinite(a.timeMs);
      const bValid = Number.isFinite(b.timeMs);
      if (aValid !== bValid) return aValid ? -1 : 1;
      if (aValid && a.timeMs !== b.timeMs) return a.timeMs - b.timeMs;
      return a.previousRank - b.previousRank || a.seed - b.seed || a.id.localeCompare(b.id);
    });
    return rows.map((row, index) => ({ ...row, rank: index + 1, status: resultStatus(session, row, index + 1) }));
  }

  function resultStatus(session, row, rank) {
    if (!Number.isFinite(row.timeMs)) return "AUCUN TEMPS";
    if (session.kind === "practice") return row.simulated ? "SIMULE" : "CLASSE";
    if (["q1", "sq1"].includes(session.id)) return rank <= 6 ? `QUALIFIE ${session.id === "q1" ? "Q2" : "SQ2"}` : "ELIMINE";
    if (["q2", "sq2"].includes(session.id)) return rank <= 4 ? `QUALIFIE ${session.id === "q2" ? "Q3" : "SQ3"}` : "ELIMINE";
    if (["q3", "sq3"].includes(session.id)) return rank === 1 ? "POLE POSITION" : "GRILLE";
    return row.simulated ? "SIMULE" : "CLASSE";
  }

  function simulatedRaceResults(weekend, session, participantIds) {
    const drivers = new Map(weekend.drivers.map((driver) => [driver.id, driver]));
    const grid = session.kind === "sprint" ? weekend.grids.sprint : weekend.grids.race;
    const laps = session.kind === "sprint" ? sprintLaps(weekend) : weekend.settings.totalLaps;
    const aiDifficulty = { rookie: -0.045, pro: 0, legend: 0.03 }[weekend.settings.difficulty] || 0;
    const rows = participantIds.map((id) => {
      const driver = drivers.get(id) || { id, name: id, skill: 0.96, seed: 99 };
      const gridIndex = Math.max(0, grid.indexOf(id));
      const noise = stableNoise(`${weekend.id}:${session.id}:${id}:race`);
      const lap = simulatedBestLap(weekend, session, driver);
      return {
        id,
        name: driver.name,
        score: clamp(driver.skill, 0.82, 1.12) + (driver.id === PLAYER_ID ? 0 : aiDifficulty) + (7 - gridIndex) * 0.0035 + (noise - 0.5) * 0.035,
        timeMs: Math.round(lap * laps * (1.003 + noise * 0.018)),
        bestLapMs: Math.round(lap * (0.985 + noise * 0.012)),
        laps,
        simulated: true,
      };
    }).sort((a, b) => b.score - a.score);
    const points = session.kind === "sprint" ? SPRINT_POINTS : GRAND_PRIX_POINTS;
    return rows.map((row, index) => ({
      ...row,
      rank: index + 1,
      points: points[index] || 0,
      status: "SIMULE",
    }));
  }

  function realRaceResults(currentGame, session) {
    const standings = currentGame.race?.getStandings?.() || [];
    const points = session.kind === "sprint" ? SPRINT_POINTS : GRAND_PRIX_POINTS;
    const leaderLaps = Math.max(0, ...standings.map((entrant) => finite(entrant.completedLaps, 0)));
    const classificationLaps = leaderLaps > 0 ? Math.max(1, Math.floor(leaderLaps * 0.9)) : Infinity;
    return standings.map((entrant, index) => ({
      id: entrant.id,
      name: entrant.name,
      rank: index + 1,
      timeMs: Number.isFinite(entrant.finishTimeMs) ? Math.round(entrant.finishTimeMs) : null,
      bestLapMs: Number.isFinite(entrant.bestLapMs) ? Math.round(entrant.bestLapMs) : null,
      laps: Math.max(0, Math.round(finite(entrant.completedLaps, 0))),
      status: entrant.finished ? "ARRIVEE" : entrant.completedLaps >= classificationLaps ? "CLASSE" : entrant.completedLaps > 0 ? "DNF" : "DNS",
      simulated: false,
      points: entrant.finished || entrant.completedLaps >= classificationLaps ? points[index] || 0 : 0,
    }));
  }

  function completePracticeProgram(weekend, session, rows) {
    const program = practiceProgramFor(weekend, session);
    if (!program) return null;
    const player = rows.find((row) => row.id === PLAYER_ID);
    const validLap = Number.isFinite(player?.timeMs) && player.timeMs > 1000;
    const requiredLaps = ["race-strategy", "sprint-preparation"].includes(program.id) ? 3 : 2;
    const completedLaps = player?.simulated
      ? requiredLaps
      : Math.max(0, Math.round(finite(player?.laps, 0)));
    const pitCompleted = player?.simulated || finite(runtime.session?.lastPitStops) > finite(runtime.session?.initialPitStops);
    let score = validLap ? 48 : 12;
    score += Math.min(24, completedLaps * 8);
    score += Math.max(0, 9 - finite(player?.rank, 8)) * 2;
    if (Number.isFinite(player?.consistency)) score += player.consistency <= 0.025 ? 14 : player.consistency <= 0.045 ? 8 : 2;
    if (finite(player?.cleanLaps) >= Math.min(requiredLaps, 2)) score += 6;
    if (program.id === "race-strategy" || program.id === "sprint-preparation") score += pitCompleted ? 10 : 0;
    if (player?.simulated) score = 74 + Math.round(stableNoise(`${weekend.id}:${session.id}:program`) * 20);
    score = clamp(Math.round(score), 0, 100);
    const grade = score >= 90 ? "VIOLET" : score >= 72 ? "VERT" : "BRONZE";
    const result = {
      id: program.id,
      label: program.label,
      objective: program.objective,
      score,
      grade,
      validLap,
      completedLaps,
      pitCompleted,
      completedAt: Date.now(),
    };
    weekend.practicePrograms[session.id] = result;
    return result;
  }

  function applyResults(weekend, session, rows) {
    const normalizedRows = rows.map((row, index) => normalizeResult({ ...row, rank: index + 1 }, index)).filter(Boolean);
    const practiceResult = completePracticeProgram(weekend, session, normalizedRows);
    if (practiceResult) {
      const player = normalizedRows.find((row) => row.id === PLAYER_ID);
      if (player) player.status = `PROGRAMME ${practiceResult.grade} · ${practiceResult.score}%`;
    }
    weekend.results[session.id] = normalizedRows;
    if (!weekend.completedSessions.includes(session.id)) weekend.completedSessions.push(session.id);
    if (["q1", "q2", "q3", "sq1", "sq2", "sq3"].includes(session.id)) {
      weekend.orders[session.id] = rows.map((row) => row.id);
    }
    if (session.id === "sq3") buildGrid(weekend, "sq");
    if (session.id === "q3") buildGrid(weekend, "q");
    if (session.kind === "sprint" || session.kind === "race") {
      const key = session.kind === "sprint" ? "sprint" : "race";
      weekend.points[key] = Object.fromEntries(rows.map((row) => [row.id, finite(row.points, 0)]));
    }
    if (session.kind === "sprint" || session.kind === "race") {
      weekend.parcFerme.active = false;
      weekend.parcFerme.lockedAt = null;
      weekend.parcFerme.lockedSettings = null;
      weekend.parcFerme.lockedSetup = null;
      setSetupControlsLocked(false);
    }
    const schedule = sessionsFor(weekend.format);
    weekend.currentSessionId = session.id;
    weekend.nextIndex = Math.min(schedule.length, schedule.findIndex((candidate) => candidate.id === session.id) + 1);
    weekend.stage = weekend.nextIndex >= schedule.length ? "complete" : "hub";
    weekend.interruptedSessionId = null;
    runtime.session = null;
    saveStore();
    return weekend.results[session.id];
  }

  function installStyles() {
    if (byId("apex-v47-weekend-style")) return;
    const style = document.createElement("style");
    style.id = "apex-v47-weekend-style";
    style.textContent = `
      #apex-v44-mode-selector{display:none!important}
      #apex-v47-format-selector{margin:13px 0;padding:13px;border:1px solid rgba(90,222,255,.28);background:linear-gradient(145deg,rgba(4,15,25,.94),rgba(8,23,36,.9));box-shadow:inset 0 1px rgba(255,255,255,.04)}
      #apex-v47-format-selector>span{display:block;margin-bottom:9px;color:#7f9aa8;font:900 8px/1.2 Inter,Arial,sans-serif;letter-spacing:.18em}
      .apex-v47-format-buttons{display:grid;grid-template-columns:repeat(4,1fr);gap:6px}
      .apex-v47-format-buttons button{min-height:42px;padding:7px;border:1px solid rgba(132,189,215,.24);background:#0b1a27;color:#afc2cc;font:900 8px/1.2 Inter,Arial,sans-serif;letter-spacing:.09em;cursor:pointer}
      .apex-v47-format-buttons button:hover,.apex-v47-format-buttons button:focus-visible{border-color:#25d9ff;color:#eaffff}
      .apex-v47-format-buttons button.selected{border-color:#25d9ff;background:linear-gradient(110deg,#25d9ff,#1684ff);color:#031018;box-shadow:0 0 22px rgba(37,217,255,.2)}
      .apex-v47-format-buttons button:disabled{opacity:.36;cursor:not-allowed}
      #apex-v47-format-status{display:block;margin-top:8px;color:#7f98a5;font:750 7px/1.5 Inter,Arial,sans-serif;letter-spacing:.06em}
      #apex-v47-weekend-hub{position:fixed;z-index:30000;inset:0;display:none;place-items:center;padding:clamp(10px,2.6vw,38px);overflow:auto;background:radial-gradient(circle at 72% 25%,rgba(37,217,255,.14),transparent 30%),linear-gradient(135deg,rgba(2,8,14,.985),rgba(4,14,24,.97));color:#edfaff}
      #apex-v47-weekend-hub.is-visible{display:grid}
      .apex-v47-hub-card{width:min(1180px,96vw);max-height:94vh;overflow:auto;border:1px solid rgba(79,218,255,.31);background:linear-gradient(145deg,rgba(6,19,31,.98),rgba(3,10,17,.98));box-shadow:0 35px 100px rgba(0,0,0,.56),inset 0 1px rgba(255,255,255,.04)}
      .apex-v47-hub-head{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:18px;padding:22px 24px 17px;border-bottom:1px solid rgba(124,198,230,.16)}
      .apex-v47-kicker{display:block;color:#25d9ff;font:900 8px/1 Inter,Arial,sans-serif;letter-spacing:.22em}
      .apex-v47-hub-head h2{margin:7px 0 0;font:italic 900 clamp(30px,4vw,58px)/.9 Impact,Haettenschweiler,sans-serif;letter-spacing:.015em}
      .apex-v47-next{align-self:center;padding:10px 13px;border-left:2px solid #25d9ff;background:rgba(37,217,255,.07);text-align:right}
      .apex-v47-next span{display:block;color:#718a98;font:850 7px/1 Inter,Arial,sans-serif;letter-spacing:.14em}.apex-v47-next strong{display:block;margin-top:5px;color:#ddfaff;font:900 15px/1 Inter,Arial,sans-serif}.apex-v47-next small{display:block;margin-top:5px;color:#6f8996;font:800 6px/1.35 Inter,Arial,sans-serif;letter-spacing:.08em}
      #apex-v47-progress{display:grid;grid-template-columns:repeat(var(--v47-count,7),minmax(56px,1fr));gap:4px;padding:12px 24px;overflow-x:auto;border-bottom:1px solid rgba(124,198,230,.12)}
      #apex-v47-progress span{min-width:55px;padding:7px 5px;border:1px solid rgba(125,182,207,.16);background:rgba(255,255,255,.025);color:#637c89;text-align:center;font:900 7px/1 Inter,Arial,sans-serif;letter-spacing:.08em}
      #apex-v47-progress span small,#apex-v47-progress span b{display:block}#apex-v47-progress span small{margin-bottom:4px;color:#526b78;font-size:5px}#apex-v47-progress span b{font-size:8px}
      #apex-v47-progress span.done{border-color:rgba(55,237,154,.35);color:#9ef4c8;background:rgba(55,237,154,.07)}#apex-v47-progress span.current{border-color:#25d9ff;color:#04131d;background:#25d9ff}
      .apex-v47-hub-grid{display:grid;grid-template-columns:minmax(0,1.35fr) minmax(280px,.65fr);gap:13px;padding:15px 24px}
      .apex-v47-panel{border:1px solid rgba(127,192,221,.14);background:rgba(255,255,255,.025)}
      .apex-v47-panel-title{padding:10px 12px;border-bottom:1px solid rgba(127,192,221,.12);color:#87a1ae;font:900 7px/1 Inter,Arial,sans-serif;letter-spacing:.16em}
      #apex-v47-results{max-height:315px;overflow:auto}.apex-v47-result{display:grid;grid-template-columns:29px 4px minmax(0,1fr) auto;align-items:center;gap:9px;min-height:37px;padding:5px 11px;border-bottom:1px solid rgba(125,185,211,.08);color:#aabdc7;font:800 8px/1.2 Inter,Arial,sans-serif}
      .apex-v47-result.player{color:#effdff;background:rgba(37,217,255,.065)}.apex-v47-result.no-time{color:#ff98a4}.apex-v47-result i{height:20px;background:var(--driver);box-shadow:0 0 10px color-mix(in srgb,var(--driver) 45%,transparent)}.apex-v47-result b{text-align:right;color:#d9e8ee;font-size:8px}.apex-v47-result b small{display:block;margin-top:3px;color:#647e8b;font-size:6px;letter-spacing:.08em}
      .apex-v47-side{display:grid;gap:9px}.apex-v47-info{padding:12px}.apex-v47-info strong{display:block;color:#eefcff;font:900 10px/1.2 Inter,Arial,sans-serif}.apex-v47-info span{display:block;margin-top:5px;color:#718b98;font:750 7px/1.45 Inter,Arial,sans-serif;letter-spacing:.07em}
      .apex-v47-weather{display:grid;grid-template-columns:1fr auto;gap:8px;align-items:center}.apex-v47-weather b{color:#25d9ff;font-size:12px}.apex-v47-program-score{display:block!important;margin-top:8px!important;color:#37ed9a!important;font-size:9px!important}
      #apex-v47-tyres{display:grid;grid-template-columns:repeat(5,1fr);gap:4px;margin-top:10px}.apex-v47-tyre{padding:7px 3px;border:1px solid rgba(132,188,213,.13);text-align:center}.apex-v47-tyre b{display:block;font-size:8px}.apex-v47-tyre small{display:block;margin-top:3px;color:#718996;font-size:6px}
      .apex-v47-hub-actions{display:grid;grid-template-columns:minmax(190px,1.2fr) minmax(150px,.8fr) auto auto;gap:7px;padding:0 24px 22px}.apex-v47-hub-actions button{min-height:45px;padding:0 14px;border:1px solid rgba(126,191,220,.23);background:#0c1c29;color:#c9dce4;font:900 8px/1 Inter,Arial,sans-serif;letter-spacing:.1em;cursor:pointer}.apex-v47-hub-actions button:hover,.apex-v47-hub-actions button:focus-visible{border-color:#25d9ff}.apex-v47-hub-actions .primary{border-color:#25d9ff;background:linear-gradient(110deg,#25d9ff,#1684ff);color:#031018}.apex-v47-hub-actions button:disabled{opacity:.38;cursor:not-allowed}.apex-v47-hub-actions .danger{color:#ff8d99;border-color:rgba(255,89,107,.35)}
      #apex-v47-session-hud{position:absolute;z-index:25;top:13px;left:50%;transform:translateX(-50%);display:none;min-width:190px;padding:8px 13px;border:1px solid rgba(37,217,255,.55);background:rgba(3,13,21,.9);color:#e9fcff;text-align:center;font:900 10px/1 Inter,Arial,sans-serif;letter-spacing:.12em;box-shadow:0 12px 32px rgba(0,0,0,.35)}#apex-v47-session-hud.visible{display:block}#apex-v47-session-hud small{display:block;margin-top:4px;color:#25d9ff;font-size:8px}
      #apex-v47-end-session{position:absolute;z-index:24;top:64px;left:50%;transform:translateX(-50%);display:none;min-height:29px;padding:0 10px;border:1px solid rgba(130,190,216,.22);background:rgba(4,15,24,.82);color:#8da5b1;font:850 6px/1 Inter,Arial,sans-serif;letter-spacing:.09em;cursor:pointer}#apex-v47-end-session.visible{display:block}#apex-v47-end-session:hover{border-color:#25d9ff;color:#eaffff}
      @media(max-width:760px){.apex-v47-format-buttons{grid-template-columns:1fr}.apex-v47-hub-head{grid-template-columns:1fr}.apex-v47-next{text-align:left}.apex-v47-hub-grid{grid-template-columns:1fr;padding:10px}.apex-v47-hub-actions{grid-template-columns:1fr 1fr;padding:0 10px 12px}.apex-v47-hub-head,#apex-v47-progress{padding-left:12px;padding-right:12px}.apex-v47-result{grid-template-columns:25px 3px minmax(0,1fr) auto}}
      @media(max-width:470px){.apex-v47-hub-actions{grid-template-columns:1fr}.apex-v47-result{font-size:7px}.apex-v47-hub-card{width:98vw}.apex-v47-hub-head h2{font-size:30px}}
      @media(prefers-reduced-motion:reduce){#apex-v47-weekend-hub *,#apex-v47-format-selector *{animation:none!important;transition:none!important}}
    `;
    document.head.append(style);
  }

  function ensureFormatSelector() {
    let selector = byId("apex-v47-format-selector");
    if (!selector) {
      const host = document.querySelector(".v30-selection-panel") || document.querySelector("#menu-screen .menu-card");
      if (!host) return false;
      selector = document.createElement("section");
      selector.id = "apex-v47-format-selector";
      selector.setAttribute("aria-label", "Format du week-end");
      selector.innerHTML = `
        <span>FORMAT DU GRAND PRIX</span>
        <div class="apex-v47-format-buttons" role="radiogroup" aria-label="Choisir le format">
          <button type="button" data-v47-format="authentic" role="radio">AUTHENTIQUE 2026</button>
          <button type="button" data-v47-format="standard" role="radio">STANDARD</button>
          <button type="button" data-v47-format="sprint" role="radio">SPRINT 2026</button>
          <button type="button" data-v47-format="quick" role="radio">COURSE RAPIDE</button>
        </div>
        <small id="apex-v47-format-status" role="status" aria-live="polite"></small>
      `;
      const legacy = byId("apex-v44-mode-selector");
      if (legacy?.parentNode === host) host.insertBefore(selector, legacy);
      else host.append(selector);
      selector.addEventListener("click", (event) => {
        const button = event.target.closest("[data-v47-format]");
        if (button && !button.disabled) setFormat(button.dataset.v47Format);
      });
    }
    syncFormatSelector();
    return true;
  }

  function setFormat(format) {
    const safe = FORMATS[format] ? format : "authentic";
    runtime.store.preferences.format = safe;
    saveStore();
    syncFormatSelector();
    return safe;
  }

  function setStartingTyre(compound) {
    const safe = String(compound || "").toLowerCase();
    if (!runtime.weekend || !TYRES.includes(safe) || runtime.weekend.stage === "active") return false;
    runtime.weekend.settings.startingTyre = safe;
    applyGroup("tyre-options", safe);
    saveStore();
    showHub(runtime.weekend);
    return true;
  }

  function syncFormatSelector() {
    const selector = byId("apex-v47-format-selector");
    if (!selector) return;
    const trackId = currentTrackId() || window.__APEX_UI_V30__?.report?.()?.selected || "spa";
    const format = selectedFormat();
    const saved = runtime.store.weekends?.[trackId];
    const savedActive = !!saved && saved.stage !== "complete";
    for (const button of selector.querySelectorAll("[data-v47-format]")) {
      const sprintUnavailable = button.dataset.v47Format === "sprint" && trackId !== "silverstone";
      button.disabled = sprintUnavailable || savedActive;
      const selected = button.dataset.v47Format === format;
      button.classList.toggle("selected", selected);
      button.setAttribute("aria-checked", selected ? "true" : "false");
      button.title = sprintUnavailable
        ? "Le Sprint 2026 est disponible a Silverstone."
        : savedActive
          ? "Termine ou abandonne le week-end en cours avant de changer de format."
          : "";
    }
    const status = byId("apex-v47-format-status");
    if (status) {
      status.textContent = saved && saved.stage !== "complete"
        ? `SAUVEGARDE ${TRACK_NAMES[trackId]} · ${FORMATS[saved.format].label} · PROCHAINE SESSION ${sessionsFor(saved.format)[saved.nextIndex]?.short || "TERMINE"}`
        : format === "sprint" && trackId !== "silverstone"
          ? "Le format Sprint 2026 est reserve a Silverstone. Les autres circuits utilisent le format standard."
          : `${FORMATS[format].label} · progression et resultats sauvegardes automatiquement.`;
    }
    const resolvedFormat = formatForTrack(trackId, format);
    const count = resolvedFormat === "quick" ? 1 : resolvedFormat === "sprint" ? 9 : 7;
    const metrics = document.querySelectorAll(".v46-metric strong");
    if (metrics[2]) metrics[2].textContent = String(count).padStart(2, "0");
  }

  function ensureHub() {
    if (byId("apex-v47-weekend-hub")) return;
    const hub = document.createElement("section");
    hub.id = "apex-v47-weekend-hub";
    hub.setAttribute("role", "dialog");
    hub.setAttribute("aria-modal", "true");
    hub.setAttribute("aria-labelledby", "apex-v47-hub-title");
    hub.innerHTML = `
      <div class="apex-v47-hub-card">
        <header class="apex-v47-hub-head">
          <div><span id="apex-v47-hub-kicker" class="apex-v47-kicker">WEEK-END V47</span><h2 id="apex-v47-hub-title">CENTRE DE COURSE</h2></div>
          <div class="apex-v47-next"><span>PROCHAINE SESSION</span><strong id="apex-v47-next-session">FP1</strong><small id="apex-v47-next-timing"></small></div>
        </header>
        <div id="apex-v47-progress" aria-label="Progression du week-end"></div>
        <div class="apex-v47-hub-grid">
          <section class="apex-v47-panel"><div class="apex-v47-panel-title" id="apex-v47-results-title">ETAT DU WEEK-END</div><div id="apex-v47-results"></div></section>
          <aside class="apex-v47-side">
            <div class="apex-v47-panel apex-v47-info"><div class="apex-v47-weather"><div><strong>PREVISION METEO</strong><span id="apex-v47-weather-copy">PISTE SECHE</span></div><b id="apex-v47-weather-icon">SEC</b></div></div>
            <div class="apex-v47-panel apex-v47-info"><strong>PROGRAMME D'ESSAIS</strong><span id="apex-v47-practice-program">Aucun programme pour cette session</span><span id="apex-v47-practice-score" class="apex-v47-program-score"></span></div>
            <div class="apex-v47-panel apex-v47-info"><strong>ALLOCATION PNEUS</strong><span>Jeux neufs encore disponibles</span><div id="apex-v47-tyres"></div></div>
            <div class="apex-v47-panel apex-v47-info"><strong>PARC FERME</strong><span id="apex-v47-parc-ferme">OUVERT · reglages autorises avant les qualifications</span></div>
          </aside>
        </div>
        <div class="apex-v47-hub-actions">
          <button id="apex-v47-participate" class="primary" type="button">PARTICIPER</button>
          <button id="apex-v47-simulate" type="button">SIMULER</button>
          <button id="apex-v47-save-quit" type="button">SAUVEGARDER ET QUITTER</button>
          <button id="apex-v47-abandon" class="danger" type="button">ABANDONNER</button>
        </div>
      </div>
    `;
    document.body.append(hub);
    byId("apex-v47-participate").addEventListener("click", () => participate());
    byId("apex-v47-simulate").addEventListener("click", () => simulateNext());
    byId("apex-v47-save-quit").addEventListener("click", () => {
      saveStore();
      (runtime.game || game())?.returnToMenu?.();
    });
    byId("apex-v47-abandon").addEventListener("click", () => abandonWeekend());
  }

  function ensureSessionHud() {
    const hud = byId("hud");
    if (!hud) return;
    if (!byId("apex-v47-session-hud")) {
      const badge = document.createElement("div");
      badge.id = "apex-v47-session-hud";
      badge.setAttribute("role", "status");
      badge.setAttribute("aria-live", "polite");
      hud.append(badge);
    }
    if (!byId("apex-v47-end-session")) {
      const button = document.createElement("button");
      button.id = "apex-v47-end-session";
      button.type = "button";
      button.textContent = "TERMINER LA SESSION";
      button.addEventListener("click", () => {
        const session = currentSession();
        if (session && ["practice", "qualifying"].includes(session.kind) && confirm("Terminer maintenant cette session ?")) finishTimedSession(runtime.game || game(), session);
      });
      hud.append(button);
    }
  }

  function scheduleMarkup(weekend) {
    const completed = new Set(weekend.completedSessions);
    const schedule = sessionsFor(weekend.format);
    return schedule.map((session, index) => {
      const className = completed.has(session.id) ? "done" : index === weekend.nextIndex ? "current" : "";
      return `<span class="${className}"><small>${session.day}</small><b>${session.short}</b></span>`;
    }).join("");
  }

  function resultRowsMarkup(weekend) {
    const previousId = weekend.completedSessions.at(-1);
    const rows = previousId ? weekend.results[previousId] || [] : [];
    const previousSession = previousId
      ? sessionsFor(weekend.format).find((session) => session.id === previousId)
      : null;
    if (!rows.length) {
      const message = weekend.interruptedSessionId
        ? `La session ${weekend.interruptedSessionId.toUpperCase()} a ete interrompue. Elle sera recommencee proprement.`
        : "Le week-end est pret. Choisis Participer pour prendre la piste ou Simuler pour calculer la session.";
      return `<div class="apex-v47-info"><strong>PRET A COURIR</strong><span>${escapeHtml(message)}</span></div>`;
    }
    return rows.map((row) => {
      const driverIndex = Math.max(0, weekend.drivers.findIndex((driver) => driver.id === row.id));
      const raceLike = ["sprint", "race"].includes(previousSession?.kind);
      const noTime = raceLike ? !Number.isFinite(row.timeMs) : !Number.isFinite(row.bestLapMs) && !Number.isFinite(row.timeMs);
      const display = raceLike
        ? Number.isFinite(row.timeMs) ? formatLap(row.timeMs) : row.status || "NON CLASSE"
        : Number.isFinite(row.bestLapMs) ? formatLap(row.bestLapMs) : Number.isFinite(row.timeMs) ? formatLap(row.timeMs) : "AUCUN TEMPS";
      return `<div class="apex-v47-result ${row.id === PLAYER_ID ? "player" : ""} ${noTime ? "no-time" : ""}">
        <strong>${row.rank}</strong><i style="--driver:${DRIVER_COLORS[driverIndex % DRIVER_COLORS.length]}"></i>
        <span>${escapeHtml(row.name)}</span><b>${display}<small>${escapeHtml(row.status)}${row.points ? ` · ${row.points} PTS` : ""}</small></b>
      </div>`;
    }).join("");
  }

  function showHub(weekend = runtime.weekend) {
    if (!weekend) return false;
    ensureHub();
    ensureSessionHud();
    const schedule = sessionsFor(weekend.format);
    const next = schedule[weekend.nextIndex] || null;
    const complete = weekend.stage === "complete" || !next;
    const hub = byId("apex-v47-weekend-hub");
    byId("hud")?.classList.remove("is-visible");
    byId("pause-screen")?.classList.remove("is-visible");
    byId("finish-screen")?.classList.remove("is-visible");
    hub?.classList.add("is-visible");
    document.documentElement.classList.add("apex-v47-hub-open");
    byId("apex-v47-hub-kicker").textContent = `${FORMATS[weekend.format].label} · ${TRACK_NAMES[weekend.trackId]}`;
    byId("apex-v47-hub-title").textContent = complete ? "WEEK-END TERMINE" : "CENTRE DE COURSE";
    byId("apex-v47-next-session").textContent = complete ? "TERMINE" : `${next.short} · ${next.label}`;
    byId("apex-v47-next-timing").textContent = complete ? "" : sessionDescription(weekend, next);
    const progress = byId("apex-v47-progress");
    progress.style.setProperty("--v47-count", String(schedule.length));
    progress.innerHTML = scheduleMarkup(weekend);
    const previous = weekend.completedSessions.at(-1);
    byId("apex-v47-results-title").textContent = previous ? `RESULTATS · ${previous.toUpperCase()}` : "ETAT DU WEEK-END";
    byId("apex-v47-results").innerHTML = resultRowsMarkup(weekend);
    const forecast = next ? forecastFor(weekend, next) : { start: "dry", end: "dry", changeAt: null };
    const weatherCopy = forecast.start === forecast.end
      ? `Conditions ${WEATHER[forecast.start].label.toLowerCase()} durant la session`
      : `${WEATHER[forecast.start].label} puis ${WEATHER[forecast.end].label} en cours de session`;
    byId("apex-v47-weather-copy").textContent = weatherCopy;
    byId("apex-v47-weather-icon").textContent = WEATHER[forecast.start].label;
    const nextProgram = next ? practiceProgramFor(weekend, next) : null;
    const lastProgram = previous ? weekend.practicePrograms?.[previous] : null;
    byId("apex-v47-practice-program").textContent = nextProgram
      ? `${nextProgram.label} · ${nextProgram.objective}`
      : lastProgram
        ? `${lastProgram.label} termine`
        : "Aucun programme pour cette session";
    byId("apex-v47-practice-score").textContent = lastProgram
      ? `SCORE ${lastProgram.score}% · ${lastProgram.grade}`
      : nextProgram ? "OBJECTIF ACTIF" : "";
    byId("apex-v47-tyres").innerHTML = TYRES.map((compound) => `<div class="apex-v47-tyre"><b>${TYRE_LABELS[compound]}</b><small>${availableTyres(weekend, compound)} / ${weekend.tyres.allocation[compound]}</small></div>`).join("");
    byId("apex-v47-parc-ferme").textContent = weekend.parcFerme.active
      ? `ACTIF DEPUIS ${String(weekend.parcFerme.lockedAt || "Q1").toUpperCase()} · hauteur et differentiel verrouilles · aileron avant, freins et pneus ajustables`
      : "OUVERT · configuration autorisee avant le debut des qualifications";
    applyLockedSetup(weekend);
    const participants = next ? qualificationParticipants(weekend, next) : [];
    const canDrive = next && (next.kind === "race" || next.kind === "sprint" || participants.includes(PLAYER_ID));
    const participateButton = byId("apex-v47-participate");
    participateButton.disabled = !complete && !canDrive;
    participateButton.textContent = complete ? "NOUVEAU WEEK-END" : canDrive ? `PARTICIPER A ${next.short}` : `${next.short} · PILOTE ELIMINE`;
    const simulateButton = byId("apex-v47-simulate");
    simulateButton.hidden = complete;
    simulateButton.disabled = complete;
    simulateButton.textContent = next ? `SIMULER ${next.short}` : "SIMULER";
    if (weekend.completedSessions.length) runtime.game?.audio?.uiCue?.("finish");
    const focusTarget = participateButton.disabled && !simulateButton.hidden ? simulateButton : participateButton;
    setTimeout(() => focusTarget.focus?.({ preventScroll: true }), 50);
    refreshIdentity();
    return true;
  }

  function hideHub() {
    byId("apex-v47-weekend-hub")?.classList.remove("is-visible");
    document.documentElement.classList.remove("apex-v47-hub-open");
  }

  function currentSession() {
    if (!runtime.weekend || !runtime.session) return null;
    return sessionsFor(runtime.weekend.format).find((session) => session.id === runtime.session.id) || null;
  }

  function updateSessionHud(currentGame) {
    const session = currentSession();
    const badge = byId("apex-v47-session-hud");
    const end = byId("apex-v47-end-session");
    if (!session || runtime.weekend?.stage !== "active") {
      badge?.classList.remove("visible");
      end?.classList.remove("visible");
      return;
    }
    badge?.classList.add("visible");
    if (session.kind === "practice" || session.kind === "qualifying") {
      const remaining = Math.max(0, session.duration - runtime.session.elapsed);
      badge.innerHTML = `${session.short}<small>${runtime.session.checkered ? "DRAPEAU A DAMIER" : formatClock(remaining)} · FORMAT CONDENSE · ${WEATHER[runtime.session.weather].label}</small>`;
      end?.classList.add("visible");
    } else {
      const laps = session.kind === "sprint" ? sprintLaps(runtime.weekend) : runtime.weekend.settings.totalLaps;
      badge.innerHTML = `${session.short}<small>${laps} TOURS · ${WEATHER[runtime.session.weather].label}</small>`;
      end?.classList.remove("visible");
    }
    const raceState = byId("race-state");
    if (raceState && session.kind !== "race") raceState.textContent = session.short;
  }

  function refreshIdentity() {
    const weekend = runtime.weekend;
    const session = currentSession();
    document.title = weekend
      ? `APEX FORMULA 2026 — ${TRACK_NAMES[weekend.trackId]} · ${session?.short || FORMATS[weekend.format].label} · V48`
      : "APEX FORMULA 2026 — V48 APPLICATION";
    const label = document.querySelector(".runtime-build-label");
    if (label) {
      label.hidden = false;
      label.textContent = `APEX V48 · APPLICATION WINDOWS · ${weekend ? FORMATS[weekend.format].label : "WEEK-END PRO"} · 5 CIRCUITS`;
    }
    const footer = document.querySelector("#v30-footer .v30-footer-build");
    if (footer) footer.innerHTML = `APEX FORMULA · <span class="v46-footer-version">WEEK-END V48</span> · APPLICATION HORS LIGNE`;
  }

  function configureTimedSession(currentGame, session, participants) {
    pruneParticipants(currentGame, participants);
    currentGame.race.totalLaps = 99;
    currentGame.finishDelay = null;
    currentGame.sequenceElapsed = 0;
    currentGame.lastLightCount = 0;
    currentGame.world?.circuit?.setStartLights?.(0);
    currentGame.ui?.setStartLights?.(0, true);
    currentGame.race.startRace?.(currentGame.simulationTimeMs);
    if (currentGame.race.phase !== "racing") {
      currentGame.race.phase = "racing";
      currentGame.race.raceStartMs = currentGame.simulationTimeMs;
    }
  }

  function configureRaceSession(currentGame, weekend, session) {
    const laps = session.kind === "sprint" ? sprintLaps(weekend) : weekend.settings.totalLaps;
    currentGame.race.totalLaps = laps;
    const all = allDriverIds(weekend);
    const grid = session.kind === "sprint"
      ? (weekend.grids.sprint.length === all.length ? weekend.grids.sprint : all)
      : (weekend.grids.race.length === all.length ? weekend.grids.race : all);
    placeGrid(currentGame, grid);
  }

  function configureLiveSession(currentGame, weekend, session) {
    captureDrivers(currentGame, weekend);
    const participants = qualificationParticipants(weekend, session);
    lockParcFerme(weekend, session);
    applyWeekendSettings(weekend);
    const forecast = forecastFor(weekend, session);
    runtime.session = {
      id: session.id,
      elapsed: 0,
      checkered: false,
      checkeredAt: null,
      lapAtCheckered: null,
      participants: [...participants],
      weather: forecast.start,
      weatherChanged: false,
      initialPitStops: Math.max(0, finite(currentGame.player?.pitStopCount)),
      lastPitStops: Math.max(0, finite(currentGame.player?.pitStopCount)),
    };
    setWeather(currentGame, forecast.start);
    const compound = fitStartTyre(currentGame, weekend, session, forecast.start);
    if (["practice", "qualifying"].includes(session.kind)) configureTimedSession(currentGame, session, participants);
    else configureRaceSession(currentGame, weekend, session);
    currentGame.player?.v24SetRaceContext?.({ totalLaps: currentGame.race?.totalLaps || 1, currentLap: 1 });
    wrapPitTelemetry(currentGame);
    enforcePitRules(currentGame, session);
    weekend.stage = "active";
    weekend.currentSessionId = session.id;
    weekend.interruptedSessionId = null;
    saveStore();
    hideHub();
    currentGame.ui?.showRace?.();
    currentGame.ui?.showMessage?.(`${session.label} · PNEUS ${TYRE_LABELS[compound]}${runtime.session.startTyreReused ? " RODES" : " NEUFS"} · ${WEATHER[forecast.start].label}`, "info", 2600);
    runtime.realSessions += 1;
    runtime.transitions += 1;
    updateSessionHud(currentGame);
    refreshIdentity();
  }

  function nextSession(weekend = runtime.weekend) {
    return weekend ? sessionsFor(weekend.format)[weekend.nextIndex] || null : null;
  }

  function rollbackToHub(currentGame, weekend, error, message = "SESSION IMPOSSIBLE A LANCER") {
    runtime.lastError = String(error?.message || error || "Erreur inconnue");
    runtime.session = null;
    runtime.preloadedSessionId = null;
    if (weekend) {
      weekend.stage = "hub";
      weekend.currentSessionId = null;
    }
    if (currentGame?.race) currentGame.race.phase = "finished";
    currentGame?.input?.clear?.();
    byId("loading-screen")?.classList.remove("is-visible");
    byId("apex-v47-session-hud")?.classList.remove("visible");
    byId("apex-v47-end-session")?.classList.remove("visible");
    saveStore();
    if (weekend) showHub(weekend);
    else currentGame?.ui?.showMenu?.();
    currentGame?.ui?.showMessage?.(`${message} · ${runtime.lastError}`, "danger", 4000);
    return false;
  }

  async function preloadWeekendHub(currentGame, weekend, args = []) {
    neutralizeLegacy();
    applyWeekendSettings(weekend);
    const value = await withTimeout(
      runtime.originals.startNewRace(...args),
      "Le chargement du circuit a depasse son delai de securite.",
    );
    captureDrivers(currentGame, weekend);
    if (currentGame.race) currentGame.race.phase = "finished";
    currentGame.input?.clear?.();
    weekend.stage = "hub";
    weekend.currentSessionId = null;
    runtime.session = null;
    runtime.preloadedSessionId = nextSession(weekend)?.id || null;
    saveStore();
    setTimeout(() => showHub(weekend), 0);
    return value;
  }

  async function launchSession(session, options = {}) {
    const currentGame = runtime.game || game();
    const weekend = runtime.weekend;
    if (!currentGame || !weekend || !session || runtime.launching) return false;
    const participants = qualificationParticipants(weekend, session);
    if (!participants.includes(PLAYER_ID) && !["race", "sprint"].includes(session.kind)) {
      return simulateSession(session, { reason: "eliminated" });
    }
    runtime.launching = Promise.resolve().then(async () => {
      neutralizeLegacy();
      hideHub();
      applyWeekendSettings(weekend);
      const canReusePreload = runtime.preloadedSessionId === session.id
        && currentGame.state === "race"
        && !!currentGame.race;
      runtime.preloadedSessionId = null;
      if (!canReusePreload) {
        await withTimeout(
          runtime.originals.startNewRace(...(options.args || [])),
          "Le chargement de la session a depasse son delai de securite.",
        );
      }
      configureLiveSession(currentGame, weekend, session);
      return true;
    }).catch((error) => {
      return rollbackToHub(currentGame, weekend, error);
    }).finally(() => {
      runtime.launching = null;
    });
    return runtime.launching;
  }

  async function participate() {
    const weekend = runtime.weekend;
    if (!weekend || runtime.launching) return false;
    if (weekend.stage === "complete") {
      const fresh = makeWeekend(weekend.trackId, weekend.format, selectedSettings(runtime.game));
      runtime.weekend = fresh;
      runtime.store.weekends[fresh.trackId] = fresh;
      saveStore();
      return launchSession(nextSession(fresh));
    }
    return launchSession(nextSession(weekend));
  }

  function simulateSession(session, options = {}) {
    const currentGame = runtime.game || game();
    const weekend = runtime.weekend;
    if (!currentGame || !weekend || !session || runtime.completing) return false;
    runtime.completing = true;
    try {
      runtime.preloadedSessionId = null;
      captureDrivers(currentGame, weekend);
      lockParcFerme(weekend, session);
      const condition = forecastFor(weekend, session).start;
      const compound = chooseStartTyre(weekend, session, condition);
      const participants = qualificationParticipants(weekend, session);
      if (participants.includes(PLAYER_ID) && !consumeTyre(weekend, compound, `${session.id}-simulation`)) {
        currentGame.ui?.showMessage?.(`SIMULATION · JEU ${TYRE_LABELS[compound]} REUTILISE`, "warning", 1600);
      }
      const forecast = forecastFor(weekend, session);
      const transitionCompound = forecast.end !== forecast.start
        ? chooseStartTyre(weekend, session, forecast.end)
        : null;
      if (participants.includes(PLAYER_ID) && transitionCompound && transitionCompound !== compound) {
        consumeTyre(weekend, transitionCompound, `${session.id}-meteo-simulation`);
      }
      const wetDuringSession = !!weatherTyre(forecast.start) || !!weatherTyre(forecast.end);
      if (participants.includes(PLAYER_ID) && session.kind === "race" && !wetDuringSession && weekend.settings.totalLaps >= 3) {
        const secondDryCompound = ["soft", "medium", "hard"]
          .find((candidate) => candidate !== compound && availableTyres(weekend, candidate) > 0);
        if (secondDryCompound) consumeTyre(weekend, secondDryCompound, `${session.id}-strategie-simulation`);
      }
      const rows = ["sprint", "race"].includes(session.kind)
        ? simulatedRaceResults(weekend, session, participants)
        : timedResults(currentGame, weekend, session, participants, true);
      applyResults(weekend, session, rows);
      runtime.simulatedSessions += 1;
      runtime.transitions += 1;
      if (currentGame.race) currentGame.race.phase = "finished";
      currentGame.input?.clear?.();
      showHub(weekend);
      return rows;
    } finally {
      runtime.completing = false;
    }
  }

  function simulateNext() {
    const session = nextSession();
    return session ? simulateSession(session, { reason: "explicit" }) : false;
  }

  function finishTimedSession(currentGame, session) {
    if (!currentGame?.race || !runtime.weekend || runtime.completing) return false;
    runtime.completing = true;
    try {
      currentGame.race.phase = "finished";
      currentGame.finishDelay = null;
      currentGame.input?.clear?.();
      const participants = runtime.session?.participants || qualificationParticipants(runtime.weekend, session);
      const rows = timedResults(currentGame, runtime.weekend, session, participants, false);
      applyResults(runtime.weekend, session, rows);
      byId("apex-v47-session-hud")?.classList.remove("visible");
      byId("apex-v47-end-session")?.classList.remove("visible");
      showHub(runtime.weekend);
      return rows;
    } finally {
      runtime.completing = false;
    }
  }

  function finishRaceSession(currentGame, session, args) {
    if (runtime.completing || !runtime.weekend) return null;
    runtime.completing = true;
    try {
      enforcePitRules(currentGame, session);
      const player = currentGame.player;
      const entrant = currentGame.entrantByVehicle?.get?.(player);
      const pitState = player?.__apexV24Pit || player?.v24GetState?.();
      enforcePitRules(currentGame, session);
      if (session.kind !== "race" && pitState) {
        pitState.requiredStops = 0;
        pitState.strategyPenaltyApplied = true;
      }
      if (session.kind === "race" && player && entrant && pitState && !pitState.strategyPenaltyApplied) {
        const history = Array.isArray(pitState.compoundHistory) ? pitState.compoundHistory : [];
        const wetCompoundUsed = history.some((compound) => ["inter", "wet"].includes(compound));
        const dryCompounds = new Set(history.filter((compound) => ["soft", "medium", "hard"].includes(compound)));
        const missingStops = wetCompoundUsed
          ? 0
          : Math.max(0, finite(pitState.requiredStops) - finite(player.pitStopCount));
        const compoundViolation = !wetCompoundUsed && pitState.requiredStops > 0 && dryCompounds.size < 2;
        const penalty = missingStops * 20 + (compoundViolation ? 20 : 0);
        if (penalty > 0) {
          entrant.penaltySeconds = finite(entrant.penaltySeconds) + penalty;
          if (Number.isFinite(entrant.finishTimeMs)) entrant.finishTimeMs += penalty * 1000;
          currentGame.ui?.showMessage?.(`STRATEGIE PNEUS NON RESPECTEE · +${penalty} S`, "danger", 3000);
        }
        pitState.strategyPenaltyApplied = true;
      }
      const result = runtime.originals.finishRace(...args);
      const rows = realRaceResults(currentGame, session);
      applyResults(runtime.weekend, session, rows);
      byId("apex-v47-session-hud")?.classList.remove("visible");
      byId("apex-v47-end-session")?.classList.remove("visible");
      showHub(runtime.weekend);
      return result;
    } finally {
      runtime.completing = false;
    }
  }

  function updateWeather(currentGame, session) {
    const forecast = forecastFor(runtime.weekend, session);
    if (!forecast.changeAt || runtime.session.weatherChanged) return;
    let progress = 0;
    if (["practice", "qualifying"].includes(session.kind)) {
      progress = runtime.session.elapsed / Math.max(1, session.duration);
    } else {
      const entrant = currentGame.entrantByVehicle?.get?.(currentGame.player);
      progress = (finite(entrant?.completedLaps) + finite(currentGame.player?.progress)) / Math.max(1, currentGame.race?.totalLaps || 1);
    }
    if (progress >= forecast.changeAt) {
      runtime.session.weatherChanged = true;
      setWeather(currentGame, forecast.end, true);
      runtime.weatherChanges += 1;
      saveStore();
    }
  }

  function updateTyreUsage(currentGame) {
    const count = Math.max(0, finite(currentGame.player?.pitStopCount));
    if (count <= finite(runtime.session?.lastPitStops)) return;
    runtime.session.lastPitStops = count;
    const compound = String(currentGame.player?.tyreCompound || "medium");
    if (!consumeTyre(runtime.weekend, compound, `${runtime.session.id}-pit`)) {
      currentGame.ui?.showMessage?.(`ALLOCATION ${TYRE_LABELS[compound] || compound} EPUISEE · JEU REUTILISE`, "warning", 2200);
    }
  }

  function updateTimedEnd(currentGame, session, delta) {
    runtime.session.elapsed += clamp(delta, 0, 0.1);
    if (!runtime.session.checkered && runtime.session.elapsed >= session.duration) {
      runtime.session.checkered = true;
      runtime.session.checkeredAt = runtime.session.elapsed;
      const entrant = currentGame.entrantByVehicle?.get?.(currentGame.player);
      runtime.session.lapAtCheckered = finite(entrant?.completedLaps, 0);
      currentGame.ui?.showMessage?.("DRAPEAU A DAMIER · TERMINE TON TOUR", "warning", 2600);
    }
    if (!runtime.session.checkered) return;
    const entrant = currentGame.entrantByVehicle?.get?.(currentGame.player);
    const completedLap = finite(entrant?.completedLaps, 0) > finite(runtime.session.lapAtCheckered, 0);
    const graceExpired = runtime.session.elapsed - runtime.session.checkeredAt >= 75;
    const stoppedInPit = runtime.session.elapsed - runtime.session.checkeredAt >= 3 && currentGame.player?.inPitLane && Math.abs(finite(currentGame.player?.speed)) < 0.5;
    if (completedLap || graceExpired || stoppedInPit) finishTimedSession(currentGame, session);
  }

  function liveQualifyingStandings(currentGame, baseRows) {
    const session = currentSession();
    if (!session || !["practice", "qualifying"].includes(session.kind) || runtime.weekend?.stage !== "active") return baseRows;
    const participants = new Set(runtime.session?.participants || []);
    const entrantById = new Map((currentGame.race?.entrants || []).map((entrant) => [entrant.id, entrant]));
    return baseRows.filter((row) => participants.has(row.id)).sort((a, b) => {
      const aBest = Number(entrantById.get(a.id)?.bestLapMs);
      const bBest = Number(entrantById.get(b.id)?.bestLapMs);
      const aTime = Number.isFinite(aBest) && aBest > 0 ? aBest : Number.MAX_SAFE_INTEGER;
      const bTime = Number.isFinite(bBest) && bBest > 0 ? bBest : Number.MAX_SAFE_INTEGER;
      if (aTime !== bTime) return aTime - bTime;
      return finite(entrantById.get(b.id)?.lapIndex) + finite(entrantById.get(b.id)?.progress)
        - finite(entrantById.get(a.id)?.lapIndex) - finite(entrantById.get(a.id)?.progress);
    }).map((row, index) => ({ ...row, position: index + 1 }));
  }

  function directPitRequest(currentGame) {
    const player = currentGame.player;
    const session = currentSession();
    if (!session || runtime.weekend?.stage !== "active" || !player?.togglePitStopRequest) return runtime.originals.requestPitStop?.();
    if (["servicing", "complete"].includes(player.pitServiceState)) {
      currentGame.ui?.showMessage?.("ARRET VERROUILLE · SERVICE EN COURS", "warning", 1300);
      return false;
    }
    const requested = player.togglePitStopRequest();
    currentGame._v14UpdatePitArrow?.();
    currentGame.ui?.showMessage?.(requested ? `ARRET DEMANDE · PNEUS ${TYRE_LABELS[player.targetCompound] || player.targetCompound}` : "ARRET ANNULE", requested ? "info" : "warning", 1400);
    return requested;
  }

  function selectTargetTyre(currentGame, compound, args) {
    const session = currentSession();
    if (!session || runtime.weekend?.stage !== "active") return runtime.originals.selectTargetTyre?.(...args);
    const safe = String(compound || "").toLowerCase();
    if (!TYRES.includes(safe)) return false;
    const wet = finite(currentGame.player?.trackWetness) >= 0.17;
    const required = !wet ? session.dryCompound : null;
    if (required && safe !== required) {
      currentGame.ui?.showMessage?.(`${session.short} · PNEUS ${TYRE_LABELS[required]} OBLIGATOIRES`, "warning", 1900);
      return false;
    }
    if (availableTyres(runtime.weekend, safe) <= 0) {
      currentGame.ui?.showMessage?.(`PLUS DE JEU ${TYRE_LABELS[safe]} NEUF · REUTILISATION D'UN JEU RODE`, "warning", 2200);
    }
    return runtime.originals.selectTargetTyre?.(...args);
  }

  function patchGame(currentGame) {
    if (!currentGame || currentGame._apexV47WeekendWrapped) return false;
    runtime.game = currentGame;
    runtime.originals.startNewRace = currentGame.startNewRace.bind(currentGame);
    runtime.originals.finishRace = currentGame.finishRace.bind(currentGame);
    runtime.originals.fixedUpdate = currentGame.fixedUpdate.bind(currentGame);
    runtime.originals.updateHUD = currentGame.updateHUD.bind(currentGame);
    runtime.originals.buildStandings = currentGame.buildStandings.bind(currentGame);
    runtime.originals.returnToMenu = currentGame.returnToMenu.bind(currentGame);
    runtime.originals.requestPitStop = typeof currentGame.requestPitStop === "function" ? currentGame.requestPitStop.bind(currentGame) : null;
    runtime.originals.selectTargetTyre = typeof currentGame.selectTargetTyre === "function" ? currentGame.selectTargetTyre.bind(currentGame) : null;

    currentGame.startNewRace = function apexV47StartNewRace(...args) {
      neutralizeLegacy();
      const trackId = currentTrackId(this);
      const format = formatForTrack(trackId);
      if (!trackId || format === "quick") {
        setSetupControlsLocked(false);
        return runtime.originals.startNewRace(...args);
      }
      if (runtime.launching) return runtime.launching;
      const resolved = ensureWeekend(trackId, this);
      if (runtime.session && resolved.weekend.stage === "active") {
        const active = sessionsFor(resolved.weekend.format).find((session) => session.id === runtime.session.id) || nextSession(resolved.weekend);
        return launchSession(active, { args });
      }
      runtime.adopted = true;
      runtime.launching = preloadWeekendHub(this, resolved.weekend, args).catch((error) => {
        return rollbackToHub(this, resolved.weekend, error, "WEEK-END IMPOSSIBLE A PREPARER");
      }).finally(() => {
        runtime.launching = null;
      });
      return runtime.launching;
    };

    currentGame.finishRace = function apexV47FinishRace(...args) {
      const session = currentSession();
      if (runtime.weekend?.stage === "active" && session) {
        if (["practice", "qualifying"].includes(session.kind)) return finishTimedSession(this, session);
        return finishRaceSession(this, session, args);
      }
      return runtime.originals.finishRace(...args);
    };

    currentGame.fixedUpdate = function apexV47FixedUpdate(delta) {
      const result = runtime.originals.fixedUpdate(delta);
      const session = currentSession();
      if (!session || runtime.weekend?.stage !== "active" || this.race?.phase !== "racing") return result;
      enforcePitRules(this, session);
      updateWeather(this, session);
      updateTyreUsage(this);
      if (["practice", "qualifying"].includes(session.kind)) updateTimedEnd(this, session, delta);
      updateSessionHud(this);
      return result;
    };

    currentGame.buildStandings = function apexV47BuildStandings(...args) {
      return liveQualifyingStandings(this, runtime.originals.buildStandings(...args));
    };

    currentGame.updateHUD = function apexV47UpdateHud(...args) {
      const result = runtime.originals.updateHUD(...args);
      const session = currentSession();
      if (session && runtime.weekend?.stage === "active") enforcePitRules(this, session);
      updateSessionHud(this);
      return result;
    };

    currentGame.requestPitStop = function apexV47RequestPitStop(...args) {
      return directPitRequest(this, args);
    };

    if (runtime.originals.selectTargetTyre) {
      currentGame.selectTargetTyre = function apexV47SelectTargetTyre(compound, ...args) {
        return selectTargetTyre(this, compound, [compound, ...args]);
      };
    }

    currentGame.returnToMenu = function apexV47ReturnToMenu(...args) {
      if (runtime.weekend?.stage === "active" && runtime.session) {
        runtime.weekend.stage = "hub";
        runtime.weekend.interruptedSessionId = runtime.session.id;
        runtime.weekend.nextIndex = Math.max(0, sessionsFor(runtime.weekend.format).findIndex((session) => session.id === runtime.session.id));
        runtime.session = null;
        saveStore();
      }
      hideHub();
      runtime.preloadedSessionId = null;
      setSetupControlsLocked(false);
      byId("apex-v47-session-hud")?.classList.remove("visible");
      byId("apex-v47-end-session")?.classList.remove("visible");
      const result = runtime.originals.returnToMenu(...args);
      neutralizeLegacy();
      return result;
    };

    currentGame._apexV47WeekendWrapped = true;
    return true;
  }

  function adoptAlreadyRunning(currentGame) {
    if (!currentGame || runtime.adopted || currentGame.state !== "race" || !currentGame.race) return false;
    const trackId = currentTrackId(currentGame);
    const format = formatForTrack(trackId);
    if (!trackId || format === "quick") return false;
    const resolved = ensureWeekend(trackId, currentGame);
    captureDrivers(currentGame, resolved.weekend);
    runtime.adopted = true;
    currentGame.race.phase = "finished";
    currentGame.input?.clear?.();
    resolved.weekend.stage = "hub";
    runtime.preloadedSessionId = nextSession(resolved.weekend)?.id || null;
    saveStore();
    showHub(resolved.weekend);
    return true;
  }

  function abandonWeekend() {
    const weekend = runtime.weekend;
    if (!weekend || !confirm("Abandonner definitivement ce week-end et effacer sa progression ?")) return false;
    delete runtime.store.weekends[weekend.trackId];
    runtime.weekend = null;
    runtime.session = null;
    setSetupControlsLocked(false);
    saveStore();
    hideHub();
    (runtime.game || game())?.returnToMenu?.();
    return true;
  }

  function getState() {
    return clone(runtime.weekend);
  }

  function report() {
    const weekend = runtime.weekend;
    const session = currentSession();
    const next = nextSession(weekend);
    return {
      loaded: true,
      version: VERSION,
      name: "APEX FORMULA V48 WEEK-END PRO",
      installed: runtime.installed,
      offline: true,
      format: weekend?.format || selectedFormat(),
      track: currentTrackId() || weekend?.trackId || null,
      stage: weekend?.stage || "none",
      session: session?.id || null,
      nextSession: next?.id || null,
      schedule: weekend ? sessionsFor(weekend.format).map((item) => ({ ...item })) : [],
      completedSessions: [...(weekend?.completedSessions || [])],
      participants: weekend && (session || next) ? qualificationParticipants(weekend, session || next) : [],
      grids: clone(weekend?.grids || { sprint: [], race: [] }),
      points: clone(weekend?.points || { sprint: {}, race: {} }),
      weather: {
        current: runtime.session?.weather || null,
        forecast: clone(weekend?.forecast || {}),
        dynamic: true,
      },
      tyres: clone(weekend?.tyres || null),
      practicePrograms: clone(weekend?.practicePrograms || {}),
      parcFerme: clone(weekend?.parcFerme || null),
      storage: {
        schemaVersion: SCHEMA_VERSION,
        key: STORE_KEY,
        backupKey: BACKUP_KEY,
        revision: runtime.store?.revision || 0,
        migratedFromV44: runtime.migrated || !!weekend?.migratedFromV44,
        writes: runtime.saveWrites,
      },
      rules: {
        standard: STANDARD.map((item) => item.id),
        sprintSilverstone2026: SPRINT.map((item) => item.id),
        qualifyingCut: "8→6→4",
        sprintPoints: [...SPRINT_POINTS],
        sprintDryCompounds: { sq1: "medium", sq2: "medium", sq3: "soft" },
        sprintMandatoryStops: 0,
        grandPrixDryCompoundRule: "au moins deux gommes slick differentes si 3 tours ou plus",
        playerWithoutLap: "AUCUN TEMPS — jamais remplace silencieusement",
      },
      counters: {
        transitions: runtime.transitions,
        realSessions: runtime.realSessions,
        simulatedSessions: runtime.simulatedSessions,
        weatherChanges: runtime.weatherChanges,
        tyreSetsUsed: runtime.tyreSetsUsed,
        prunedVehicles: runtime.prunedVehicles,
        protectedSharedResources: runtime.protectedSharedResources,
        disposedVehicleResources: runtime.disposedVehicleResources,
      },
      architecture: {
        reusesRenderer: true,
        reusesPhysics: true,
        reusesFixedUpdate: true,
        createsCanvas: false,
        createsRenderer: false,
        createsAnimationLoop: false,
        externalRequests: false,
      },
      lastError: runtime.lastError || null,
    };
  }

  function bindLifecycle() {
    window.addEventListener("beforeunload", () => saveStore(), { passive: true });
    document.addEventListener("click", () => setTimeout(syncFormatSelector, 0), true);
    const blockSetupControl = (event) => {
      if (!runtime.weekend?.parcFerme?.active || runtime.applyingLockedSetup) return;
      if (!event.target?.closest?.('[data-v21-setup="rideHeight"],[data-v21-setup="differential"],[data-v21-reset]')) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      runtime.game?.ui?.showMessage?.("PARC FERME · REGLAGES VERROUILLES", "warning", 1500);
      applyLockedSetup(runtime.weekend);
    };
    window.addEventListener("click", blockSetupControl, true);
    window.addEventListener("input", blockSetupControl, true);
    window.addEventListener("change", blockSetupControl, true);
    window.addEventListener("apex:v21-setup", () => {
      if (runtime.weekend?.parcFerme?.active && !runtime.applyingLockedSetup) applyLockedSetup(runtime.weekend);
    });
  }

  function install() {
    if (runtime.installed) return true;
    loadStore();
    migrateLegacy();
    neutralizeLegacy();
    installStyles();
    ensureFormatSelector();
    ensureHub();
    ensureSessionHud();
    bindLifecycle();
    refreshIdentity();
    const installTimer = setInterval(() => {
      const currentGame = game();
      ensureFormatSelector();
      ensureSessionHud();
      syncFormatSelector();
      if (!currentGame) return;
      runtime.game = currentGame;
      patchGame(currentGame);
      adoptAlreadyRunning(currentGame);
      if (currentGame._apexV47WeekendWrapped) clearInterval(installTimer);
    }, 120);
    setTimeout(() => clearInterval(installTimer), 30000);
    const currentGame = game();
    if (currentGame) {
      runtime.game = currentGame;
      patchGame(currentGame);
      adoptAlreadyRunning(currentGame);
    }
    window.__APEX_BUILD__ = "2026-08-01-app-v48";
    window.__APEX_APPLICATION_V47__ = Object.freeze({
      version: VERSION,
      application: true,
      offline: true,
      tracks: [...TRACKS],
      formats: ["authentic", "standard", "sprint", "quick"],
    });
    const api = Object.freeze({
      loaded: true,
      version: VERSION,
      formats: clone(FORMATS),
      standardSessions: STANDARD.map((session) => ({ ...session })),
      sprintSessions: SPRINT.map((session) => ({ ...session })),
      setFormat,
      setStartingTyre,
      participate,
      simulate: simulateNext,
      abandon: abandonWeekend,
      save: saveStore,
      getState,
      report,
    });
    window.__APEX_WEEKEND_V47__ = api;
    window.__APEX_V47_WEEKEND__ = api;
    window.__APEX_V47_REPORT__ = report;
    runtime.installed = true;
    return true;
  }

  install();
})();
