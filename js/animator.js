/**
 * LuminaMap — Animation Studio Controller (animator.html)
 * Dedicated animation sandbox with premade preview scenes, interactive shape/layer setup,
 * full parameter & physics variable sliders, and Save as New / Overwrite / JSON Export-Import.
 */

import {
  CANVAS_W,
  CANVAS_H,
  createSurface,
  createDefaultAppearance,
  createDefaultGridPoints,
  createDefaultProject,
  normalizeProjectState,
} from './state.js';
import {
  evaluateGridPoint,
  getSurfaceOutlinePolygon,
  pointInSurface,
  distanceToSegment,
} from './warping.js';
import { SHADER_CATALOG } from './shaders.js';
import { PHYSICS_ANIMATION_MAP } from './animations/index.js';
import { buildCollisionWorld } from './animations/utils.js';
import { ProjectionRenderer } from './webgl-renderer.js';
import { attachProColorPicker } from './color-picker.js';
import {
  createDefaultCustomVars,
  loadAnimationStore,
  saveAsNewCustomAnimation,
  overwriteCustomAnimation,
  deleteCustomAnimation,
  resetBuiltinOverride,
  getCustomAnimationById,
  getBuiltinOverride,
  applyPresetToAppearance,
} from './custom-animations.js';

const $ = (id) => document.getElementById(id);

const els = {
  selectPremadeScene: $('selectPremadeScene'),
  btnLoadSceneFile: $('btnLoadSceneFile'),
  loadSceneFileInput: $('loadSceneFileInput'),
  btnAddQuad: $('btnAddQuad'),
  btnAddPoly: $('btnAddPoly'),
  btnAddGrid: $('btnAddGrid'),
  btnAddMask: $('btnAddMask'),
  btnToggleGuides: $('btnToggleGuides'),
  btnResetSim: $('btnResetSim'),
  btnPlayPause: $('btnPlayPause'),

  animLibraryList: $('animLibraryList'),
  btnImportAnimJson: $('btnImportAnimJson'),
  importAnimJsonInput: $('importAnimJsonInput'),
  previewLayerList: $('previewLayerList'),
  previewLayerCount: $('previewLayerCount'),

  viewportArea: $('viewportArea'),
  stageTransform: $('stageTransform'),
  previewCanvas: $('previewCanvas'),
  overlayCanvas: $('overlayCanvas'),
  activeLayerTag: $('activeLayerTag'),
  zoomReadout: $('zoomReadout'),
  btnZoomOut: $('btnZoomOut'),
  btnZoomIn: $('btnZoomIn'),
  btnZoomFit: $('btnZoomFit'),

  editingBadge: $('editingBadge'),
  animatorInspectorEmpty: $('animatorInspectorEmpty'),
  animatorInspector: $('animatorInspector'),
  animNameInput: $('animNameInput'),
  btnSaveAsNew: $('btnSaveAsNew'),
  btnOverwriteAnim: $('btnOverwriteAnim'),
  btnExportAnimJson: $('btnExportAnimJson'),
  btnResetAnimDefaults: $('btnResetAnimDefaults'),
  btnDeleteCustomAnim: $('btnDeleteCustomAnim'),

  selectBaseShader: $('selectBaseShader'),
  animColor1: $('animColor1'),
  animColor2: $('animColor2'),
  rngAnimOpacity: $('rngAnimOpacity'),
  valAnimOpacity: $('valAnimOpacity'),
  selectAnimBlend: $('selectAnimBlend'),
  coreParamSliders: $('coreParamSliders'),

  physicsVarsSection: $('physicsVarsSection'),
  animGravityModeBtns: $('animGravityModeBtns'),
  btnResetPhysicsVars: $('btnResetPhysicsVars'),
  rngVarGravity: $('rngVarGravity'),
  valVarGravity: $('valVarGravity'),
  rngVarBounce: $('rngVarBounce'),
  valVarBounce: $('valVarBounce'),
  rngVarSize: $('rngVarSize'),
  valVarSize: $('valVarSize'),
  rngVarTrail: $('rngVarTrail'),
  valVarTrail: $('valVarTrail'),
  rngVarSpark: $('rngVarSpark'),
  valVarSpark: $('valVarSpark'),
  rngVarWind: $('rngVarWind'),
  valVarWind: $('valVarWind'),

  btnResetUvFeather: $('btnResetUvFeather'),
  rngUvScale: $('rngUvScale'),
  valUvScale: $('valUvScale'),
  rngUvRot: $('rngUvRot'),
  valUvRot: $('valUvRot'),
  chkFlipX: $('chkFlipX'),
  chkFlipY: $('chkFlipY'),
  rngFTop: $('rngFTop'),
  valFTop: $('valFTop'),
  rngFBot: $('rngFBot'),
  valFBot: $('valFBot'),
  rngFLeft: $('rngFLeft'),
  valFLeft: $('valFLeft'),
  rngFRight: $('rngFRight'),
  valFRight: $('valFRight'),

  toast: $('toast'),
};

/* ============================================================================
 * Premade Preview Scenes for Testing Animations Across Different House Setups
 * ============================================================================ */
function buildPremadeScene(presetKey) {
  if (presetKey === 'perspective_boxes') {
    const leftBox = createSurface('quad', {
      id: 'pre_pbox_l',
      name: 'Perspective Wall Left',
      points: [
        { x: 240, y: 270 },
        { x: 910, y: 170 },
        { x: 920, y: 860 },
        { x: 310, y: 810 },
      ],
      appearance: createDefaultAppearance({
        shaderId: 'physics_holiday_snow',
        shaderUniforms: {
          speed: 1.0,
          color1: '#f0f9ff',
          color2: '#38bdf8',
          param1: 0.72,
          param2: 0.75,
          customVars: { ...createDefaultCustomVars(), gravityMode: 'top_edge' },
        },
      }),
    });
    const rightBox = createSurface('quad', {
      id: 'pre_pbox_r',
      name: 'Perspective Wall Right',
      points: [
        { x: 990, y: 170 },
        { x: 1680, y: 310 },
        { x: 1610, y: 830 },
        { x: 980, y: 860 },
      ],
      appearance: createDefaultAppearance({
        shaderId: 'physics_cascade',
        shaderUniforms: {
          speed: 1.1,
          color1: '#00f5ff',
          color2: '#ff9900',
          param1: 0.72,
          param2: 0.72,
          customVars: { ...createDefaultCustomVars(), gravityMode: 'top_edge' },
        },
      }),
    });
    return { surfaces: [leftBox, rightBox], focusId: 'pre_pbox_l' };
  }

  if (presetKey === 'multi_window') {
    const wall = createSurface('quad', {
      id: 'pre_wall',
      name: 'Wide Facade Wall',
      points: [
        { x: 260, y: 210 },
        { x: 1660, y: 210 },
        { x: 1660, y: 950 },
        { x: 260, y: 950 },
      ],
      appearance: createDefaultAppearance({
        shaderId: 'physics_holiday_snow',
        shaderUniforms: { speed: 1.0, color1: '#f0f9ff', color2: '#38bdf8', param1: 0.72, param2: 0.78, customVars: createDefaultCustomVars() },
      }),
    });
    const w1 = createSurface('quad', {
      id: 'pre_w1',
      name: 'Window Left',
      points: [{ x: 370, y: 340 }, { x: 650, y: 340 }, { x: 650, y: 610 }, { x: 370, y: 610 }],
      appearance: createDefaultAppearance({ shaderId: 'outline', shaderUniforms: { speed: 1.0, color1: '#00f5ff', color2: '#ff2e97', param1: 0.35, param2: 0.6 } }),
    });
    const w2 = createSurface('quad', {
      id: 'pre_w2',
      name: 'Window Center',
      points: [{ x: 820, y: 340 }, { x: 1100, y: 340 }, { x: 1100, y: 610 }, { x: 820, y: 610 }],
      appearance: createDefaultAppearance({ shaderId: 'outline', shaderUniforms: { speed: 1.0, color1: '#00f5ff', color2: '#ff2e97', param1: 0.35, param2: 0.6 } }),
    });
    const w3 = createSurface('quad', {
      id: 'pre_w3',
      name: 'Window Right',
      points: [{ x: 1270, y: 340 }, { x: 1550, y: 340 }, { x: 1550, y: 610 }, { x: 1270, y: 610 }],
      appearance: createDefaultAppearance({ shaderId: 'outline', shaderUniforms: { speed: 1.0, color1: '#00f5ff', color2: '#ff2e97', param1: 0.35, param2: 0.6 } }),
    });
    const door = createSurface('quad', {
      id: 'pre_door',
      name: 'Front Door',
      points: [{ x: 880, y: 690 }, { x: 1040, y: 690 }, { x: 1040, y: 950 }, { x: 880, y: 950 }],
      appearance: createDefaultAppearance({ shaderId: 'physics_gingerbread_gumdrops', shaderUniforms: { speed: 1.0, color1: '#ef4444', color2: '#22c55e', param1: 0.5, param2: 0.7, customVars: createDefaultCustomVars() } }),
    });
    return { surfaces: [wall, w1, w2, w3, door], focusId: 'pre_wall' };
  }

  if (presetKey === 'twin_peaks') {
    const porch = createSurface('quad', {
      id: 'pre_porch',
      name: 'Lower Porch Wall',
      points: [{ x: 320, y: 460 }, { x: 1600, y: 460 }, { x: 1600, y: 960 }, { x: 320, y: 960 }],
      appearance: createDefaultAppearance({
        shaderId: 'physics_gingerbread_frosting',
        shaderUniforms: { speed: 1.1, color1: '#fff8ef', color2: '#ff4d88', param1: 0.7, param2: 0.72, customVars: createDefaultCustomVars() },
      }),
    });
    const bay = createSurface('grid', {
      id: 'pre_bay',
      name: 'Curved Bay Window',
      gridCols: 4,
      gridRows: 4,
      points: createDefaultGridPoints(740, 540, 440, 320, 4, 4),
      appearance: createDefaultAppearance({
        shaderId: 'physics_gingerbread_gumdrops',
        shaderUniforms: { speed: 1.05, color1: '#ef4444', color2: '#22c55e', param1: 0.6, param2: 0.75, customVars: createDefaultCustomVars() },
      }),
    });
    const gableL = createSurface('polygon', {
      id: 'pre_gl',
      name: 'Left Peak Gable',
      points: [{ x: 640, y: 120 }, { x: 960, y: 450 }, { x: 320, y: 450 }],
      appearance: createDefaultAppearance({
        shaderId: 'physics_gingerbread_crumbs',
        shaderUniforms: { speed: 1.0, color1: '#b45309', color2: '#ef4444', param1: 0.55, param2: 0.75, customVars: createDefaultCustomVars() },
      }),
    });
    const gableR = createSurface('polygon', {
      id: 'pre_gr',
      name: 'Right Peak Gable',
      points: [{ x: 1280, y: 120 }, { x: 1600, y: 450 }, { x: 960, y: 450 }],
      appearance: createDefaultAppearance({
        shaderId: 'physics_holiday_fireworks',
        shaderUniforms: { speed: 1.0, color1: '#fbbf24', color2: '#ef4444', param1: 0.65, param2: 0.78, customVars: createDefaultCustomVars() },
      }),
    });
    return { surfaces: [porch, bay, gableL, gableR], focusId: 'pre_porch' };
  }

  if (presetKey === 'single_quad') {
    const solo = createSurface('quad', {
      id: 'pre_solo',
      name: 'Preview Canvas',
      points: [{ x: 260, y: 140 }, { x: 1660, y: 140 }, { x: 1660, y: 940 }, { x: 260, y: 940 }],
      appearance: createDefaultAppearance({
        shaderId: 'physics_gingerbread_frosting',
        shaderUniforms: { speed: 1.1, color1: '#fff8ef', color2: '#ff4d88', param1: 0.7, param2: 0.72, customVars: createDefaultCustomVars() },
      }),
    });
    return { surfaces: [solo], focusId: 'pre_solo' };
  }

  if (presetKey === 'masked_test') {
    const wall = createSurface('quad', {
      id: 'pre_mwall',
      name: 'Physics Wall',
      points: [{ x: 360, y: 180 }, { x: 1560, y: 180 }, { x: 1560, y: 920 }, { x: 360, y: 920 }],
      appearance: createDefaultAppearance({
        shaderId: 'physics_cascade',
        shaderUniforms: { speed: 1.1, color1: '#00f5ff', color2: '#ff9900', param1: 0.75, param2: 0.7, customVars: createDefaultCustomVars() },
      }),
    });
    const mask = createSurface('mask', {
      id: 'pre_mask',
      name: 'Mid-Stack Blackout Mask',
      points: [{ x: 460, y: 560 }, { x: 860, y: 560 }, { x: 860, y: 820 }, { x: 460, y: 820 }],
    });
    const upperWin = createSurface('quad', {
      id: 'pre_mwin',
      name: 'Upper Collider Window',
      points: [{ x: 960, y: 380 }, { x: 1380, y: 380 }, { x: 1380, y: 680 }, { x: 960, y: 680 }],
      appearance: createDefaultAppearance({
        shaderId: 'physics_ricochet',
        shaderUniforms: { speed: 1.2, color1: '#ff2e97', color2: '#00f5ff', param1: 0.45, param2: 0.8, customVars: createDefaultCustomVars() },
      }),
    });
    return { surfaces: [wall, mask, upperWin], focusId: 'pre_mwall' };
  }

  // Default: Classic House Facade (with Gingerbread/Physics ready on the main facade)
  const demo = createDefaultProject();
  const s6 = demo.scenes.find((sc) => sc.id === 'scene_6');
  if (s6?.overrides) {
    for (const s of demo.surfaces) {
      if (s6.overrides[s.id]) s.appearance = structuredClone(s6.overrides[s.id]);
    }
  }
  return { surfaces: demo.surfaces, focusId: 'surf_facade' };
}

/* ============================================================================
 * Runtime State
 * ============================================================================ */
let previewState = createDefaultProject();
let selectedLayerId = null;
let selectedVertexIdx = 0;
let selectedLibraryId = null; // built-in shaderId OR custom animation id
let showGuides = true;
let paused = false;
let toastTimer = null;

const cam = {
  zoom: 0.5,
  panX: 30,
  panY: 20,
  isPanning: false,
  panMoved: false,
  panStartClientX: 0,
  panStartClientY: 0,
  panStartX: 0,
  panStartY: 0,
};

const drag = {
  mode: null,
  surfaceId: null,
  vertexIdx: -1,
  startCanvasX: 0,
  startCanvasY: 0,
  startClientX: 0,
  startClientY: 0,
  origPoint: null,
  origPoints: null,
  moved: false,
};

const renderer = new ProjectionRenderer(els.previewCanvas, { isOutput: false, labelCanvas: null });
const overlayCtx = els.overlayCanvas.getContext('2d');
const syncChannel = new BroadcastChannel('projection_sync_channel');

function showToast(msg, ms = 2200) {
  els.toast.textContent = msg;
  els.toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    els.toast.hidden = true;
  }, ms);
}

function getSelectedLayer() {
  return previewState.surfaces.find((s) => s.id === selectedLayerId) || null;
}

function ensureCustomVars(surf) {
  if (!surf.appearance.shaderUniforms) surf.appearance.shaderUniforms = {};
  if (!surf.appearance.shaderUniforms.customVars) {
    surf.appearance.shaderUniforms.customVars = createDefaultCustomVars();
  }
  return surf.appearance.shaderUniforms.customVars;
}

function escapeHtml(str) {
  return String(str)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

/* ============================================================================
 * Camera & Viewport Helpers
 * ============================================================================ */
function applyCamera() {
  els.stageTransform.style.transform = `translate(${cam.panX}px, ${cam.panY}px) scale(${cam.zoom})`;
  els.zoomReadout.textContent = `${Math.round(cam.zoom * 100)}%`;
}

function fitViewport() {
  const rect = els.viewportArea.getBoundingClientRect();
  const pad = 28;
  const scale = Math.min((rect.width - pad * 2) / CANVAS_W, (rect.height - pad * 2) / CANVAS_H);
  cam.zoom = Math.max(0.15, Math.min(3.0, scale));
  cam.panX = (rect.width - CANVAS_W * cam.zoom) * 0.5;
  cam.panY = (rect.height - CANVAS_H * cam.zoom) * 0.5;
  applyCamera();
}

function zoomAt(clientX, clientY, factor) {
  const rect = els.viewportArea.getBoundingClientRect();
  const vx = clientX - rect.left;
  const vy = clientY - rect.top;
  const prev = cam.zoom;
  const next = Math.max(0.15, Math.min(4.5, prev * factor));
  const cx = (vx - cam.panX) / prev;
  const cy = (vy - cam.panY) / prev;
  cam.zoom = next;
  cam.panX = vx - cx * next;
  cam.panY = vy - cy * next;
  applyCamera();
}

function clientToCanvas(clientX, clientY) {
  const rect = els.viewportArea.getBoundingClientRect();
  return {
    x: (clientX - rect.left - cam.panX) / cam.zoom,
    y: (clientY - rect.top - cam.panY) / cam.zoom,
  };
}

/* ============================================================================
 * Overlay Guides & Shape Handles
 * ============================================================================ */
function drawOverlay() {
  const rect = els.viewportArea.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = Math.max(1, Math.round(rect.width * dpr));
  const h = Math.max(1, Math.round(rect.height * dpr));
  if (els.overlayCanvas.width !== w || els.overlayCanvas.height !== h) {
    els.overlayCanvas.width = w;
    els.overlayCanvas.height = h;
  }

  const ctx = overlayCtx;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, w, h);
  if (!showGuides) return;

  ctx.setTransform(dpr * cam.zoom, 0, 0, dpr * cam.zoom, dpr * cam.panX, dpr * cam.panY);
  const invZoom = 1 / Math.max(0.2, cam.zoom);

  for (const surf of previewState.surfaces) {
    if (!surf.appearance?.visible) continue;
    const isSel = surf.id === selectedLayerId;
    const outline = getSurfaceOutlinePolygon(surf);
    if (outline.length < 2) continue;

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(outline[0].x, outline[0].y);
    for (let i = 1; i < outline.length; i++) ctx.lineTo(outline[i].x, outline[i].y);
    ctx.closePath();
    ctx.strokeStyle = surf.isMask
      ? isSel ? '#ff4d6d' : 'rgba(239, 68, 68, 0.55)'
      : isSel ? '#00e5ff' : 'rgba(255, 255, 255, 0.35)';
    ctx.lineWidth = (isSel ? 2.2 : 1.2) * invZoom;
    if (surf.isMask) ctx.setLineDash([7 * invZoom, 5 * invZoom]);
    ctx.stroke();
    ctx.setLineDash([]);

    if (surf.type === 'grid' && isSel) {
      const cols = surf.gridCols || 3;
      const rows = surf.gridRows || 3;
      ctx.strokeStyle = 'rgba(0, 229, 255, 0.4)';
      ctx.lineWidth = 1.0 * invZoom;
      for (let r = 0; r < rows; r++) {
        ctx.beginPath();
        for (let s = 0; s <= 18; s++) {
          const p = evaluateGridPoint(surf.points, cols, rows, s / 18, r / (rows - 1));
          if (s === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
        }
        ctx.stroke();
      }
      for (let c = 0; c < cols; c++) {
        ctx.beginPath();
        for (let s = 0; s <= 18; s++) {
          const p = evaluateGridPoint(surf.points, cols, rows, c / (cols - 1), s / 18);
          if (s === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
        }
        ctx.stroke();
      }
    }

    if (isSel) {
      // Draw perpendicular gravity indicator arrow when Top Border ⊥ mode is active
      if (
        !surf.isMask &&
        PHYSICS_ANIMATION_MAP.has(surf.appearance.shaderId) &&
        surf.appearance.shaderUniforms?.customVars?.gravityMode === 'top_edge'
      ) {
        const w = buildCollisionWorld(previewState, surf, 'top_edge');
        if (w.topBorderEdge) {
          const e = w.topBorderEdge;
          const { gx, gy } = w.gravityDir;
          const len = 46 * invZoom;
          const x1 = e.mx;
          const y1 = e.my;
          const x2 = x1 + gx * len;
          const y2 = y1 + gy * len;
          ctx.strokeStyle = '#f59e0b';
          ctx.lineWidth = 2.8 * invZoom;
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          const head = 10 * invZoom;
          ctx.moveTo(x2, y2);
          ctx.lineTo(x2 - gx * head + gy * head * 0.6, y2 - gy * head - gx * head * 0.6);
          ctx.moveTo(x2, y2);
          ctx.lineTo(x2 - gx * head - gy * head * 0.6, y2 - gy * head + gx * head * 0.6);
          ctx.stroke();
        }
      }

      const hr = 6.5 * invZoom;
      for (let i = 0; i < surf.points.length; i++) {
        const pt = surf.points[i];
        const activeV = i === selectedVertexIdx;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, activeV ? hr * 1.2 : hr, 0, Math.PI * 2);
        ctx.fillStyle = activeV ? '#ffffff' : '#0b0e14';
        ctx.fill();
        ctx.lineWidth = 2.2 * invZoom;
        ctx.strokeStyle = activeV ? '#f59e0b' : '#00e5ff';
        ctx.stroke();
      }
    }
    ctx.restore();
  }
}

/* ============================================================================
 * Premade Scene Loading & External Scene (.json) Loading
 * ============================================================================ */
function loadPremadeScene(key) {
  const built = buildPremadeScene(key);
  previewState = {
    ...createDefaultProject(),
    surfaces: built.surfaces,
    testPattern: false,
    blackout: false,
  };
  selectedLayerId = built.focusId || previewState.surfaces[0]?.id || null;
  selectedVertexIdx = 0;
  renderer.physicsManager.reset();
  syncSelectedLibraryFromLayer();
  renderAllUI();
  fitViewport();
}

function loadSceneFromFile(file) {
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const parsed = JSON.parse(reader.result);
      if (parsed && parsed.type === 'luminamap_scene') {
        // Apply single-scene preset onto current preview layers
        const byId = parsed.overridesById || parsed.overrides || {};
        const byName = parsed.overridesByName || {};
        const ordered = Array.isArray(parsed.orderedOverrides) ? parsed.orderedOverrides : [];
        previewState.surfaces.forEach((s, idx) => {
          if (s.isMask) return;
          const m = byId[s.id] || byName[s.name] || ordered[idx]?.appearance;
          if (m) s.appearance = structuredClone(m);
        });
        renderer.physicsManager.reset();
        syncSelectedLibraryFromLayer();
        renderAllUI();
        showToast(`Loaded scene preset "${parsed.name || file.name}"`);
        return;
      }

      if (parsed && Array.isArray(parsed.surfaces)) {
        const norm = normalizeProjectState(parsed);
        previewState = { ...norm, testPattern: false, blackout: false };
        const firstLit = previewState.surfaces.find((s) => !s.isMask);
        selectedLayerId = firstLit ? firstLit.id : previewState.surfaces[0]?.id || null;
        selectedVertexIdx = 0;
        renderer.physicsManager.reset();
        syncSelectedLibraryFromLayer();
        renderAllUI();
        fitViewport();
        showToast(`Loaded house setup "${file.name}" (${previewState.surfaces.length} layers)`);
        return;
      }

      showToast('Unrecognized .json scene file', 2800);
    } catch {
      showToast('Invalid .json file', 2800);
    }
  };
  reader.readAsText(file);
}

/* ============================================================================
 * Left Sidebar: Animation Library + Preview Layers
 * ============================================================================ */
function syncSelectedLibraryFromLayer() {
  const layer = getSelectedLayer();
  if (!layer || layer.isMask) return;
  selectedLibraryId = layer.appearance.customAnimId || layer.appearance.shaderId || 'outline';
}

function renderAnimationLibrary() {
  const store = loadAnimationStore();
  els.animLibraryList.innerHTML = '';

  // 1. Custom Saved Animations first (with gold ★ badge)
  for (const custom of store.custom) {
    const row = document.createElement('div');
    row.className = `layer-item ${selectedLibraryId === custom.id ? 'selected' : ''}`;
    row.innerHTML = `
      <span class="anim-lib-badge custom">★</span>
      <span class="layer-name" title="${escapeHtml(custom.name)}">${escapeHtml(custom.name)}</span>
    `;
    row.addEventListener('click', () => {
      const layer = getSelectedLayer();
      if (!layer || layer.isMask) {
        showToast('Select a non-mask preview shape first');
        return;
      }
      selectedLibraryId = custom.id;
      applyPresetToAppearance(layer.appearance, custom);
      renderer.physicsManager.reset();
      renderAnimationLibrary();
      renderInspector();
    });
    els.animLibraryList.appendChild(row);
  }

  // 2. Built-in Shaders & Physics Animations
  for (const sh of SHADER_CATALOG) {
    const hasOverride = Boolean(store.builtinOverrides[sh.id]);
    const isSel = selectedLibraryId === sh.id;
    const isPhys = PHYSICS_ANIMATION_MAP.has(sh.id);
    const row = document.createElement('div');
    row.className = `layer-item ${isSel ? 'selected' : ''}`;
    row.innerHTML = `
      <span class="anim-lib-badge ${hasOverride ? 'modified' : ''}" title="${isPhys ? 'Physics Animation' : 'GLSL Shader'}">${hasOverride ? '✎' : isPhys ? 'FX' : 'GL'}</span>
      <span class="layer-name" title="${escapeHtml(sh.name)}">${escapeHtml(sh.name)}</span>
    `;
    row.addEventListener('click', () => {
      const layer = getSelectedLayer();
      if (!layer || layer.isMask) {
        showToast('Select a non-mask preview shape first');
        return;
      }
      selectedLibraryId = sh.id;
      layer.appearance.sourceType = 'shader';
      layer.appearance.shaderId = sh.id;
      layer.appearance.customAnimId = null;
      const ov = getBuiltinOverride(sh.id);
      if (ov) {
        applyPresetToAppearance(layer.appearance, ov);
      } else {
        layer.appearance.shaderUniforms.customVars = createDefaultCustomVars();
      }
      renderer.physicsManager.reset();
      renderAnimationLibrary();
      renderInspector();
    });
    els.animLibraryList.appendChild(row);
  }
}

function renderPreviewLayers() {
  els.previewLayerList.innerHTML = '';
  els.previewLayerCount.textContent = String(previewState.surfaces.length);
  const displayOrder = [...previewState.surfaces].reverse();

  for (const surf of displayOrder) {
    const row = document.createElement('div');
    row.className = `layer-item ${surf.id === selectedLayerId ? 'selected' : ''} ${surf.isMask ? 'is-mask' : ''}`;
    const badgeChar = { quad: 'Q', polygon: 'P', grid: 'G', mask: 'M' }[surf.type] || 'S';
    row.innerHTML = `
      <span class="layer-type-pill">${badgeChar}</span>
      <span class="layer-name ${surf.appearance.visible ? '' : 'hidden-layer'}">${escapeHtml(surf.name)}</span>
      <div class="layer-actions">
        <button class="layer-act" data-act="up" title="Move Layer Up">▲</button>
        <button class="layer-act" data-act="down" title="Move Layer Down">▼</button>
        <button class="layer-act ${surf.appearance.visible ? '' : 'dimmed'}" data-act="vis" title="Toggle Visibility">👁</button>
        <button class="layer-act" data-act="del" title="Delete Layer">✕</button>
      </div>
    `;
    row.addEventListener('click', (e) => {
      const actBtn = e.target.closest('[data-act]');
      if (actBtn) {
        e.stopPropagation();
        const act = actBtn.dataset.act;
        const idx = previewState.surfaces.findIndex((s) => s.id === surf.id);
        if (act === 'up' && idx < previewState.surfaces.length - 1) {
          const [m] = previewState.surfaces.splice(idx, 1);
          previewState.surfaces.splice(idx + 1, 0, m);
        } else if (act === 'down' && idx > 0) {
          const [m] = previewState.surfaces.splice(idx, 1);
          previewState.surfaces.splice(idx - 1, 0, m);
        } else if (act === 'vis') {
          surf.appearance.visible = !surf.appearance.visible;
        } else if (act === 'del' && previewState.surfaces.length > 1) {
          previewState.surfaces.splice(idx, 1);
          if (selectedLayerId === surf.id) {
            selectedLayerId = previewState.surfaces[0]?.id || null;
          }
        }
        renderPreviewLayers();
        renderInspector();
        return;
      }
      selectedLayerId = surf.id;
      selectedVertexIdx = 0;
      syncSelectedLibraryFromLayer();
      renderAllUI();
    });
    els.previewLayerList.appendChild(row);
  }
}

/* ============================================================================
 * Right Inspector: All Sliders & Variables + Save as New / Overwrite
 * ============================================================================ */
function populateBaseShaderSelect() {
  els.selectBaseShader.innerHTML = '';
  for (const sh of SHADER_CATALOG) {
    const opt = document.createElement('option');
    opt.value = sh.id;
    opt.textContent = sh.name;
    els.selectBaseShader.appendChild(opt);
  }
}

function renderInspector() {
  const layer = getSelectedLayer();
  els.activeLayerTag.textContent = layer ? `Layer: ${layer.name}` : 'Layer: None';

  if (!layer || layer.isMask) {
    els.animatorInspectorEmpty.hidden = false;
    els.animatorInspector.hidden = true;
    els.editingBadge.textContent = layer?.isMask ? 'MASK' : '—';
    return;
  }

  els.animatorInspectorEmpty.hidden = true;
  els.animatorInspector.hidden = false;

  const app = layer.appearance;
  const su = app.shaderUniforms;
  const cv = ensureCustomVars(layer);

  const customEntry = selectedLibraryId ? getCustomAnimationById(selectedLibraryId) : null;
  const shDef = SHADER_CATALOG.find((s) => s.id === app.shaderId) || SHADER_CATALOG[0];

  els.editingBadge.textContent = customEntry ? '★ CUSTOM' : 'BUILT-IN';
  els.btnDeleteCustomAnim.hidden = !customEntry;
  els.animNameInput.value = customEntry ? customEntry.name : `${shDef.name} (Custom)`;

  els.selectBaseShader.value = app.shaderId;
  els.animColor1.value = su.color1 || '#00f0ff';
  els.animColor2.value = su.color2 || '#ff2a85';
  els.rngAnimOpacity.value = app.opacity ?? 1;
  els.valAnimOpacity.textContent = `${Math.round((app.opacity ?? 1) * 100)}%`;
  els.selectAnimBlend.value = app.blendMode || 'normal';

  // Generator-specific core sliders
  els.coreParamSliders.innerHTML = '';
  for (const p of shDef.params) {
    const val = su[p.key] ?? 0.5;
    const row = document.createElement('div');
    row.className = 'slider-row';
    row.innerHTML = `
      <label title="${p.label}">${p.label}</label>
      <input type="range" min="${p.min}" max="${p.max}" step="${p.step}" value="${val}" />
      <span class="val">${Number(val).toFixed(2)}</span>
    `;
    const input = row.querySelector('input');
    const span = row.querySelector('.val');
    input.addEventListener('input', () => {
      const n = parseFloat(input.value);
      su[p.key] = n;
      span.textContent = n.toFixed(2);
    });
    els.coreParamSliders.appendChild(row);
  }

  // Extended Physics & Motion variables (only for physics animations)
  const isPhysics = PHYSICS_ANIMATION_MAP.has(app.shaderId);
  els.physicsVarsSection.hidden = !isPhysics;
  if (isPhysics) {
    const gMode = cv.gravityMode || 'screen';
    for (const btn of els.animGravityModeBtns.querySelectorAll('button[data-grav]')) {
      btn.classList.toggle('active', btn.dataset.grav === gMode);
    }
    els.rngVarGravity.value = cv.gravityScale;
    els.valVarGravity.textContent = `${cv.gravityScale.toFixed(2)}x`;
    els.rngVarBounce.value = cv.bounceScale;
    els.valVarBounce.textContent = `${cv.bounceScale.toFixed(2)}x`;
    els.rngVarSize.value = cv.sizeScale;
    els.valVarSize.textContent = `${cv.sizeScale.toFixed(2)}x`;
    els.rngVarTrail.value = cv.trailScale;
    els.valVarTrail.textContent = `${cv.trailScale.toFixed(2)}x`;
    els.rngVarSpark.value = cv.sparkScale;
    els.valVarSpark.textContent = `${cv.sparkScale.toFixed(2)}x`;
    els.rngVarWind.value = cv.windScale;
    els.valVarWind.textContent = `${cv.windScale.toFixed(2)}x`;
  }

  // UV & Feathering
  const uv = app.uvTransform;
  const f = app.feather;
  els.rngUvScale.value = uv.scale;
  els.valUvScale.textContent = uv.scale.toFixed(2);
  els.rngUvRot.value = uv.rotation;
  els.valUvRot.textContent = `${Math.round(uv.rotation)}°`;
  els.chkFlipX.checked = Boolean(uv.flipX);
  els.chkFlipY.checked = Boolean(uv.flipY);
  els.rngFTop.value = f.top;
  els.valFTop.textContent = `${Math.round(f.top * 100)}%`;
  els.rngFBot.value = f.bottom;
  els.valFBot.textContent = `${Math.round(f.bottom * 100)}%`;
  els.rngFLeft.value = f.left;
  els.valFLeft.textContent = `${Math.round(f.left * 100)}%`;
  els.rngFRight.value = f.right;
  els.valFRight.textContent = `${Math.round(f.right * 100)}%`;
}

function getCurrentConfigFromLayer() {
  const layer = getSelectedLayer();
  if (!layer || layer.isMask) return null;
  const app = layer.appearance;
  const cv = ensureCustomVars(layer);
  return {
    baseShaderId: app.shaderId,
    shaderUniforms: {
      speed: app.shaderUniforms.speed ?? 1.0,
      color1: app.shaderUniforms.color1 || '#00f0ff',
      color2: app.shaderUniforms.color2 || '#ff2a85',
      param1: app.shaderUniforms.param1 ?? 0.5,
      param2: app.shaderUniforms.param2 ?? 0.6,
    },
    customVars: { ...cv },
    blendMode: app.blendMode || 'normal',
    opacity: app.opacity ?? 1.0,
    uvTransform: structuredClone(app.uvTransform),
    feather: structuredClone(app.feather),
  };
}

function notifyMapperAnimationsUpdated() {
  try {
    syncChannel.postMessage({ type: 'CUSTOM_ANIMATIONS_UPDATED', sender: 'animator', sentAt: Date.now() });
  } catch {}
}

function renderAllUI() {
  renderAnimationLibrary();
  renderPreviewLayers();
  renderInspector();
}

/* ============================================================================
 * Interactive Viewport Pointer Editing (Shapes, Handles, Shift/Alt Points, Pan)
 * ============================================================================ */
function findHitHandle(cx, cy) {
  const hitR = 12 / Math.max(0.25, cam.zoom);
  const surf = getSelectedLayer();
  if (surf && surf.appearance.visible) {
    for (let i = 0; i < surf.points.length; i++) {
      if (Math.hypot(cx - surf.points[i].x, cy - surf.points[i].y) <= hitR) {
        return { surfaceId: surf.id, vertexIdx: i };
      }
    }
  }
  return null;
}

function findHitSurface(cx, cy) {
  for (let i = previewState.surfaces.length - 1; i >= 0; i--) {
    const s = previewState.surfaces[i];
    if (!s.appearance.visible) continue;
    if (pointInSurface(cx, cy, s)) return s;
  }
  return null;
}

els.viewportArea.addEventListener('wheel', (e) => {
  e.preventDefault();
  zoomAt(e.clientX, e.clientY, e.deltaY < 0 ? 1.12 : 1 / 1.12);
}, { passive: false });

els.viewportArea.addEventListener('pointerdown', (e) => {
  if (e.target.closest('.viewport-hud')) return;
  if (e.button === 1) {
    cam.isPanning = true;
    cam.panStartClientX = e.clientX;
    cam.panStartClientY = e.clientY;
    cam.panStartX = cam.panX;
    cam.panStartY = cam.panY;
    els.viewportArea.setPointerCapture(e.pointerId);
    return;
  }
  if (e.button !== 0) return;

  const pt = clientToCanvas(e.clientX, e.clientY);

  // Alt+Click removes vertex on non-grid surface
  if (e.altKey) {
    const h = findHitHandle(pt.x, pt.y);
    if (h) {
      const s = previewState.surfaces.find((x) => x.id === h.surfaceId);
      if (s && s.type !== 'grid' && s.points.length > 3) {
        if (s.type === 'quad') s.type = 'polygon';
        s.points.splice(h.vertexIdx, 1);
        selectedVertexIdx = Math.max(0, h.vertexIdx - 1);
        return;
      }
    }
  }

  // Shift+Click adds point on closest edge of selected surface
  if (e.shiftKey) {
    const s = getSelectedLayer();
    if (s && s.type !== 'grid' && s.points.length < 32) {
      let bestIdx = 0;
      let bestInfo = null;
      for (let i = 0; i < s.points.length; i++) {
        const info = distanceToSegment(pt.x, pt.y, s.points[i], s.points[(i + 1) % s.points.length]);
        if (!bestInfo || info.dist < bestInfo.dist) {
          bestInfo = info;
          bestIdx = i;
        }
      }
      if (bestInfo) {
        if (s.type === 'quad') s.type = 'polygon';
        s.points.splice(bestIdx + 1, 0, { x: Math.round(bestInfo.x), y: Math.round(bestInfo.y) });
        selectedVertexIdx = bestIdx + 1;
        return;
      }
    }
  }

  if (showGuides) {
    const hitH = findHitHandle(pt.x, pt.y);
    if (hitH) {
      selectedVertexIdx = hitH.vertexIdx;
      const surf = getSelectedLayer();
      drag.mode = 'vertex';
      drag.surfaceId = surf.id;
      drag.vertexIdx = hitH.vertexIdx;
      drag.startCanvasX = pt.x;
      drag.startCanvasY = pt.y;
      drag.startClientX = e.clientX;
      drag.startClientY = e.clientY;
      drag.origPoint = { ...surf.points[hitH.vertexIdx] };
      drag.moved = false;
      els.viewportArea.setPointerCapture(e.pointerId);
      return;
    }
  }

  const hitSurf = findHitSurface(pt.x, pt.y);
  if (hitSurf) {
    selectedLayerId = hitSurf.id;
    selectedVertexIdx = 0;
    syncSelectedLibraryFromLayer();
    renderAllUI();
    if (showGuides) {
      drag.mode = 'surface';
      drag.surfaceId = hitSurf.id;
      drag.startCanvasX = pt.x;
      drag.startCanvasY = pt.y;
      drag.startClientX = e.clientX;
      drag.startClientY = e.clientY;
      drag.origPoints = hitSurf.points.map((p) => ({ ...p }));
      drag.moved = false;
      els.viewportArea.setPointerCapture(e.pointerId);
    }
  } else {
    cam.isPanning = true;
    cam.panStartClientX = e.clientX;
    cam.panStartClientY = e.clientY;
    cam.panStartX = cam.panX;
    cam.panStartY = cam.panY;
    els.viewportArea.setPointerCapture(e.pointerId);
  }
});

els.viewportArea.addEventListener('pointermove', (e) => {
  if (cam.isPanning) {
    cam.panX = cam.panStartX + (e.clientX - cam.panStartClientX);
    cam.panY = cam.panStartY + (e.clientY - cam.panStartClientY);
    applyCamera();
    return;
  }
  if (!drag.mode) return;
  if (!drag.moved) {
    if (Math.hypot(e.clientX - drag.startClientX, e.clientY - drag.startClientY) < 4) return;
    drag.moved = true;
  }
  const pt = clientToCanvas(e.clientX, e.clientY);
  const surf = previewState.surfaces.find((s) => s.id === drag.surfaceId);
  if (!surf) return;

  if (drag.mode === 'vertex' && drag.origPoint) {
    surf.points[drag.vertexIdx].x = Math.round((drag.origPoint.x + (pt.x - drag.startCanvasX)) * 100) / 100;
    surf.points[drag.vertexIdx].y = Math.round((drag.origPoint.y + (pt.y - drag.startCanvasY)) * 100) / 100;
  } else if (drag.mode === 'surface' && drag.origPoints) {
    const dx = pt.x - drag.startCanvasX;
    const dy = pt.y - drag.startCanvasY;
    for (let i = 0; i < surf.points.length; i++) {
      surf.points[i].x = Math.round((drag.origPoints[i].x + dx) * 100) / 100;
      surf.points[i].y = Math.round((drag.origPoints[i].y + dy) * 100) / 100;
    }
  }
});

els.viewportArea.addEventListener('pointerup', () => {
  cam.isPanning = false;
  drag.mode = null;
});

/* ============================================================================
 * Wire Controls
 * ============================================================================ */
function wireEvents() {
  els.selectPremadeScene.addEventListener('change', () => {
    loadPremadeScene(els.selectPremadeScene.value);
    showToast(`Loaded premade scene: ${els.selectPremadeScene.selectedOptions[0].textContent}`);
  });

  els.btnLoadSceneFile.addEventListener('click', () => els.loadSceneFileInput.click());
  els.loadSceneFileInput.addEventListener('change', (e) => {
    const f = e.target.files?.[0];
    if (f) loadSceneFromFile(f);
    e.target.value = '';
  });

  const addPreviewShape = (type) => {
    const offset = ((previewState.surfaces.length % 5) - 2) * 35;
    const surf = createSurface(type, {
      name: `Preview ${type[0].toUpperCase() + type.slice(1)}`,
      cx: CANVAS_W * 0.5 + offset,
      cy: CANVAS_H * 0.5 + offset,
    });
    previewState.surfaces.push(surf);
    selectedLayerId = surf.id;
    selectedVertexIdx = 0;
    syncSelectedLibraryFromLayer();
    renderAllUI();
  };
  els.btnAddQuad.addEventListener('click', () => addPreviewShape('quad'));
  els.btnAddPoly.addEventListener('click', () => addPreviewShape('polygon'));
  els.btnAddGrid.addEventListener('click', () => addPreviewShape('grid'));
  els.btnAddMask.addEventListener('click', () => addPreviewShape('mask'));

  els.btnToggleGuides.addEventListener('click', () => {
    showGuides = !showGuides;
    els.btnToggleGuides.classList.toggle('active', showGuides);
  });

  els.btnResetSim.addEventListener('click', () => {
    renderer.physicsManager.reset();
    showToast('Reset physics simulation');
  });

  els.btnPlayPause.addEventListener('click', () => {
    paused = !paused;
    els.btnPlayPause.textContent = paused ? 'Play' : 'Pause';
  });

  els.btnZoomIn.addEventListener('click', () => {
    const r = els.viewportArea.getBoundingClientRect();
    zoomAt(r.left + r.width / 2, r.top + r.height / 2, 1.2);
  });
  els.btnZoomOut.addEventListener('click', () => {
    const r = els.viewportArea.getBoundingClientRect();
    zoomAt(r.left + r.width / 2, r.top + r.height / 2, 1 / 1.2);
  });
  els.btnZoomFit.addEventListener('click', fitViewport);
  window.addEventListener('resize', fitViewport);

  // Save as New Animation
  els.btnSaveAsNew.addEventListener('click', () => {
    const cfg = getCurrentConfigFromLayer();
    if (!cfg) return;
    const name = els.animNameInput.value.trim() || 'My Custom Animation';
    const created = saveAsNewCustomAnimation(name, cfg);
    selectedLibraryId = created.id;
    const layer = getSelectedLayer();
    if (layer) layer.appearance.customAnimId = created.id;
    notifyMapperAnimationsUpdated();
    renderAnimationLibrary();
    renderInspector();
    showToast(`Saved new animation "★ ${created.name}" — now available in Mapper!`);
  });

  // Overwrite Existing Animation (custom OR built-in defaults)
  els.btnOverwriteAnim.addEventListener('click', () => {
    const cfg = getCurrentConfigFromLayer();
    if (!cfg) return;
    const targetId = selectedLibraryId || cfg.baseShaderId;
    const name = els.animNameInput.value.trim();
    const res = overwriteCustomAnimation(targetId, name, cfg);
    notifyMapperAnimationsUpdated();
    renderAnimationLibrary();
    renderInspector();
    if (res.type === 'custom') {
      showToast(`Overwrote "★ ${res.entry.name}"`);
    } else {
      const sh = SHADER_CATALOG.find((s) => s.id === targetId);
      showToast(`Updated defaults for "${sh?.name || targetId}"`);
    }
  });

  // Reset Built-in / Sliders
  els.btnResetAnimDefaults.addEventListener('click', () => {
    const layer = getSelectedLayer();
    if (!layer || layer.isMask) return;
    if (selectedLibraryId && !getCustomAnimationById(selectedLibraryId)) {
      resetBuiltinOverride(selectedLibraryId);
      notifyMapperAnimationsUpdated();
    }
    layer.appearance.shaderUniforms = {
      speed: 1.0,
      color1: '#00f0ff',
      color2: '#ff2a85',
      param1: 0.5,
      param2: 0.6,
      customVars: createDefaultCustomVars(),
    };
    layer.appearance.opacity = 1.0;
    layer.appearance.blendMode = 'normal';
    layer.appearance.uvTransform = { cropX: 0, cropY: 0, cropW: 1, cropH: 1, scale: 1, rotation: 0, flipX: false, flipY: false };
    layer.appearance.feather = { top: 0, bottom: 0, left: 0, right: 0 };
    renderer.physicsManager.reset();
    renderAllUI();
    showToast('Reset animation parameters to defaults');
  });

  // Delete Custom Animation
  els.btnDeleteCustomAnim.addEventListener('click', () => {
    const custom = getCustomAnimationById(selectedLibraryId);
    if (!custom) return;
    deleteCustomAnimation(custom.id);
    selectedLibraryId = custom.baseShaderId;
    const layer = getSelectedLayer();
    if (layer) layer.appearance.customAnimId = null;
    notifyMapperAnimationsUpdated();
    renderAllUI();
    showToast(`Deleted "${custom.name}"`);
  });

  // Export single animation preset .json (for Google Drive Animations folder)
  els.btnExportAnimJson.addEventListener('click', () => {
    const cfg = getCurrentConfigFromLayer();
    if (!cfg) return;
    const name = els.animNameInput.value.trim() || 'custom-animation';
    const payload = {
      type: 'luminamap_animation',
      version: 1,
      name,
      ...cfg,
    };
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'animation';
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `luminamap-anim-${slug}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`Exported animation "${name}" (.json)`);
  });

  // Import single animation preset .json
  els.btnImportAnimJson.addEventListener('click', () => els.importAnimJsonInput.click());
  els.importAnimJsonInput.addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(reader.result);
        if (!parsed || !parsed.baseShaderId) {
          showToast('Not a valid LuminaMap animation preset .json', 2800);
          return;
        }
        const saved = saveAsNewCustomAnimation(parsed.name || file.name.replace(/\.json$/i, ''), parsed);
        selectedLibraryId = saved.id;
        const layer = getSelectedLayer();
        if (layer && !layer.isMask) {
          applyPresetToAppearance(layer.appearance, saved);
        }
        renderer.physicsManager.reset();
        notifyMapperAnimationsUpdated();
        renderAllUI();
        showToast(`Imported animation "★ ${saved.name}"`);
      } catch {
        showToast('Invalid animation JSON file', 2800);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  });

  // Inspector parameter bindings
  els.selectBaseShader.addEventListener('change', () => {
    const layer = getSelectedLayer();
    if (!layer || layer.isMask) return;
    layer.appearance.shaderId = els.selectBaseShader.value;
    if (!getCustomAnimationById(selectedLibraryId)) {
      selectedLibraryId = layer.appearance.shaderId;
    }
    renderer.physicsManager.reset();
    renderAnimationLibrary();
    renderInspector();
  });

  els.animColor1.addEventListener('input', () => {
    const layer = getSelectedLayer();
    if (layer) layer.appearance.shaderUniforms.color1 = els.animColor1.value;
  });
  els.animColor2.addEventListener('input', () => {
    const layer = getSelectedLayer();
    if (layer) layer.appearance.shaderUniforms.color2 = els.animColor2.value;
  });
  attachProColorPicker(els.animColor1, 'Primary Color');
  attachProColorPicker(els.animColor2, 'Secondary Color');

  els.animGravityModeBtns.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-grav]');
    const layer = getSelectedLayer();
    if (!btn || !layer || layer.isMask) return;
    const cv = ensureCustomVars(layer);
    cv.gravityMode = btn.dataset.grav;
    renderer.physicsManager.reset();
    renderInspector();
  });
  els.rngAnimOpacity.addEventListener('input', () => {
    const layer = getSelectedLayer();
    if (!layer) return;
    layer.appearance.opacity = parseFloat(els.rngAnimOpacity.value);
    els.valAnimOpacity.textContent = `${Math.round(layer.appearance.opacity * 100)}%`;
  });
  els.selectAnimBlend.addEventListener('change', () => {
    const layer = getSelectedLayer();
    if (layer) layer.appearance.blendMode = els.selectAnimBlend.value;
  });

  // Extended Physics Variables bindings
  const bindVar = (slider, label, key) => {
    slider.addEventListener('input', () => {
      const layer = getSelectedLayer();
      if (!layer || layer.isMask) return;
      const cv = ensureCustomVars(layer);
      const val = parseFloat(slider.value);
      cv[key] = val;
      label.textContent = `${val.toFixed(2)}x`;
    });
  };
  bindVar(els.rngVarGravity, els.valVarGravity, 'gravityScale');
  bindVar(els.rngVarBounce, els.valVarBounce, 'bounceScale');
  bindVar(els.rngVarSize, els.valVarSize, 'sizeScale');
  bindVar(els.rngVarTrail, els.valVarTrail, 'trailScale');
  bindVar(els.rngVarSpark, els.valVarSpark, 'sparkScale');
  bindVar(els.rngVarWind, els.valVarWind, 'windScale');

  els.btnResetPhysicsVars.addEventListener('click', () => {
    const layer = getSelectedLayer();
    if (!layer || layer.isMask) return;
    layer.appearance.shaderUniforms.customVars = createDefaultCustomVars();
    renderInspector();
  });

  // UV & Feathering bindings
  els.rngUvScale.addEventListener('input', () => {
    const layer = getSelectedLayer();
    if (!layer) return;
    layer.appearance.uvTransform.scale = parseFloat(els.rngUvScale.value);
    els.valUvScale.textContent = layer.appearance.uvTransform.scale.toFixed(2);
  });
  els.rngUvRot.addEventListener('input', () => {
    const layer = getSelectedLayer();
    if (!layer) return;
    layer.appearance.uvTransform.rotation = parseFloat(els.rngUvRot.value);
    els.valUvRot.textContent = `${Math.round(layer.appearance.uvTransform.rotation)}°`;
  });
  els.chkFlipX.addEventListener('change', () => {
    const layer = getSelectedLayer();
    if (layer) layer.appearance.uvTransform.flipX = els.chkFlipX.checked;
  });
  els.chkFlipY.addEventListener('change', () => {
    const layer = getSelectedLayer();
    if (layer) layer.appearance.uvTransform.flipY = els.chkFlipY.checked;
  });

  const bindF = (slider, label, side) => {
    slider.addEventListener('input', () => {
      const layer = getSelectedLayer();
      if (!layer) return;
      const v = parseFloat(slider.value);
      layer.appearance.feather[side] = v;
      label.textContent = `${Math.round(v * 100)}%`;
    });
  };
  bindF(els.rngFTop, els.valFTop, 'top');
  bindF(els.rngFBot, els.valFBot, 'bottom');
  bindF(els.rngFLeft, els.valFLeft, 'left');
  bindF(els.rngFRight, els.valFRight, 'right');

  els.btnResetUvFeather.addEventListener('click', () => {
    const layer = getSelectedLayer();
    if (!layer) return;
    layer.appearance.uvTransform = { cropX: 0, cropY: 0, cropW: 1, cropH: 1, scale: 1, rotation: 0, flipX: false, flipY: false };
    layer.appearance.feather = { top: 0, bottom: 0, left: 0, right: 0 };
    renderInspector();
  });
}

/* ============================================================================
 * Main Animation Loop & Bootstrap
 * ============================================================================ */
let lastRenderMs = Date.now();
function loop() {
  if (!paused) {
    lastRenderMs = Date.now();
    renderer.render(previewState, lastRenderMs);
  }
  drawOverlay();
  requestAnimationFrame(loop);
}

populateBaseShaderSelect();
wireEvents();
loadPremadeScene('classic_house');
requestAnimationFrame(() => {
  fitViewport();
  requestAnimationFrame(loop);
});
