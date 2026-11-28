/**
 * LuminaMap — Projector Output Window Controller (output.html)
 * Pure #000000 borderless WebGL2 projection surface — zero outlines, zero labels,
 * zero UI overlays. Synchronized in real time with index.html via BroadcastChannel
 * and IndexedDB local media blobs.
 */

import { CANVAS_W, CANVAS_H, HOUSE_PHOTO_MEDIA_ID, loadFromLocalStorage, createDefaultProject } from './state.js';
import { ProjectionRenderer } from './webgl-renderer.js';
import { ProjectionSync } from './sync.js';

const outputCanvas = document.getElementById('outputCanvas');
let state = loadFromLocalStorage() || createDefaultProject();

const renderer = new ProjectionRenderer(outputCanvas, {
  isOutput: true,
  labelCanvas: null,
});

const sync = new ProjectionSync('output');

function resizeCanvasToWindow() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = Math.max(320, Math.round(window.innerWidth * dpr));
  const h = Math.max(180, Math.round(window.innerHeight * dpr));
  renderer.resize(w, h);
}

resizeCanvasToWindow();
window.addEventListener('resize', resizeCanvasToWindow);

/* ============================================================================
 * Real-Time Sync Handlers
 * ============================================================================ */
sync.on('STATE_SYNC', (payload) => {
  if (!payload) return;
  if (payload.clockOriginMs) renderer.setClockOrigin(payload.clockOriginMs);
  if (payload.state) {
    state = payload.state;
    preloadStateMedia(state);
  }
});

sync.on('SCENE_TRIGGER', (payload) => {
  if (!payload) return;
  if (payload.clockOriginMs) renderer.setClockOrigin(payload.clockOriginMs);
  if (payload.state) {
    state = payload.state;
    preloadStateMedia(state);
  }
  renderer.startTransition(payload.fromAppearances, payload.duration, payload.startTimeMs);
});

sync.on('MEDIA_ADDED', (payload) => {
  if (payload?.id) {
    renderer.invalidateMedia(payload.id);
    renderer.ensureMediaLoaded(payload.id);
  }
});

sync.on('MEDIA_REMOVED', (payload) => {
  if (payload?.id) {
    renderer.invalidateMedia(payload.id);
  }
});

function preloadStateMedia(st) {
  if (!st || !Array.isArray(st.surfaces)) return;
  if (st.hasReferencePhoto || st.calibration?.projectHousePhoto) {
    renderer.ensureMediaLoaded(HOUSE_PHOTO_MEDIA_ID);
  }
  for (const s of st.surfaces) {
    if (s.appearance?.sourceType === 'media' && s.appearance?.mediaId) {
      renderer.ensureMediaLoaded(s.appearance.mediaId);
    }
  }
}

/* ============================================================================
 * Silent Fullscreen & Auto-Hide Cursor UX
 * ============================================================================ */
async function toggleFullscreen() {
  try {
    if (!document.fullscreenElement) {
      await document.documentElement.requestFullscreen();
    } else {
      await document.exitFullscreen();
    }
  } catch (err) {
    console.warn('Fullscreen toggle failed:', err);
  }
}

window.addEventListener('dblclick', toggleFullscreen);
window.addEventListener('keydown', (e) => {
  if (e.key.toLowerCase() === 'f') {
    e.preventDefault();
    toggleFullscreen();
  }
});
document.addEventListener('fullscreenchange', resizeCanvasToWindow);

// Auto-hide mouse cursor after 1.5s of stillness so projector stays completely clean
let cursorTimer = null;
function wakeCursor() {
  document.body.classList.remove('hide-cursor');
  clearTimeout(cursorTimer);
  cursorTimer = setTimeout(() => {
    document.body.classList.add('hide-cursor');
  }, 1500);
}
window.addEventListener('mousemove', wakeCursor);
wakeCursor();

/* ============================================================================
 * Render Loop & Handshake
 * ============================================================================ */
sync.send('OUTPUT_READY', { width: CANVAS_W, height: CANVAS_H });
preloadStateMedia(state);

function frameLoop() {
  renderer.render(state, Date.now());
  requestAnimationFrame(frameLoop);
}
requestAnimationFrame(frameLoop);
