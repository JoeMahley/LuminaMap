/**
 * LuminaMap — Control Workspace Application (index.html)
 * Handles interactive 2D/2.5D vertex/mesh editing, reference photo overlay,
 * layer stack, inspector bindings, IndexedDB local media drop, scene deck,
 * undo/redo history, JSON persistence, and BroadcastChannel dual-window sync.
 */

import {
  CANVAS_W,
  CANVAS_H,
  HOUSE_PHOTO_MEDIA_ID,
  createDefaultCalibration,
  isCalibrationWarped,
  generateId,
  createSurface,
  createDefaultProject,
  buildOutputPayload,
  saveToLocalStorage,
  loadFromLocalStorage,
  normalizeProjectState,
  storeMediaBlob,
  deleteMediaBlob,
} from './state.js';
import {
  evaluateGridPoint,
  resampleGridSurface,
  getSurfaceOutlinePolygon,
  pointInSurface,
  distanceToSegment,
  snapCoordinate,
} from './warping.js';
import { SHADER_CATALOG } from './shaders.js';
import { ProjectionRenderer } from './webgl-renderer.js';
import { ProjectionSync } from './sync.js';
import { exportProjectionToMp4 } from './mp4-exporter.js';
import {
  loadAnimationStore,
  createDefaultCustomVars,
  getCustomAnimationById,
  getBuiltinOverride,
  applyPresetToAppearance,
} from './custom-animations.js';
import { PHYSICS_ANIMATION_MAP } from './animations/index.js';
import { createDefaultChristmasConfig, CHRISTMAS_PRESETS } from './animations/christmas-wonderland.js';
import { buildCollisionWorld } from './animations/utils.js';
import { attachProColorPicker } from './color-picker.js';

/* ============================================================================
 * DOM References
 * ============================================================================ */
const $ = (id) => document.getElementById(id);

const els = {
  syncStatusPill: $('syncStatusPill'),
  btnAddQuad: $('btnAddQuad'),
  btnAddPoly: $('btnAddPoly'),
  btnAddGrid: $('btnAddGrid'),
  btnAddMask: $('btnAddMask'),
  btnRefPhoto: $('btnRefPhoto'),
  refPhotoInput: $('refPhotoInput'),
  refInlineControls: $('refInlineControls'),
  refOpacitySlider: $('refOpacitySlider'),
  btnToggleRefFit: $('btnToggleRefFit'),
  btnToggleRef: $('btnToggleRef'),
  btnClearRef: $('btnClearRef'),
  refPhotoImg: $('refPhotoImg'),
  btnTestPattern: $('btnTestPattern'),
  btnBlackout: $('btnBlackout'),
  btnLaunchOutput: $('btnLaunchOutput'),
  btnUndo: $('btnUndo'),
  btnRedo: $('btnRedo'),
  btnExportMp4: $('btnExportMp4'),
  btnSaveJson: $('btnSaveJson'),
  btnLoadJson: $('btnLoadJson'),
  loadJsonInput: $('loadJsonInput'),
  btnResetDemo: $('btnResetDemo'),

  exportModal: $('exportModal'),
  btnCloseExportModal: $('btnCloseExportModal'),
  exportResPreset: $('exportResPreset'),
  exportWidth: $('exportWidth'),
  exportHeight: $('exportHeight'),
  exportDuration: $('exportDuration'),
  exportFps: $('exportFps'),
  exportBitrate: $('exportBitrate'),
  valExportBitrate: $('valExportBitrate'),
  chkExportCycleScenes: $('chkExportCycleScenes'),
  exportSceneInterval: $('exportSceneInterval'),
  exportProgressBox: $('exportProgressBox'),
  exportStatusText: $('exportStatusText'),
  exportBarFill: $('exportBarFill'),
  btnCancelExport: $('btnCancelExport'),
  btnStartExport: $('btnStartExport'),

  layerList: $('layerList'),
  surfaceCountBadge: $('surfaceCountBadge'),
  chkSnapVertex: $('chkSnapVertex'),
  chkSnapGrid: $('chkSnapGrid'),
  inputGridSize: $('inputGridSize'),

  viewportArea: $('viewportArea'),
  stageTransform: $('stageTransform'),
  previewCanvas: $('previewCanvas'),
  previewLabelCanvas: $('previewLabelCanvas'),
  overlayCanvas: $('overlayCanvas'),
  viewportDropHint: $('viewportDropHint'),
  calPanel: $('calPanel'),
  btnCloseCalPanel: $('btnCloseCalPanel'),
  chkProjectHousePhoto: $('chkProjectHousePhoto'),
  btnCalUploadPhoto: $('btnCalUploadPhoto'),
  rngCalPhotoOpacity: $('rngCalPhotoOpacity'),
  valCalPhotoOpacity: $('valCalPhotoOpacity'),
  chkCalShowGrid: $('chkCalShowGrid'),
  calCornerSelect: $('calCornerSelect'),
  calSideSelect: $('calSideSelect'),
  calTaperRow: $('calTaperRow'),
  btnCalTaperIn: $('btnCalTaperIn'),
  btnCalTaperOut: $('btnCalTaperOut'),
  btnCalScaleDown: $('btnCalScaleDown'),
  btnCalScaleUp: $('btnCalScaleUp'),
  btnCalResetWarp: $('btnCalResetWarp'),
  btnSaveCalibration: $('btnSaveCalibration'),
  cursorCoords: $('cursorCoords'),
  zoomReadout: $('zoomReadout'),
  btnZoomOut: $('btnZoomOut'),
  btnZoomIn: $('btnZoomIn'),
  btnZoomFit: $('btnZoomFit'),

  selectedTypeBadge: $('selectedTypeBadge'),
  inspectorEmpty: $('inspectorEmpty'),
  inspectorContent: $('inspectorContent'),
  inspName: $('inspName'),
  btnDuplicateSurf: $('btnDuplicateSurf'),
  btnDeleteSurf: $('btnDeleteSurf'),
  gridSubdivRow: $('gridSubdivRow'),
  gridSubdivBtns: $('gridSubdivBtns'),
  polyActionsRow: $('polyActionsRow'),
  btnAddPolyVertex: $('btnAddPolyVertex'),
  btnRemovePolyVertex: $('btnRemovePolyVertex'),

  sourceSection: $('sourceSection'),
  sourceTypeTabs: $('sourceTypeTabs'),
  shaderControls: $('shaderControls'),
  selectShader: $('selectShader'),
  shaderColor1: $('shaderColor1'),
  shaderColor2: $('shaderColor2'),
  shaderDynamicSliders: $('shaderDynamicSliders'),
  rngShaderZoom: $('rngShaderZoom'),
  valShaderZoom: $('valShaderZoom'),
  gravityModeRow: $('gravityModeRow'),
  gravityModeBtns: $('gravityModeBtns'),

  christmasControls: $('christmasControls'),
  btnXmasPlayPause: $('btnXmasPlayPause'),
  xmasPresetBtns: $('xmasPresetBtns'),
  selectXmasRole: $('selectXmasRole'),
  rngXmasIntensity: $('rngXmasIntensity'),
  valXmasIntensity: $('valXmasIntensity'),
  rngXmasSnowfall: $('rngXmasSnowfall'),
  valXmasSnowfall: $('valXmasSnowfall'),
  rngXmasTwinkle: $('rngXmasTwinkle'),
  valXmasTwinkle: $('valXmasTwinkle'),
  xmasLayersGrid: $('xmasLayersGrid'),
  btnXmasApplyAll: $('btnXmasApplyAll'),

  mediaControls: $('mediaControls'),
  mediaDropzone: $('mediaDropzone'),
  btnBrowseMedia: $('btnBrowseMedia'),
  mediaFileInput: $('mediaFileInput'),
  mediaLibraryList: $('mediaLibraryList'),
  videoPlaybackBox: $('videoPlaybackBox'),
  btnVideoPlayPause: $('btnVideoPlayPause'),
  chkVideoLoop: $('chkVideoLoop'),
  rngVideoSpeed: $('rngVideoSpeed'),
  valVideoSpeed: $('valVideoSpeed'),
  rngVideoStart: $('rngVideoStart'),
  valVideoStart: $('valVideoStart'),
  rngVideoEnd: $('rngVideoEnd'),
  valVideoEnd: $('valVideoEnd'),

  colorControls: $('colorControls'),
  solidColorInput: $('solidColorInput'),

  rngOpacity: $('rngOpacity'),
  valOpacity: $('valOpacity'),
  blendModeRow: $('blendModeRow'),
  selectBlendMode: $('selectBlendMode'),

  rngFeatherTop: $('rngFeatherTop'),
  valFeatherTop: $('valFeatherTop'),
  rngFeatherBottom: $('rngFeatherBottom'),
  valFeatherBottom: $('valFeatherBottom'),
  rngFeatherLeft: $('rngFeatherLeft'),
  valFeatherLeft: $('valFeatherLeft'),
  rngFeatherRight: $('rngFeatherRight'),
  valFeatherRight: $('valFeatherRight'),

  uvSection: $('uvSection'),
  btnResetUv: $('btnResetUv'),
  rngUvScale: $('rngUvScale'),
  valUvScale: $('valUvScale'),
  rngUvRot: $('rngUvRot'),
  valUvRot: $('valUvRot'),
  rngCropX: $('rngCropX'),
  valCropX: $('valCropX'),
  rngCropY: $('rngCropY'),
  valCropY: $('valCropY'),
  rngCropW: $('rngCropW'),
  valCropW: $('valCropW'),
  rngCropH: $('rngCropH'),
  valCropH: $('valCropH'),
  chkFlipX: $('chkFlipX'),
  chkFlipY: $('chkFlipY'),

  vertexIndexLabel: $('vertexIndexLabel'),
  vertexPillBar: $('vertexPillBar'),
  inputVertexX: $('inputVertexX'),
  inputVertexY: $('inputVertexY'),

  btnAddScene: $('btnAddScene'),
  btnUpdateScene: $('btnUpdateScene'),
  btnSaveScene: $('btnSaveScene'),
  btnLoadScene: $('btnLoadScene'),
  loadSceneInput: $('loadSceneInput'),
  rngTransition: $('rngTransition'),
  valTransition: $('valTransition'),
  chkPlaylist: $('chkPlaylist'),
  inputPlaylistSec: $('inputPlaylistSec'),
  playlistCountdown: $('playlistCountdown'),
  sceneDeck: $('sceneDeck'),
  toast: $('toast'),
};

/* ============================================================================
 * Application State & Runtime Context
 * ============================================================================ */
let state = loadFromLocalStorage() || createDefaultProject();
let selectedSurfaceId = state.surfaces.length ? state.surfaces[state.surfaces.length - 1].id : null;
let selectedVertexIdx = 0;
let selectedEdgeIdx = -1;

// Undo / Redo Stacks
const undoStack = [];
const redoStack = [];
const MAX_HISTORY = 50;

// Viewport Camera
const cam = {
  zoom: 0.5,
  panX: 40,
  panY: 20,
  spaceDown: false,
  isPanning: false,
  panMoved: false,
  panFromEmptyBg: false,
  panStartClientX: 0,
  panStartClientY: 0,
  panStartX: 0,
  panStartY: 0,
};

// Modifier keys for Photoshop-style point editing (Shift+Click add, Alt+Click remove)
const modKeys = {
  shift: false,
  alt: false,
};

// Pointer drag state on overlay canvas
const drag = {
  mode: null, // 'vertex' | 'surface'
  surfaceId: null,
  vertexIdx: -1,
  startCanvasX: 0,
  startCanvasY: 0,
  origPoints: null,
  snappedTo: null,
  moved: false,
};

let hoveredHandle = null; // { surfaceId, vertexIdx }
let hoveredEdge = null;   // { surfaceId, edgeIdx, x, y }
let lastPointerCanvas = null;
// Calibration selection target: 'c:0'..'c:3' (individual corner), 's:0'..'s:3' (side: Top/Right/Bottom/Left), or 'all'
let selectedCalTarget = 'c:0';
let hoveredCalSide = -1;
let calDrag = {
  mode: null, // 'corner' | 'side' | 'side-taper' | 'frame'
  idx: -1,
  startX: 0,
  startY: 0,
  origCorners: null,
};

const CAL_SIDES = [
  { name: 'TOP', a: 0, b: 1 },
  { name: 'RIGHT', a: 1, b: 2 },
  { name: 'BOTTOM', a: 2, b: 3 },
  { name: 'LEFT', a: 3, b: 0 },
];

function getCalSideIndex(target) {
  return target && target.startsWith('s:') ? Number(target.slice(2)) : -1;
}

function getCalCornerIndex(target) {
  return target && target.startsWith('c:') ? Number(target.slice(2)) : -1;
}

function isCalCornerHighlighted(cornerIdx) {
  if (selectedCalTarget === 'all') return true;
  if (getCalCornerIndex(selectedCalTarget) === cornerIdx) return true;
  const sIdx = getCalSideIndex(selectedCalTarget);
  if (sIdx >= 0) {
    const s = CAL_SIDES[sIdx];
    return s.a === cornerIdx || s.b === cornerIdx;
  }
  return false;
}

function findHitCalSide(px, py, corners) {
  const hitR = 16 / Math.max(0.25, cam.zoom);
  // Check midpoint diamond handles first, then edge segments
  for (let i = 0; i < 4; i++) {
    const a = corners[CAL_SIDES[i].a];
    const b = corners[CAL_SIDES[i].b];
    const mx = (a.x + b.x) * 0.5;
    const my = (a.y + b.y) * 0.5;
    if (Math.hypot(px - mx, py - my) <= hitR * 1.25) return i;
  }
  let best = -1;
  let bestDist = hitR;
  for (let i = 0; i < 4; i++) {
    const a = corners[CAL_SIDES[i].a];
    const b = corners[CAL_SIDES[i].b];
    const info = distanceToSegment(px, py, a, b);
    if (info.dist < bestDist) {
      bestDist = info.dist;
      best = i;
    }
  }
  return best;
}

/**
 * Symmetrically pinch (delta < 0) or widen (delta > 0) a side's two corners along its edge axis
 * for exact trapezoid perspective keystone warping.
 */
function taperCalSide(sideIdx, deltaPx, baseCorners = null) {
  if (sideIdx < 0 || sideIdx > 3) return;
  const corners = state.calibration.corners;
  const src = baseCorners || corners;
  const { a, b } = CAL_SIDES[sideIdx];
  const pA = src[a];
  const pB = src[b];
  const ex = pB.x - pA.x;
  const ey = pB.y - pA.y;
  const len = Math.hypot(ex, ey);
  if (len < 1e-3) return;
  // Prevent collapsing side narrower than 48px
  const clampedDelta = len + deltaPx * 2 < 48 ? (48 - len) * 0.5 : deltaPx;
  const ux = ex / len;
  const uy = ey / len;
  corners[a].x = Math.round((pA.x - ux * clampedDelta) * 100) / 100;
  corners[a].y = Math.round((pA.y - uy * clampedDelta) * 100) / 100;
  corners[b].x = Math.round((pB.x + ux * clampedDelta) * 100) / 100;
  corners[b].y = Math.round((pB.y + uy * clampedDelta) * 100) / 100;
  broadcastState();
  scheduleAutoSave();
}
let outputWindowRef = null;
let saveDebounceTimer = null;
let toastTimer = null;
let playlistLastAdvanceMs = Date.now();
const clockOriginMs = Date.now();

// Renderer & Sync
const renderer = new ProjectionRenderer(els.previewCanvas, {
  labelCanvas: els.previewLabelCanvas,
});
renderer.setClockOrigin(clockOriginMs);
const overlayCtx = els.overlayCanvas.getContext('2d');

const sync = new ProjectionSync('control');

/* ============================================================================
 * Utilities & Toast
 * ============================================================================ */
function showToast(msg, duration = 2200) {
  els.toast.textContent = msg;
  els.toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    els.toast.hidden = true;
  }, duration);
}

function getSelectedSurface() {
  return state.surfaces.find((s) => s.id === selectedSurfaceId) || null;
}

function pushUndoSnapshot() {
  undoStack.push(JSON.stringify(buildOutputPayload(state)));
  if (undoStack.length > MAX_HISTORY) undoStack.shift();
  redoStack.length = 0;
}

function performUndo() {
  if (undoStack.length === 0) return;
  redoStack.push(JSON.stringify(buildOutputPayload(state)));
  const prev = JSON.parse(undoStack.pop());
  applyRestoredPayload(prev);
  showToast('Undo');
}

function performRedo() {
  if (redoStack.length === 0) return;
  undoStack.push(JSON.stringify(buildOutputPayload(state)));
  const next = JSON.parse(redoStack.pop());
  applyRestoredPayload(next);
  showToast('Redo');
}

function applyRestoredPayload(payload) {
  const refImg = state.referenceImage;
  const snap = state.snap;
  state = normalizeProjectState({ ...payload, referenceImage: refImg, snap });
  if (!state.surfaces.some((s) => s.id === selectedSurfaceId)) {
    selectedSurfaceId = state.surfaces.length ? state.surfaces[state.surfaces.length - 1].id : null;
  }
  selectedVertexIdx = 0;
  syncAllUI();
  broadcastState();
  scheduleAutoSave();
}

function scheduleAutoSave() {
  clearTimeout(saveDebounceTimer);
  saveDebounceTimer = setTimeout(() => {
    saveToLocalStorage(state);
  }, 350);
}

function broadcastState(type = 'STATE_SYNC', extra = {}) {
  sync.send(type, {
    state: buildOutputPayload(state),
    clockOriginMs,
    ...extra,
  });
}

function updateSyncPill(online) {
  els.syncStatusPill.classList.toggle('online', online);
  els.syncStatusPill.classList.toggle('offline', !online);
  els.syncStatusPill.querySelector('.label').textContent = online ? 'Output Connected' : 'Output Offline';
}

/* ============================================================================
 * Sync Listeners
 * ============================================================================ */
sync.on('OUTPUT_READY', () => {
  updateSyncPill(true);
  broadcastState('STATE_SYNC');
});

sync.on('CUSTOM_ANIMATIONS_UPDATED', () => {
  populateShaderDropdown();
  renderInspector();
});

window.addEventListener('storage', (e) => {
  if (e.key === 'luminamap_custom_animations_v1') {
    populateShaderDropdown();
    renderInspector();
  }
});

sync.startHeartbeat((alive) => {
  updateSyncPill(alive);
});

/* ============================================================================
 * Viewport Camera (Zoom & Pan)
 * ============================================================================ */
function applyCameraTransform() {
  els.stageTransform.style.transform = `translate(${cam.panX}px, ${cam.panY}px) scale(${cam.zoom})`;
  els.zoomReadout.textContent = `${Math.round(cam.zoom * 100)}%`;
}

function fitViewport() {
  const rect = els.viewportArea.getBoundingClientRect();
  const pad = 32;
  const availW = Math.max(100, rect.width - pad * 2);
  const availH = Math.max(100, rect.height - pad * 2);
  const scale = Math.min(availW / CANVAS_W, availH / CANVAS_H);
  cam.zoom = Math.max(0.15, Math.min(3.0, scale));
  cam.panX = (rect.width - CANVAS_W * cam.zoom) * 0.5;
  cam.panY = (rect.height - CANVAS_H * cam.zoom) * 0.5;
  applyCameraTransform();
}

function clientToCanvas(clientX, clientY) {
  const rect = els.viewportArea.getBoundingClientRect();
  const vx = clientX - rect.left;
  const vy = clientY - rect.top;
  return {
    x: (vx - cam.panX) / cam.zoom,
    y: (vy - cam.panY) / cam.zoom,
  };
}

function zoomAt(clientX, clientY, factor) {
  const rect = els.viewportArea.getBoundingClientRect();
  const vx = clientX - rect.left;
  const vy = clientY - rect.top;
  const prevZoom = cam.zoom;
  const nextZoom = Math.max(0.15, Math.min(5.0, prevZoom * factor));
  const cx = (vx - cam.panX) / prevZoom;
  const cy = (vy - cam.panY) / prevZoom;
  cam.zoom = nextZoom;
  cam.panX = vx - cx * nextZoom;
  cam.panY = vy - cy * nextZoom;
  applyCameraTransform();
}

/* ============================================================================
 * Interactive 2D Overlay Rendering (Outlines, Mesh Wires, Handles, Snap Guides)
 * ============================================================================ */
function syncOverlayCanvasSize() {
  const rect = els.viewportArea.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = Math.max(1, Math.round(rect.width * dpr));
  const h = Math.max(1, Math.round(rect.height * dpr));
  if (els.overlayCanvas.width !== w || els.overlayCanvas.height !== h) {
    els.overlayCanvas.width = w;
    els.overlayCanvas.height = h;
  }
  return dpr;
}

function drawControlOverlay() {
  const dpr = syncOverlayCanvasSize();
  const ctx = overlayCtx;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, els.overlayCanvas.width, els.overlayCanvas.height);

  // Transform into logical 1920x1080 canvas coordinates across the ENTIRE viewport
  // so corners & handles dragged outside the 1920x1080 bounding box remain 100% visible!
  ctx.setTransform(dpr * cam.zoom, 0, 0, dpr * cam.zoom, dpr * cam.panX, dpr * cam.panY);

  const invZoom = 1 / Math.max(0.2, cam.zoom);

  // When actively in Projector Calibration Mode, draw the 4 Master Output Warp handles (TL, TR, BR, BL)
  if (state.calibration?.enabled) {
    const corners = state.calibration.corners;
    const labels = ['TL', 'TR', 'BR', 'BL'];

    ctx.save();
    // Native projector output bounds reference (dashed cyan frame at 0..1920, 0..1080)
    ctx.strokeStyle = 'rgba(0, 229, 255, 0.55)';
    ctx.lineWidth = 1.8 * invZoom;
    ctx.setLineDash([10 * invZoom, 8 * invZoom]);
    ctx.strokeRect(1, 1, CANVAS_W - 2, CANVAS_H - 2);
    ctx.setLineDash([]);

    // Warped Master Quad outline — draw each side individually so a selected/hovered side glows cyan
    const activeSideIdx = getCalSideIndex(selectedCalTarget);
    for (let i = 0; i < 4; i++) {
      const a = corners[CAL_SIDES[i].a];
      const b = corners[CAL_SIDES[i].b];
      const isSideActive = activeSideIdx === i || hoveredCalSide === i;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.strokeStyle = isSideActive ? '#00e5ff' : '#f59e0b';
      ctx.lineWidth = (isSideActive ? 4.2 : 2.8) * invZoom;
      ctx.stroke();

      // Side midpoint diamond handle for grabbing/perspective-warping the side
      const mx = (a.x + b.x) * 0.5;
      const my = (a.y + b.y) * 0.5;
      const dm = (isSideActive ? 9.5 : 7.5) * invZoom;
      ctx.beginPath();
      ctx.moveTo(mx, my - dm);
      ctx.lineTo(mx + dm, my);
      ctx.lineTo(mx, my + dm);
      ctx.lineTo(mx - dm, my);
      ctx.closePath();
      ctx.fillStyle = isSideActive ? '#00e5ff' : '#18181c';
      ctx.fill();
      ctx.lineWidth = 2.2 * invZoom;
      ctx.strokeStyle = isSideActive ? '#ffffff' : '#f59e0b';
      ctx.stroke();
    }

    // Subtle diagonal guides across Master Warp Quad
    ctx.beginPath();
    ctx.moveTo(corners[0].x, corners[0].y);
    ctx.lineTo(corners[2].x, corners[2].y);
    ctx.moveTo(corners[1].x, corners[1].y);
    ctx.lineTo(corners[3].x, corners[3].y);
    ctx.strokeStyle = 'rgba(245, 158, 11, 0.35)';
    ctx.lineWidth = 1.4 * invZoom;
    ctx.stroke();

    // 4 Big draggable Master Corner Pins (always individually selectable & visible outside bounds)
    const pinR = 11 * invZoom;
    const fontPx = Math.round(12 * invZoom);
    ctx.font = `700 ${fontPx}px "Consolas", monospace`;

    for (let i = 0; i < 4; i++) {
      const c = corners[i];
      const isSel = isCalCornerHighlighted(i);
      const isDirectCorner = getCalCornerIndex(selectedCalTarget) === i;
      const pinColor = isDirectCorner ? '#f59e0b' : activeSideIdx >= 0 && isSel ? '#00e5ff' : isSel ? '#f59e0b' : '#18181c';

      // Crosshair tick behind pin for precision placement
      const tick = 18 * invZoom;
      ctx.beginPath();
      ctx.moveTo(c.x - tick, c.y);
      ctx.lineTo(c.x + tick, c.y);
      ctx.moveTo(c.x, c.y - tick);
      ctx.lineTo(c.x, c.y + tick);
      ctx.strokeStyle = isSel ? pinColor : 'rgba(255, 255, 255, 0.45)';
      ctx.lineWidth = 1.6 * invZoom;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(c.x, c.y, isSel ? pinR * 1.15 : pinR, 0, Math.PI * 2);
      ctx.fillStyle = pinColor;
      ctx.fill();
      ctx.lineWidth = 3 * invZoom;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();

      // Readable dark pill badge for corner label & coordinates
      const text = `${labels[i]} (${Math.round(c.x)}, ${Math.round(c.y)})`;
      const tw = ctx.measureText(text).width;
      const padX = 6 * invZoom;
      const padY = 4 * invZoom;
      const bw = tw + padX * 2;
      const bh = fontPx + padY * 2;
      const bx = i === 1 || i === 2 ? c.x - bw - 14 * invZoom : c.x + 14 * invZoom;
      const by = i === 2 || i === 3 ? c.y + 10 * invZoom : c.y - bh - 10 * invZoom;

      ctx.fillStyle = 'rgba(14, 15, 20, 0.9)';
      ctx.strokeStyle = isSel ? pinColor : 'rgba(255, 255, 255, 0.4)';
      ctx.lineWidth = 1.4 * invZoom;
      ctx.fillRect(bx, by, bw, bh);
      ctx.strokeRect(bx, by, bw, bh);

      ctx.fillStyle = '#ffffff';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, bx + padX, by + bh * 0.52);
    }
    ctx.restore();
    return;
  }

  // Draw optional snap grid dots
  if (state.snap.toGrid) {
    const gs = Math.max(10, state.snap.gridSize || 20);
    ctx.save();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
    for (let x = gs; x < CANVAS_W; x += gs) {
      for (let y = gs; y < CANVAS_H; y += gs) {
        ctx.fillRect(x - 0.8 * invZoom, y - 0.8 * invZoom, 1.6 * invZoom, 1.6 * invZoom);
      }
    }
    ctx.restore();
  }

  for (const surface of state.surfaces) {
    if (!surface.appearance.visible) continue;
    const isSel = surface.id === selectedSurfaceId;
    const strokeCol = surface.isMask
      ? isSel
        ? '#ff4d6d'
        : 'rgba(239, 68, 68, 0.55)'
      : isSel
      ? '#00e5ff'
      : 'rgba(255, 255, 255, 0.35)';

    ctx.save();

    // Draw outline
    const outline = getSurfaceOutlinePolygon(surface);
    if (outline.length >= 2) {
      ctx.beginPath();
      ctx.moveTo(outline[0].x, outline[0].y);
      for (let i = 1; i < outline.length; i++) {
        ctx.lineTo(outline[i].x, outline[i].y);
      }
      ctx.closePath();
      ctx.strokeStyle = strokeCol;
      ctx.lineWidth = (isSel ? 2.2 : 1.2) * invZoom;
      if (surface.isMask) ctx.setLineDash([7 * invZoom, 5 * invZoom]);
      ctx.stroke();
      ctx.setLineDash([]);

      // Highlight hovered edge (when not Shift-inserting) or selected edge in Mapper view
      if (
        !modKeys.shift &&
        hoveredEdge &&
        hoveredEdge.surfaceId === surface.id &&
        surface.type !== 'grid' &&
        !(isSel && hoveredEdge.edgeIdx === selectedEdgeIdx)
      ) {
        const a = surface.points[hoveredEdge.edgeIdx];
        const b = surface.points[(hoveredEdge.edgeIdx + 1) % surface.points.length];
        if (a && b) {
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.strokeStyle = 'rgba(0, 229, 255, 0.85)';
          ctx.lineWidth = 4.2 * invZoom;
          ctx.stroke();
        }
      }

      if (isSel && selectedEdgeIdx >= 0 && selectedEdgeIdx < surface.points.length && surface.type !== 'grid') {
        const a = surface.points[selectedEdgeIdx];
        const b = surface.points[(selectedEdgeIdx + 1) % surface.points.length];
        if (a && b) {
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.strokeStyle = '#f59e0b';
          ctx.lineWidth = 4.6 * invZoom;
          ctx.stroke();

          // Midpoint diamond grip on selected edge
          const mx = (a.x + b.x) * 0.5;
          const my = (a.y + b.y) * 0.5;
          const r = 5.5 * invZoom;
          ctx.beginPath();
          ctx.moveTo(mx, my - r);
          ctx.lineTo(mx + r, my);
          ctx.lineTo(mx, my + r);
          ctx.lineTo(mx - r, my);
          ctx.closePath();
          ctx.fillStyle = '#f59e0b';
          ctx.fill();
          ctx.lineWidth = 1.6 * invZoom;
          ctx.strokeStyle = '#ffffff';
          ctx.stroke();
        }
      }
    }

    // For selected Grid surface, draw smooth interior spline wire lines
    if (surface.type === 'grid' && isSel) {
      const cols = surface.gridCols || 3;
      const rows = surface.gridRows || 3;
      const pts = surface.points;
      ctx.strokeStyle = 'rgba(0, 229, 255, 0.45)';
      ctx.lineWidth = 1.1 * invZoom;

      // Horizontal curved wires
      for (let r = 0; r < rows; r++) {
        const v = r / (rows - 1);
        ctx.beginPath();
        for (let s = 0; s <= 24; s++) {
          const p = evaluateGridPoint(pts, cols, rows, s / 24, v);
          if (s === 0) ctx.moveTo(p.x, p.y);
          else ctx.lineTo(p.x, p.y);
        }
        ctx.stroke();
      }
      // Vertical curved wires
      for (let c = 0; c < cols; c++) {
        const u = c / (cols - 1);
        ctx.beginPath();
        for (let s = 0; s <= 24; s++) {
          const p = evaluateGridPoint(pts, cols, rows, u, s / 24);
          if (s === 0) ctx.moveTo(p.x, p.y);
          else ctx.lineTo(p.x, p.y);
        }
        ctx.stroke();
      }
    }

    // Show subtle perpendicular gravity indicator arrow when Top Border ⊥ gravity mode is active
    if (
      isSel &&
      !surface.isMask &&
      surface.appearance.sourceType === 'shader' &&
      PHYSICS_ANIMATION_MAP.has(surface.appearance.shaderId) &&
      surface.appearance.shaderUniforms?.customVars?.gravityMode === 'top_edge'
    ) {
      const w = buildCollisionWorld(state, surface, 'top_edge');
      if (w.topBorderEdge) {
        const e = w.topBorderEdge;
        const { gx, gy } = w.gravityDir;
        const len = 42 * invZoom;
        const x1 = e.mx;
        const y1 = e.my;
        const x2 = x1 + gx * len;
        const y2 = y1 + gy * len;
        ctx.strokeStyle = '#f59e0b';
        ctx.lineWidth = 2.6 * invZoom;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        // Arrowhead
        const head = 9 * invZoom;
        ctx.moveTo(x2, y2);
        ctx.lineTo(x2 - gx * head + gy * head * 0.6, y2 - gy * head - gx * head * 0.6);
        ctx.moveTo(x2, y2);
        ctx.lineTo(x2 - gx * head - gy * head * 0.6, y2 - gy * head + gx * head * 0.6);
        ctx.stroke();
      }
    }

    // Draw vertices / handles for selected surface (and subtle dots for unselected)
    const handleR = (isSel ? 6.5 : 3.2) * invZoom;
    for (let i = 0; i < surface.points.length; i++) {
      const pt = surface.points[i];
      const isSelectedV = isSel && i === selectedVertexIdx;
      const isHovered = hoveredHandle && hoveredHandle.surfaceId === surface.id && hoveredHandle.vertexIdx === i;

      if (!isSel && !isHovered) {
        ctx.fillStyle = 'rgba(255,255,255,0.35)';
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, handleR, 0, Math.PI * 2);
        ctx.fill();
        continue;
      }

      ctx.beginPath();
      ctx.arc(pt.x, pt.y, isSelectedV ? handleR * 1.2 : handleR, 0, Math.PI * 2);
      ctx.fillStyle = isSelectedV ? '#ffffff' : surface.isMask ? '#ef4444' : '#0b0e14';
      ctx.fill();
      ctx.lineWidth = (isSelectedV ? 2.6 : 2.0) * invZoom;
      ctx.strokeStyle = isSelectedV ? '#f59e0b' : surface.isMask ? '#fca5a5' : '#00e5ff';
      ctx.stroke();

      // Vertex index label on selected surface
      if (isSel) {
        ctx.font = `700 ${Math.round(11 * invZoom)}px "Consolas", monospace`;
        ctx.fillStyle = isSelectedV ? '#f59e0b' : '#a5f3fc';
        ctx.fillText(String(i + 1), pt.x + 10 * invZoom, pt.y - 8 * invZoom);
      }

      // Photoshop-style Alt+Hover red delete ring on removable vertices
      if (modKeys.alt && isHovered && surface.type !== 'grid' && surface.points.length > 3) {
        const rr = 11 * invZoom;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, rr, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(239, 68, 68, 0.28)';
        ctx.fill();
        ctx.lineWidth = 2.2 * invZoom;
        ctx.strokeStyle = '#ef4444';
        ctx.stroke();
        const xArm = 4.5 * invZoom;
        ctx.beginPath();
        ctx.moveTo(pt.x - xArm, pt.y - xArm);
        ctx.lineTo(pt.x + xArm, pt.y + xArm);
        ctx.moveTo(pt.x + xArm, pt.y - xArm);
        ctx.lineTo(pt.x - xArm, pt.y + xArm);
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2 * invZoom;
        ctx.stroke();
      }
    }

    ctx.restore();
  }

  // Photoshop-style Shift+Hover green "+" insertion preview on edges
  if (modKeys.shift && hoveredEdge && !drag.mode) {
    const { x, y } = hoveredEdge;
    ctx.save();
    const r = 9.5 * invZoom;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(34, 197, 94, 0.28)';
    ctx.fill();
    ctx.lineWidth = 2.2 * invZoom;
    ctx.strokeStyle = '#22c55e';
    ctx.stroke();

    const arm = 4.5 * invZoom;
    ctx.beginPath();
    ctx.moveTo(x - arm, y);
    ctx.lineTo(x + arm, y);
    ctx.moveTo(x, y - arm);
    ctx.lineTo(x, y + arm);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2 * invZoom;
    ctx.stroke();
    ctx.restore();
  }

  // Active Snap Reticle Guide
  if (drag.mode === 'vertex' && drag.snappedTo) {
    const { x, y, type } = drag.snappedTo;
    ctx.save();
    ctx.strokeStyle = type === 'vertex' ? '#22c55e' : '#f59e0b';
    ctx.lineWidth = 1.6 * invZoom;
    const arm = 18 * invZoom;
    ctx.beginPath();
    ctx.moveTo(x - arm, y);
    ctx.lineTo(x + arm, y);
    ctx.moveTo(x, y - arm);
    ctx.lineTo(x, y + arm);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x, y, 11 * invZoom, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}

/* ============================================================================
 * Viewport Pointer & Keyboard Interactions
 * ============================================================================ */
function findHitHandle(cx, cy) {
  const hitRadius = 12 / Math.max(0.25, cam.zoom);

  // Check selected surface first so overlapping shared corners prioritize active surface
  const ordered = [...state.surfaces].reverse();
  const selIdx = ordered.findIndex((s) => s.id === selectedSurfaceId);
  if (selIdx > 0) {
    const [sel] = ordered.splice(selIdx, 1);
    ordered.unshift(sel);
  }

  for (const s of ordered) {
    if (!s.appearance.visible || s.locked) continue;
    for (let i = 0; i < s.points.length; i++) {
      const d = Math.hypot(cx - s.points[i].x, cy - s.points[i].y);
      if (d <= hitRadius) {
        return { surfaceId: s.id, vertexIdx: i };
      }
    }
  }
  return null;
}

function findHitSurface(cx, cy) {
  // Top-most surface first (reverse Z-order)
  for (let i = state.surfaces.length - 1; i >= 0; i--) {
    const s = state.surfaces[i];
    if (!s.appearance.visible) continue;
    if (pointInSurface(cx, cy, s)) return s;
  }
  return null;
}

/**
 * Find closest edge of any editable (non-grid, unlocked) surface within threshold,
 * prioritizing the currently selected surface.
 */
function findHitEdge(cx, cy, maxDistCanvas = null) {
  const threshold = maxDistCanvas ?? (22 / Math.max(0.25, cam.zoom));
  const ordered = [...state.surfaces].reverse();
  const selIdx = ordered.findIndex((s) => s.id === selectedSurfaceId);
  if (selIdx > 0) {
    const [sel] = ordered.splice(selIdx, 1);
    ordered.unshift(sel);
  }

  let best = null;
  for (const s of ordered) {
    if (!s.appearance.visible || s.locked || s.type === 'grid') continue;
    const pts = s.points;
    for (let i = 0; i < pts.length; i++) {
      const info = distanceToSegment(cx, cy, pts[i], pts[(i + 1) % pts.length]);
      if (info.dist <= threshold && (!best || info.dist < best.dist)) {
        best = {
          surfaceId: s.id,
          edgeIdx: i,
          x: info.x,
          y: info.y,
          dist: info.dist,
        };
      }
    }
    if (best && s.id === selectedSurfaceId) break;
  }
  return best;
}

function insertPointOnSurface(surf, edgeIdx, x, y) {
  if (!surf || surf.locked) return false;
  if (surf.type === 'grid') {
    showToast('Use 3×3 / 4×4 / 5×5 grid subdivisions in Inspector');
    return false;
  }
  if (surf.points.length >= 32) {
    showToast('Maximum 32 points per surface');
    return false;
  }
  pushUndoSnapshot();
  // Automatically promote 4-point Quad to freeform Polygon when refining with extra points
  if (surf.type === 'quad') {
    surf.type = 'polygon';
  }
  const insertAt = edgeIdx + 1;
  surf.points.splice(insertAt, 0, {
    x: Math.round(x * 100) / 100,
    y: Math.round(y * 100) / 100,
  });
  selectedSurfaceId = surf.id;
  selectedVertexIdx = insertAt;
  renderLayerList();
  renderInspector();
  broadcastState();
  scheduleAutoSave();
  showToast(`Added point #${insertAt + 1} (${surf.points.length} pts)`);
  return true;
}

function removePointFromSurface(surf, vertexIdx) {
  if (!surf || surf.locked) return false;
  if (surf.type === 'grid') {
    showToast('Use 3×3 / 4×4 / 5×5 grid subdivisions in Inspector');
    return false;
  }
  if (surf.points.length <= 3) {
    showToast('Surface requires at least 3 points');
    return false;
  }
  pushUndoSnapshot();
  if (surf.type === 'quad') {
    surf.type = 'polygon';
  }
  surf.points.splice(vertexIdx, 1);
  selectedSurfaceId = surf.id;
  selectedVertexIdx = Math.max(0, Math.min(vertexIdx, surf.points.length - 1));
  renderLayerList();
  renderInspector();
  broadcastState();
  scheduleAutoSave();
  showToast(`Removed point (${surf.points.length} pts remaining)`);
  return true;
}

els.viewportArea.addEventListener('wheel', (e) => {
  e.preventDefault();
  const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
  zoomAt(e.clientX, e.clientY, factor);
}, { passive: false });

els.viewportArea.addEventListener('pointerdown', (e) => {
  if (e.target.closest('.viewport-hud') || e.target.closest('.cal-panel')) return;
  if (e.button === 1 || (e.button === 0 && cam.spaceDown)) {
    cam.isPanning = true;
    cam.panMoved = false;
    cam.panFromEmptyBg = false;
    cam.panStartClientX = e.clientX;
    cam.panStartClientY = e.clientY;
    cam.panStartX = cam.panX;
    cam.panStartY = cam.panY;
    els.viewportArea.classList.add('panning');
    els.viewportArea.setPointerCapture(e.pointerId);
    return;
  }

  if (e.button !== 0) return;
  const pt = clientToCanvas(e.clientX, e.clientY);

  // When in Projector Calibration Mode, drag individual corners, perspective-warp sides, or shift whole frame
  if (state.calibration?.enabled) {
    const corners = state.calibration.corners;
    const hitR = 18 / Math.max(0.25, cam.zoom);

    // 1. Prioritize individual corner pins so corners are always individually selectable
    for (let i = 0; i < 4; i++) {
      if (Math.hypot(pt.x - corners[i].x, pt.y - corners[i].y) <= hitR) {
        selectedCalTarget = `c:${i}`;
        syncCalibrationUI();
        calDrag = {
          mode: 'corner',
          idx: i,
          startX: pt.x,
          startY: pt.y,
          startClientX: e.clientX,
          startClientY: e.clientY,
          moved: false,
          origCorners: corners.map((c) => ({ x: c.x, y: c.y })),
        };
        els.viewportArea.setPointerCapture(e.pointerId);
        return;
      }
    }

    // 2. Check side midpoint diamond handles or side edge lines (perspective side warp)
    const sideIdx = findHitCalSide(pt.x, pt.y, corners);
    if (sideIdx >= 0) {
      selectedCalTarget = `s:${sideIdx}`;
      syncCalibrationUI();
      calDrag = {
        mode: e.altKey ? 'side-taper' : 'side',
        idx: sideIdx,
        startX: pt.x,
        startY: pt.y,
        startClientX: e.clientX,
        startClientY: e.clientY,
        moved: false,
        origCorners: corners.map((c) => ({ x: c.x, y: c.y })),
      };
      els.viewportArea.setPointerCapture(e.pointerId);
      return;
    }

    // 3. Drag inside Master Warp Quad to shift entire projection X/Y
    if (pointInSurface(pt.x, pt.y, { type: 'quad', points: corners })) {
      selectedCalTarget = 'all';
      syncCalibrationUI();
      calDrag = {
        mode: 'frame',
        idx: -1,
        startX: pt.x,
        startY: pt.y,
        startClientX: e.clientX,
        startClientY: e.clientY,
        moved: false,
        origCorners: corners.map((c) => ({ x: c.x, y: c.y })),
      };
      els.viewportArea.setPointerCapture(e.pointerId);
      return;
    }

    // 4. Otherwise pan viewport cleanly
    cam.isPanning = true;
    cam.panMoved = false;
    cam.panFromEmptyBg = false;
    cam.panStartClientX = e.clientX;
    cam.panStartClientY = e.clientY;
    cam.panStartX = cam.panX;
    cam.panStartY = cam.panY;
    els.viewportArea.classList.add('panning');
    els.viewportArea.setPointerCapture(e.pointerId);
    return;
  }

  // Photoshop-style Alt + Click on a vertex handle removes that point
  if (e.altKey) {
    const hitH = findHitHandle(pt.x, pt.y);
    if (hitH) {
      e.preventDefault();
      const surf = state.surfaces.find((s) => s.id === hitH.surfaceId);
      removePointFromSurface(surf, hitH.vertexIdx);
      return;
    }
  }

  // Photoshop-style Shift + Click adds a point on the clicked edge (or nearest edge of selected surface)
  if (e.shiftKey) {
    const edgeHit = findHitEdge(pt.x, pt.y);
    if (edgeHit) {
      e.preventDefault();
      const surf = state.surfaces.find((s) => s.id === edgeHit.surfaceId);
      insertPointOnSurface(surf, edgeHit.edgeIdx, edgeHit.x, edgeHit.y);
      return;
    }
    const sel = getSelectedSurface();
    if (sel && !sel.locked && sel.type !== 'grid' && sel.points.length >= 3) {
      // Find closest edge on selected surface and insert right at clicked coordinate
      let bestIdx = 0;
      let bestDist = Infinity;
      for (let i = 0; i < sel.points.length; i++) {
        const info = distanceToSegment(pt.x, pt.y, sel.points[i], sel.points[(i + 1) % sel.points.length]);
        if (info.dist < bestDist) {
          bestDist = info.dist;
          bestIdx = i;
        }
      }
      e.preventDefault();
      insertPointOnSurface(sel, bestIdx, pt.x, pt.y);
      return;
    }
  }

  // 1. Check vertex handle hit
  const hitH = findHitHandle(pt.x, pt.y);
  if (hitH) {
    selectedSurfaceId = hitH.surfaceId;
    selectedVertexIdx = hitH.vertexIdx;
    selectedEdgeIdx = -1;
    const surf = getSelectedSurface();
    if (!surf.locked) {
      pushUndoSnapshot();
      drag.mode = 'vertex';
      drag.surfaceId = surf.id;
      drag.vertexIdx = hitH.vertexIdx;
      drag.startCanvasX = pt.x;
      drag.startCanvasY = pt.y;
      drag.startClientX = e.clientX;
      drag.startClientY = e.clientY;
      drag.origPoint = { x: surf.points[hitH.vertexIdx].x, y: surf.points[hitH.vertexIdx].y };
      drag.snappedTo = null;
      drag.moved = false;
      els.viewportArea.setPointerCapture(e.pointerId);
    }
    renderLayerList();
    renderInspector();
    return;
  }

  // 2. Check edge hit (selects edge and allows dragging both endpoints together)
  const hitEdge = findHitEdge(pt.x, pt.y, 12 / Math.max(0.25, cam.zoom));
  if (hitEdge) {
    selectedSurfaceId = hitEdge.surfaceId;
    selectedEdgeIdx = hitEdge.edgeIdx;
    selectedVertexIdx = hitEdge.edgeIdx;
    const surf = getSelectedSurface();
    if (surf && !surf.locked) {
      pushUndoSnapshot();
      const idxA = hitEdge.edgeIdx;
      const idxB = (hitEdge.edgeIdx + 1) % surf.points.length;
      drag.mode = 'edge';
      drag.surfaceId = surf.id;
      drag.edgeIdx = hitEdge.edgeIdx;
      drag.startCanvasX = pt.x;
      drag.startCanvasY = pt.y;
      drag.startClientX = e.clientX;
      drag.startClientY = e.clientY;
      drag.origPoints = [
        { x: surf.points[idxA].x, y: surf.points[idxA].y },
        { x: surf.points[idxB].x, y: surf.points[idxB].y },
      ];
      drag.moved = false;
      els.viewportArea.setPointerCapture(e.pointerId);
    }
    renderLayerList();
    renderInspector();
    return;
  }

  // 3. Check surface body hit
  const hitSurf = findHitSurface(pt.x, pt.y);
  if (hitSurf) {
    selectedSurfaceId = hitSurf.id;
    selectedEdgeIdx = -1;
    selectedVertexIdx = Math.min(selectedVertexIdx, hitSurf.points.length - 1);
    if (!hitSurf.locked) {
      pushUndoSnapshot();
      drag.mode = 'surface';
      drag.surfaceId = hitSurf.id;
      drag.startCanvasX = pt.x;
      drag.startCanvasY = pt.y;
      drag.startClientX = e.clientX;
      drag.startClientY = e.clientY;
      drag.origPoints = hitSurf.points.map((p) => ({ x: p.x, y: p.y }));
      drag.moved = false;
      els.viewportArea.setPointerCapture(e.pointerId);
    }
    renderLayerList();
    renderInspector();
  } else {
    // Click & drag on empty viewing area pans the canvas smoothly!
    // (Quick click without dragging deselects the active surface on pointerup.)
    cam.isPanning = true;
    cam.panMoved = false;
    cam.panFromEmptyBg = true;
    cam.panStartClientX = e.clientX;
    cam.panStartClientY = e.clientY;
    cam.panStartX = cam.panX;
    cam.panStartY = cam.panY;
    els.viewportArea.classList.add('panning');
    els.viewportArea.setPointerCapture(e.pointerId);
  }
});

els.viewportArea.addEventListener('pointermove', (e) => {
  modKeys.shift = e.shiftKey;
  modKeys.alt = e.altKey;

  if (cam.isPanning) {
    const dx = e.clientX - cam.panStartClientX;
    const dy = e.clientY - cam.panStartClientY;
    if (Math.hypot(dx, dy) >= 4) cam.panMoved = true;
    cam.panX = cam.panStartX + dx;
    cam.panY = cam.panStartY + dy;
    applyCameraTransform();
    return;
  }

  const pt = clientToCanvas(e.clientX, e.clientY);
  lastPointerCanvas = pt;
  els.cursorCoords.textContent = `X: ${pt.x.toFixed(1)}  Y: ${pt.y.toFixed(1)}`;

  if (calDrag.mode && state.calibration?.enabled) {
    // Require a real drag (>4px) so clicking near a corner/side ONLY selects it without moving/snapping
    if (!calDrag.moved) {
      if (Math.hypot(e.clientX - calDrag.startClientX, e.clientY - calDrag.startClientY) < 4) {
        return;
      }
      calDrag.moved = true;
    }

    const corners = state.calibration.corners;
    const orig = calDrag.origCorners;
    const dx = pt.x - calDrag.startX;
    const dy = pt.y - calDrag.startY;

    if (calDrag.mode === 'corner' && orig) {
      // Relative delta movement so grabbing slightly off-center never jumps the corner
      corners[calDrag.idx].x = Math.round((orig[calDrag.idx].x + dx) * 100) / 100;
      corners[calDrag.idx].y = Math.round((orig[calDrag.idx].y + dy) * 100) / 100;
    } else if ((calDrag.mode === 'side' || calDrag.mode === 'side-taper') && orig) {
      const s = CAL_SIDES[calDrag.idx];
      if (e.altKey || calDrag.mode === 'side-taper') {
        // Alt+Drag on a side: symmetric perspective keystone taper (pinch/widen)
        const isHoriz = calDrag.idx === 0 || calDrag.idx === 2;
        const delta = isHoriz ? dx : dy;
        taperCalSide(calDrag.idx, delta, orig);
        return;
      }
      // Normal side drag: perspective-warp both endpoints of the side cleanly
      corners[s.a].x = Math.round((orig[s.a].x + dx) * 100) / 100;
      corners[s.a].y = Math.round((orig[s.a].y + dy) * 100) / 100;
      corners[s.b].x = Math.round((orig[s.b].x + dx) * 100) / 100;
      corners[s.b].y = Math.round((orig[s.b].y + dy) * 100) / 100;
    } else if (calDrag.mode === 'frame' && orig) {
      for (let i = 0; i < 4; i++) {
        corners[i].x = Math.round((orig[i].x + dx) * 100) / 100;
        corners[i].y = Math.round((orig[i].y + dy) * 100) / 100;
      }
    }
    broadcastState('STATE_SYNC');
    return;
  }

  if (state.calibration?.enabled) {
    const corners = state.calibration.corners;
    const hitR = 18 / Math.max(0.25, cam.zoom);
    const overCorner = corners.some((c) => Math.hypot(pt.x - c.x, pt.y - c.y) <= hitR);
    hoveredCalSide = overCorner ? -1 : findHitCalSide(pt.x, pt.y, corners);
    if (overCorner) {
      els.viewportArea.style.cursor = 'move';
    } else if (hoveredCalSide >= 0) {
      els.viewportArea.style.cursor =
        hoveredCalSide === 0 || hoveredCalSide === 2 ? 'ns-resize' : 'ew-resize';
    } else {
      els.viewportArea.style.cursor = 'grab';
    }
    return;
  }

  if (drag.mode === 'vertex') {
    // Require >4px drag before moving so clicking near a point ONLY selects it without jumping
    if (!drag.moved) {
      if (Math.hypot(e.clientX - drag.startClientX, e.clientY - drag.startClientY) < 4) {
        return;
      }
      drag.moved = true;
    }
    const surf = state.surfaces.find((s) => s.id === drag.surfaceId);
    if (!surf || !drag.origPoint) return;
    const targetX = drag.origPoint.x + (pt.x - drag.startCanvasX);
    const targetY = drag.origPoint.y + (pt.y - drag.startCanvasY);
    const snapped = snapCoordinate(targetX, targetY, state, surf.id, drag.vertexIdx);
    surf.points[drag.vertexIdx] = { x: snapped.x, y: snapped.y };
    drag.snappedTo = snapped.snappedTo;
    updateVertexCoordInputs();
    broadcastState('STATE_SYNC');
    return;
  }

  if (drag.mode === 'edge') {
    if (!drag.moved) {
      if (Math.hypot(e.clientX - drag.startClientX, e.clientY - drag.startClientY) < 4) {
        return;
      }
      drag.moved = true;
    }
    const surf = state.surfaces.find((s) => s.id === drag.surfaceId);
    if (!surf || !drag.origPoints || drag.origPoints.length < 2) return;
    const dx = pt.x - drag.startCanvasX;
    const dy = pt.y - drag.startCanvasY;
    const idxA = drag.edgeIdx;
    const idxB = (drag.edgeIdx + 1) % surf.points.length;
    surf.points[idxA].x = Math.round((drag.origPoints[0].x + dx) * 100) / 100;
    surf.points[idxA].y = Math.round((drag.origPoints[0].y + dy) * 100) / 100;
    surf.points[idxB].x = Math.round((drag.origPoints[1].x + dx) * 100) / 100;
    surf.points[idxB].y = Math.round((drag.origPoints[1].y + dy) * 100) / 100;
    updateVertexCoordInputs();
    broadcastState('STATE_SYNC');
    return;
  }

  if (drag.mode === 'surface') {
    if (!drag.moved) {
      if (Math.hypot(e.clientX - drag.startClientX, e.clientY - drag.startClientY) < 4) {
        return;
      }
      drag.moved = true;
    }
    const surf = state.surfaces.find((s) => s.id === drag.surfaceId);
    if (!surf || !drag.origPoints) return;
    const dx = pt.x - drag.startCanvasX;
    const dy = pt.y - drag.startCanvasY;
    for (let i = 0; i < surf.points.length; i++) {
      surf.points[i].x = Math.round((drag.origPoints[i].x + dx) * 100) / 100;
      surf.points[i].y = Math.round((drag.origPoints[i].y + dy) * 100) / 100;
    }
    updateVertexCoordInputs();
    broadcastState('STATE_SYNC');
    return;
  }

  hoveredHandle = findHitHandle(pt.x, pt.y);
  hoveredEdge = !hoveredHandle
    ? findHitEdge(pt.x, pt.y, (modKeys.shift ? 22 : 12) / Math.max(0.25, cam.zoom))
    : null;

  if (cam.spaceDown) {
    els.viewportArea.style.cursor = 'grab';
  } else if (modKeys.alt && hoveredHandle) {
    els.viewportArea.style.cursor = 'not-allowed';
  } else if (modKeys.shift && hoveredEdge) {
    els.viewportArea.style.cursor = 'copy';
  } else if (hoveredHandle) {
    els.viewportArea.style.cursor = 'move';
  } else if (hoveredEdge) {
    const s = state.surfaces.find((surf) => surf.id === hoveredEdge.surfaceId);
    const a = s?.points[hoveredEdge.edgeIdx];
    const b = s?.points[(hoveredEdge.edgeIdx + 1) % (s?.points.length || 1)];
    if (a && b) {
      const horiz = Math.abs(b.x - a.x) >= Math.abs(b.y - a.y);
      els.viewportArea.style.cursor = horiz ? 'ns-resize' : 'ew-resize';
    } else {
      els.viewportArea.style.cursor = 'move';
    }
  } else if (findHitSurface(pt.x, pt.y)) {
    els.viewportArea.style.cursor = 'pointer';
  } else {
    els.viewportArea.style.cursor = 'grab';
  }
});

els.viewportArea.addEventListener('pointerup', (e) => {
  if (calDrag.mode) {
    const didMove = calDrag.moved;
    calDrag = { mode: null, idx: -1, startX: 0, startY: 0, startClientX: 0, startClientY: 0, moved: false, origCorners: null };
    if (didMove) scheduleAutoSave();
    return;
  }
  if (cam.isPanning) {
    const wasPlainBgClick = cam.panFromEmptyBg && !cam.panMoved;
    cam.isPanning = false;
    cam.panFromEmptyBg = false;
    if (!cam.spaceDown) els.viewportArea.classList.remove('panning');
    if (wasPlainBgClick) {
      selectedSurfaceId = null;
      renderLayerList();
      renderInspector();
    }
    return;
  }
  if (drag.mode) {
    if (!drag.moved) {
      undoStack.pop(); // no actual move occurred
    } else {
      scheduleAutoSave();
    }
    drag.mode = null;
    drag.snappedTo = null;
    drag.origPoints = null;
  }
});

// Double-click edge on Quad, Polygon, or Blackout Mask to insert a new vertex
els.viewportArea.addEventListener('dblclick', (e) => {
  if (e.target.closest('.viewport-hud')) return;
  const pt = clientToCanvas(e.clientX, e.clientY);
  const edgeHit = findHitEdge(pt.x, pt.y);
  if (!edgeHit) return;
  const surf = state.surfaces.find((s) => s.id === edgeHit.surfaceId);
  insertPointOnSurface(surf, edgeHit.edgeIdx, edgeHit.x, edgeHit.y);
});

// Right-click vertex on Quad/Polygon/Mask to remove it
els.viewportArea.addEventListener('contextmenu', (e) => {
  const pt = clientToCanvas(e.clientX, e.clientY);
  const hitH = findHitHandle(pt.x, pt.y);
  if (!hitH) return;
  const surf = state.surfaces.find((s) => s.id === hitH.surfaceId);
  if (!surf || surf.locked || surf.type === 'grid' || surf.points.length <= 3) return;
  e.preventDefault();
  removePointFromSurface(surf, hitH.vertexIdx);
});

/* Keyboard Controls: Micro-Nudging, Blackout (B), Calibration (T), Undo/Redo, Space Pan */
window.addEventListener('keydown', (e) => {
  if (e.key === 'Shift') {
    modKeys.shift = true;
    if (lastPointerCanvas) hoveredEdge = findHitEdge(lastPointerCanvas.x, lastPointerCanvas.y);
  }
  if (e.key === 'Alt') {
    modKeys.alt = true;
  }

  const tag = document.activeElement?.tagName;
  const inInput = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';

  if (e.code === 'Space' && !inInput) {
    cam.spaceDown = true;
    els.viewportArea.classList.add('panning');
    e.preventDefault();
    return;
  }

  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !inInput) {
    e.preventDefault();
    if (e.shiftKey) performRedo();
    else performUndo();
    return;
  }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y' && !inInput) {
    e.preventDefault();
    performRedo();
    return;
  }

  if (inInput) return;

  if (e.key.toLowerCase() === 'b') {
    e.preventDefault();
    toggleBlackout();
    return;
  }
  if (e.key.toLowerCase() === 't') {
    e.preventDefault();
    toggleTestPattern();
    return;
  }
  if (e.key === '0') {
    e.preventDefault();
    fitViewport();
    return;
  }

  // Precision Keyboard Micro-Nudging (Master Calibration corners OR selected surface vertex)
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
    let step = 1.0;
    if (e.ctrlKey || e.metaKey) step = 0.25;
    else if (e.shiftKey) step = 10.0;

    if (state.calibration?.enabled) {
      e.preventDefault();
      const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
      const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
      const corners = state.calibration.corners;
      const cIdx = getCalCornerIndex(selectedCalTarget);
      const sIdx = getCalSideIndex(selectedCalTarget);

      if (selectedCalTarget === 'all') {
        for (let i = 0; i < 4; i++) {
          corners[i].x = Math.round((corners[i].x + dx) * 100) / 100;
          corners[i].y = Math.round((corners[i].y + dy) * 100) / 100;
        }
      } else if (cIdx >= 0 && corners[cIdx]) {
        corners[cIdx].x = Math.round((corners[cIdx].x + dx) * 100) / 100;
        corners[cIdx].y = Math.round((corners[cIdx].y + dy) * 100) / 100;
      } else if (sIdx >= 0) {
        if (e.altKey) {
          // Alt + Arrows on a selected side symmetrically pinches/widens that side!
          const isHoriz = sIdx === 0 || sIdx === 2;
          const delta = isHoriz ? dx : dy;
          if (delta !== 0) taperCalSide(sIdx, delta);
          return;
        }
        const s = CAL_SIDES[sIdx];
        corners[s.a].x = Math.round((corners[s.a].x + dx) * 100) / 100;
        corners[s.a].y = Math.round((corners[s.a].y + dy) * 100) / 100;
        corners[s.b].x = Math.round((corners[s.b].x + dx) * 100) / 100;
        corners[s.b].y = Math.round((corners[s.b].y + dy) * 100) / 100;
      }
      broadcastState();
      scheduleAutoSave();
      return;
    }

    const surf = getSelectedSurface();
    if (!surf || surf.locked) return;

    if (selectedEdgeIdx >= 0 && selectedEdgeIdx < surf.points.length && surf.type !== 'grid') {
      e.preventDefault();
      pushUndoSnapshot();
      const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
      const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
      const idxA = selectedEdgeIdx;
      const idxB = (selectedEdgeIdx + 1) % surf.points.length;
      surf.points[idxA].x = Math.round((surf.points[idxA].x + dx) * 100) / 100;
      surf.points[idxA].y = Math.round((surf.points[idxA].y + dy) * 100) / 100;
      surf.points[idxB].x = Math.round((surf.points[idxB].x + dx) * 100) / 100;
      surf.points[idxB].y = Math.round((surf.points[idxB].y + dy) * 100) / 100;
      updateVertexCoordInputs();
      broadcastState();
      scheduleAutoSave();
      return;
    }

    if (!surf.points[selectedVertexIdx]) return;
    e.preventDefault();

    pushUndoSnapshot();
    const p = surf.points[selectedVertexIdx];
    if (e.key === 'ArrowLeft') p.x = Math.round((p.x - step) * 100) / 100;
    if (e.key === 'ArrowRight') p.x = Math.round((p.x + step) * 100) / 100;
    if (e.key === 'ArrowUp') p.y = Math.round((p.y - step) * 100) / 100;
    if (e.key === 'ArrowDown') p.y = Math.round((p.y + step) * 100) / 100;

    updateVertexCoordInputs();
    broadcastState();
    scheduleAutoSave();
    return;
  }

  if (e.key === 'Delete' || e.key === 'Backspace') {
    const surf = getSelectedSurface();
    if (!surf || surf.locked) return;
    e.preventDefault();
    deleteSelectedSurface();
  }
});

window.addEventListener('keyup', (e) => {
  if (e.key === 'Shift') {
    modKeys.shift = false;
    hoveredEdge = null;
  }
  if (e.key === 'Alt') {
    modKeys.alt = false;
  }
  if (e.code === 'Space') {
    cam.spaceDown = false;
    els.viewportArea.classList.remove('panning');
    els.viewportArea.style.cursor = 'default';
  }
});

window.addEventListener('blur', () => {
  modKeys.shift = false;
  modKeys.alt = false;
  hoveredEdge = null;
});

/* ============================================================================
 * Surface Management & Layer Stack (Drag-to-Reorder, Visibility, Lock, Solo)
 * ============================================================================ */
function addNewSurface(type) {
  pushUndoSnapshot();
  const count = state.surfaces.filter((s) => s.type === type).length + 1;
  const labels = {
    quad: `Quad ${count}`,
    polygon: `Gable Poly ${count}`,
    grid: `Grid Mesh ${count}`,
    mask: `Blackout Mask ${count}`,
  };
  const offset = ((state.surfaces.length % 6) - 2) * 32;
  const surf = createSurface(type, {
    name: labels[type],
    cx: CANVAS_W * 0.5 + offset,
    cy: CANVAS_H * 0.5 + offset,
  });
  state.surfaces.push(surf);
  selectedSurfaceId = surf.id;
  selectedVertexIdx = 0;
  syncAllUI();
  broadcastState();
  scheduleAutoSave();
  showToast(`Added ${surf.name}`);
}

function duplicateSelectedSurface() {
  const surf = getSelectedSurface();
  if (!surf) return;
  pushUndoSnapshot();
  const clone = structuredClone(surf);
  clone.id = generateId('surf');
  clone.name = `${surf.name} Copy`;
  clone.solo = false;
  clone.points = clone.points.map((p) => ({ x: p.x + 28, y: p.y + 28 }));
  const idx = state.surfaces.findIndex((s) => s.id === surf.id);
  state.surfaces.splice(idx + 1, 0, clone);
  selectedSurfaceId = clone.id;
  selectedVertexIdx = 0;
  syncAllUI();
  broadcastState();
  scheduleAutoSave();
}

function deleteSelectedSurface() {
  const idx = state.surfaces.findIndex((s) => s.id === selectedSurfaceId);
  if (idx < 0) return;
  pushUndoSnapshot();
  const removed = state.surfaces.splice(idx, 1)[0];
  selectedSurfaceId = state.surfaces.length ? state.surfaces[Math.min(idx, state.surfaces.length - 1)].id : null;
  selectedVertexIdx = 0;
  syncAllUI();
  broadcastState();
  scheduleAutoSave();
  showToast(`Deleted ${removed.name}`);
}

let draggedLayerId = null;

function renderLayerList() {
  els.layerList.innerHTML = '';
  els.surfaceCountBadge.textContent = String(state.surfaces.length);

  // Display top-of-Z-stack first (standard compositing order)
  const displayOrder = [...state.surfaces].reverse();

  for (const surf of displayOrder) {
    const row = document.createElement('div');
    row.className = 'layer-item';
    if (surf.id === selectedSurfaceId) row.classList.add('selected');
    if (surf.isMask) row.classList.add('is-mask');
    row.draggable = true;
    row.dataset.id = surf.id;

    const badgeChar = { quad: 'Q', polygon: 'P', grid: 'G', mask: 'M' }[surf.type] || 'S';

    row.innerHTML = `
      <span class="layer-type-pill" title="${surf.type}">${badgeChar}</span>
      <span class="layer-name ${surf.appearance.visible ? '' : 'hidden-layer'}" title="Double-click to rename">${escapeHtml(surf.name)}</span>
      <div class="layer-actions">
        <button class="layer-act" data-act="up" title="Move Layer Up (Forward)">▲</button>
        <button class="layer-act" data-act="down" title="Move Layer Down (Backward)">▼</button>
        <button class="layer-act ${surf.solo ? 'active-solo' : ''}" data-act="solo" title="Solo Surface">S</button>
        <button class="layer-act ${surf.locked ? 'active-lock' : ''}" data-act="lock" title="Lock Geometry">${surf.locked ? '🔒' : '🔓'}</button>
        <button class="layer-act ${surf.appearance.visible ? '' : 'dimmed'}" data-act="vis" title="Toggle Visibility">👁</button>
      </div>
    `;

    row.addEventListener('click', (e) => {
      const actBtn = e.target.closest('[data-act]');
      if (actBtn) {
        e.stopPropagation();
        const act = actBtn.dataset.act;
        if (act === 'up' || act === 'down') {
          const idx = state.surfaces.findIndex((s) => s.id === surf.id);
          const targetIdx = act === 'up' ? idx + 1 : idx - 1;
          if (idx >= 0 && targetIdx >= 0 && targetIdx < state.surfaces.length) {
            pushUndoSnapshot();
            const [moved] = state.surfaces.splice(idx, 1);
            state.surfaces.splice(targetIdx, 0, moved);
          }
        } else if (act === 'vis') {
          surf.appearance.visible = !surf.appearance.visible;
        } else if (act === 'lock') {
          surf.locked = !surf.locked;
        } else if (act === 'solo') {
          surf.solo = !surf.solo;
        }
        renderLayerList();
        broadcastState();
        scheduleAutoSave();
        return;
      }
      selectedSurfaceId = surf.id;
      selectedVertexIdx = Math.min(selectedVertexIdx, surf.points.length - 1);
      renderLayerList();
      renderInspector();
    });

    row.querySelector('.layer-name').addEventListener('dblclick', (e) => {
      e.stopPropagation();
      const nextName = prompt('Rename surface:', surf.name);
      if (nextName && nextName.trim()) {
        surf.name = nextName.trim();
        renderLayerList();
        renderInspector();
        broadcastState();
        scheduleAutoSave();
      }
    });

    // Drag-to-reorder Z-index
    row.addEventListener('dragstart', (e) => {
      draggedLayerId = surf.id;
      e.dataTransfer.effectAllowed = 'move';
    });
    row.addEventListener('dragover', (e) => {
      e.preventDefault();
      row.classList.add('drag-over');
    });
    row.addEventListener('dragleave', () => row.classList.remove('drag-over'));
    row.addEventListener('drop', (e) => {
      e.preventDefault();
      row.classList.remove('drag-over');
      if (!draggedLayerId || draggedLayerId === surf.id) return;
      pushUndoSnapshot();
      const fromIdx = state.surfaces.findIndex((s) => s.id === draggedLayerId);
      const toIdx = state.surfaces.findIndex((s) => s.id === surf.id);
      if (fromIdx < 0 || toIdx < 0) return;
      const [moved] = state.surfaces.splice(fromIdx, 1);
      state.surfaces.splice(toIdx, 0, moved);
      draggedLayerId = null;
      renderLayerList();
      broadcastState();
      scheduleAutoSave();
    });

    els.layerList.appendChild(row);
  }
}

/* ============================================================================
 * Right Inspector Rendering & Bindings
 * ============================================================================ */
function populateShaderDropdown() {
  const store = loadAnimationStore();
  els.selectShader.innerHTML = '';

  if (store.custom.length > 0) {
    const customGroup = document.createElement('optgroup');
    customGroup.label = '★ Custom Animations';
    for (const c of store.custom) {
      const opt = document.createElement('option');
      opt.value = `custom:${c.id}`;
      opt.textContent = `★ ${c.name}`;
      customGroup.appendChild(opt);
    }
    els.selectShader.appendChild(customGroup);
  }

  const builtinGroup = document.createElement('optgroup');
  builtinGroup.label = 'Built-In Shaders & Physics';
  for (const sh of SHADER_CATALOG) {
    const opt = document.createElement('option');
    opt.value = sh.id;
    opt.textContent = store.builtinOverrides[sh.id] ? `${sh.name} ✎` : sh.name;
    builtinGroup.appendChild(opt);
  }
  els.selectShader.appendChild(builtinGroup);
}

function renderShaderDynamicSliders(surf) {
  const shDef = SHADER_CATALOG.find((s) => s.id === surf.appearance.shaderId) || SHADER_CATALOG[0];
  els.shaderDynamicSliders.innerHTML = '';

  for (const p of shDef.params) {
    const val = surf.appearance.shaderUniforms[p.key] ?? 0.5;
    const row = document.createElement('div');
    row.className = 'slider-row';
    row.innerHTML = `
      <label title="${p.label}">${p.label}</label>
      <input type="range" min="${p.min}" max="${p.max}" step="${p.step}" value="${val}" />
      <span class="val">${Number(val).toFixed(2)}</span>
    `;
    const input = row.querySelector('input');
    const valSpan = row.querySelector('.val');
    input.addEventListener('input', () => {
      const num = parseFloat(input.value);
      surf.appearance.shaderUniforms[p.key] = num;
      valSpan.textContent = num.toFixed(2);
      broadcastState();
      scheduleAutoSave();
    });
    els.shaderDynamicSliders.appendChild(row);
  }
}

function renderMediaLibraryList(surf) {
  els.mediaLibraryList.innerHTML = '';
  if (!state.mediaLibrary.length) {
    els.mediaLibraryList.innerHTML = '<div class="muted" style="text-align:center;padding:4px">No local media loaded yet</div>';
    els.videoPlaybackBox.hidden = true;
    return;
  }

  let selectedMediaMeta = null;

  for (const item of state.mediaLibrary) {
    const isSel = surf.appearance.mediaId === item.id;
    if (isSel) selectedMediaMeta = item;

    const div = document.createElement('div');
    div.className = `media-item ${isSel ? 'selected' : ''}`;
    div.innerHTML = `
      <span>${item.type === 'video' ? '🎬' : '🖼'}</span>
      <span class="m-name" title="${escapeHtml(item.name)}">${escapeHtml(item.name)}</span>
      <button class="scene-del-btn" title="Remove from library">✕</button>
    `;

    div.addEventListener('click', (e) => {
      if (e.target.closest('.scene-del-btn')) {
        e.stopPropagation();
        removeMediaItem(item.id);
        return;
      }
      surf.appearance.mediaId = item.id;
      surf.appearance.sourceType = 'media';
      renderer.ensureMediaLoaded(item.id);
      renderMediaLibraryList(surf);
      broadcastState();
      scheduleAutoSave();
    });

    els.mediaLibraryList.appendChild(div);
  }

  const showVid = Boolean(selectedMediaMeta && selectedMediaMeta.type === 'video');
  els.videoPlaybackBox.hidden = !showVid;
  if (showVid) {
    const pb = surf.appearance.mediaPlayback;
    els.btnVideoPlayPause.textContent = pb.paused ? 'Play' : 'Pause';
    els.chkVideoLoop.checked = pb.loop !== false;
    els.rngVideoSpeed.value = pb.speed ?? 1;
    els.valVideoSpeed.textContent = `${(pb.speed ?? 1).toFixed(2)}x`;
    els.rngVideoStart.value = pb.trimStart ?? 0;
    els.valVideoStart.textContent = `${Math.round((pb.trimStart ?? 0) * 100)}%`;
    els.rngVideoEnd.value = pb.trimEnd ?? 1;
    els.valVideoEnd.textContent = `${Math.round((pb.trimEnd ?? 1) * 100)}%`;
  }
}

function updateVertexCoordInputs() {
  const surf = getSelectedSurface();
  if (!surf || !surf.points.length) return;
  selectedVertexIdx = Math.max(0, Math.min(selectedVertexIdx, surf.points.length - 1));
  const pt = surf.points[selectedVertexIdx];
  els.vertexIndexLabel.textContent = `Pt #${selectedVertexIdx + 1} / ${surf.points.length}`;
  if (document.activeElement !== els.inputVertexX) els.inputVertexX.value = pt.x.toFixed(2);
  if (document.activeElement !== els.inputVertexY) els.inputVertexY.value = pt.y.toFixed(2);
}

function ensureChristmasConfig(surf) {
  if (!surf.appearance.shaderUniforms.christmas) {
    surf.appearance.shaderUniforms.christmas = createDefaultChristmasConfig();
  } else {
    const def = createDefaultChristmasConfig();
    const cur = surf.appearance.shaderUniforms.christmas;
    surf.appearance.shaderUniforms.christmas = {
      ...def,
      ...cur,
      layers: { ...def.layers, ...(cur.layers || {}) },
    };
  }
  return surf.appearance.shaderUniforms.christmas;
}

function renderInspector() {
  const surf = getSelectedSurface();
  if (!surf) {
    els.selectedTypeBadge.textContent = '—';
    els.inspectorEmpty.hidden = false;
    els.inspectorContent.hidden = true;
    return;
  }

  els.inspectorEmpty.hidden = true;
  els.inspectorContent.hidden = false;
  els.selectedTypeBadge.textContent = surf.type.toUpperCase();
  els.inspName.value = surf.name;

  // Grid subdivisions row
  els.gridSubdivRow.hidden = surf.type !== 'grid';
  if (surf.type === 'grid') {
    for (const btn of els.gridSubdivBtns.querySelectorAll('button')) {
      btn.classList.toggle('active', Number(btn.dataset.grid) === surf.gridCols);
    }
  }

  // Point refinement actions row (available for Quad, Polygon, and Blackout Mask)
  els.polyActionsRow.hidden = surf.type === 'grid';

  // Source section (hidden for blackout masks)
  const app = surf.appearance;
  els.sourceSection.hidden = surf.isMask;
  els.blendModeRow.hidden = surf.isMask;
  els.uvSection.hidden = surf.isMask;

  if (!surf.isMask) {
    const src = app.sourceType || 'shader';
    for (const btn of els.sourceTypeTabs.querySelectorAll('button')) {
      btn.classList.toggle('active', btn.dataset.src === src);
    }
    els.shaderControls.hidden = src !== 'shader';
    els.mediaControls.hidden = src !== 'media';
    els.colorControls.hidden = src !== 'color';

    const customMatch = app.customAnimId && getCustomAnimationById(app.customAnimId);
    els.selectShader.value = customMatch ? `custom:${app.customAnimId}` : app.shaderId || 'outline';
    els.shaderColor1.value = app.shaderUniforms.color1 || '#00f0ff';
    els.shaderColor2.value = app.shaderUniforms.color2 || '#ff2a85';
    renderShaderDynamicSliders(surf);
    if (els.rngShaderZoom) {
      const z = app.uvTransform?.scale ?? 1.0;
      els.rngShaderZoom.value = z;
      els.valShaderZoom.textContent = `${Number(z).toFixed(2)}x`;
    }

    const isXmas = app.shaderId === 'christmas_wonderland';
    const isPhys = PHYSICS_ANIMATION_MAP.has(app.shaderId);
    if (els.gravityModeRow) {
      els.gravityModeRow.hidden = !isPhys || isXmas;
      if (isPhys && !isXmas) {
        const gMode = app.shaderUniforms.customVars?.gravityMode || 'screen';
        for (const btn of els.gravityModeBtns.querySelectorAll('button[data-grav]')) {
          btn.classList.toggle('active', btn.dataset.grav === gMode);
        }
      }
    }
    if (els.christmasControls) {
      els.christmasControls.hidden = !isXmas;
      if (isXmas) {
        const xcfg = ensureChristmasConfig(surf);
        els.btnXmasPlayPause.textContent = xcfg.paused ? 'Play' : 'Pause';
        els.btnXmasPlayPause.classList.toggle('active', Boolean(xcfg.paused));
        for (const btn of els.xmasPresetBtns.querySelectorAll('button[data-preset]')) {
          btn.classList.toggle('active', btn.dataset.preset === xcfg.preset);
        }
        els.selectXmasRole.value = xcfg.regionRole || 'auto';
        els.rngXmasIntensity.value = xcfg.intensity;
        els.valXmasIntensity.textContent = `${Math.round(xcfg.intensity * 100)}%`;
        els.rngXmasSnowfall.value = xcfg.snowfall;
        els.valXmasSnowfall.textContent = `${Math.round(xcfg.snowfall * 100)}%`;
        els.rngXmasTwinkle.value = xcfg.twinkle;
        els.valXmasTwinkle.textContent = `${Math.round(xcfg.twinkle * 100)}%`;
        for (const chk of els.xmasLayersGrid.querySelectorAll('input[data-layer]')) {
          chk.checked = xcfg.layers[chk.dataset.layer] !== false;
        }
      }
    }
    renderMediaLibraryList(surf);
    els.solidColorInput.value = app.color || '#00e5ff';
  }

  // Compositing
  els.rngOpacity.value = app.opacity;
  els.valOpacity.textContent = `${Math.round(app.opacity * 100)}%`;
  els.selectBlendMode.value = app.blendMode || 'normal';

  // Feathering
  const f = app.feather;
  els.rngFeatherTop.value = f.top;
  els.valFeatherTop.textContent = `${Math.round(f.top * 100)}%`;
  els.rngFeatherBottom.value = f.bottom;
  els.valFeatherBottom.textContent = `${Math.round(f.bottom * 100)}%`;
  els.rngFeatherLeft.value = f.left;
  els.valFeatherLeft.textContent = `${Math.round(f.left * 100)}%`;
  els.rngFeatherRight.value = f.right;
  els.valFeatherRight.textContent = `${Math.round(f.right * 100)}%`;

  // UV Transform
  const uv = app.uvTransform;
  els.rngUvScale.value = uv.scale;
  els.valUvScale.textContent = uv.scale.toFixed(2);
  els.rngUvRot.value = uv.rotation;
  els.valUvRot.textContent = `${Math.round(uv.rotation)}°`;
  els.rngCropX.value = uv.cropX;
  els.valCropX.textContent = `${Math.round(uv.cropX * 100)}%`;
  els.rngCropY.value = uv.cropY;
  els.valCropY.textContent = `${Math.round(uv.cropY * 100)}%`;
  els.rngCropW.value = uv.cropW;
  els.valCropW.textContent = `${Math.round(uv.cropW * 100)}%`;
  els.rngCropH.value = uv.cropH;
  els.valCropH.textContent = `${Math.round(uv.cropH * 100)}%`;
  els.chkFlipX.checked = Boolean(uv.flipX);
  els.chkFlipY.checked = Boolean(uv.flipY);

  // Vertex pill selector
  els.vertexPillBar.innerHTML = '';
  for (let i = 0; i < surf.points.length; i++) {
    const b = document.createElement('button');
    b.className = `v-pill ${i === selectedVertexIdx ? 'active' : ''}`;
    b.textContent = `#${i + 1}`;
    b.addEventListener('click', () => {
      selectedVertexIdx = i;
      renderInspector();
    });
    els.vertexPillBar.appendChild(b);
  }
  updateVertexCoordInputs();
}

/* ============================================================================
 * Media Ingestion (IndexedDB Blob Storage -> Zero Base64 Sync)
 * ============================================================================ */
async function ingestLocalMediaFiles(fileList) {
  const files = Array.from(fileList || []);
  if (!files.length) return;

  const surf = getSelectedSurface();
  let lastAddedId = null;

  for (const file of files) {
    const isVideo = file.type.startsWith('video/');
    const isImage = file.type.startsWith('image/');
    if (!isVideo && !isImage) continue;

    const id = generateId('media');
    await storeMediaBlob(id, file);
    state.mediaLibrary.push({
      id,
      name: file.name,
      type: isVideo ? 'video' : 'image',
      mimeType: file.type,
      size: file.size,
    });
    renderer.ensureMediaLoaded(id);
    sync.send('MEDIA_ADDED', { id, name: file.name, mimeType: file.type });
    lastAddedId = id;
  }

  if (lastAddedId && surf && !surf.isMask) {
    surf.appearance.sourceType = 'media';
    surf.appearance.mediaId = lastAddedId;
    showToast(`Assigned media to ${surf.name}`);
  } else if (lastAddedId) {
    showToast('Added media to library');
  }

  renderInspector();
  broadcastState();
  scheduleAutoSave();
}

async function removeMediaItem(mediaId) {
  state.mediaLibrary = state.mediaLibrary.filter((m) => m.id !== mediaId);
  for (const s of state.surfaces) {
    if (s.appearance.mediaId === mediaId) s.appearance.mediaId = null;
  }
  renderer.invalidateMedia(mediaId);
  await deleteMediaBlob(mediaId).catch(() => {});
  sync.send('MEDIA_REMOVED', { id: mediaId });
  renderInspector();
  broadcastState();
  scheduleAutoSave();
}

/* ============================================================================
 * Scenes, Cues, Crossfade Transitions & Playlist Loop
 * ============================================================================ */
function snapshotCurrentAppearances() {
  const map = {};
  for (const s of state.surfaces) {
    map[s.id] = structuredClone(s.appearance);
  }
  return map;
}

function triggerScene(sceneId) {
  const scene = state.scenes.find((sc) => sc.id === sceneId);
  if (!scene) return;

  const fromAppearances = snapshotCurrentAppearances();
  const duration = state.transitionDuration || 0;
  const startTimeMs = Date.now();

  // Apply target scene appearances while preserving 100% of current surface vertex coordinates!
  for (const s of state.surfaces) {
    if (scene.overrides && scene.overrides[s.id]) {
      s.appearance = structuredClone(scene.overrides[s.id]);
      if (s.appearance.sourceType === 'media' && s.appearance.mediaId) {
        renderer.ensureMediaLoaded(s.appearance.mediaId);
      }
    }
  }

  state.activeSceneId = scene.id;
  playlistLastAdvanceMs = startTimeMs;

  renderer.startTransition(fromAppearances, duration, startTimeMs);
  sync.send('SCENE_TRIGGER', {
    state: buildOutputPayload(state),
    fromAppearances,
    duration,
    startTimeMs,
    clockOriginMs,
  });

  renderSceneDeck();
  renderLayerList();
  renderInspector();
  scheduleAutoSave();
}

function captureNewScene() {
  const idx = state.scenes.length + 1;
  const newScene = {
    id: generateId('scene'),
    name: `${idx}: Custom Scene`,
    overrides: snapshotCurrentAppearances(),
  };
  state.scenes.push(newScene);
  state.activeSceneId = newScene.id;
  renderSceneDeck();
  broadcastState();
  scheduleAutoSave();
  showToast(`Saved "${newScene.name}"`);
}

function updateActiveScene() {
  const scene = state.scenes.find((sc) => sc.id === state.activeSceneId);
  if (!scene) {
    captureNewScene();
    return;
  }
  scene.overrides = snapshotCurrentAppearances();
  renderSceneDeck();
  broadcastState();
  scheduleAutoSave();
  showToast(`Updated "${scene.name}"`);
}

function renderSceneDeck() {
  els.sceneDeck.innerHTML = '';
  for (const sc of state.scenes) {
    const isActive = sc.id === state.activeSceneId;
    const card = document.createElement('div');
    card.className = `scene-card ${isActive ? 'active' : ''}`;
    card.dataset.sceneId = sc.id;
    card.innerHTML = `
      <div class="scene-card-top">
        <span class="scene-name" title="Double-click to rename">${escapeHtml(sc.name)}</span>
        ${state.scenes.length > 1 ? '<button class="scene-del-btn" title="Delete Scene">✕</button>' : ''}
      </div>
      <div class="scene-card-meta">
        <span>${isActive ? 'LIVE' : 'CUE'}</span>
        <span>${Object.keys(sc.overrides || {}).length} layers</span>
      </div>
      <div class="scene-progress"></div>
    `;

    card.addEventListener('click', (e) => {
      if (e.target.closest('.scene-del-btn')) {
        e.stopPropagation();
        state.scenes = state.scenes.filter((x) => x.id !== sc.id);
        if (state.activeSceneId === sc.id && state.scenes.length) {
          state.activeSceneId = state.scenes[0].id;
        }
        renderSceneDeck();
        scheduleAutoSave();
        return;
      }
      triggerScene(sc.id);
    });

    card.querySelector('.scene-name').addEventListener('dblclick', (e) => {
      e.stopPropagation();
      const next = prompt('Rename scene:', sc.name);
      if (next && next.trim()) {
        sc.name = next.trim();
        renderSceneDeck();
        scheduleAutoSave();
      }
    });

    els.sceneDeck.appendChild(card);
  }
}

/* ============================================================================
 * Reference Photo Overlay (Strictly Control UI Only)
 * ============================================================================ */
function syncReferencePhotoUI() {
  const ref = state.referenceImage || {};
  const hasImg = Boolean(ref.dataUrl);
  els.refInlineControls.hidden = !hasImg;
  const inCalMode = Boolean(state.calibration?.enabled);
  if (hasImg) {
    const fitMode = ref.fitMode || 'contain';
    els.refPhotoImg.src = ref.dataUrl;
    // Hide flat CSS reference photo while in Calibration Warp Preview (WebGL renders the warped photo directly)
    els.refPhotoImg.hidden = !ref.visible || inCalMode;
    els.refPhotoImg.style.opacity = String(ref.opacity ?? 0.45);
    els.refPhotoImg.style.objectFit = fitMode;
    els.refOpacitySlider.value = ref.opacity ?? 0.45;
    els.btnToggleRefFit.textContent = fitMode === 'cover' ? 'Crop' : 'Fit';
    els.btnToggleRef.style.opacity = ref.visible ? '1' : '0.4';
  } else {
    els.refPhotoImg.hidden = true;
    els.refPhotoImg.removeAttribute('src');
  }
}

function syncCalibrationUI() {
  const cal = state.calibration || createDefaultCalibration();
  state.calibration = cal;
  const warped = isCalibrationWarped(cal);

  els.calPanel.hidden = !cal.enabled;
  els.btnTestPattern.classList.toggle('active', Boolean(cal.enabled));
  els.btnTestPattern.classList.toggle('calibrated', !cal.enabled && warped);
  els.btnTestPattern.querySelector('span').textContent = cal.enabled
    ? 'Calibrating...'
    : warped
    ? 'Calibrated ✓'
    : 'Calibrate';

  els.chkProjectHousePhoto.checked = Boolean(cal.projectHousePhoto);
  els.rngCalPhotoOpacity.value = cal.photoOpacity ?? 0.85;
  els.valCalPhotoOpacity.textContent = `${Math.round((cal.photoOpacity ?? 0.85) * 100)}%`;
  els.chkCalShowGrid.checked = Boolean(state.testPattern);

  for (const btn of els.calCornerSelect.querySelectorAll('button')) {
    btn.classList.toggle('active', btn.dataset.target === selectedCalTarget);
  }
  for (const btn of els.calSideSelect.querySelectorAll('button')) {
    btn.classList.toggle('active', btn.dataset.target === selectedCalTarget);
  }
  els.calTaperRow.hidden = getCalSideIndex(selectedCalTarget) < 0;
  syncReferencePhotoUI();
}

function toggleTestPattern() {
  if (!state.calibration) state.calibration = createDefaultCalibration();
  const nextEnabled = !state.calibration.enabled;
  state.calibration.enabled = nextEnabled;
  if (nextEnabled) {
    // Entering Calibration Studio: project house photo + surface grids onto projector
    state.testPattern = Boolean(state.calibration.showGridOverlay);
    if (state.referenceImage?.dataUrl) {
      renderer.ensureMediaLoaded(HOUSE_PHOTO_MEDIA_ID);
    }
    // Zoom out comfortably so all 4 Master Corners & overscan margins around the box are easy to grab
    fitViewport();
    const r = els.viewportArea.getBoundingClientRect();
    zoomAt(r.left + r.width / 2, r.top + r.height / 2, 0.78);
  } else {
    // Leaving calibration turns off test pattern overlay on output
    state.testPattern = false;
  }
  syncCalibrationUI();
  broadcastState();
  scheduleAutoSave();
}

function saveAndFinishCalibration() {
  if (!state.calibration) state.calibration = createDefaultCalibration();
  state.calibration.enabled = false;
  state.testPattern = false;
  syncCalibrationUI();
  fitViewport();
  broadcastState();
  saveToLocalStorage(state);
  showToast('Calibration saved! Projector warp is locked & active.', 3000);
}

function scaleCalibrationWarp(factor) {
  const corners = state.calibration.corners;
  let cx = 0;
  let cy = 0;
  for (const c of corners) {
    cx += c.x;
    cy += c.y;
  }
  cx /= 4;
  cy /= 4;
  for (const c of corners) {
    c.x = Math.round((cx + (c.x - cx) * factor) * 100) / 100;
    c.y = Math.round((cy + (c.y - cy) * factor) * 100) / 100;
  }
  broadcastState();
  scheduleAutoSave();
}

function resetCalibrationWarp() {
  state.calibration.corners = createDefaultCalibration().corners;
  broadcastState();
  scheduleAutoSave();
  showToast('Reset projector warp to full frame');
}

/* ============================================================================
 * Output Window Launcher (Window Management API + Fallback)
 * ============================================================================ */
async function launchProjectorOutput() {
  let features = 'popup=yes,width=1280,height=720,menubar=no,toolbar=no,location=no,status=no';

  // Attempt Window Management API to auto-target Secondary Monitor / Projector on Windows 11
  if ('getScreenDetails' in window) {
    try {
      const details = await window.getScreenDetails();
      const secondary = details.screens.find((s) => s !== details.currentScreen);
      if (secondary) {
        features = `popup=yes,left=${secondary.availLeft},top=${secondary.availTop},width=${secondary.availWidth},height=${secondary.availHeight},menubar=no,toolbar=no,location=no,status=no`;
        showToast(`Targeting Monitor 2 (${secondary.width}×${secondary.height})`);
      }
    } catch {
      // User declined permission or single monitor — fall back seamlessly
    }
  }

  outputWindowRef = window.open('output.html', 'LuminaMapOutput', features);
  if (!outputWindowRef) {
    showToast('Popup blocked — please allow popups for LuminaMap', 3500);
    return;
  }
  outputWindowRef.focus();
  setTimeout(() => broadcastState('STATE_SYNC'), 450);
}

let exportAbortController = null;

function openExportModal() {
  els.exportProgressBox.hidden = true;
  els.exportBarFill.style.width = '0%';
  els.btnStartExport.disabled = false;
  els.btnStartExport.textContent = 'Export H.264 MP4';
  els.exportModal.hidden = false;
}

function closeExportModal() {
  if (exportAbortController) {
    exportAbortController.abort();
    exportAbortController = null;
  }
  els.exportModal.hidden = true;
}

async function runMp4Export() {
  if (exportAbortController) return;
  exportAbortController = new AbortController();

  const width = Math.max(320, Number(els.exportWidth.value) || 1280);
  const height = Math.max(240, Number(els.exportHeight.value) || 800);
  const durationSec = Math.max(1, Number(els.exportDuration.value) || 10);
  const fps = Number(els.exportFps.value) || 30;
  const bitrateMbps = Number(els.exportBitrate.value) || 10;
  const cycleScenes = els.chkExportCycleScenes.checked;
  const sceneIntervalSec = Number(els.exportSceneInterval.value) || 5;

  els.btnStartExport.disabled = true;
  els.btnStartExport.textContent = 'Encoding...';
  els.exportProgressBox.hidden = false;
  els.exportBarFill.style.width = '2%';
  els.exportStatusText.textContent = `Initializing H.264 encoder (${width}×${height} @ ${fps}fps)...`;

  try {
    const result = await exportProjectionToMp4(state, {
      width,
      height,
      fps,
      durationSec,
      bitrateMbps,
      cycleScenes,
      sceneIntervalSec,
      signal: exportAbortController.signal,
      onProgress: ({ progress, statusText }) => {
        els.exportBarFill.style.width = `${Math.round(progress * 100)}%`;
        els.exportStatusText.textContent = statusText;
      },
    });

    // Trigger file download
    const url = URL.createObjectURL(result.blob);
    window.__lastExportedMp4 = { ...result, url };
    const a = document.createElement('a');
    a.href = url;
    a.download = `luminamap-${result.width}x${result.height}-${result.fps}fps.${result.extension}`;
    a.click();

    els.exportBarFill.style.width = '100%';
    const mb = (result.blob.size / (1024 * 1024)).toFixed(2);
    els.exportStatusText.textContent = `Done! Exported ${result.width}×${result.height} ${result.extension.toUpperCase()} (${mb} MB, ${result.codec})`;
    showToast(`Exported ${result.width}×${result.height} H.264 ${result.extension.toUpperCase()} (${mb} MB)`, 3500);
  } catch (err) {
    if (err?.name === 'AbortError') {
      els.exportStatusText.textContent = 'Export cancelled.';
      showToast('MP4 export cancelled');
    } else {
      console.error('MP4 export failed:', err);
      els.exportStatusText.textContent = `Export failed: ${err?.message || err}`;
      showToast('MP4 export failed — see modal status', 3500);
    }
  } finally {
    exportAbortController = null;
    els.btnStartExport.disabled = false;
    els.btnStartExport.textContent = 'Export H.264 MP4';
  }
}

/* ============================================================================
 * Global Toggles & Project Export / Import
 * ============================================================================ */
function toggleBlackout() {
  state.blackout = !state.blackout;
  els.btnBlackout.classList.toggle('active', state.blackout);
  broadcastState();
  scheduleAutoSave();
}

async function optimizeDataUrlForProjectJson(dataUrl) {
  if (!dataUrl || typeof dataUrl !== 'string') return null;
  if (dataUrl.startsWith('data:image/svg+xml')) return dataUrl;
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const maxDim = 1920;
      const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
      const w = Math.max(1, Math.round((img.naturalWidth || 1920) * scale));
      const h = Math.max(1, Math.round((img.naturalHeight || 1080) * scale));
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      c.getContext('2d').drawImage(img, 0, 0, w, h);
      try {
        resolve(c.toDataURL('image/jpeg', 0.84));
      } catch {
        resolve(dataUrl);
      }
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

async function hydrateHousePhotoBlobFromDataUrl(dataUrl, name = 'house-photo.jpg') {
  if (!dataUrl) return;
  try {
    const res = await fetch(dataUrl);
    const blob = await res.blob();
    const file = new File([blob], name, { type: blob.type || 'image/jpeg' });
    await storeMediaBlob(HOUSE_PHOTO_MEDIA_ID, file);
    renderer.invalidateMedia(HOUSE_PHOTO_MEDIA_ID);
    renderer.ensureMediaLoaded(HOUSE_PHOTO_MEDIA_ID);
    sync.send('MEDIA_ADDED', { id: HOUSE_PHOTO_MEDIA_ID, name: file.name, mimeType: file.type });
  } catch (err) {
    console.warn('Could not hydrate bundled house photo into IndexedDB:', err);
  }
}

async function exportProjectJson() {
  const payload = buildOutputPayload(state);
  payload.projectName = state.projectName;
  payload.snap = state.snap;

  // Bundle house photo (optimized JPEG) + Fit/Crop mode so 1 file restores the full house setup on any PC
  if (state.referenceImage?.dataUrl) {
    const optimized = await optimizeDataUrlForProjectJson(state.referenceImage.dataUrl);
    payload.referenceImage = {
      visible: Boolean(state.referenceImage.visible),
      opacity: state.referenceImage.opacity ?? 0.45,
      fitMode: state.referenceImage.fitMode || 'contain',
      name: state.referenceImage.name || 'house-photo.jpg',
      dataUrl: optimized,
    };
  }

  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `luminamap-project-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
  showToast(
    payload.referenceImage?.dataUrl
      ? 'Saved full project + house photo & calibration (.json)'
      : 'Exported project JSON'
  );
}

function importProjectJson(file) {
  const reader = new FileReader();
  reader.onload = async () => {
    try {
      const parsed = JSON.parse(reader.result);
      // If user accidentally picked a single-scene file in full Load, handle it gracefully!
      if (parsed && parsed.type === 'luminamap_scene') {
        applyImportedSceneObject(parsed, file.name);
        return;
      }
      pushUndoSnapshot();
      const prevRef = state.referenceImage;
      const incomingRef = parsed.referenceImage?.dataUrl ? parsed.referenceImage : prevRef;
      state = normalizeProjectState({ ...parsed, referenceImage: incomingRef });
      if (parsed.referenceImage?.dataUrl) {
        await hydrateHousePhotoBlobFromDataUrl(
          parsed.referenceImage.dataUrl,
          parsed.referenceImage.name || 'house-photo.jpg'
        );
      }
      selectedSurfaceId = state.surfaces.length ? state.surfaces[state.surfaces.length - 1].id : null;
      selectedVertexIdx = 0;
      syncAllUI();
      broadcastState();
      scheduleAutoSave();
      showToast(
        parsed.referenceImage?.dataUrl
          ? `Loaded "${file.name}" (with house photo & calibration)`
          : `Loaded "${file.name}"`
      );
    } catch (err) {
      showToast('Invalid JSON project file', 3000);
    }
  };
  reader.readAsText(file);
}

function exportActiveSceneJson() {
  const activeScene = state.scenes.find((s) => s.id === state.activeSceneId);
  const sceneName = activeScene ? activeScene.name : 'Custom Scene';
  const overridesById = {};
  const overridesByName = {};
  const orderedOverrides = [];

  for (const s of state.surfaces) {
    const app = structuredClone(s.appearance);
    overridesById[s.id] = app;
    overridesByName[s.name] = app;
    orderedOverrides.push({ id: s.id, name: s.name, type: s.type, appearance: app });
  }

  const scenePayload = {
    type: 'luminamap_scene',
    version: 1,
    name: sceneName,
    exportedAt: new Date().toISOString(),
    overridesById,
    overridesByName,
    orderedOverrides,
  };

  const slug = sceneName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'scene';

  const blob = new Blob([JSON.stringify(scenePayload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `luminamap-scene-${slug}.json`;
  a.click();
  URL.revokeObjectURL(url);
  showToast(`Saved scene "${sceneName}" (.json)`);
}

function applyImportedSceneObject(parsed, filename = 'scene.json') {
  const overrides = {};
  const byId = parsed.overridesById || parsed.overrides || {};
  const byName = parsed.overridesByName || {};
  const ordered = Array.isArray(parsed.orderedOverrides) ? parsed.orderedOverrides : [];

  state.surfaces.forEach((surf, idx) => {
    if (surf.isMask) return; // Never overwrite blackout masks with imported scene visuals
    const matched =
      byId[surf.id] ||
      byName[surf.name] ||
      (ordered[idx] && ordered[idx].appearance) ||
      null;
    if (matched) {
      overrides[surf.id] = structuredClone(matched);
    } else {
      overrides[surf.id] = structuredClone(surf.appearance);
    }
  });

  const newScene = {
    id: generateId('scene'),
    name: parsed.name || filename.replace(/\.json$/i, ''),
    overrides,
  };
  state.scenes.push(newScene);
  triggerScene(newScene.id);
  showToast(`Loaded scene "${newScene.name}" (geometry & calibration preserved)`);
}

function importSceneJson(file) {
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const parsed = JSON.parse(reader.result);
      if (!parsed || (parsed.type !== 'luminamap_scene' && !parsed.overrides && !parsed.overridesById)) {
        showToast('Not a valid LuminaMap scene JSON file', 3000);
        return;
      }
      pushUndoSnapshot();
      applyImportedSceneObject(parsed, file.name);
    } catch {
      showToast('Invalid scene JSON file', 3000);
    }
  };
  reader.readAsText(file);
}

function syncAllUI() {
  els.btnTestPattern.classList.toggle('active', Boolean(state.testPattern));
  els.btnBlackout.classList.toggle('active', Boolean(state.blackout));
  els.chkSnapVertex.checked = Boolean(state.snap.toVertex);
  els.chkSnapGrid.checked = Boolean(state.snap.toGrid);
  els.inputGridSize.value = state.snap.gridSize || 20;
  els.rngTransition.value = state.transitionDuration ?? 1.2;
  els.valTransition.textContent = `${(state.transitionDuration ?? 1.2).toFixed(1)}s`;
  els.chkPlaylist.checked = Boolean(state.playlistEnabled);
  els.inputPlaylistSec.value = state.playlistInterval || 12;

  syncCalibrationUI();
  renderLayerList();
  renderInspector();
  renderSceneDeck();
}

function escapeHtml(str) {
  return String(str)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

/* ============================================================================
 * Wire All UI Event Handlers
 * ============================================================================ */
function wireEvents() {
  // Top Toolbar
  els.btnAddQuad.addEventListener('click', () => addNewSurface('quad'));
  els.btnAddPoly.addEventListener('click', () => addNewSurface('polygon'));
  els.btnAddGrid.addEventListener('click', () => addNewSurface('grid'));
  els.btnAddMask.addEventListener('click', () => addNewSurface('mask'));

  els.btnRefPhoto.addEventListener('click', () => els.refPhotoInput.click());
  els.btnCalUploadPhoto.addEventListener('click', () => els.refPhotoInput.click());
  els.refPhotoInput.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    // Save raw house photo Blob into IndexedDB so output.html can project it cleanly during Calibration Mode
    try {
      await storeMediaBlob(HOUSE_PHOTO_MEDIA_ID, file);
      renderer.invalidateMedia(HOUSE_PHOTO_MEDIA_ID);
      renderer.ensureMediaLoaded(HOUSE_PHOTO_MEDIA_ID);
      sync.send('MEDIA_ADDED', { id: HOUSE_PHOTO_MEDIA_ID, name: file.name, mimeType: file.type });
    } catch (err) {
      console.warn('Could not store house photo in IndexedDB:', err);
    }
    const reader = new FileReader();
    reader.onload = () => {
      state.referenceImage = {
        visible: true,
        opacity: 0.45,
        fitMode: state.referenceImage?.fitMode || 'contain',
        dataUrl: reader.result,
        name: file.name,
      };
      syncReferencePhotoUI();
      broadcastState();
      scheduleAutoSave();
      showToast('House photo loaded (full uncropped Fit mode)');
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  });

  // Calibration Studio Panel controls
  els.btnCloseCalPanel.addEventListener('click', () => {
    if (state.calibration?.enabled) toggleTestPattern();
  });
  els.chkProjectHousePhoto.addEventListener('change', () => {
    state.calibration.projectHousePhoto = els.chkProjectHousePhoto.checked;
    if (state.calibration.projectHousePhoto) {
      renderer.ensureMediaLoaded(HOUSE_PHOTO_MEDIA_ID);
    }
    broadcastState();
    scheduleAutoSave();
  });
  els.rngCalPhotoOpacity.addEventListener('input', () => {
    const v = parseFloat(els.rngCalPhotoOpacity.value);
    state.calibration.photoOpacity = v;
    els.valCalPhotoOpacity.textContent = `${Math.round(v * 100)}%`;
    broadcastState();
    scheduleAutoSave();
  });
  els.chkCalShowGrid.addEventListener('change', () => {
    state.testPattern = els.chkCalShowGrid.checked;
    state.calibration.showGridOverlay = state.testPattern;
    broadcastState();
    scheduleAutoSave();
  });
  const handleCalTargetClick = (e) => {
    const btn = e.target.closest('button[data-target]');
    if (!btn) return;
    selectedCalTarget = btn.dataset.target;
    syncCalibrationUI();
  };
  els.calCornerSelect.addEventListener('click', handleCalTargetClick);
  els.calSideSelect.addEventListener('click', handleCalTargetClick);
  els.btnCalTaperIn.addEventListener('click', () => {
    const sIdx = getCalSideIndex(selectedCalTarget);
    if (sIdx >= 0) taperCalSide(sIdx, -16);
  });
  els.btnCalTaperOut.addEventListener('click', () => {
    const sIdx = getCalSideIndex(selectedCalTarget);
    if (sIdx >= 0) taperCalSide(sIdx, 16);
  });
  els.btnCalScaleDown.addEventListener('click', () => scaleCalibrationWarp(0.98));
  els.btnCalScaleUp.addEventListener('click', () => scaleCalibrationWarp(1.02));
  els.btnCalResetWarp.addEventListener('click', resetCalibrationWarp);
  els.btnSaveCalibration.addEventListener('click', saveAndFinishCalibration);

  els.refOpacitySlider.addEventListener('input', () => {
    state.referenceImage.opacity = parseFloat(els.refOpacitySlider.value);
    syncReferencePhotoUI();
    scheduleAutoSave();
  });
  els.btnToggleRefFit.addEventListener('click', () => {
    state.referenceImage.fitMode = state.referenceImage.fitMode === 'cover' ? 'contain' : 'cover';
    syncReferencePhotoUI();
    broadcastState();
    scheduleAutoSave();
    showToast(
      state.referenceImage.fitMode === 'cover'
        ? 'Photo mode: Crop (fills 16:9)'
        : 'Photo mode: Fit (full uncropped photo)'
    );
  });
  els.btnToggleRef.addEventListener('click', () => {
    state.referenceImage.visible = !state.referenceImage.visible;
    syncReferencePhotoUI();
    scheduleAutoSave();
  });
  els.btnClearRef.addEventListener('click', () => {
    state.referenceImage.dataUrl = null;
    renderer.invalidateMedia(HOUSE_PHOTO_MEDIA_ID);
    deleteMediaBlob(HOUSE_PHOTO_MEDIA_ID).catch(() => {});
    sync.send('MEDIA_REMOVED', { id: HOUSE_PHOTO_MEDIA_ID });
    syncReferencePhotoUI();
    broadcastState();
    scheduleAutoSave();
  });

  els.btnTestPattern.addEventListener('click', toggleTestPattern);
  els.btnBlackout.addEventListener('click', toggleBlackout);
  els.btnLaunchOutput.addEventListener('click', launchProjectorOutput);

  els.btnUndo.addEventListener('click', performUndo);
  els.btnRedo.addEventListener('click', performRedo);
  els.btnExportMp4.addEventListener('click', openExportModal);
  els.btnCloseExportModal.addEventListener('click', closeExportModal);
  els.btnCancelExport.addEventListener('click', closeExportModal);
  els.btnStartExport.addEventListener('click', runMp4Export);
  els.exportResPreset.addEventListener('change', () => {
    const val = els.exportResPreset.value;
    if (val.includes('x')) {
      const [w, h] = val.split('x').map(Number);
      els.exportWidth.value = w;
      els.exportHeight.value = h;
    }
  });
  const markCustomRes = () => {
    const key = `${els.exportWidth.value}x${els.exportHeight.value}`;
    const hasOpt = Array.from(els.exportResPreset.options).some((o) => o.value === key);
    els.exportResPreset.value = hasOpt ? key : 'custom';
  };
  els.exportWidth.addEventListener('input', markCustomRes);
  els.exportHeight.addEventListener('input', markCustomRes);
  els.exportBitrate.addEventListener('input', () => {
    els.valExportBitrate.textContent = `${els.exportBitrate.value} Mbps`;
  });

  els.btnSaveJson.addEventListener('click', exportProjectJson);
  els.btnLoadJson.addEventListener('click', () => els.loadJsonInput.click());
  els.loadJsonInput.addEventListener('change', (e) => {
    const f = e.target.files?.[0];
    if (f) importProjectJson(f);
    e.target.value = '';
  });
  els.btnResetDemo.addEventListener('click', () => {
    pushUndoSnapshot();
    const refImg = state.referenceImage;
    state = createDefaultProject();
    state.referenceImage = refImg;
    selectedSurfaceId = state.surfaces[state.surfaces.length - 1].id;
    selectedVertexIdx = 0;
    syncAllUI();
    broadcastState();
    scheduleAutoSave();
    showToast('Reset to Starter House Facade Demo');
  });

  // Snap controls
  els.chkSnapVertex.addEventListener('change', () => {
    state.snap.toVertex = els.chkSnapVertex.checked;
    scheduleAutoSave();
  });
  els.chkSnapGrid.addEventListener('change', () => {
    state.snap.toGrid = els.chkSnapGrid.checked;
    scheduleAutoSave();
  });
  els.inputGridSize.addEventListener('change', () => {
    state.snap.gridSize = Math.max(5, Math.min(200, Number(els.inputGridSize.value) || 20));
    scheduleAutoSave();
  });

  // Viewport HUD Zoom
  els.btnZoomIn.addEventListener('click', () => {
    const r = els.viewportArea.getBoundingClientRect();
    zoomAt(r.left + r.width / 2, r.top + r.height / 2, 1.2);
  });
  els.btnZoomOut.addEventListener('click', () => {
    const r = els.viewportArea.getBoundingClientRect();
    zoomAt(r.left + r.width / 2, r.top + r.height / 2, 1 / 1.2);
  });
  els.btnZoomFit.addEventListener('click', fitViewport);

  // Viewport Drag & Drop Media
  els.viewportArea.addEventListener('dragover', (e) => {
    if (e.dataTransfer?.types?.includes('Files')) {
      e.preventDefault();
      els.viewportDropHint.hidden = false;
    }
  });
  els.viewportArea.addEventListener('dragleave', (e) => {
    if (e.target === els.viewportArea) els.viewportDropHint.hidden = true;
  });
  els.viewportArea.addEventListener('drop', (e) => {
    e.preventDefault();
    els.viewportDropHint.hidden = true;
    if (e.dataTransfer?.files?.length) {
      ingestLocalMediaFiles(e.dataTransfer.files);
    }
  });

  // Inspector Identity & Mesh Controls
  els.inspName.addEventListener('input', () => {
    const surf = getSelectedSurface();
    if (!surf) return;
    surf.name = els.inspName.value;
    renderLayerList();
    broadcastState();
    scheduleAutoSave();
  });
  els.btnDuplicateSurf.addEventListener('click', duplicateSelectedSurface);
  els.btnDeleteSurf.addEventListener('click', deleteSelectedSurface);

  els.gridSubdivBtns.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-grid]');
    const surf = getSelectedSurface();
    if (!btn || !surf || surf.type !== 'grid') return;
    const nextSize = Number(btn.dataset.grid);
    if (nextSize === surf.gridCols && nextSize === surf.gridRows) return;
    pushUndoSnapshot();
    surf.points = resampleGridSurface(surf.points, surf.gridCols, surf.gridRows, nextSize, nextSize);
    surf.gridCols = nextSize;
    surf.gridRows = nextSize;
    selectedVertexIdx = 0;
    renderInspector();
    broadcastState();
    scheduleAutoSave();
    showToast(`Resampled grid to ${nextSize}×${nextSize}`);
  });

  els.btnAddPolyVertex.addEventListener('click', () => {
    const surf = getSelectedSurface();
    if (!surf || surf.type === 'grid') return;
    const i = selectedVertexIdx;
    const a = surf.points[i];
    const b = surf.points[(i + 1) % surf.points.length];
    insertPointOnSurface(surf, i, (a.x + b.x) * 0.5, (a.y + b.y) * 0.5);
  });

  els.btnRemovePolyVertex.addEventListener('click', () => {
    const surf = getSelectedSurface();
    if (!surf || surf.type === 'grid') return;
    removePointFromSurface(surf, selectedVertexIdx);
  });

  // Source Tabs
  els.sourceTypeTabs.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-src]');
    const surf = getSelectedSurface();
    if (!btn || !surf || surf.isMask) return;
    surf.appearance.sourceType = btn.dataset.src;
    renderInspector();
    broadcastState();
    scheduleAutoSave();
  });

  els.selectShader.addEventListener('change', () => {
    const surf = getSelectedSurface();
    if (!surf) return;
    const val = els.selectShader.value;
    if (val.startsWith('custom:')) {
      const customId = val.slice(7);
      const preset = getCustomAnimationById(customId);
      if (preset) {
        applyPresetToAppearance(surf.appearance, preset);
      }
    } else {
      surf.appearance.shaderId = val;
      surf.appearance.customAnimId = null;
      const ov = getBuiltinOverride(val);
      if (ov) {
        applyPresetToAppearance(surf.appearance, ov);
      } else if (val === 'christmas_wonderland') {
        surf.appearance.shaderUniforms.speed = 1.0;
        surf.appearance.shaderUniforms.param1 = 0.68;
        surf.appearance.shaderUniforms.param2 = 1.0;
        surf.appearance.shaderUniforms.color1 = '#058c32';
        surf.appearance.shaderUniforms.color2 = '#ff3048';
        ensureChristmasConfig(surf);
      }
    }
    renderInspector();
    broadcastState();
    scheduleAutoSave();
  });

  els.shaderColor1.addEventListener('input', () => {
    const surf = getSelectedSurface();
    if (!surf) return;
    surf.appearance.shaderUniforms.color1 = els.shaderColor1.value;
    broadcastState();
    scheduleAutoSave();
  });

  els.shaderColor2.addEventListener('input', () => {
    const surf = getSelectedSurface();
    if (!surf) return;
    surf.appearance.shaderUniforms.color2 = els.shaderColor2.value;
    broadcastState();
    scheduleAutoSave();
  });

  els.rngShaderZoom?.addEventListener('input', () => {
    const surf = getSelectedSurface();
    if (!surf) return;
    const z = parseFloat(els.rngShaderZoom.value);
    surf.appearance.uvTransform.scale = z;
    els.valShaderZoom.textContent = `${z.toFixed(2)}x`;
    if (els.rngUvScale) {
      els.rngUvScale.value = z;
      els.valUvScale.textContent = `${z.toFixed(2)}x`;
    }
    broadcastState();
    scheduleAutoSave();
  });

  els.solidColorInput.addEventListener('input', () => {
    const surf = getSelectedSurface();
    if (!surf) return;
    surf.appearance.color = els.solidColorInput.value;
    broadcastState();
    scheduleAutoSave();
  });

  // Upgrade all color inputs to Pro Painter RGB + HSV Color Picker Popover
  attachProColorPicker(els.shaderColor1, 'Primary Color');
  attachProColorPicker(els.shaderColor2, 'Secondary Color');
  attachProColorPicker(els.solidColorInput, 'Solid Fill Color');

  els.gravityModeBtns?.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-grav]');
    const surf = getSelectedSurface();
    if (!btn || !surf) return;
    if (!surf.appearance.shaderUniforms.customVars) {
      surf.appearance.shaderUniforms.customVars = createDefaultCustomVars();
    }
    surf.appearance.shaderUniforms.customVars.gravityMode = btn.dataset.grav;
    renderInspector();
    broadcastState();
    scheduleAutoSave();
  });

  // Christmas Wonderland Controls
  els.btnXmasPlayPause?.addEventListener('click', () => {
    const surf = getSelectedSurface();
    if (!surf) return;
    const xcfg = ensureChristmasConfig(surf);
    xcfg.paused = !xcfg.paused;
    renderInspector();
    broadcastState();
    scheduleAutoSave();
  });

  els.xmasPresetBtns?.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-preset]');
    const surf = getSelectedSurface();
    if (!btn || !surf) return;
    const presetId = btn.dataset.preset;
    const xcfg = ensureChristmasConfig(surf);
    xcfg.preset = presetId;
    const pal = CHRISTMAS_PRESETS[presetId];
    if (pal) {
      surf.appearance.shaderUniforms.color1 = pal.greenMid;
      surf.appearance.shaderUniforms.color2 = pal.redBright;
    }
    renderInspector();
    broadcastState();
    scheduleAutoSave();
  });

  els.selectXmasRole?.addEventListener('change', () => {
    const surf = getSelectedSurface();
    if (!surf) return;
    const xcfg = ensureChristmasConfig(surf);
    xcfg.regionRole = els.selectXmasRole.value;
    broadcastState();
    scheduleAutoSave();
  });

  const bindXmasSlider = (rng, valEl, key) => {
    rng?.addEventListener('input', () => {
      const surf = getSelectedSurface();
      if (!surf) return;
      const xcfg = ensureChristmasConfig(surf);
      const v = parseFloat(rng.value);
      xcfg[key] = v;
      valEl.textContent = `${Math.round(v * 100)}%`;
      broadcastState();
      scheduleAutoSave();
    });
  };
  bindXmasSlider(els.rngXmasIntensity, els.valXmasIntensity, 'intensity');
  bindXmasSlider(els.rngXmasSnowfall, els.valXmasSnowfall, 'snowfall');
  bindXmasSlider(els.rngXmasTwinkle, els.valXmasTwinkle, 'twinkle');

  els.xmasLayersGrid?.addEventListener('change', (e) => {
    const chk = e.target.closest('input[data-layer]');
    const surf = getSelectedSurface();
    if (!chk || !surf) return;
    const xcfg = ensureChristmasConfig(surf);
    xcfg.layers[chk.dataset.layer] = chk.checked;
    broadcastState();
    scheduleAutoSave();
  });

  els.btnXmasApplyAll?.addEventListener('click', () => {
    const src = getSelectedSurface();
    if (!src) return;
    const srcCfg = ensureChristmasConfig(src);
    const srcSu = src.appearance.shaderUniforms;
    pushHistory('Apply Christmas Wonderland to All Surfaces');
    for (const s of state.surfaces) {
      if (s.isMask || s.appearance.sourceType === 'mask') continue;
      const prevRole = s.appearance.shaderUniforms?.christmas?.regionRole || 'auto';
      s.appearance.sourceType = 'shader';
      s.appearance.shaderId = 'christmas_wonderland';
      s.appearance.customAnimId = null;
      s.appearance.shaderUniforms = {
        ...s.appearance.shaderUniforms,
        speed: srcSu.speed ?? 1.0,
        param1: srcSu.param1 ?? 0.65,
        param2: srcSu.param2 ?? 1.0,
        color1: srcSu.color1,
        color2: srcSu.color2,
        christmas: {
          ...structuredClone(srcCfg),
          regionRole: s.id === src.id ? srcCfg.regionRole : prevRole,
        },
      };
    }
    renderInspector();
    broadcastState();
    scheduleAutoSave();
  });

  // Media Dropzone & Video Controls
  els.btnBrowseMedia.addEventListener('click', () => els.mediaFileInput.click());
  els.mediaFileInput.addEventListener('change', (e) => {
    if (e.target.files?.length) ingestLocalMediaFiles(e.target.files);
    e.target.value = '';
  });
  els.mediaDropzone.addEventListener('dragover', (e) => {
    e.preventDefault();
    els.mediaDropzone.classList.add('drag-over');
  });
  els.mediaDropzone.addEventListener('dragleave', () => els.mediaDropzone.classList.remove('drag-over'));
  els.mediaDropzone.addEventListener('drop', (e) => {
    e.preventDefault();
    els.mediaDropzone.classList.remove('drag-over');
    if (e.dataTransfer?.files?.length) ingestLocalMediaFiles(e.dataTransfer.files);
  });

  els.btnVideoPlayPause.addEventListener('click', () => {
    const surf = getSelectedSurface();
    if (!surf) return;
    surf.appearance.mediaPlayback.paused = !surf.appearance.mediaPlayback.paused;
    els.btnVideoPlayPause.textContent = surf.appearance.mediaPlayback.paused ? 'Play' : 'Pause';
    broadcastState();
    scheduleAutoSave();
  });
  els.chkVideoLoop.addEventListener('change', () => {
    const surf = getSelectedSurface();
    if (!surf) return;
    surf.appearance.mediaPlayback.loop = els.chkVideoLoop.checked;
    broadcastState();
    scheduleAutoSave();
  });
  els.rngVideoSpeed.addEventListener('input', () => {
    const surf = getSelectedSurface();
    if (!surf) return;
    const v = parseFloat(els.rngVideoSpeed.value);
    surf.appearance.mediaPlayback.speed = v;
    els.valVideoSpeed.textContent = `${v.toFixed(2)}x`;
    broadcastState();
    scheduleAutoSave();
  });
  els.rngVideoStart.addEventListener('input', () => {
    const surf = getSelectedSurface();
    if (!surf) return;
    const v = parseFloat(els.rngVideoStart.value);
    surf.appearance.mediaPlayback.trimStart = Math.min(v, surf.appearance.mediaPlayback.trimEnd - 0.05);
    els.valVideoStart.textContent = `${Math.round(surf.appearance.mediaPlayback.trimStart * 100)}%`;
    broadcastState();
    scheduleAutoSave();
  });
  els.rngVideoEnd.addEventListener('input', () => {
    const surf = getSelectedSurface();
    if (!surf) return;
    const v = parseFloat(els.rngVideoEnd.value);
    surf.appearance.mediaPlayback.trimEnd = Math.max(v, surf.appearance.mediaPlayback.trimStart + 0.05);
    els.valVideoEnd.textContent = `${Math.round(surf.appearance.mediaPlayback.trimEnd * 100)}%`;
    broadcastState();
    scheduleAutoSave();
  });

  // Compositing & Feathering
  els.rngOpacity.addEventListener('input', () => {
    const surf = getSelectedSurface();
    if (!surf) return;
    surf.appearance.opacity = parseFloat(els.rngOpacity.value);
    els.valOpacity.textContent = `${Math.round(surf.appearance.opacity * 100)}%`;
    broadcastState();
    scheduleAutoSave();
  });
  els.selectBlendMode.addEventListener('change', () => {
    const surf = getSelectedSurface();
    if (!surf) return;
    surf.appearance.blendMode = els.selectBlendMode.value;
    broadcastState();
    scheduleAutoSave();
  });

  const bindFeather = (slider, label, side) => {
    slider.addEventListener('input', () => {
      const surf = getSelectedSurface();
      if (!surf) return;
      const v = parseFloat(slider.value);
      surf.appearance.feather[side] = v;
      label.textContent = `${Math.round(v * 100)}%`;
      broadcastState();
      scheduleAutoSave();
    });
  };
  bindFeather(els.rngFeatherTop, els.valFeatherTop, 'top');
  bindFeather(els.rngFeatherBottom, els.valFeatherBottom, 'bottom');
  bindFeather(els.rngFeatherLeft, els.valFeatherLeft, 'left');
  bindFeather(els.rngFeatherRight, els.valFeatherRight, 'right');

  // UV Transform
  const bindUvSlider = (slider, label, key, fmt) => {
    slider.addEventListener('input', () => {
      const surf = getSelectedSurface();
      if (!surf) return;
      const v = parseFloat(slider.value);
      surf.appearance.uvTransform[key] = v;
      label.textContent = fmt(v);
      broadcastState();
      scheduleAutoSave();
    });
  };
  bindUvSlider(els.rngUvScale, els.valUvScale, 'scale', (v) => v.toFixed(2));
  els.rngUvScale?.addEventListener('input', () => {
    const v = parseFloat(els.rngUvScale.value);
    if (els.rngShaderZoom) {
      els.rngShaderZoom.value = v;
      els.valShaderZoom.textContent = `${v.toFixed(2)}x`;
    }
  });
  bindUvSlider(els.rngUvRot, els.valUvRot, 'rotation', (v) => `${Math.round(v)}°`);
  bindUvSlider(els.rngCropX, els.valCropX, 'cropX', (v) => `${Math.round(v * 100)}%`);
  bindUvSlider(els.rngCropY, els.valCropY, 'cropY', (v) => `${Math.round(v * 100)}%`);
  bindUvSlider(els.rngCropW, els.valCropW, 'cropW', (v) => `${Math.round(v * 100)}%`);
  bindUvSlider(els.rngCropH, els.valCropH, 'cropH', (v) => `${Math.round(v * 100)}%`);

  els.chkFlipX.addEventListener('change', () => {
    const surf = getSelectedSurface();
    if (!surf) return;
    surf.appearance.uvTransform.flipX = els.chkFlipX.checked;
    broadcastState();
    scheduleAutoSave();
  });
  els.chkFlipY.addEventListener('change', () => {
    const surf = getSelectedSurface();
    if (!surf) return;
    surf.appearance.uvTransform.flipY = els.chkFlipY.checked;
    broadcastState();
    scheduleAutoSave();
  });
  els.btnResetUv.addEventListener('click', () => {
    const surf = getSelectedSurface();
    if (!surf) return;
    surf.appearance.uvTransform = {
      cropX: 0, cropY: 0, cropW: 1, cropH: 1, scale: 1, rotation: 0, flipX: false, flipY: false,
    };
    renderInspector();
    broadcastState();
    scheduleAutoSave();
  });

  // Exact X/Y Coordinate Inputs
  const applyExactCoord = () => {
    const surf = getSelectedSurface();
    if (!surf || surf.locked || !surf.points[selectedVertexIdx]) return;
    const nx = parseFloat(els.inputVertexX.value);
    const ny = parseFloat(els.inputVertexY.value);
    if (Number.isFinite(nx)) surf.points[selectedVertexIdx].x = nx;
    if (Number.isFinite(ny)) surf.points[selectedVertexIdx].y = ny;
    broadcastState();
    scheduleAutoSave();
  };
  els.inputVertexX.addEventListener('input', applyExactCoord);
  els.inputVertexY.addEventListener('input', applyExactCoord);

  // Scene / Cue Deck Controls
  els.btnAddScene?.addEventListener('click', captureNewScene);
  els.btnUpdateScene?.addEventListener('click', updateActiveScene);
  els.btnSaveScene?.addEventListener('click', exportActiveSceneJson);
  els.btnLoadScene?.addEventListener('click', () => els.loadSceneInput?.click());
  els.loadSceneInput?.addEventListener('change', (e) => {
    const f = e.target.files?.[0];
    if (f) importSceneJson(f);
    e.target.value = '';
  });
  els.rngTransition.addEventListener('input', () => {
    state.transitionDuration = parseFloat(els.rngTransition.value);
    els.valTransition.textContent = `${state.transitionDuration.toFixed(1)}s`;
    scheduleAutoSave();
  });
  els.chkPlaylist.addEventListener('change', () => {
    state.playlistEnabled = els.chkPlaylist.checked;
    playlistLastAdvanceMs = Date.now();
    els.playlistCountdown.hidden = !state.playlistEnabled;
    scheduleAutoSave();
  });
  els.inputPlaylistSec.addEventListener('change', () => {
    state.playlistInterval = Math.max(3, Math.min(300, Number(els.inputPlaylistSec.value) || 12));
    scheduleAutoSave();
  });

  // Click-to-edit numeric value next to any slider
  document.addEventListener('click', (e) => {
    const valEl = e.target.closest('.slider-row .val');
    if (!valEl) return;
    const row = valEl.closest('.slider-row');
    const rng = row?.querySelector('input[type="range"]');
    if (!rng || row.querySelector('.val-edit-input')) return;

    const rawText = valEl.textContent.trim();
    const isPct = rawText.endsWith('%');
    const min = rng.min !== '' ? parseFloat(rng.min) : -Infinity;
    const max = rng.max !== '' ? parseFloat(rng.max) : Infinity;
    const currentNum = parseFloat(rng.value);
    const displayNum = isPct ? Math.round(currentNum * 100) : currentNum;

    const input = document.createElement('input');
    input.type = 'number';
    input.className = 'val-edit-input';
    input.step = 'any';
    input.value = String(displayNum);

    valEl.hidden = true;
    row.appendChild(input);
    input.focus();
    input.select();

    let finished = false;
    const finish = (commit) => {
      if (finished) return;
      finished = true;
      if (commit) {
        const parsed = parseFloat(input.value);
        if (Number.isFinite(parsed)) {
          let next = isPct ? parsed / 100 : parsed;
          if (Number.isFinite(min)) next = Math.max(min, next);
          if (Number.isFinite(max)) next = Math.min(max, next);
          rng.value = String(next);
          rng.dispatchEvent(new Event('input', { bubbles: true }));
          rng.dispatchEvent(new Event('change', { bubbles: true }));
        }
      }
      input.remove();
      valEl.hidden = false;
    };

    input.addEventListener('keydown', (ke) => {
      if (ke.key === 'Enter') {
        ke.preventDefault();
        finish(true);
      } else if (ke.key === 'Escape') {
        ke.preventDefault();
        finish(false);
      }
    });
    input.addEventListener('blur', () => finish(true));
  });

  window.addEventListener('resize', fitViewport);
}

/* ============================================================================
 * Main Animation Loop
 * ============================================================================ */
function frameLoop() {
  const now = Date.now();
  const progress = renderer.render(state, now, {
    previewMasterWarp: Boolean(state.calibration?.enabled),
  });
  drawControlOverlay();

  // Update active scene crossfade progress bar
  const activeCard = els.sceneDeck.querySelector(`.scene-card[data-scene-id="${state.activeSceneId}"]`);
  if (activeCard) {
    const bar = activeCard.querySelector('.scene-progress');
    if (bar) {
      bar.style.width = progress < 1 ? `${Math.round(progress * 100)}%` : '100%';
    }
  }

  // Playlist Auto-Advance
  if (state.playlistEnabled && state.scenes.length > 1) {
    const intervalMs = (state.playlistInterval || 12) * 1000;
    const elapsed = now - playlistLastAdvanceMs;
    const remaining = Math.max(0, Math.ceil((intervalMs - elapsed) / 1000));
    els.playlistCountdown.hidden = false;
    els.playlistCountdown.textContent = `${remaining}s`;

    if (elapsed >= intervalMs) {
      const idx = state.scenes.findIndex((s) => s.id === state.activeSceneId);
      const nextScene = state.scenes[(idx + 1) % state.scenes.length];
      triggerScene(nextScene.id);
    }
  } else {
    els.playlistCountdown.hidden = true;
  }

  requestAnimationFrame(frameLoop);
}

/* ============================================================================
 * Bootstrap
 * ============================================================================ */
populateShaderDropdown();
wireEvents();
syncAllUI();
requestAnimationFrame(() => {
  fitViewport();
  // Preload any existing media from IndexedDB
  for (const m of state.mediaLibrary) {
    renderer.ensureMediaLoaded(m.id);
  }
  broadcastState('STATE_SYNC');
  requestAnimationFrame(frameLoop);
});

// Register offline PWA Service Worker so LuminaMap works outdoors with zero Wi-Fi
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === '127.0.0.1' || location.hostname === 'localhost')) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}
