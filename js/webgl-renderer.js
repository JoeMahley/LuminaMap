/**
 * LuminaMap - WebGL2 Projection Renderer
 * Shared by both Control UI (index.html) and Projector Output (output.html)
 * for 100% pixel-identical perspective-correct rendering, blend modes, media playback,
 * dual-FBO scene crossfades, and calibration test pattern overlays.
 */

import { CANVAS_W, CANVAS_H, HOUSE_PHOTO_MEDIA_ID, isCalibrationWarped, getMediaBlob } from './state.js';
import { buildSurfaceGeometry, computeQuadInverseHomography } from './warping.js';
import {
  SURFACE_VERTEX_SHADER,
  SURFACE_FRAGMENT_SHADER,
  FULLSCREEN_QUAD_VS,
  CROSSFADE_FS,
  MASTER_WARP_FS,
} from './shaders.js';
import { ArchitecturalPhysicsManager } from './physics-tricks.js';
import { PHYSICS_ANIMATION_MAP } from './animations/index.js';

const SHADER_MODE_MAP = {
  solid: 1,
  outline: 10,
  gradient: 11,
  plasma: 12,
  weather: 13,
  starfield: 14,
  brick: 15,
  fair_isle_sweater: 16,
};

const BLEND_MODE_MAP = {
  normal: 0,
  additive: 1,
  multiply: 2,
  screen: 3,
};

const TEST_PALETTE = [
  [0.0, 0.95, 1.0],
  [1.0, 0.35, 0.65],
  [0.35, 1.0, 0.45],
  [1.0, 0.8, 0.1],
  [0.7, 0.45, 1.0],
  [1.0, 0.45, 0.15],
];

export function hexToRgbNorm(hex) {
  if (!hex || typeof hex !== 'string') return [1, 1, 1];
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0');
  const num = parseInt(full.slice(0, 6), 16);
  if (Number.isNaN(num)) return [1, 1, 1];
  return [((num >> 16) & 255) / 255, ((num >> 8) & 255) / 255, (num & 255) / 255];
}

function compileShader(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const info = gl.getShaderInfoLog(shader);
    gl.deleteShader(shader);
    throw new Error(`GLSL compile error: ${info}`);
  }
  return shader;
}

function createProgram(gl, vsSrc, fsSrc) {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vsSrc);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSrc);
  const prog = gl.createProgram();
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    const info = gl.getProgramInfoLog(prog);
    gl.deleteProgram(prog);
    throw new Error(`GLSL link error: ${info}`);
  }
  return prog;
}

export class ProjectionRenderer {
  constructor(canvas, options = {}) {
    this.canvas = canvas;
    this.isOutput = Boolean(options.isOutput);
    this.labelCanvas = this.isOutput ? null : options.labelCanvas || null;
    this.labelCtx = this.labelCanvas ? this.labelCanvas.getContext('2d') : null;

    const gl = canvas.getContext('webgl2', {
      alpha: false,
      antialias: true,
      premultipliedAlpha: false,
      preserveDrawingBuffer: false,
      powerPreference: 'high-performance',
    });
    if (!gl) {
      throw new Error('WebGL2 is required for LuminaMap.');
    }
    this.gl = gl;

    this._initPrograms();
    this._initBuffers();
    this._initFBOs(canvas.width || CANVAS_W, canvas.height || CANVAS_H);

    // Media cache: mediaId -> { type, element, texture, objectUrl, ready, loading }
    this.mediaCache = new Map();
    // Geometry cache: surfaceId -> { signature, geom }
    this.geomCache = new Map();
    // Architectural physics tricks manager & GPU texture cache
    this.physicsManager = new ArchitecturalPhysicsManager();
    this.physicsTextures = new Map();

    // Scene crossfade transition state
    this.transition = null; // { fromAppearances: Map, startTimeMs, durationMs }
    this.clockOriginMs = Date.now();
  }

  _initPrograms() {
    const gl = this.gl;
    this.surfaceProg = createProgram(gl, SURFACE_VERTEX_SHADER, SURFACE_FRAGMENT_SHADER);
    this.crossfadeProg = createProgram(gl, FULLSCREEN_QUAD_VS, CROSSFADE_FS);
    this.masterWarpProg = createProgram(gl, SURFACE_VERTEX_SHADER, MASTER_WARP_FS);

    this.u = {
      mode: gl.getUniformLocation(this.surfaceProg, 'uMode'),
      time: gl.getUniformLocation(this.surfaceProg, 'uTime'),
      opacity: gl.getUniformLocation(this.surfaceProg, 'uOpacity'),
      blendMode: gl.getUniformLocation(this.surfaceProg, 'uBlendMode'),
      color1: gl.getUniformLocation(this.surfaceProg, 'uColor1'),
      color2: gl.getUniformLocation(this.surfaceProg, 'uColor2'),
      speed: gl.getUniformLocation(this.surfaceProg, 'uSpeed'),
      param1: gl.getUniformLocation(this.surfaceProg, 'uParam1'),
      param2: gl.getUniformLocation(this.surfaceProg, 'uParam2'),
      uvCrop: gl.getUniformLocation(this.surfaceProg, 'uUvCrop'),
      uvXform: gl.getUniformLocation(this.surfaceProg, 'uUvXform'),
      feather: gl.getUniformLocation(this.surfaceProg, 'uFeather'),
      texture: gl.getUniformLocation(this.surfaceProg, 'uTexture'),
      hasTexture: gl.getUniformLocation(this.surfaceProg, 'uHasTexture'),
      polyPts: gl.getUniformLocation(this.surfaceProg, 'uPolyPts[0]'),
      polyCount: gl.getUniformLocation(this.surfaceProg, 'uPolyCount'),
      testPattern: gl.getUniformLocation(this.surfaceProg, 'uTestPattern'),
      isOutput: gl.getUniformLocation(this.surfaceProg, 'uIsOutput'),
      canvasSize: gl.getUniformLocation(this.surfaceProg, 'uCanvasSize'),
      testColor: gl.getUniformLocation(this.surfaceProg, 'uTestColor'),
      edgeLens: gl.getUniformLocation(this.surfaceProg, 'uEdgeLens'),
      shortLongSpan: gl.getUniformLocation(this.surfaceProg, 'uShortLongSpan'),
      surfCenter: gl.getUniformLocation(this.surfaceProg, 'uSurfCenter'),
    };

    this.uCross = {
      texA: gl.getUniformLocation(this.crossfadeProg, 'uTexA'),
      texB: gl.getUniformLocation(this.crossfadeProg, 'uTexB'),
      mix: gl.getUniformLocation(this.crossfadeProg, 'uMix'),
    };

    this.uMaster = {
      sceneTex: gl.getUniformLocation(this.masterWarpProg, 'uSceneTex'),
      housePhotoTex: gl.getUniformLocation(this.masterWarpProg, 'uHousePhotoTex'),
      projectHousePhoto: gl.getUniformLocation(this.masterWarpProg, 'uProjectHousePhoto'),
      photoOpacity: gl.getUniformLocation(this.masterWarpProg, 'uPhotoOpacity'),
      photoUvScale: gl.getUniformLocation(this.masterWarpProg, 'uPhotoUvScale'),
      showCalFrame: gl.getUniformLocation(this.masterWarpProg, 'uShowCalFrame'),
    };

    // Dummy 1x1 black texture so unbound sampler2D never warns
    this.dummyTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.dummyTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255]));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  }

  _initBuffers() {
    const gl = this.gl;
    this.vao = gl.createVertexArray();
    this.vbo = gl.createBuffer();
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);

    const stride = 7 * 4;
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, stride, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, stride, 2 * 4);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 2, gl.FLOAT, false, stride, 5 * 4);

    gl.bindVertexArray(null);
    this.emptyVao = gl.createVertexArray();
  }

  _createFBO(w, h) {
    const gl = this.gl;
    const fbo = gl.createFramebuffer();
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return { fbo, tex, w, h };
  }

  _initFBOs(w, h) {
    const width = Math.max(64, w);
    const height = Math.max(64, h);
    if (this.fboA) {
      this.gl.deleteFramebuffer(this.fboA.fbo);
      this.gl.deleteTexture(this.fboA.tex);
    }
    if (this.fboB) {
      this.gl.deleteFramebuffer(this.fboB.fbo);
      this.gl.deleteTexture(this.fboB.tex);
    }
    if (this.fboMaster) {
      this.gl.deleteFramebuffer(this.fboMaster.fbo);
      this.gl.deleteTexture(this.fboMaster.tex);
    }
    this.fboA = this._createFBO(width, height);
    this.fboB = this._createFBO(width, height);
    this.fboMaster = this._createFBO(width, height);
  }

  resize(width, height) {
    const w = Math.max(64, Math.floor(width));
    const h = Math.max(64, Math.floor(height));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
      this._initFBOs(w, h);
    }
    if (this.labelCanvas && (this.labelCanvas.width !== w || this.labelCanvas.height !== h)) {
      this.labelCanvas.width = w;
      this.labelCanvas.height = h;
    }
  }

  setClockOrigin(originMs) {
    if (typeof originMs === 'number' && Number.isFinite(originMs)) {
      this.clockOriginMs = originMs;
    }
  }

  startTransition(fromAppearancesObj, durationSeconds, startTimeMs = Date.now()) {
    if (!durationSeconds || durationSeconds <= 0.01) {
      this.transition = null;
      return;
    }
    this.transition = {
      fromAppearances: fromAppearancesObj || {},
      startTimeMs,
      durationMs: durationSeconds * 1000,
    };
  }

  getTransitionProgress(nowMs = Date.now()) {
    if (!this.transition) return 1.0;
    const elapsed = nowMs - this.transition.startTimeMs;
    if (elapsed >= this.transition.durationMs) {
      this.transition = null;
      return 1.0;
    }
    return Math.max(0.0, elapsed / this.transition.durationMs);
  }

  /**
   * Ensure local Blob from IndexedDB is loaded into a WebGL2 texture / HTMLVideoElement.
   */
  ensureMediaLoaded(mediaId) {
    if (!mediaId) return null;
    const existing = this.mediaCache.get(mediaId);
    if (existing) return existing;

    const entry = {
      id: mediaId,
      type: 'image',
      element: null,
      texture: null,
      objectUrl: null,
      ready: false,
      loading: true,
    };
    this.mediaCache.set(mediaId, entry);

    getMediaBlob(mediaId)
      .then((record) => {
        if (!record || !record.blob) {
          entry.loading = false;
          return;
        }
        const mime = record.mimeType || record.blob.type || '';
        const isVideo = mime.startsWith('video/');
        const url = URL.createObjectURL(record.blob);
        entry.objectUrl = url;
        entry.type = isVideo ? 'video' : 'image';

        const gl = this.gl;
        const tex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        entry.texture = tex;

        if (isVideo) {
          const video = document.createElement('video');
          video.src = url;
          video.muted = true;
          video.loop = true;
          video.playsInline = true;
          video.preload = 'auto';
          video.addEventListener('loadeddata', () => {
            entry.ready = true;
            entry.loading = false;
            video.play().catch(() => {});
          });
          entry.element = video;
        } else {
          const img = new Image();
          img.onload = () => {
            gl.bindTexture(gl.TEXTURE_2D, tex);
            gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
            entry.ready = true;
            entry.loading = false;
          };
          img.src = url;
          entry.element = img;
        }
      })
      .catch((err) => {
        console.warn('Media load failed:', mediaId, err);
        entry.loading = false;
      });

    return entry;
  }

  invalidateMedia(mediaId) {
    const entry = this.mediaCache.get(mediaId);
    if (!entry) return;
    if (entry.type === 'video' && entry.element) {
      entry.element.pause();
      entry.element.src = '';
    }
    if (entry.objectUrl) URL.revokeObjectURL(entry.objectUrl);
    if (entry.texture) this.gl.deleteTexture(entry.texture);
    this.mediaCache.delete(mediaId);
  }

  _updateVideoPlayback(entry, playback) {
    const video = entry.element;
    if (!video || !entry.ready || !Number.isFinite(video.duration) || video.duration <= 0) return;

    const pb = playback || {};
    const speed = Math.max(0.1, Math.min(4.0, pb.speed ?? 1.0));
    if (Math.abs(video.playbackRate - speed) > 0.01) {
      video.playbackRate = speed;
    }
    video.loop = pb.loop !== false;

    const startSec = Math.max(0, Math.min(0.98, pb.trimStart ?? 0)) * video.duration;
    const endSec = Math.max(startSec + 0.05, Math.min(1, pb.trimEnd ?? 1) * video.duration);

    if (pb.paused) {
      if (!video.paused) video.pause();
    } else {
      if (video.paused) video.play().catch(() => {});
      if (video.currentTime < startSec - 0.05 || video.currentTime >= endSec) {
        if (video.loop) {
          video.currentTime = startSec;
        } else {
          video.pause();
        }
      }
    }

    if (video.readyState >= 2) {
      const gl = this.gl;
      gl.bindTexture(gl.TEXTURE_2D, entry.texture);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, video);
    }
  }

  _getSurfaceGeometry(surface, canvasW, canvasH) {
    // Fast signature check for vertex geometry
    let sig = `${surface.type}|${surface.gridCols}|${surface.gridRows}|`;
    for (let i = 0; i < surface.points.length; i++) {
      sig += `${surface.points[i].x},${surface.points[i].y};`;
    }
    const cached = this.geomCache.get(surface.id);
    if (cached && cached.sig === sig) {
      return cached.geom;
    }
    const geom = buildSurfaceGeometry(surface, canvasW, canvasH);
    this.geomCache.set(surface.id, { sig, geom });
    return geom;
  }

  _applyBlendMode(blendModeIndex) {
    const gl = this.gl;
    gl.enable(gl.BLEND);
    if (blendModeIndex === 1) {
      // Additive
      gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE, gl.ONE, gl.ONE);
    } else if (blendModeIndex === 2) {
      // Multiply
      gl.blendFuncSeparate(gl.DST_COLOR, gl.ZERO, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    } else if (blendModeIndex === 3) {
      // Screen (fragment outputs rgb*alpha)
      gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_COLOR, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    } else {
      // Normal
      gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    }
  }

  _getPhysicsTexture(surfaceId, simCanvas) {
    const gl = this.gl;
    let tex = this.physicsTextures.get(surfaceId);
    if (!tex) {
      tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      this.physicsTextures.set(surfaceId, tex);
    }
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, simCanvas);
    return tex;
  }

  _renderPass(state, appearanceOverrideMap, timeSec, nowMs, targetFbo = null) {
    const gl = this.gl;
    const w = targetFbo ? targetFbo.w : this.canvas.width;
    const h = targetFbo ? targetFbo.h : this.canvas.height;
    const canvasW = state.canvasWidth || CANVAS_W;
    const canvasH = state.canvasHeight || CANVAS_H;

    gl.bindFramebuffer(gl.FRAMEBUFFER, targetFbo ? targetFbo.fbo : null);
    gl.viewport(0, 0, w, h);
    gl.clearColor(0.0, 0.0, 0.0, 1.0);
    gl.clear(gl.COLOR_BUFFER_BIT);

    if (state.blackout) return;

    const surfaces = state.surfaces || [];
    const anySolo = surfaces.some((s) => s.solo && !s.isMask);

    // Composite strictly in Z-stack order: Blackout Masks hide only the layers beneath them,
    // while layers placed above a mask render cleanly on top of it.
    const orderedSurfaces = surfaces;

    gl.useProgram(this.surfaceProg);
    gl.bindVertexArray(this.vao);

    const perimBuf = new Float32Array(64);

    for (let idx = 0; idx < orderedSurfaces.length; idx++) {
      const surface = orderedSurfaces[idx];
      const app =
        appearanceOverrideMap && appearanceOverrideMap[surface.id]
          ? appearanceOverrideMap[surface.id]
          : surface.appearance;

      if (!app || !app.visible) continue;
      if (anySolo && !surface.solo && !surface.isMask) continue;
      if (app.opacity <= 0.001 && !state.testPattern) continue;

      const geom = this._getSurfaceGeometry(surface, canvasW, canvasH);
      if (geom.vertexCount < 3) continue;

      // Upload geometry
      gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
      gl.bufferData(gl.ARRAY_BUFFER, geom.vertexData, gl.DYNAMIC_DRAW);

      // Determine mode & texture
      let mode = 1;
      let hasTex = 0;
      let bindTex = this.dummyTex;

      if (surface.isMask || app.sourceType === 'mask') {
        mode = 2;
      } else if (app.sourceType === 'media') {
        mode = 0;
        if (app.mediaId) {
          const entry = this.ensureMediaLoaded(app.mediaId);
          if (entry && entry.ready && entry.texture) {
            if (entry.type === 'video') {
              this._updateVideoPlayback(entry, app.mediaPlayback);
            }
            bindTex = entry.texture;
            hasTex = 1;
          }
        }
      } else if (app.sourceType === 'color') {
        mode = 1;
      } else {
        const anim = PHYSICS_ANIMATION_MAP.get(app.shaderId);
        const useProj = Boolean(
          anim &&
            (anim.useProjectiveUv ||
              (surface.type === 'quad' && surface.points?.length === 4 && computeQuadInverseHomography(surface.points)))
        );
        mode = anim ? (useProj ? 21 : 20) : SHADER_MODE_MAP[app.shaderId] ?? 10;
        if (mode === 20 || mode === 21) {
          const simCanvas = this.physicsManager.stepAndRender(state, surface, app, nowMs, geom);
          bindTex = this._getPhysicsTexture(`${surface.id}_${app.shaderId}`, simCanvas);
          hasTex = 1;
        }
      }

      const blendIndex = surface.isMask || mode === 2 ? 0 : BLEND_MODE_MAP[app.blendMode] ?? 0;
      this._applyBlendMode(blendIndex);

      const u = this.u;
      const su = app.shaderUniforms || {};
      const c1 =
        app.sourceType === 'color'
          ? hexToRgbNorm(app.color)
          : hexToRgbNorm(su.color1 || app.color || '#00f0ff');
      const c2 = hexToRgbNorm(su.color2 || '#ff2a85');
      const uvT = app.uvTransform || {};
      const fth = app.feather || {};

      gl.uniform1i(u.mode, mode);
      gl.uniform1f(u.time, timeSec);
      gl.uniform1f(u.opacity, app.opacity ?? 1.0);
      gl.uniform1i(u.blendMode, blendIndex);
      gl.uniform3f(u.color1, c1[0], c1[1], c1[2]);
      gl.uniform3f(u.color2, c2[0], c2[1], c2[2]);
      gl.uniform1f(u.speed, su.speed ?? 1.0);
      gl.uniform1f(u.param1, su.param1 ?? 0.4);
      gl.uniform1f(u.param2, su.param2 ?? 0.5);

      gl.uniform4f(u.uvCrop, uvT.cropX ?? 0, uvT.cropY ?? 0, uvT.cropW ?? 1, uvT.cropH ?? 1);
      gl.uniform4f(
        u.uvXform,
        uvT.scale ?? 1,
        ((uvT.rotation ?? 0) * Math.PI) / 180,
        uvT.flipX ? 1 : 0,
        uvT.flipY ? 1 : 0
      );
      gl.uniform4f(
        u.feather,
        Math.max(0, Math.min(0.5, fth.top ?? 0)),
        Math.max(0, Math.min(0.5, fth.bottom ?? 0)),
        Math.max(0, Math.min(0.5, fth.left ?? 0)),
        Math.max(0, Math.min(0.5, fth.right ?? 0))
      );

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, bindTex);
      gl.uniform1i(u.texture, 0);
      gl.uniform1i(u.hasTexture, hasTex);

      // Perimeter vertices for exact pixel-space outline tracer & calibration border
      const pCount = Math.min(32, geom.perimeter.length);
      for (let i = 0; i < pCount; i++) {
        perimBuf[i * 2] = geom.perimeter[i].x;
        perimBuf[i * 2 + 1] = geom.perimeter[i].y;
      }
      gl.uniform2fv(u.polyPts, perimBuf);
      gl.uniform1i(u.polyCount, pCount);

      const tc = TEST_PALETTE[idx % TEST_PALETTE.length];
      gl.uniform1i(u.testPattern, state.testPattern ? 1 : 0);
      gl.uniform1i(u.isOutput, this.isOutput ? 1 : 0);
      gl.uniform2f(u.canvasSize, canvasW, canvasH);
      gl.uniform3f(u.testColor, tc[0], tc[1], tc[2]);

      const m = geom.metrics || {
        edgeLens: [100, 100, 100, 100],
        shortSpan: [100, 100],
        longSpan: [100, 100],
      };
      gl.uniform4f(u.edgeLens, m.edgeLens[0], m.edgeLens[1], m.edgeLens[2], m.edgeLens[3]);
      gl.uniform4f(u.shortLongSpan, m.shortSpan[0], m.longSpan[0], m.shortSpan[1], m.longSpan[1]);
      const cent = geom.centroid || { x: canvasW * 0.5, y: canvasH * 0.5 };
      gl.uniform2f(u.surfCenter, cent.x / Math.max(1, canvasW), cent.y / Math.max(1, canvasH));

      gl.drawArrays(gl.TRIANGLES, 0, geom.vertexCount);
    }

    gl.bindVertexArray(null);
  }

  _renderCalibrationLabels(state) {
    if (!this.labelCtx || !this.labelCanvas) return;
    const ctx = this.labelCtx;
    const w = this.labelCanvas.width;
    const h = this.labelCanvas.height;
    ctx.clearRect(0, 0, w, h);

    if (!state.testPattern || state.blackout) return;

    const sx = w / (state.canvasWidth || CANVAS_W);
    const sy = h / (state.canvasHeight || CANVAS_H);

    // Subtle full-frame projector alignment crosshair
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.lineWidth = 1;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(w / 2, 0);
    ctx.lineTo(w / 2, h);
    ctx.moveTo(0, h / 2);
    ctx.lineTo(w, h / 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Outer frame border
    ctx.strokeStyle = 'rgba(0, 240, 255, 0.45)';
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, w - 2, h - 2);

    const surfaces = state.surfaces || [];
    const anySolo = surfaces.some((s) => s.solo && !s.isMask);

    surfaces.forEach((surface, idx) => {
      if (!surface.appearance?.visible) return;
      if (anySolo && !surface.solo && !surface.isMask) return;

      const geom = this._getSurfaceGeometry(surface, state.canvasWidth || CANVAS_W, state.canvasHeight || CANVAS_H);
      const cx = geom.centroid.x * sx;
      const cy = geom.centroid.y * sy;

      const label = `#${idx + 1} ${surface.name}`;
      const fontSize = Math.max(12, Math.round(18 * Math.min(sx, sy)));
      ctx.font = `700 ${fontSize}px "Segoe UI", system-ui, monospace`;
      const metrics = ctx.measureText(label);
      const padX = 10;
      const padY = 6;
      const boxW = metrics.width + padX * 2;
      const boxH = fontSize + padY * 2;

      ctx.fillStyle = 'rgba(8, 10, 14, 0.82)';
      ctx.strokeStyle = surface.isMask ? '#ff2a55' : '#00f0ff';
      ctx.lineWidth = 1.5;
      ctx.fillRect(cx - boxW / 2, cy - boxH / 2, boxW, boxH);
      ctx.strokeRect(cx - boxW / 2, cy - boxH / 2, boxW, boxH);

      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, cx, cy + 1);
    });
    ctx.restore();
  }

  _renderMasterWarpPass(state, sourceTex) {
    const gl = this.gl;
    const cal = state.calibration;
    const canvasW = state.canvasWidth || CANVAS_W;
    const canvasH = state.canvasHeight || CANVAS_H;

    const corners =
      cal && Array.isArray(cal.corners) && cal.corners.length === 4
        ? cal.corners
        : [
            { x: 0, y: 0 },
            { x: canvasW, y: 0 },
            { x: canvasW, y: canvasH },
            { x: 0, y: canvasH },
          ];

    const geom = buildSurfaceGeometry({ type: 'quad', points: corners }, canvasW, canvasH);

    // Check if house reference photo should be projected (only while actively calibrating!)
    let houseTex = this.dummyTex;
    let projectHouse = 0;
    let photoUvScaleX = 1.0;
    let photoUvScaleY = 1.0;
    if (cal?.enabled && cal?.projectHousePhoto && !state.blackout) {
      const entry = this.ensureMediaLoaded(HOUSE_PHOTO_MEDIA_ID);
      if (entry && entry.ready && entry.texture) {
        houseTex = entry.texture;
        projectHouse = 1;
        // Replicate CSS object-fit ('contain' = full uncropped photo, 'cover' = cropped fill) identically
        const fitMode = state.photoFitMode || state.referenceImage?.fitMode || 'contain';
        const imgW = entry.element?.naturalWidth || entry.element?.width || canvasW;
        const imgH = entry.element?.naturalHeight || entry.element?.height || canvasH;
        const stageAspect = canvasW / Math.max(1, canvasH);
        const imgAspect = imgW / Math.max(1, imgH);
        if (fitMode === 'cover') {
          if (imgAspect < stageAspect) {
            photoUvScaleY = imgAspect / stageAspect;
          } else if (imgAspect > stageAspect) {
            photoUvScaleX = stageAspect / imgAspect;
          }
        } else {
          // 'contain': show 100% of the full uncropped photo centered inside the canvas
          if (imgAspect < stageAspect) {
            photoUvScaleX = stageAspect / imgAspect;
          } else if (imgAspect > stageAspect) {
            photoUvScaleY = imgAspect / stageAspect;
          }
        }
      }
    }

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clearColor(0.0, 0.0, 0.0, 1.0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.disable(gl.BLEND);

    gl.useProgram(this.masterWarpProg);
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
    gl.bufferData(gl.ARRAY_BUFFER, geom.vertexData, gl.DYNAMIC_DRAW);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, sourceTex);
    gl.uniform1i(this.uMaster.sceneTex, 0);

    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, houseTex);
    gl.uniform1i(this.uMaster.housePhotoTex, 1);

    gl.uniform1i(this.uMaster.projectHousePhoto, projectHouse);
    gl.uniform1f(this.uMaster.photoOpacity, cal?.photoOpacity ?? 0.85);
    gl.uniform2f(this.uMaster.photoUvScale, photoUvScaleX, photoUvScaleY);
    gl.uniform1i(this.uMaster.showCalFrame, cal?.enabled && !state.blackout ? 1 : 0);

    gl.drawArrays(gl.TRIANGLES, 0, geom.vertexCount);
    gl.bindVertexArray(null);
  }

  render(state, nowMs = Date.now(), options = {}) {
    const timeSec = (nowMs - this.clockOriginMs) * 0.001;
    const progress = this.getTransitionProgress(nowMs);
    const cal = state.calibration;

    // On Output / MP4 Export: apply master warp whenever calibrated OR actively calibrating.
    // On Control UI: apply master warp when previewMasterWarp is true (during Calibration Mode).
    const useMasterPass =
      !state.blackout &&
      (this.isOutput
        ? Boolean(cal?.enabled || isCalibrationWarped(cal))
        : Boolean(options.previewMasterWarp));

    const finalTargetFbo = useMasterPass ? this.fboMaster : null;

    if (this.transition && progress < 1.0 && !state.blackout) {
      // Dual-FBO smooth crossfade while preserving live surface vertex coordinates
      this._renderPass(state, this.transition.fromAppearances, timeSec, nowMs, this.fboA);
      this._renderPass(state, null, timeSec, nowMs, this.fboB);

      const gl = this.gl;
      gl.bindFramebuffer(gl.FRAMEBUFFER, finalTargetFbo ? finalTargetFbo.fbo : null);
      gl.viewport(0, 0, finalTargetFbo ? finalTargetFbo.w : this.canvas.width, finalTargetFbo ? finalTargetFbo.h : this.canvas.height);
      gl.disable(gl.BLEND);
      gl.useProgram(this.crossfadeProg);
      gl.bindVertexArray(this.emptyVao);

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.fboA.tex);
      gl.uniform1i(this.uCross.texA, 0);

      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, this.fboB.tex);
      gl.uniform1i(this.uCross.texB, 1);

      gl.uniform1f(this.uCross.mix, progress);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      gl.bindVertexArray(null);
    } else {
      this._renderPass(state, null, timeSec, nowMs, finalTargetFbo);
    }

    if (useMasterPass) {
      this._renderMasterWarpPass(state, this.fboMaster.tex);
    }

    if (!this.isOutput && !options.previewMasterWarp) {
      this._renderCalibrationLabels(state);
    } else if (this.labelCtx && this.labelCanvas) {
      this.labelCtx.clearRect(0, 0, this.labelCanvas.width, this.labelCanvas.height);
    }
    return progress;
  }
}
