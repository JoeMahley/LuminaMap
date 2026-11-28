/**
 * LuminaMap — Offline H.264 MP4 Exporter (Default: 1280×800 Native Projector Resolution)
 * Uses WebCodecs VideoEncoder (AVC / H.264) + a zero-dependency ISO-BMFF MP4 muxer
 * for crisp, frame-locked offline MP4 export, with automatic MediaRecorder fallback.
 */

import { buildOutputPayload } from './state.js';
import { ProjectionRenderer } from './webgl-renderer.js';

/* ============================================================================
 * Minimal Spec-Compliant ISO-BMFF MP4 Muxer for H.264 (avc1) Video
 * ============================================================================ */

function u32(n) {
  const b = new Uint8Array(4);
  new DataView(b.buffer).setUint32(0, n >>> 0, false);
  return b;
}

function u16(n) {
  const b = new Uint8Array(2);
  new DataView(b.buffer).setUint16(0, n & 0xffff, false);
  return b;
}

function ascii(str) {
  const out = new Uint8Array(str.length);
  for (let i = 0; i < str.length; i++) out[i] = str.charCodeAt(i) & 0xff;
  return out;
}

function concatBytes(parts) {
  let total = 0;
  for (const p of parts) total += p.byteLength;
  const out = new Uint8Array(total);
  let off = 0;
  for (const p of parts) {
    out.set(p, off);
    off += p.byteLength;
  }
  return out;
}

function box(type, ...payloads) {
  const body = concatBytes(payloads);
  return concatBytes([u32(8 + body.byteLength), ascii(type), body]);
}

function fullBox(type, version, flags, ...payloads) {
  const vf = new Uint8Array(4);
  vf[0] = version & 0xff;
  vf[1] = (flags >> 16) & 0xff;
  vf[2] = (flags >> 8) & 0xff;
  vf[3] = flags & 0xff;
  return box(type, vf, ...payloads);
}

function identityMatrix() {
  return concatBytes([
    u32(0x00010000), u32(0), u32(0),
    u32(0), u32(0x00010000), u32(0),
    u32(0), u32(0), u32(0x40000000),
  ]);
}

/**
 * Mux an array of AVCC-framed H.264 chunks into a standard H.264 MP4 Blob.
 * chunks: [{ data: Uint8Array, isKey: boolean }]
 */
export function muxH264ToMp4({ width, height, fps, avcC, chunks }) {
  const timescale = 90000;
  const frameDelta = Math.round(timescale / fps);
  const totalDuration = frameDelta * chunks.length;

  // 1. ftyp box
  const ftyp = box(
    'ftyp',
    ascii('isom'),
    u32(0x00000200),
    ascii('isom'),
    ascii('iso2'),
    ascii('avc1'),
    ascii('mp41')
  );

  // 2. Compute exact mdat byte offsets for every sample
  let payloadTotal = 0;
  for (const c of chunks) payloadTotal += c.data.byteLength;
  const mdatHeader = concatBytes([u32(8 + payloadTotal), ascii('mdat')]);
  const mdatDataStart = ftyp.byteLength + mdatHeader.byteLength;

  const sampleOffsets = new Uint32Array(chunks.length);
  const sampleSizes = new Uint32Array(chunks.length);
  const keyFrameIndices = [];
  let cursor = mdatDataStart;

  for (let i = 0; i < chunks.length; i++) {
    sampleOffsets[i] = cursor;
    sampleSizes[i] = chunks[i].data.byteLength;
    cursor += chunks[i].data.byteLength;
    if (chunks[i].isKey) keyFrameIndices.push(i + 1); // 1-based ISO-BMFF index
  }

  // 3. Build moov -> mvhd + trak
  const mvhd = fullBox(
    'mvhd', 0, 0,
    u32(0), u32(0), // creation_time, modification_time
    u32(timescale),
    u32(totalDuration),
    u32(0x00010000), // rate 1.0
    u16(0x0100),     // volume 1.0
    new Uint8Array(10),
    identityMatrix(),
    new Uint8Array(24),
    u32(2) // next_track_ID
  );

  const tkhd = fullBox(
    'tkhd', 0, 0x000003, // track enabled & in movie
    u32(0), u32(0),
    u32(1), // track_ID
    u32(0),
    u32(totalDuration),
    new Uint8Array(8),
    u16(0), u16(0), u16(0), u16(0),
    identityMatrix(),
    u32((width & 0xffff) << 16),
    u32((height & 0xffff) << 16)
  );

  const mdhd = fullBox(
    'mdhd', 0, 0,
    u32(0), u32(0),
    u32(timescale),
    u32(totalDuration),
    u16(0x55c4), // 'und'
    u16(0)
  );

  const hdlr = fullBox(
    'hdlr', 0, 0,
    u32(0),
    ascii('vide'),
    new Uint8Array(12),
    ascii('LuminaMap H.264 Video\0')
  );

  const vmhd = fullBox('vmhd', 0, 1, new Uint8Array(8));
  const urlBox = fullBox('url ', 0, 1);
  const dref = fullBox('dref', 0, 0, u32(1), urlBox);
  const dinf = box('dinf', dref);

  const avcCBox = box('avcC', new Uint8Array(avcC));
  const paspBox = box('pasp', u32(1), u32(1)); // 1:1 square pixels
  const avc1 = box(
    'avc1',
    new Uint8Array(6), // reserved
    u16(1),            // data_reference_index
    new Uint8Array(16),
    u16(width),
    u16(height),
    u32(0x00480000),   // 72 dpi horiz
    u32(0x00480000),   // 72 dpi vert
    u32(0),
    u16(1),            // frame_count
    new Uint8Array(32),// compressorname
    u16(0x0018),       // depth 24-bit
    u16(0xffff),       // pre_defined -1
    avcCBox,
    paspBox
  );

  const stsd = fullBox('stsd', 0, 0, u32(1), avc1);

  const stts = fullBox('stts', 0, 0, u32(1), u32(chunks.length), u32(frameDelta));

  const stssBytes = new Uint8Array(keyFrameIndices.length * 4);
  const stssView = new DataView(stssBytes.buffer);
  for (let i = 0; i < keyFrameIndices.length; i++) {
    stssView.setUint32(i * 4, keyFrameIndices[i], false);
  }
  const stss = fullBox('stss', 0, 0, u32(keyFrameIndices.length), stssBytes);

  const stsc = fullBox('stsc', 0, 0, u32(1), u32(1), u32(1), u32(1));

  const stszBytes = new Uint8Array(sampleSizes.length * 4);
  const stszView = new DataView(stszBytes.buffer);
  for (let i = 0; i < sampleSizes.length; i++) {
    stszView.setUint32(i * 4, sampleSizes[i], false);
  }
  const stsz = fullBox('stsz', 0, 0, u32(0), u32(chunks.length), stszBytes);

  const stcoBytes = new Uint8Array(sampleOffsets.length * 4);
  const stcoView = new DataView(stcoBytes.buffer);
  for (let i = 0; i < sampleOffsets.length; i++) {
    stcoView.setUint32(i * 4, sampleOffsets[i], false);
  }
  const stco = fullBox('stco', 0, 0, u32(chunks.length), stcoBytes);

  const stbl = box('stbl', stsd, stts, stss, stsc, stsz, stco);
  const minf = box('minf', vmhd, dinf, stbl);
  const mdia = box('mdia', mdhd, hdlr, minf);
  const trak = box('trak', tkhd, mdia);
  const moov = box('moov', mvhd, trak);

  // Assemble Blob without doubling RAM by passing individual Uint8Array segments
  const blobParts = [ftyp, mdatHeader];
  for (const c of chunks) blobParts.push(c.data);
  blobParts.push(moov);

  return new Blob(blobParts, { type: 'video/mp4' });
}

/* ============================================================================
 * WebCodecs H.264 Config Negotiation
 * ============================================================================ */
async function findSupportedH264Config(width, height, fps, bitrate) {
  if (typeof VideoEncoder === 'undefined' || typeof VideoFrame === 'undefined') {
    return null;
  }

  // H.264 requires even dimensions
  const w = width % 2 === 0 ? width : width + 1;
  const h = height % 2 === 0 ? height : height + 1;

  const codecs = [
    'avc1.4d002a', // Main Profile Level 4.2 (1280x800@60, 1920x1080@60)
    'avc1.640028', // High Profile Level 4.0
    'avc1.42e01f', // Constrained Baseline Level 3.1 (broadest hardware projector support)
    'avc1.42001f', // Baseline Level 3.1
  ];
  const hwModes = ['prefer-hardware', 'no-preference', 'prefer-software'];

  for (const codec of codecs) {
    for (const hardwareAcceleration of hwModes) {
      const cfg = {
        codec,
        width: w,
        height: h,
        bitrate,
        framerate: fps,
        avc: { format: 'avc' },
        hardwareAcceleration,
      };
      try {
        const res = await VideoEncoder.isConfigSupported(cfg);
        if (res && res.supported) {
          return res.config || cfg;
        }
      } catch {
        // Try next codec/acceleration option
      }
    }
  }
  return null;
}

/* ============================================================================
 * Main Offline Projector MP4 Exporter
 * ============================================================================ */

function prepareExportState(liveState) {
  const cloned = structuredClone(buildOutputPayload(liveState));
  cloned.testPattern = false;
  cloned.blackout = false;
  // Keep saved 4-corner projector calibration warp, but never bake calibration photo/overlays into MP4
  if (cloned.calibration) {
    cloned.calibration.enabled = false;
    cloned.calibration.projectHousePhoto = false;
  }
  return cloned;
}

function applySceneToState(st, scene) {
  if (!scene || !scene.overrides) return;
  for (const s of st.surfaces) {
    if (scene.overrides[s.id]) {
      s.appearance = structuredClone(scene.overrides[s.id]);
    }
  }
  st.activeSceneId = scene.id;
}

function snapshotAppearances(st) {
  const m = {};
  for (const s of st.surfaces) m[s.id] = structuredClone(s.appearance);
  return m;
}

/**
 * Exports pure projector output (zero outlines/labels/ref photo) to H.264 MP4.
 *
 * options:
 *  - width (default 1280)
 *  - height (default 800)
 *  - fps (default 30)
 *  - durationSec (default 10)
 *  - bitrateMbps (default 10)
 *  - cycleScenes (default false)
 *  - sceneIntervalSec (default 5)
 *  - onProgress ({ progress, frame, totalFrames, statusText })
 *  - signal (AbortSignal for cancel)
 */
export async function exportProjectionToMp4(liveState, options = {}) {
  const width = Math.max(320, Math.round((options.width || 1280) / 2) * 2);
  const height = Math.max(240, Math.round((options.height || 800) / 2) * 2);
  const fps = Math.max(15, Math.min(60, Number(options.fps) || 30));
  const durationSec = Math.max(1, Math.min(180, Number(options.durationSec) || 10));
  const bitrate = Math.round((Number(options.bitrateMbps) || 10) * 1_000_000);
  const cycleScenes = Boolean(options.cycleScenes);
  const sceneIntervalSec = Math.max(2, Number(options.sceneIntervalSec) || 5);
  const onProgress = options.onProgress || (() => {});
  const signal = options.signal || null;

  const exportState = prepareExportState(liveState);

  // Offscreen pure-output WebGL2 canvas at native projector resolution
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;

  const renderer = new ProjectionRenderer(canvas, {
    isOutput: true,
    labelCanvas: null,
  });

  // Preload any IndexedDB media referenced by surfaces
  for (const s of exportState.surfaces) {
    if (s.appearance?.sourceType === 'media' && s.appearance?.mediaId) {
      renderer.ensureMediaLoaded(s.appearance.mediaId);
    }
  }
  await new Promise((r) => setTimeout(r, 120));

  const encoderConfig = await findSupportedH264Config(width, height, fps, bitrate);

  if (encoderConfig) {
    return await exportViaWebCodecs({
      canvas,
      renderer,
      exportState,
      encoderConfig,
      width,
      height,
      fps,
      durationSec,
      cycleScenes,
      sceneIntervalSec,
      onProgress,
      signal,
    });
  }

  // Fallback to native MediaRecorder H.264 MP4 (or WebM if browser has no H.264 encoder at all)
  return await exportViaMediaRecorder({
    canvas,
    renderer,
    exportState,
    width,
    height,
    fps,
    durationSec,
    bitrate,
    cycleScenes,
    sceneIntervalSec,
    onProgress,
    signal,
  });
}

async function exportViaWebCodecs({
  canvas,
  renderer,
  exportState,
  encoderConfig,
  width,
  height,
  fps,
  durationSec,
  cycleScenes,
  sceneIntervalSec,
  onProgress,
  signal,
}) {
  const totalFrames = Math.round(durationSec * fps);
  const frameDurationUs = Math.round(1_000_000 / fps);
  const frameStepMs = 1000 / fps;
  const baseTimeMs = 10000;
  renderer.setClockOrigin(baseTimeMs);

  const chunks = [];
  let avcC = null;
  let encodeError = null;

  const encoder = new VideoEncoder({
    output: (chunk, metadata) => {
      if (!avcC && metadata?.decoderConfig?.description) {
        avcC = new Uint8Array(metadata.decoderConfig.description).slice();
      }
      const data = new Uint8Array(chunk.byteLength);
      chunk.copyTo(data);
      chunks.push({
        data,
        isKey: chunk.type === 'key',
      });
    },
    error: (err) => {
      encodeError = err;
    },
  });

  encoder.configure(encoderConfig);

  let currentSceneIdx = Math.max(
    0,
    exportState.scenes.findIndex((s) => s.id === exportState.activeSceneId)
  );
  let lastSceneSwitchSec = 0;

  // Warm up physics 30 ticks so particles are already mid-cascade on frame 0
  for (let w = 0; w < 30; w++) {
    renderer.render(exportState, baseTimeMs - (30 - w) * frameStepMs);
  }

  for (let f = 0; f < totalFrames; f++) {
    if (signal?.aborted) {
      encoder.close();
      throw new DOMException('Export cancelled', 'AbortError');
    }
    if (encodeError) {
      encoder.close();
      throw encodeError;
    }

    const simTimeSec = f / fps;
    const nowMs = baseTimeMs + f * frameStepMs;

    if (cycleScenes && exportState.scenes.length > 1 && simTimeSec - lastSceneSwitchSec >= sceneIntervalSec) {
      lastSceneSwitchSec = simTimeSec;
      const fromApp = snapshotAppearances(exportState);
      currentSceneIdx = (currentSceneIdx + 1) % exportState.scenes.length;
      applySceneToState(exportState, exportState.scenes[currentSceneIdx]);
      renderer.startTransition(fromApp, exportState.transitionDuration ?? 1.2, nowMs);
    }

    renderer.render(exportState, nowMs);

    // Backpressure guard so encode queue never grows unbounded
    while (encoder.encodeQueueSize > 8) {
      await new Promise((r) => setTimeout(r, 4));
    }

    const frame = new VideoFrame(canvas, {
      timestamp: f * frameDurationUs,
      duration: frameDurationUs,
    });
    const isKeyFrame = f === 0 || f % (fps * 2) === 0;
    encoder.encode(frame, { keyFrame: isKeyFrame });
    frame.close();

    if (f % 4 === 0 || f === totalFrames - 1) {
      onProgress({
        progress: (f + 1) / totalFrames,
        frame: f + 1,
        totalFrames,
        statusText: `Encoding H.264 (${width}×${height}) · Frame ${f + 1} / ${totalFrames}`,
      });
      await new Promise((r) => setTimeout(r, 0));
    }
  }

  onProgress({
    progress: 0.99,
    frame: totalFrames,
    totalFrames,
    statusText: 'Muxing H.264 MP4 container...',
  });

  await encoder.flush();
  encoder.close();

  if (encodeError) throw encodeError;
  if (!avcC || chunks.length === 0) {
    throw new Error('H.264 encoder produced no AVC configuration header.');
  }

  const blob = muxH264ToMp4({ width, height, fps, avcC, chunks });
  return {
    blob,
    extension: 'mp4',
    mimeType: 'video/mp4',
    codec: encoderConfig.codec,
    width,
    height,
    fps,
    frames: chunks.length,
  };
}

async function exportViaMediaRecorder({
  canvas,
  renderer,
  exportState,
  width,
  height,
  fps,
  durationSec,
  bitrate,
  cycleScenes,
  sceneIntervalSec,
  onProgress,
  signal,
}) {
  const candidates = [
    { mime: 'video/mp4;codecs=avc1.42E01E', ext: 'mp4' },
    { mime: 'video/mp4;codecs=avc1', ext: 'mp4' },
    { mime: 'video/mp4', ext: 'mp4' },
    { mime: 'video/webm;codecs=h264', ext: 'webm' },
    { mime: 'video/webm;codecs=vp9', ext: 'webm' },
  ];
  const chosen = candidates.find((c) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(c.mime));
  if (!chosen) {
    throw new Error('This browser does not support WebCodecs H.264 or MediaRecorder video export.');
  }

  const stream = canvas.captureStream(fps);
  const recorder = new MediaRecorder(stream, {
    mimeType: chosen.mime,
    videoBitsPerSecond: bitrate,
  });
  const parts = [];
  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) parts.push(e.data);
  };

  const stopped = new Promise((resolve) => {
    recorder.onstop = resolve;
  });

  const startMs = Date.now();
  renderer.setClockOrigin(startMs);
  let currentSceneIdx = Math.max(
    0,
    exportState.scenes.findIndex((s) => s.id === exportState.activeSceneId)
  );
  let lastSwitchSec = 0;

  recorder.start(250);

  await new Promise((resolve, reject) => {
    function tick() {
      if (signal?.aborted) {
        recorder.stop();
        reject(new DOMException('Export cancelled', 'AbortError'));
        return;
      }
      const now = Date.now();
      const elapsedSec = (now - startMs) * 0.001;
      if (cycleScenes && exportState.scenes.length > 1 && elapsedSec - lastSwitchSec >= sceneIntervalSec) {
        lastSwitchSec = elapsedSec;
        const fromApp = snapshotAppearances(exportState);
        currentSceneIdx = (currentSceneIdx + 1) % exportState.scenes.length;
        applySceneToState(exportState, exportState.scenes[currentSceneIdx]);
        renderer.startTransition(fromApp, exportState.transitionDuration ?? 1.2, now);
      }

      renderer.render(exportState, now);
      onProgress({
        progress: Math.min(1, elapsedSec / durationSec),
        frame: Math.round(elapsedSec * fps),
        totalFrames: Math.round(durationSec * fps),
        statusText: `Recording ${chosen.ext.toUpperCase()} (${width}×${height}) · ${elapsedSec.toFixed(1)}s / ${durationSec}s`,
      });

      if (elapsedSec >= durationSec) {
        recorder.stop();
        resolve();
      } else {
        requestAnimationFrame(tick);
      }
    }
    requestAnimationFrame(tick);
  });

  await stopped;
  stream.getTracks().forEach((t) => t.stop());

  const blob = new Blob(parts, { type: chosen.mime.split(';')[0] });
  return {
    blob,
    extension: chosen.ext,
    mimeType: chosen.mime,
    codec: chosen.mime,
    width,
    height,
    fps,
    frames: Math.round(durationSec * fps),
  };
}
