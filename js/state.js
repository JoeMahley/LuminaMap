/**
 * LuminaMap - State Schema, Default Project, Persistence & IndexedDB Media Store
 * Logical canvas coordinate space: 1920 x 1080 (16:9 HD standard)
 */

export const CANVAS_W = 1920;
export const CANVAS_H = 1080;
export const STORAGE_KEY = 'luminamap_autosave_v1';
export const MEDIA_DB_NAME = 'LuminaMapMediaDB';
export const MEDIA_STORE_NAME = 'media_blobs';
export const HOUSE_PHOTO_MEDIA_ID = '__house_reference_photo__';

export function createDefaultCalibration() {
  return {
    enabled: false,            // True while actively calibrating
    projectHousePhoto: true,   // Send house photo to projector while calibrating
    photoOpacity: 0.85,        // Brightness of projected house photo
    showGridOverlay: true,     // Show surface outlines/grid during calibration
    corners: [
      { x: 0, y: 0 },
      { x: CANVAS_W, y: 0 },
      { x: CANVAS_W, y: CANVAS_H },
      { x: 0, y: CANVAS_H },
    ],
  };
}

export function isCalibrationWarped(cal) {
  if (!cal || !Array.isArray(cal.corners) || cal.corners.length !== 4) return false;
  const def = [
    [0, 0],
    [CANVAS_W, 0],
    [CANVAS_W, CANVAS_H],
    [0, CANVAS_H],
  ];
  for (let i = 0; i < 4; i++) {
    if (Math.abs(cal.corners[i].x - def[i][0]) > 0.25 || Math.abs(cal.corners[i].y - def[i][1]) > 0.25) {
      return true;
    }
  }
  return false;
}

let _uidCounter = Date.now() % 100000;
export function generateId(prefix = 'id') {
  _uidCounter += 1;
  return `${prefix}_${_uidCounter.toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

export function createDefaultGridPoints(x, y, w, h, cols = 3, rows = 3) {
  const pts = [];
  for (let r = 0; r < rows; r++) {
    const v = rows > 1 ? r / (rows - 1) : 0;
    for (let c = 0; c < cols; c++) {
      const u = cols > 1 ? c / (cols - 1) : 0;
      pts.push({
        x: Math.round((x + u * w) * 100) / 100,
        y: Math.round((y + v * h) * 100) / 100,
      });
    }
  }
  return pts;
}

export function createDefaultAppearance(overrides = {}) {
  return {
    visible: true,
    opacity: 1.0,
    blendMode: 'normal', // 'normal' | 'additive' | 'multiply' | 'screen'
    sourceType: 'shader', // 'shader' | 'media' | 'color' | 'mask'
    color: '#00e5ff',
    mediaId: null,
    mediaPlayback: {
      loop: true,
      speed: 1.0,
      trimStart: 0.0,
      trimEnd: 1.0,
      paused: false,
    },
    shaderId: 'outline',
    shaderUniforms: {
      speed: 1.0,
      color1: '#00f0ff',
      color2: '#ff2a85',
      param1: 0.35, // thickness / scale / density
      param2: 0.55, // glow / length / intensity
    },
    uvTransform: {
      cropX: 0,
      cropY: 0,
      cropW: 1,
      cropH: 1,
      scale: 1,
      rotation: 0,
      flipX: false,
      flipY: false,
    },
    feather: {
      top: 0,
      bottom: 0,
      left: 0,
      right: 0,
    },
    ...overrides,
  };
}

export function createSurface(type = 'quad', options = {}) {
  const id = options.id || generateId('surf');
  const cx = options.cx ?? CANVAS_W * 0.5;
  const cy = options.cy ?? CANVAS_H * 0.5;
  const w = options.w ?? 420;
  const h = options.h ?? 300;
  let points = options.points;
  let gridCols = options.gridCols || 3;
  let gridRows = options.gridRows || 3;

  if (!points) {
    if (type === 'quad') {
      points = [
        { x: cx - w / 2, y: cy - h / 2 },
        { x: cx + w / 2, y: cy - h / 2 },
        { x: cx + w / 2, y: cy + h / 2 },
        { x: cx - w / 2, y: cy + h / 2 },
      ];
    } else if (type === 'polygon') {
      // Architectural peaked gable triangle by default
      points = [
        { x: cx, y: cy - h * 0.55 },
        { x: cx + w * 0.55, y: cy + h * 0.45 },
        { x: cx - w * 0.55, y: cy + h * 0.45 },
      ];
    } else if (type === 'grid') {
      points = createDefaultGridPoints(cx - w / 2, cy - h / 2, w, h, gridCols, gridRows);
    } else if (type === 'mask') {
      points = [
        { x: cx - 160, y: cy - 120 },
        { x: cx + 160, y: cy - 120 },
        { x: cx + 160, y: cy + 120 },
        { x: cx - 160, y: cy + 120 },
      ];
    }
  }

  const isMask = type === 'mask' || Boolean(options.isMask);
  const defaultNames = {
    quad: 'Quad Surface',
    polygon: 'Gable / Poly',
    grid: 'Bezier Grid',
    mask: 'Blackout Mask',
  };

  return {
    id,
    name: options.name || defaultNames[type] || 'Surface',
    type, // 'quad' | 'polygon' | 'grid' | 'mask'
    isMask,
    locked: Boolean(options.locked),
    solo: Boolean(options.solo),
    gridCols,
    gridRows,
    points,
    appearance: createDefaultAppearance(
      isMask
        ? { sourceType: 'mask', color: '#000000', blendMode: 'normal', opacity: 1.0, ...(options.appearance || {}) }
        : options.appearance || {}
    ),
  };
}

/**
 * Creates a ready-to-use architectural house facade mapping starter project
 * with a Gable Roof, Left & Right Windows, Garage Arch/Door, and 3 triggerable Scenes.
 */
export function createDefaultProject() {
  const gable = createSurface('polygon', {
    id: 'surf_gable',
    name: 'Main Roof Gable',
    points: [
      { x: 960, y: 120 },
      { x: 1470, y: 410 },
      { x: 450, y: 410 },
    ],
    appearance: createDefaultAppearance({
      shaderId: 'outline',
      shaderUniforms: {
        speed: 1.15,
        color1: '#00f5ff',
        color2: '#ff2e97',
        param1: 0.42,
        param2: 0.65,
      },
    }),
  });

  const leftWin = createSurface('quad', {
    id: 'surf_win_l',
    name: 'Left Window',
    points: [
      { x: 560, y: 485 },
      { x: 830, y: 485 },
      { x: 830, y: 760 },
      { x: 560, y: 760 },
    ],
    appearance: createDefaultAppearance({
      shaderId: 'outline',
      shaderUniforms: {
        speed: 0.9,
        color1: '#ffaa00',
        color2: '#ff2a55',
        param1: 0.38,
        param2: 0.55,
      },
    }),
  });

  const rightWin = createSurface('quad', {
    id: 'surf_win_r',
    name: 'Right Window',
    points: [
      { x: 1090, y: 485 },
      { x: 1360, y: 485 },
      { x: 1360, y: 760 },
      { x: 1090, y: 760 },
    ],
    appearance: createDefaultAppearance({
      shaderId: 'outline',
      shaderUniforms: {
        speed: 0.9,
        color1: '#ffaa00',
        color2: '#ff2a55',
        param1: 0.38,
        param2: 0.55,
      },
    }),
  });

  const wallZone = createSurface('grid', {
    id: 'surf_facade',
    name: 'Facade Wall Mesh',
    gridCols: 3,
    gridRows: 3,
    points: createDefaultGridPoints(470, 420, 980, 520, 3, 3),
    appearance: createDefaultAppearance({
      opacity: 0.85,
      shaderId: 'brick',
      shaderUniforms: {
        speed: 0.8,
        color1: '#1d4ed8',
        color2: '#38bdf8',
        param1: 0.45,
        param2: 0.55,
      },
    }),
  });

  // Layer order: bottom -> top (wall behind windows & gable)
  const surfaces = [wallZone, leftWin, rightWin, gable];

  const scene1Overrides = {};
  for (const s of surfaces) {
    scene1Overrides[s.id] = structuredClone(s.appearance);
  }

  const scene2Overrides = {
    surf_facade: createDefaultAppearance({
      opacity: 0.95,
      shaderId: 'plasma',
      shaderUniforms: {
        speed: 1.25,
        color1: '#7c3aed',
        color2: '#f97316',
        param1: 0.55,
        param2: 0.7,
      },
    }),
    surf_win_l: createDefaultAppearance({
      opacity: 1.0,
      blendMode: 'additive',
      shaderId: 'gradient',
      shaderUniforms: {
        speed: 1.4,
        color1: '#ff6b00',
        color2: '#22c55e',
        param1: 0.5,
        param2: 0.65,
      },
    }),
    surf_win_r: createDefaultAppearance({
      opacity: 1.0,
      blendMode: 'additive',
      shaderId: 'gradient',
      shaderUniforms: {
        speed: 1.4,
        color1: '#22c55e',
        color2: '#ff6b00',
        param1: 0.5,
        param2: 0.65,
      },
    }),
    surf_gable: createDefaultAppearance({
      opacity: 1.0,
      blendMode: 'additive',
      shaderId: 'outline',
      shaderUniforms: {
        speed: 1.8,
        color1: '#f97316',
        color2: '#a855f7',
        param1: 0.48,
        param2: 0.8,
      },
    }),
  };

  const scene3Overrides = {
    surf_facade: createDefaultAppearance({
      opacity: 0.95,
      shaderId: 'weather',
      shaderUniforms: {
        speed: 0.85,
        color1: '#e0f2fe',
        color2: '#0c4a6e',
        param1: 0.65, // snow density
        param2: 0.15, // snow mode (low = fluffy snow, high = rain streaks)
      },
    }),
    surf_win_l: createDefaultAppearance({
      opacity: 0.95,
      blendMode: 'screen',
      shaderId: 'starfield',
      shaderUniforms: {
        speed: 0.7,
        color1: '#fef08a',
        color2: '#1e3a8a',
        param1: 0.6,
        param2: 0.7,
      },
    }),
    surf_win_r: createDefaultAppearance({
      opacity: 0.95,
      blendMode: 'screen',
      shaderId: 'starfield',
      shaderUniforms: {
        speed: 0.7,
        color1: '#fef08a',
        color2: '#1e3a8a',
        param1: 0.6,
        param2: 0.7,
      },
    }),
    surf_gable: createDefaultAppearance({
      opacity: 1.0,
      blendMode: 'additive',
      shaderId: 'outline',
      shaderUniforms: {
        speed: 0.95,
        color1: '#bae6fd',
        color2: '#ef4444',
        param1: 0.44,
        param2: 0.7,
      },
    }),
  };

  const scene4Overrides = {
    surf_facade: createDefaultAppearance({
      opacity: 1.0,
      shaderId: 'physics_cascade',
      shaderUniforms: {
        speed: 1.15,
        color1: '#00f5ff',
        color2: '#ff9900',
        param1: 0.72,
        param2: 0.72,
      },
    }),
    surf_win_l: createDefaultAppearance({
      opacity: 1.0,
      blendMode: 'additive',
      shaderId: 'physics_ricochet',
      shaderUniforms: {
        speed: 1.25,
        color1: '#ff2e97',
        color2: '#00f5ff',
        param1: 0.45,
        param2: 0.82,
      },
    }),
    surf_win_r: createDefaultAppearance({
      opacity: 1.0,
      blendMode: 'additive',
      shaderId: 'physics_ricochet',
      shaderUniforms: {
        speed: 1.25,
        color1: '#00f5ff',
        color2: '#ff2e97',
        param1: 0.45,
        param2: 0.82,
      },
    }),
    surf_gable: createDefaultAppearance({
      opacity: 1.0,
      blendMode: 'additive',
      shaderId: 'physics_bounce',
      shaderUniforms: {
        speed: 1.1,
        color1: '#fde047',
        color2: '#38bdf8',
        param1: 0.55,
        param2: 0.75,
      },
    }),
  };

  const scene5Overrides = {
    surf_facade: createDefaultAppearance({
      opacity: 1.0,
      shaderId: 'physics_holiday_snow',
      shaderUniforms: {
        speed: 1.0,
        color1: '#f0f9ff',
        color2: '#38bdf8',
        param1: 0.72,
        param2: 0.78,
      },
    }),
    surf_win_l: createDefaultAppearance({
      opacity: 1.0,
      shaderId: 'physics_holiday_ornaments',
      shaderUniforms: {
        speed: 1.05,
        color1: '#ef4444',
        color2: '#16a34a',
        param1: 0.55,
        param2: 0.75,
      },
    }),
    surf_win_r: createDefaultAppearance({
      opacity: 1.0,
      shaderId: 'physics_holiday_ornaments',
      shaderUniforms: {
        speed: 1.05,
        color1: '#16a34a',
        color2: '#ef4444',
        param1: 0.55,
        param2: 0.75,
      },
    }),
    surf_gable: createDefaultAppearance({
      opacity: 1.0,
      blendMode: 'additive',
      shaderId: 'physics_holiday_fireworks',
      shaderUniforms: {
        speed: 1.0,
        color1: '#fbbf24',
        color2: '#ef4444',
        param1: 0.65,
        param2: 0.78,
      },
    }),
  };

  const scene6Overrides = {
    surf_facade: createDefaultAppearance({
      opacity: 1.0,
      shaderId: 'physics_gingerbread_frosting',
      shaderUniforms: {
        speed: 1.1,
        color1: '#fff8ef',
        color2: '#ff4d88',
        param1: 0.7,
        param2: 0.72,
      },
    }),
    surf_win_l: createDefaultAppearance({
      opacity: 1.0,
      shaderId: 'physics_gingerbread_gumdrops',
      shaderUniforms: {
        speed: 1.05,
        color1: '#ef4444',
        color2: '#22c55e',
        param1: 0.62,
        param2: 0.75,
      },
    }),
    surf_win_r: createDefaultAppearance({
      opacity: 1.0,
      shaderId: 'physics_gingerbread_gumdrops',
      shaderUniforms: {
        speed: 1.05,
        color1: '#22c55e',
        color2: '#ef4444',
        param1: 0.62,
        param2: 0.75,
      },
    }),
    surf_gable: createDefaultAppearance({
      opacity: 1.0,
      shaderId: 'physics_gingerbread_crumbs',
      shaderUniforms: {
        speed: 1.0,
        color1: '#b45309',
        color2: '#ef4444',
        param1: 0.58,
        param2: 0.78,
      },
    }),
  };

  return {
    version: 1,
    projectName: 'House Facade Show',
    canvasWidth: CANVAS_W,
    canvasHeight: CANVAS_H,
    surfaces,
    mediaLibrary: [], // [{ id, name, type: 'image'|'video', mimeType, size }]
    scenes: [
      { id: 'scene_1', name: '1: Outline Pulse', overrides: scene1Overrides },
      { id: 'scene_2', name: '2: Autumn Spooky Glow', overrides: scene2Overrides },
      { id: 'scene_3', name: '3: Holiday Snowfall', overrides: scene3Overrides },
      { id: 'scene_4', name: '4: Physics Window Bounce', overrides: scene4Overrides },
      { id: 'scene_5', name: '5: Holiday Physics Show', overrides: scene5Overrides },
      { id: 'scene_6', name: '6: Gingerbread House', overrides: scene6Overrides },
    ],
    activeSceneId: 'scene_1',
    transitionDuration: 1.2, // seconds (0.0 to 5.0)
    playlistEnabled: false,
    playlistInterval: 12, // seconds
    testPattern: false,
    blackout: false,
    calibration: createDefaultCalibration(),
    snap: {
      toVertex: true,
      toGrid: false,
      gridSize: 20,
      threshold: 14,
    },
    // Local-only control UI reference image (stripped before sending to projector output)
    referenceImage: {
      visible: true,
      opacity: 0.45,
      fitMode: 'contain', // 'contain' (Full uncropped photo) | 'cover' (Fill/cropped)
      dataUrl: null,
      name: '',
    },
  };
}

/**
 * Produce a clean state snapshot safe to broadcast to Output window (omits control-only reference photo).
 */
export function buildOutputPayload(state) {
  return {
    version: state.version,
    canvasWidth: state.canvasWidth,
    canvasHeight: state.canvasHeight,
    surfaces: state.surfaces,
    mediaLibrary: state.mediaLibrary,
    scenes: state.scenes,
    activeSceneId: state.activeSceneId,
    transitionDuration: state.transitionDuration,
    testPattern: state.testPattern,
    blackout: state.blackout,
    calibration: state.calibration || createDefaultCalibration(),
    hasReferencePhoto: Boolean(state.referenceImage?.dataUrl),
    photoFitMode: state.referenceImage?.fitMode || 'contain',
  };
}

/**
 * Save project state to localStorage (excluding large dataUrl if needed, or keeping small ref).
 */
export function saveToLocalStorage(state) {
  try {
    const serialized = JSON.stringify(state);
    localStorage.setItem(STORAGE_KEY, serialized);
  } catch (err) {
    // If reference photo exceeded quota, retry without reference image dataUrl
    try {
      const clone = structuredClone(state);
      if (clone.referenceImage) clone.referenceImage.dataUrl = null;
      localStorage.setItem(STORAGE_KEY, JSON.stringify(clone));
    } catch (e2) {
      console.warn('LuminaMap autosave skipped:', e2);
    }
  }
}

export function loadFromLocalStorage() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.surfaces)) return null;
    return normalizeProjectState(parsed);
  } catch (err) {
    console.warn('Failed to parse autosave:', err);
    return null;
  }
}

export function normalizeProjectState(raw) {
  const base = createDefaultProject();
  const merged = {
    ...base,
    ...raw,
    snap: { ...base.snap, ...(raw.snap || {}) },
    referenceImage: { ...base.referenceImage, ...(raw.referenceImage || {}) },
    calibration: {
      ...createDefaultCalibration(),
      ...(raw.calibration || {}),
      corners:
        Array.isArray(raw.calibration?.corners) && raw.calibration.corners.length === 4
          ? raw.calibration.corners.map((p) => ({ x: Number(p.x) || 0, y: Number(p.y) || 0 }))
          : createDefaultCalibration().corners,
    },
  };
  merged.surfaces = (raw.surfaces || []).map((s) => ({
    ...createSurface(s.type || 'quad', { id: s.id, points: s.points }),
    ...s,
    appearance: createDefaultAppearance(s.appearance || {}),
  }));
  if (!Array.isArray(merged.scenes) || merged.scenes.length === 0) {
    const ov = {};
    for (const s of merged.surfaces) ov[s.id] = structuredClone(s.appearance);
    merged.scenes = [{ id: 'scene_1', name: 'Scene 1', overrides: ov }];
    merged.activeSceneId = 'scene_1';
  }
  if (!Array.isArray(merged.mediaLibrary)) merged.mediaLibrary = [];
  return merged;
}

/* ============================================================================
 * IndexedDB Shared Local Media Store (Zero Base64 Lag Between Windows)
 * ============================================================================ */

let _dbPromise = null;

function openMediaDB() {
  if (_dbPromise) return _dbPromise;
  _dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(MEDIA_DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(MEDIA_STORE_NAME)) {
        db.createObjectStore(MEDIA_STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return _dbPromise;
}

export async function storeMediaBlob(id, file) {
  const db = await openMediaDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(MEDIA_STORE_NAME, 'readwrite');
    tx.objectStore(MEDIA_STORE_NAME).put({
      id,
      name: file.name || id,
      mimeType: file.type || 'application/octet-stream',
      blob: file,
      savedAt: Date.now(),
    });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getMediaBlob(id) {
  const db = await openMediaDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(MEDIA_STORE_NAME, 'readonly');
    const req = tx.objectStore(MEDIA_STORE_NAME).get(id);
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () => reject(req.error);
  });
}

export async function deleteMediaBlob(id) {
  const db = await openMediaDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(MEDIA_STORE_NAME, 'readwrite');
    tx.objectStore(MEDIA_STORE_NAME).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}
