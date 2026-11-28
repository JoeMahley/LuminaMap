/**
 * LuminaMap — Architectural Projection Mapping Physics Tricks
 * Simulates interactive particles in logical house canvas coordinates (1920x1080).
 *
 * Collision Rule:
 * - Every physics layer collides with its own outer perimeter edges AND ONLY
 *   with visible non-mask surfaces positioned ABOVE it in the Z-layer stack.
 * - Sending a surface to the top of the layer stack means it has no objects above
 *   it and bounces strictly off its own edges.
 * - Blackout Masks NEVER act as physics colliders; they purely hide layers beneath them.
 */

import { CANVAS_W, CANVAS_H } from './state.js';
import { getSurfaceOutlinePolygon, pointInPolygon } from './warping.js';

const SIM_W = 960;
const SIM_H = 540;
const SCALE_X = SIM_W / CANVAS_W;
const SCALE_Y = SIM_H / CANVAS_H;

// Snow accumulation cellular grid (4px cells -> 240x135)
const SNOW_CELL = 4;
const SNOW_GW = Math.floor(SIM_W / SNOW_CELL);
const SNOW_GH = Math.floor(SIM_H / SNOW_CELL);

function seededRand(seed) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function getPolygonBounds(poly) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of poly) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  return {
    minX,
    minY,
    maxX,
    maxY,
    w: Math.max(10, maxX - minX),
    h: Math.max(10, maxY - minY),
  };
}

/**
 * Closest point on segment AB to point P, plus unit normal pointing toward P.
 */
function closestPointOnSegment(px, py, ax, ay, bx, by) {
  const abx = bx - ax;
  const aby = by - ay;
  const lenSq = abx * abx + aby * aby;
  if (lenSq < 1e-6) {
    const dx = px - ax;
    const dy = py - ay;
    const d = Math.hypot(dx, dy) || 1;
    return { dist: d, cx: ax, cy: ay, nx: dx / d, ny: dy / d };
  }
  const t = Math.max(0, Math.min(1, ((px - ax) * abx + (py - ay) * aby) / lenSq));
  const cx = ax + t * abx;
  const cy = ay + t * aby;
  const dx = px - cx;
  const dy = py - cy;
  const d = Math.hypot(dx, dy);
  if (d > 1e-4) {
    return { dist: d, cx, cy, nx: dx / d, ny: dy / d };
  }
  const segLen = Math.sqrt(lenSq);
  return { dist: 0, cx, cy, nx: -aby / segLen, ny: abx / segLen };
}

/**
 * Sample a point and tangent along a closed polygon loop at normalized arc t in [0, 1].
 */
function sampleLoopAt(poly, normT) {
  if (!poly || poly.length < 2) return { x: 0, y: 0, tx: 1, ty: 0 };
  let total = 0;
  const lens = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const l = Math.hypot(b.x - a.x, b.y - a.y);
    lens.push(l);
    total += l;
  }
  if (total < 1e-3) return { x: poly[0].x, y: poly[0].y, tx: 1, ty: 0 };
  let target = (((normT % 1) + 1) % 1) * total;
  for (let i = 0; i < poly.length; i++) {
    const l = lens[i];
    if (target <= l || i === poly.length - 1) {
      const a = poly[i];
      const b = poly[(i + 1) % poly.length];
      const frac = l > 1e-4 ? target / l : 0;
      return {
        x: a.x + (b.x - a.x) * frac,
        y: a.y + (b.y - a.y) * frac,
        tx: (b.x - a.x) / (l || 1),
        ty: (b.y - a.y) / (l || 1),
      };
    }
    target -= l;
  }
  return { x: poly[0].x, y: poly[0].y, tx: 1, ty: 0 };
}

/**
 * Collect collision segments for ownerSurface:
 * - Own surface outer perimeter (always active)
 * - ONLY visible, non-mask surfaces positioned STRICTLY ABOVE ownerSurface in state.surfaces
 */
function buildCollisionWorld(state, ownerSurface) {
  const ownerPoly = getSurfaceOutlinePolygon(ownerSurface);
  const ownerBounds = getPolygonBounds(ownerPoly);
  const segments = [];
  const obstaclePolys = [];
  let sig = `O:${ownerPoly.map((p) => `${Math.round(p.x)},${Math.round(p.y)}`).join(';')}`;

  for (let i = 0; i < ownerPoly.length; i++) {
    const a = ownerPoly[i];
    const b = ownerPoly[(i + 1) % ownerPoly.length];
    segments.push({ ax: a.x, ay: a.y, bx: b.x, by: b.y, isObstacle: false });
  }

  const surfaces = state.surfaces || [];
  const ownerIdx = surfaces.findIndex((s) => s.id === ownerSurface.id);

  // Only consider layers ABOVE ownerSurface (higher index in Z-order), NEVER masks
  if (ownerIdx >= 0) {
    for (let idx = ownerIdx + 1; idx < surfaces.length; idx++) {
      const s = surfaces[idx];
      if (!s.appearance?.visible) continue;
      if (s.isMask || s.appearance?.sourceType === 'mask') continue;
      const poly = getSurfaceOutlinePolygon(s);
      if (poly.length < 3) continue;
      obstaclePolys.push(poly);
      sig += `|${s.id}:${poly.map((p) => `${Math.round(p.x)},${Math.round(p.y)}`).join(';')}`;
      for (let i = 0; i < poly.length; i++) {
        const a = poly[i];
        const b = poly[(i + 1) % poly.length];
        segments.push({ ax: a.x, ay: a.y, bx: b.x, by: b.y, isObstacle: true });
      }
    }
  }

  return { ownerPoly, ownerBounds, segments, obstaclePolys, sig };
}

const GUMDROP_COLORS = ['#ef4444', '#22c55e', '#f59e0b', '#ec4899', '#a855f7', '#06b6d4'];
const SPRINKLE_COLORS = ['#ff3b6b', '#22c55e', '#facc15', '#38bdf8', '#ffffff', '#f97316'];

export class ArchitecturalPhysicsManager {
  constructor() {
    this.sims = new Map();
  }

  reset() {
    this.sims.clear();
  }

  _getOrCreateSim(key, mode, world) {
    let sim = this.sims.get(key);
    if (sim) {
      // If geometry or layer order above changed, clear persistent buffers so mounds & frosting realign cleanly
      if (sim.worldSig !== world.sig) {
        sim.worldSig = world.sig;
        if (sim.snowGrid) {
          sim.snowGrid.fill(0);
          sim.snowCtx.clearRect(0, 0, SIM_W, SIM_H);
          sim.icicles.length = 0;
        }
        if (sim.frostCtx) {
          sim.frostCtx.clearRect(0, 0, SIM_W, SIM_H);
          sim.pipeProgress = 0;
          sim.stuckSprinkles.length = 0;
        }
      }
      return sim;
    }

    const canvas = document.createElement('canvas');
    canvas.width = SIM_W;
    canvas.height = SIM_H;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, SIM_W, SIM_H);

    let hash = 1337;
    for (let i = 0; i < key.length; i++) {
      hash = ((hash << 5) - hash + key.charCodeAt(i)) | 0;
    }
    const rand = seededRand(Math.abs(hash) + 42);

    sim = {
      key,
      mode,
      worldSig: world.sig,
      canvas,
      ctx,
      rand,
      particles: [],
      sparks: [],
      lastTimeMs: 0,
      elapsedSec: 0,
    };

    // Persistent snow mound layer & cellular accumulation grid for Snowdrift
    if (mode === 'physics_holiday_snow') {
      const snowCanvas = document.createElement('canvas');
      snowCanvas.width = SIM_W;
      snowCanvas.height = SIM_H;
      sim.snowCanvas = snowCanvas;
      sim.snowCtx = snowCanvas.getContext('2d');
      sim.snowGrid = new Uint8Array(SNOW_GW * SNOW_GH);
      sim.icicles = []; // { x, y, len, maxLen }
    }

    // Persistent royal icing ribbon layer & stuck sprinkles for Gingerbread Piping Bag Frosting
    if (mode === 'physics_gingerbread_frosting') {
      const frostCanvas = document.createElement('canvas');
      frostCanvas.width = SIM_W;
      frostCanvas.height = SIM_H;
      sim.frostCanvas = frostCanvas;
      sim.frostCtx = frostCanvas.getContext('2d');
      sim.pipeProgress = 0;
      sim.pipeLoopIdx = 0;
      sim.dripTimer = 0;
      sim.drips = []; // live oozing icing teardrops
      sim.stuckSprinkles = [];
      sim.nozzlePos = { x: world.ownerBounds.minX, y: world.ownerBounds.minY, tx: 1, ty: 0 };
    }

    // Persistent icing drip tracks for Gingerbread Candy Cane & Icing Drips
    if (mode === 'physics_gingerbread_crumbs') {
      sim.icings = [];
    }

    this._seedParticles(sim, world, 60);
    this.sims.set(key, sim);
    return sim;
  }

  _spawnOne(sim, world, fromTop = false) {
    const b = world.ownerBounds;
    const rand = sim.rand;
    let x = b.minX + rand() * b.w;
    let y = fromTop ? b.minY + 10 + rand() * 28 : b.minY + rand() * b.h;

    for (let tries = 0; tries < 10; tries++) {
      const cx = b.minX + 12 + rand() * Math.max(8, b.w - 24);
      const cy =
        sim.mode === 'physics_holiday_fireworks'
          ? b.maxY - 14 - rand() * Math.min(40, b.h * 0.14)
          : fromTop
          ? b.minY + 8 + rand() * Math.min(42, b.h * 0.14)
          : b.minY + 12 + rand() * Math.max(8, b.h - 24);
      const insideOwner = pointInPolygon(cx, cy, world.ownerPoly);
      const inObstacle = world.obstaclePolys.some((op) => pointInPolygon(cx, cy, op));
      if (insideOwner && !inObstacle) {
        x = cx;
        y = cy;
        break;
      }
    }

    if (sim.mode === 'physics_ricochet') {
      const ang = rand() * Math.PI * 2;
      const spd = 280 + rand() * 240;
      return { x, y, px: x, py: y, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd, r: 4.5 + rand() * 3.5, hueMix: rand(), life: 1, spin: 0 };
    }

    if (sim.mode === 'physics_cascade') {
      return { x, y, px: x, py: y, vx: (rand() - 0.5) * 90, vy: 60 + rand() * 140, r: 3.5 + rand() * 4.0, hueMix: rand(), life: 1, spin: 0 };
    }

    if (sim.mode === 'physics_holiday_snow') {
      return {
        x, y, px: x, py: y,
        vx: (rand() - 0.5) * 55,
        vy: 55 + rand() * 95,
        r: 2.8 + rand() * 4.4,
        hueMix: rand(),
        spin: rand() * Math.PI * 2,
      };
    }

    if (sim.mode === 'physics_holiday_ornaments') {
      return {
        x, y, px: x, py: y,
        vx: (rand() - 0.5) * 200,
        vy: -40 - rand() * 120,
        r: 12 + rand() * 12,
        hueMix: rand(),
        paletteIdx: Math.floor(rand() * 3),
        spin: rand() * Math.PI * 2,
        vSpin: (rand() - 0.5) * 4.5,
      };
    }

    if (sim.mode === 'physics_holiday_fireworks') {
      const targetH = b.minY + b.h * (0.15 + rand() * 0.45);
      return {
        x,
        y: Math.min(b.maxY - 12, y),
        px: x,
        py: Math.min(b.maxY - 12, y),
        vx: (rand() - 0.5) * 110,
        vy: -(340 + rand() * 260),
        r: 4.5 + rand() * 2.5,
        hueMix: rand(),
        isRocket: true,
        burstY: targetH,
      };
    }

    // Gingerbread 1: Piping Bag Frosting — falling rainbow sprinkles & nonpareils that bounce off frosted ledges
    if (sim.mode === 'physics_gingerbread_frosting') {
      return {
        x, y, px: x, py: y,
        vx: (rand() - 0.5) * 85,
        vy: 75 + rand() * 135,
        r: 4.0 + rand() * 2.5,
        len: 8 + rand() * 6,
        color: SPRINKLE_COLORS[Math.floor(rand() * SPRINKLE_COLORS.length)],
        spin: rand() * Math.PI * 2,
        vSpin: (rand() - 0.5) * 8,
        bounces: 0,
      };
    }

    // Gingerbread 2: Gumdrop & Peppermint Cascade — squishy gumdrops & spinning peppermint swirls
    if (sim.mode === 'physics_gingerbread_gumdrops') {
      const isPeppermint = rand() > 0.55;
      return {
        x, y, px: x, py: y,
        vx: (rand() - 0.5) * 140,
        vy: 30 + rand() * 90,
        r: isPeppermint ? 14 + rand() * 8 : 11 + rand() * 8,
        isPeppermint,
        color: GUMDROP_COLORS[Math.floor(rand() * GUMDROP_COLORS.length)],
        spin: rand() * Math.PI * 2,
        vSpin: (rand() - 0.5) * 6,
        squash: 0, // elastic jelly squash on impact
      };
    }

    // Gingerbread 3: Candy Canes & Gingerbread Star Cookies + Icing Drips
    if (sim.mode === 'physics_gingerbread_crumbs') {
      const kind = rand() > 0.45 ? 'star' : 'cane';
      return {
        x, y, px: x, py: y,
        vx: (rand() - 0.5) * 185,
        vy: -50 - rand() * 110,
        r: kind === 'cane' ? 18 + rand() * 8 : 14 + rand() * 8,
        kind,
        hueMix: rand(),
        spin: rand() * Math.PI * 2,
        vSpin: (rand() - 0.5) * 4.2,
      };
    }

    // Default: physics_bounce
    const ang = rand() * Math.PI * 2;
    const spd = 120 + rand() * 190;
    return { x, y, px: x, py: y, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd - 60, r: 5 + rand() * 5.5, hueMix: rand(), life: 1, spin: 0 };
  }

  _seedParticles(sim, world, targetCount) {
    const spawnTop =
      sim.mode === 'physics_cascade' ||
      sim.mode === 'physics_holiday_snow' ||
      sim.mode === 'physics_gingerbread_frosting' ||
      sim.mode === 'physics_gingerbread_gumdrops';
    while (sim.particles.length < targetCount) {
      sim.particles.push(this._spawnOne(sim, world, spawnTop));
    }
    if (sim.particles.length > targetCount) {
      sim.particles.length = targetCount;
    }
  }

  _emitSparks(sim, x, y, nx, ny, colorMix, count = 4, speedScale = 1.0, maxLife = 0.6, customColor = null) {
    if (sim.sparks.length > 360) return;
    for (let i = 0; i < count; i++) {
      const spread = (sim.rand() - 0.5) * 2.1;
      const cs = Math.cos(spread);
      const sn = Math.sin(spread);
      const rx = nx * cs - ny * sn;
      const ry = nx * sn + ny * cs;
      const spd = (70 + sim.rand() * 180) * speedScale;
      sim.sparks.push({
        x, y, px: x, py: y,
        vx: rx * spd,
        vy: ry * spd,
        life: maxLife * (0.55 + sim.rand() * 0.45),
        maxLife,
        hueMix: colorMix,
        customColor,
      });
    }
  }

  _emitFireworkBurst(sim, x, y, colorMix, count = 24) {
    if (sim.sparks.length > 420) return;
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 + (sim.rand() - 0.5) * 0.25;
      const spd = 90 + sim.rand() * 250;
      sim.sparks.push({
        x, y, px: x, py: y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        life: 0.9 + sim.rand() * 0.85,
        maxLife: 1.65,
        hueMix: i % 3 === 0 ? 1.0 - colorMix : colorMix,
        isEmber: true,
      });
    }
  }

  /* ============================================================================
   * Persistent Growing Snowdrift Mound Deposit (Angle-of-Repose Cellular Sandpile)
   * ============================================================================ */
  _depositSnowFlake(sim, world, x, y, isObstacleLedge, color1, color2, maxDriftFrac) {
    let gx = Math.floor((x * SCALE_X) / SNOW_CELL);
    let gy = Math.floor((y * SCALE_Y) / SNOW_CELL);
    if (gx < 1 || gx >= SNOW_GW - 1 || gy < 1 || gy >= SNOW_GH - 1) return;

    const grid = sim.snowGrid;

    // Limit max snow pile height cleanly so long outdoor loops look lush without flooding the whole facade
    const b = world.ownerBounds;
    const minAllowedY = Math.floor(((b.minY + b.h * (1.0 - Math.max(0.18, Math.min(0.62, maxDriftFrac)))) * SCALE_Y) / SNOW_CELL);
    if (!isObstacleLedge && gy < minAllowedY) return;

    // Angle-of-repose settling: roll slightly down-left or down-right to form smooth natural drifts
    for (let step = 0; step < 3; step++) {
      const below = (gy + 1) * SNOW_GW + gx;
      if (gy + 1 < SNOW_GH - 1 && grid[below] === 0 && !isObstacleLedge) {
        gy += 1;
        continue;
      }
      const dir = sim.rand() < 0.5 ? -1 : 1;
      const diag1 = (gy + 1) * SNOW_GW + (gx + dir);
      const diag2 = (gy + 1) * SNOW_GW + (gx - dir);
      if (gy + 1 < SNOW_GH - 1 && gx + dir > 1 && gx + dir < SNOW_GW - 2 && grid[diag1] === 0) {
        gx += dir;
        gy += 1;
      } else if (gy + 1 < SNOW_GH - 1 && gx - dir > 1 && gx - dir < SNOW_GW - 2 && grid[diag2] === 0) {
        gx -= dir;
        gy += 1;
      } else {
        break;
      }
    }

    const idx = gy * SNOW_GW + gx;
    if (grid[idx] >= 3) {
      // Climb 1 cell up so mounds steadily grow taller as snow keeps falling!
      if (gy > 2) gy -= 1;
    }
    const finalIdx = gy * SNOW_GW + gx;
    if (grid[finalIdx] < 4) grid[finalIdx] += 1;

    // Paint soft layered snow puff onto persistent snowCanvas
    const px = gx * SNOW_CELL + SNOW_CELL * 0.5;
    const py = gy * SNOW_CELL + SNOW_CELL * 0.5;
    const puffR = SNOW_CELL * (1.15 + sim.rand() * 0.7);
    const sCtx = sim.snowCtx;

    // Subtle cool shadow base + crisp bright snow crown
    const grad = sCtx.createRadialGradient(px, py - puffR * 0.3, 0.5, px, py, puffR);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.55, color1 || '#eef9ff');
    grad.addColorStop(1, 'rgba(147, 197, 253, 0.0)');
    sCtx.fillStyle = grad;
    sCtx.beginPath();
    sCtx.arc(px, py, puffR, 0, Math.PI * 2);
    sCtx.fill();

    // Grow sparkling icicles beneath snow-laden upper window ledges!
    if (isObstacleLedge && sim.icicles.length < 48 && sim.rand() < 0.08) {
      const existing = sim.icicles.find((ic) => Math.abs(ic.x - px) < 9 && Math.abs(ic.y - py) < 10);
      if (existing) {
        existing.maxLen = Math.min(34, existing.maxLen + 3.5);
      } else {
        sim.icicles.push({ x: px, y: py + 2, len: 3, maxLen: 12 + sim.rand() * 18 });
      }
    }
  }

  /* ============================================================================
   * Gingerbread Piping Bag Frosting Step & Render
   * ============================================================================ */
  _stepGingerbreadFrosting(sim, world, dt, param1, param2, color1, color2) {
    const loops = [world.ownerPoly, ...world.obstaclePolys];
    const loopCount = loops.length;
    const pipeSpeed = 0.085 + param1 * 0.11;

    // Advance frosting piping nozzle around current loop, then move to next upper window loop!
    const prevT = sim.pipeProgress;
    sim.pipeProgress += dt * pipeSpeed;
    const activeLoop = loops[sim.pipeLoopIdx % loopCount];

    const steps = 6;
    const fCtx = sim.frostCtx;
    const icingWidth = 7 + param2 * 8;

    for (let s = 1; s <= steps; s++) {
      const t = prevT + ((sim.pipeProgress - prevT) * s) / steps;
      const sample = sampleLoopAt(activeLoop, t);
      sim.nozzlePos = sample;

      const fx = sample.x * SCALE_X;
      const fy = sample.y * SCALE_Y;

      // Ruffled scalloped royal icing bead (oscillating perpendicular ripple like a star piping tip!)
      const ruffle = Math.sin(t * 170) * (icingWidth * 0.24);
      const nx = -sample.ty;
      const ny = sample.tx;
      const rx = fx + nx * ruffle;
      const ry = fy + ny * ruffle;

      // Soft warm caramel/cookie shadow underneath frosting bead
      fCtx.fillStyle = 'rgba(72, 32, 10, 0.28)';
      fCtx.beginPath();
      fCtx.arc(rx + 1.5, ry + 2.5, icingWidth * 0.62, 0, Math.PI * 2);
      fCtx.fill();

      // Glossy 3D royal icing dollop
      const grad = fCtx.createRadialGradient(rx - icingWidth * 0.22, ry - icingWidth * 0.22, 0.6, rx, ry, icingWidth * 0.65);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.58, color1 || '#fff8ef');
      grad.addColorStop(1, color2 || '#f9a8d4');
      fCtx.fillStyle = grad;
      fCtx.beginPath();
      fCtx.arc(rx, ry, icingWidth * 0.62, 0, Math.PI * 2);
      fCtx.fill();

      // Periodic peppermint dot accent along frosting ribbon
      if (Math.floor(t * 48) !== Math.floor((t - 0.004) * 48) && sim.rand() < 0.35) {
        fCtx.fillStyle = color2 || '#ff4d88';
        fCtx.beginPath();
        fCtx.arc(rx, ry, icingWidth * 0.24, 0, Math.PI * 2);
        fCtx.fill();
      }
    }

    // Spawn oozing frosting drips from the freshly piped icing under gravity!
    sim.dripTimer += dt;
    if (sim.dripTimer > Math.max(0.08, 0.32 - param2 * 0.22) && sim.drips.length < 40) {
      sim.dripTimer = 0;
      sim.drips.push({
        x: sim.nozzlePos.x,
        y: sim.nozzlePos.y + 4,
        vx: (sim.rand() - 0.5) * 18,
        vy: 18 + sim.rand() * 35,
        r: 4.5 + param2 * 4.5,
        stretch: 1.0,
        life: 2.2 + sim.rand() * 1.4,
      });
    }

    // When one loop finishes piping, smoothly switch nozzle to next window/edge loop!
    if (sim.pipeProgress >= 1.0) {
      sim.pipeProgress = 0;
      sim.pipeLoopIdx = (sim.pipeLoopIdx + 1) % loopCount;
      // Gently fade oldest frosting slightly after full cycle so re-piping stays vibrant & alive
      if (sim.pipeLoopIdx === 0) {
        fCtx.globalCompositeOperation = 'destination-out';
        fCtx.fillStyle = 'rgba(0, 0, 0, 0.18)';
        fCtx.fillRect(0, 0, SIM_W, SIM_H);
        fCtx.globalCompositeOperation = 'source-over';
      }
    }

    // Step oozing icing drips (collide with upper ledges & bounce/splat!)
    const segs = world.segments;
    for (let i = sim.drips.length - 1; i >= 0; i--) {
      const d = sim.drips[i];
      d.vy += 260 * dt;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.life -= dt;

      // Paint subtle sticky icing drip trail onto frostCanvas for slow ooze at start
      if (d.life > 1.8) {
        fCtx.fillStyle = color1 || '#fff8ef';
        fCtx.beginPath();
        fCtx.arc(d.x * SCALE_X, d.y * SCALE_Y, d.r * SCALE_X * 0.55, 0, Math.PI * 2);
        fCtx.fill();
      }

      for (let sIdx = 0; sIdx < segs.length; sIdx++) {
        const seg = segs[sIdx];
        const hit = closestPointOnSegment(d.x, d.y, seg.ax, seg.ay, seg.bx, seg.by);
        if (hit.dist < d.r + 3 && d.vy * hit.ny + d.vx * hit.nx < 0) {
          // Icing splat dollop on landing!
          fCtx.fillStyle = color1 || '#fff8ef';
          fCtx.beginPath();
          fCtx.ellipse(hit.cx * SCALE_X, hit.cy * SCALE_Y, d.r * SCALE_X * 1.2, d.r * SCALE_X * 0.65, 0, 0, Math.PI * 2);
          fCtx.fill();
          this._emitSparks(sim, hit.cx, hit.cy, hit.nx, hit.ny, 0.2, 4, 0.65, 0.5, color1 || '#fff8ef');
          d.life = 0;
          break;
        }
      }

      if (d.life <= 0 || d.y > world.ownerBounds.maxY + 30) {
        sim.drips.splice(i, 1);
      }
    }
  }

  _drawPipingBagNozzle(ctx, sample, color1, color2) {
    const x = sample.x * SCALE_X;
    const y = sample.y * SCALE_Y;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-0.62); // tilted artistically like a pastry chef's hand piping bag

    // Metallic fluted piping tip
    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-5, -13);
    ctx.lineTo(5, -13);
    ctx.closePath();
    ctx.fill();

    // Glowing cream pastry cone bag
    const bagGrad = ctx.createLinearGradient(-14, -46, 14, -12);
    bagGrad.addColorStop(0, color2 || '#ff4d88');
    bagGrad.addColorStop(0.5, '#ffffff');
    bagGrad.addColorStop(1, color1 || '#fff8ef');
    ctx.fillStyle = bagGrad;
    ctx.beginPath();
    ctx.moveTo(-5, -13);
    ctx.lineTo(-15, -48);
    ctx.quadraticCurveTo(0, -56, 15, -48);
    ctx.lineTo(5, -13);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // Sparkle glint at nozzle tip
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(0, 0, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  _drawPeppermintCandy(ctx, x, y, rad, spin, primaryCol) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(spin);

    // White candy base
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(0, 0, rad, 0, Math.PI * 2);
    ctx.fill();

    // 6 swirling peppermint pinwheel wedges
    ctx.fillStyle = primaryCol || '#ef4444';
    for (let k = 0; k < 6; k++) {
      const a0 = (k * Math.PI) / 3;
      const a1 = a0 + Math.PI / 6;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(
        Math.cos(a0 + 0.35) * rad * 0.65,
        Math.sin(a0 + 0.35) * rad * 0.65,
        Math.cos(a0) * rad,
        Math.sin(a0) * rad
      );
      ctx.arc(0, 0, rad, a0, a1);
      ctx.quadraticCurveTo(
        Math.cos(a1 + 0.35) * rad * 0.65,
        Math.sin(a1 + 0.35) * rad * 0.65,
        0,
        0
      );
      ctx.closePath();
      ctx.fill();
    }

    // Glossy candy shine
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.beginPath();
    ctx.ellipse(-rad * 0.28, -rad * 0.3, rad * 0.38, rad * 0.2, -0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  _drawGumdrop(ctx, x, y, rad, color, squash, spin) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(spin * 0.2);
    const sx = 1 + squash * 0.35;
    const sy = 1 - squash * 0.28;
    ctx.scale(sx, sy);

    // Classic dome gumdrop silhouette
    const grad = ctx.createRadialGradient(-rad * 0.25, -rad * 0.35, rad * 0.1, 0, 0, rad * 1.15);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.28, color);
    grad.addColorStop(1, '#140812');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(-rad * 0.95, rad * 0.68);
    ctx.quadraticCurveTo(-rad * 0.9, -rad * 0.95, 0, -rad * 0.95);
    ctx.quadraticCurveTo(rad * 0.9, -rad * 0.95, rad * 0.95, rad * 0.68);
    ctx.closePath();
    ctx.fill();

    // Sugar crystal dusting dots
    ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
    for (let k = 0; k < 5; k++) {
      const dx = ((k * 17) % 10 - 5) * rad * 0.13;
      const dy = ((k * 23) % 10 - 5) * rad * 0.11;
      ctx.fillRect(dx, dy, 1.5, 1.5);
    }
    ctx.restore();
  }

  _drawGingerbreadStarOrCane(ctx, p, color1, color2) {
    const x = p.x * SCALE_X;
    const y = p.y * SCALE_Y;
    const rad = p.r * SCALE_X;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(p.spin || 0);

    if (p.kind === 'cane') {
      // Striped peppermint candy cane hook
      ctx.lineCap = 'round';
      ctx.lineWidth = Math.max(3, rad * 0.36);
      ctx.strokeStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(-rad * 0.2, rad * 0.85);
      ctx.lineTo(-rad * 0.2, -rad * 0.35);
      ctx.arc(rad * 0.22, -rad * 0.35, rad * 0.42, Math.PI, 0, false);
      ctx.stroke();

      ctx.strokeStyle = color2 || '#ef4444';
      ctx.setLineDash([rad * 0.36, rad * 0.34]);
      ctx.beginPath();
      ctx.moveTo(-rad * 0.2, rad * 0.85);
      ctx.lineTo(-rad * 0.2, -rad * 0.35);
      ctx.arc(rad * 0.22, -rad * 0.35, rad * 0.42, Math.PI, 0, false);
      ctx.stroke();
      ctx.setLineDash([]);
    } else {
      // Frosted Gingerbread Star Cookie
      ctx.beginPath();
      const spikes = 5;
      for (let i = 0; i < spikes * 2; i++) {
        const r = i % 2 === 0 ? rad : rad * 0.48;
        const a = (i * Math.PI) / spikes - Math.PI / 2;
        const px = Math.cos(a) * r;
        const py = Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fillStyle = color1 || '#b45309';
      ctx.fill();
      // White royal icing star outline
      ctx.strokeStyle = '#fff8ef';
      ctx.lineWidth = Math.max(1.5, rad * 0.16);
      ctx.stroke();
      // Red gumdrop center
      ctx.fillStyle = color2 || '#ef4444';
      ctx.beginPath();
      ctx.arc(0, 0, rad * 0.22, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  /* ============================================================================
   * Main Physics Step & Render Entry Point
   * ============================================================================ */
  stepAndRender(state, surface, appearance, nowMs) {
    const mode = appearance.shaderId;
    const key = `${surface.id}_${mode}`;
    const world = buildCollisionWorld(state, surface);
    const sim = this._getOrCreateSim(key, mode, world);

    if (!sim.lastTimeMs) sim.lastTimeMs = nowMs;
    const rawDt = Math.min(0.05, Math.max(0.001, (nowMs - sim.lastTimeMs) * 0.001));
    sim.lastTimeMs = nowMs;

    const su = appearance.shaderUniforms || {};
    const speedMult = Math.max(0.05, Math.abs(su.speed ?? 1.0));
    const dt = rawDt * speedMult;
    sim.elapsedSec += dt;

    const param1 = su.param1 ?? 0.5;
    const param2 = su.param2 ?? 0.6;
    const color1 = su.color1 || '#00f0ff';
    const color2 = su.color2 || '#ff2a85';

    const targetCount =
      mode === 'physics_ricochet'
        ? Math.round(6 + param1 * 28)
        : mode === 'physics_holiday_ornaments'
        ? Math.round(10 + param1 * 36)
        : mode === 'physics_holiday_fireworks'
        ? Math.round(3 + param1 * 11)
        : mode === 'physics_holiday_snow'
        ? Math.round(65 + param1 * 185)
        : mode === 'physics_gingerbread_frosting'
        ? Math.round(25 + param1 * 90)
        : mode === 'physics_gingerbread_gumdrops'
        ? Math.round(12 + param1 * 36)
        : mode === 'physics_gingerbread_crumbs'
        ? Math.round(10 + param1 * 30)
        : mode === 'physics_cascade'
        ? Math.round(35 + param1 * 145)
        : Math.round(20 + param1 * 100);

    this._seedParticles(sim, world, targetCount);

    // Step piping nozzle & drips for Gingerbread Frosting
    if (mode === 'physics_gingerbread_frosting') {
      this._stepGingerbreadFrosting(sim, world, dt, param1, param2, color1, color2);
    }

    const gravity =
      mode === 'physics_ricochet'
        ? 0
        : mode === 'physics_holiday_snow'
        ? 75
        : mode === 'physics_holiday_ornaments' || mode === 'physics_gingerbread_gumdrops'
        ? 440
        : mode === 'physics_gingerbread_crumbs'
        ? 360
        : mode === 'physics_gingerbread_frosting'
        ? 310
        : mode === 'physics_holiday_fireworks'
        ? 230
        : mode === 'physics_cascade'
        ? 460
        : 290;

    const restitution =
      mode === 'physics_ricochet'
        ? 1.0
        : mode === 'physics_holiday_snow'
        ? 0.08
        : mode === 'physics_holiday_ornaments' || mode === 'physics_gingerbread_gumdrops' || mode === 'physics_gingerbread_crumbs'
        ? 0.72 + param2 * 0.24
        : mode === 'physics_gingerbread_frosting'
        ? 0.45 + param2 * 0.3
        : mode === 'physics_cascade'
        ? 0.35 + param2 * 0.4
        : 0.68 + param2 * 0.28;

    const b = world.ownerBounds;
    const segs = world.segments;

    // Step primary particles
    for (let i = 0; i < sim.particles.length; i++) {
      const p = sim.particles[i];
      p.px = p.x;
      p.py = p.y;
      p.vy += gravity * dt;

      if (mode === 'physics_cascade') {
        p.vx += Math.sin(nowMs * 0.002 + i) * 25 * dt;
      } else if (mode === 'physics_holiday_snow') {
        p.vx += Math.sin(nowMs * 0.0018 + i * 0.7) * 58 * dt;
        p.vx *= 0.985;
        p.vy = Math.min(p.vy, 115 + param1 * 60);
        p.spin += dt * 1.8;
      } else if (mode === 'physics_holiday_ornaments' || mode === 'physics_gingerbread_gumdrops' || mode === 'physics_gingerbread_crumbs' || mode === 'physics_gingerbread_frosting') {
        p.spin += (p.vSpin || 1) * dt;
        if (p.squash && p.squash > 0) p.squash = Math.max(0, p.squash - dt * 4.5);
      } else if (mode === 'physics_holiday_fireworks') {
        if (p.isRocket && (p.vy >= -25 || p.y <= p.burstY)) {
          this._emitFireworkBurst(sim, p.x, p.y, p.hueMix, Math.round(14 + param1 * 22));
          sim.particles[i] = this._spawnOne(sim, world, false);
          continue;
        }
      }

      p.x += p.vx * dt;
      p.y += p.vy * dt;

      // For Snowdrift: check if flake landed directly onto an already-growing static snow mound!
      if (mode === 'physics_holiday_snow' && sim.snowGrid && p.vy > 0) {
        const gx = Math.floor((p.x * SCALE_X) / SNOW_CELL);
        const gy = Math.floor(((p.y + p.r) * SCALE_Y) / SNOW_CELL);
        if (gx > 1 && gx < SNOW_GW - 1 && gy > 1 && gy < SNOW_GH - 1) {
          if (sim.snowGrid[gy * SNOW_GW + gx] > 0) {
            this._depositSnowFlake(sim, world, p.x, p.y, false, color1, color2, 0.2 + param2 * 0.35);
            sim.particles[i] = this._spawnOne(sim, world, true);
            continue;
          }
        }
      }

      const hitRadius = p.r + 3.0;
      let collided = false;
      for (let sIdx = 0; sIdx < segs.length; sIdx++) {
        const seg = segs[sIdx];
        const hit = closestPointOnSegment(p.x, p.y, seg.ax, seg.ay, seg.bx, seg.by);
        if (hit.dist < hitRadius) {
          const vn = p.vx * hit.nx + p.vy * hit.ny;
          if (vn < 0) {
            if (mode === 'physics_holiday_fireworks' && p.isRocket) {
              this._emitFireworkBurst(sim, hit.cx + hit.nx * 6, hit.cy + hit.ny * 6, p.hueMix, Math.round(14 + param1 * 20));
              sim.particles[i] = this._spawnOne(sim, world, false);
              collided = true;
              break;
            }

            // Continuous growing static snow mound wherever snow lands on upper ledges or bottom floor!
            if (mode === 'physics_holiday_snow') {
              if (hit.ny < -0.3) {
                this._depositSnowFlake(sim, world, hit.cx, hit.cy - 2, seg.isObstacle, color1, color2, 0.2 + param2 * 0.35);
                if (seg.isObstacle) {
                  this._emitSparks(sim, hit.cx, hit.cy, hit.nx, hit.ny, 0.1, 2, 0.4, 0.4, '#e0f2fe');
                }
                sim.particles[i] = this._spawnOne(sim, world, true);
                collided = true;
                break;
              }
            }

            p.vx = p.vx - (1 + restitution) * vn * hit.nx;
            p.vy = p.vy - (1 + restitution) * vn * hit.ny;

            if (mode === 'physics_gingerbread_frosting') {
              p.bounces = (p.bounces || 0) + 1;
              p.vSpin = (sim.rand() - 0.5) * 12;
              if (p.bounces >= 2 || (seg.isObstacle && hit.ny < -0.4 && sim.rand() < 0.45)) {
                // Sprinkle sticks right into the wet royal icing on the ledge!
                if (sim.frostCtx && sim.stuckSprinkles.length < 220) {
                  sim.stuckSprinkles.push(1);
                  const fCtx = sim.frostCtx;
                  fCtx.save();
                  fCtx.translate(hit.cx * SCALE_X, hit.cy * SCALE_Y);
                  fCtx.rotate(p.spin);
                  fCtx.strokeStyle = p.color;
                  fCtx.lineCap = 'round';
                  fCtx.lineWidth = 2.6;
                  fCtx.beginPath();
                  fCtx.moveTo(-3.5, 0);
                  fCtx.lineTo(3.5, 0);
                  fCtx.stroke();
                  fCtx.restore();
                }
                sim.particles[i] = this._spawnOne(sim, world, true);
                collided = true;
                break;
              }
            } else if (mode === 'physics_gingerbread_gumdrops') {
              p.squash = 1.0;
              p.vSpin = p.vx * 0.03 + (sim.rand() - 0.5) * 4;
              // Sugar dust burst on every window/edge impact
              this._emitSparks(sim, hit.cx, hit.cy, hit.nx, hit.ny, 0.5, seg.isObstacle ? 6 : 3, 0.8, 0.5, '#ffffff');
              if (hit.ny < -0.4 && Math.hypot(p.vx, p.vy) < 175) {
                p.vy -= 210 + sim.rand() * 140;
                p.vx += (sim.rand() - 0.5) * 170;
              }
            } else if (mode === 'physics_gingerbread_crumbs' || mode === 'physics_holiday_ornaments') {
              p.vSpin = p.vx * 0.025 + (sim.rand() - 0.5) * 3;
              if (Math.hypot(p.vx, p.vy) < 165) {
                p.vy -= 195 + sim.rand() * 135;
                p.vx += (sim.rand() - 0.5) * 165;
              }
              this._emitSparks(
                sim,
                hit.cx,
                hit.cy,
                hit.nx,
                hit.ny,
                p.hueMix,
                seg.isObstacle ? 6 : 3,
                0.85,
                0.55,
                mode === 'physics_gingerbread_crumbs' ? '#fef08a' : null
              );
            } else if (mode === 'physics_cascade' && Math.abs(hit.nx) < 0.25) {
              p.vx += (sim.rand() - 0.5) * 140;
            } else if (mode === 'physics_bounce') {
              if (Math.hypot(p.vx, p.vy) < 150) {
                p.vx += hit.nx * 140 + (sim.rand() - 0.5) * 90;
                p.vy += hit.ny * 180 - 90;
              }
            }

            p.x = hit.cx + hit.nx * (hitRadius + 0.5);
            p.y = hit.cy + hit.ny * (hitRadius + 0.5);
            collided = true;

            if (
              (seg.isObstacle || mode === 'physics_ricochet') &&
              !mode.startsWith('physics_holiday_') &&
              !mode.startsWith('physics_gingerbread_')
            ) {
              this._emitSparks(sim, hit.cx, hit.cy, hit.nx, hit.ny, seg.isObstacle ? 1.0 : p.hueMix, seg.isObstacle ? 5 : 3);
            }
          }
        }
      }

      const outOfBounds =
        p.x < b.minX - 45 || p.x > b.maxX + 45 || p.y < b.minY - 45 || p.y > b.maxY + 45;

      if (mode === 'physics_cascade' || mode === 'physics_holiday_snow' || mode === 'physics_gingerbread_frosting') {
        if (outOfBounds || p.y > b.maxY - 6) {
          if (mode === 'physics_holiday_snow' && !outOfBounds) {
            this._depositSnowFlake(sim, world, p.x, b.maxY - 6, false, color1, color2, 0.2 + param2 * 0.35);
          } else if (p.y > b.maxY - 6 && !outOfBounds && mode === 'physics_cascade') {
            this._emitSparks(sim, p.x, b.maxY - 4, 0, -1, p.hueMix, 2);
          }
          sim.particles[i] = this._spawnOne(sim, world, true);
        }
      } else if (outOfBounds) {
        sim.particles[i] = this._spawnOne(sim, world, mode === 'physics_gingerbread_gumdrops');
      } else if (!collided && world.obstaclePolys.some((op) => pointInPolygon(p.x, p.y, op))) {
        sim.particles[i] = this._spawnOne(sim, world, mode === 'physics_gingerbread_gumdrops');
      }
    }

    // Grow icicles slowly on snowdrift ledges
    if (mode === 'physics_holiday_snow' && sim.icicles) {
      for (const ic of sim.icicles) {
        if (ic.len < ic.maxLen) ic.len += dt * 3.5;
      }
    }

    // Step sparks & firework embers
    for (let i = sim.sparks.length - 1; i >= 0; i--) {
      const sp = sim.sparks[i];
      sp.px = sp.x;
      sp.py = sp.y;
      sp.vy += (sp.isEmber ? 210 : 180) * dt;
      sp.vx *= sp.isEmber ? 0.992 : 1.0;
      sp.x += sp.vx * dt;
      sp.y += sp.vy * dt;
      sp.life -= dt;

      if (sp.isEmber) {
        for (let sIdx = 0; sIdx < segs.length; sIdx++) {
          const seg = segs[sIdx];
          const hit = closestPointOnSegment(sp.x, sp.y, seg.ax, seg.ay, seg.bx, seg.by);
          if (hit.dist < 5.5) {
            const vn = sp.vx * hit.nx + sp.vy * hit.ny;
            if (vn < 0) {
              sp.vx = (sp.vx - 1.65 * vn * hit.nx) * 0.82;
              sp.vy = (sp.vy - 1.65 * vn * hit.ny) * 0.82;
              sp.x = hit.cx + hit.nx * 6.0;
              sp.y = hit.cy + hit.ny * 6.0;
            }
          }
        }
      }

      if (sp.life <= 0) sim.sparks.splice(i, 1);
    }

    // =========================================================================
    // Render Composite Frame onto Simulation Canvas
    // =========================================================================
    const ctx = sim.ctx;

    if (mode === 'physics_holiday_snow') {
      // Clear cleanly each frame, composite persistent growing static snow mounds + icicles + live snow
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = '#040914';
      ctx.fillRect(0, 0, SIM_W, SIM_H);

      // Draw growing icicles beneath snow-covered window ledges
      for (const ic of sim.icicles) {
        const g = ctx.createLinearGradient(ic.x, ic.y, ic.x, ic.y + ic.len);
        g.addColorStop(0, '#ffffff');
        g.addColorStop(0.5, color2 || '#7dd3fc');
        g.addColorStop(1, 'rgba(186, 230, 253, 0.1)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(ic.x - 2.6, ic.y);
        ctx.lineTo(ic.x + 2.6, ic.y);
        ctx.lineTo(ic.x, ic.y + ic.len);
        ctx.closePath();
        ctx.fill();
      }

      // Draw persistent accumulated static snow drifts
      ctx.drawImage(sim.snowCanvas, 0, 0);

      // Draw live swirling falling snowflakes on top
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < sim.particles.length; i++) {
        const p = sim.particles[i];
        const x1 = p.x * SCALE_X;
        const y1 = p.y * SCALE_Y;
        const rad = p.r * SCALE_X * 1.15;
        const col = p.hueMix > 0.72 ? color2 : color1;

        const grad = ctx.createRadialGradient(x1, y1, 0, x1, y1, rad * 2.1);
        grad.addColorStop(0, '#ffffff');
        grad.addColorStop(0.45, col);
        grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(x1, y1, rad * 2.1, 0, Math.PI * 2);
        ctx.fill();

        if (rad > 2.4) {
          ctx.save();
          ctx.translate(x1, y1);
          ctx.rotate(p.spin || 0);
          ctx.strokeStyle = 'rgba(255,255,255,0.85)';
          ctx.lineWidth = 1.0;
          for (let k = 0; k < 3; k++) {
            ctx.rotate(Math.PI / 3);
            ctx.beginPath();
            ctx.moveTo(-rad * 1.3, 0);
            ctx.lineTo(rad * 1.3, 0);
            ctx.stroke();
          }
          ctx.restore();
        }
      }
    } else if (mode === 'physics_gingerbread_frosting') {
      // Warm baked gingerbread cookie base
      ctx.globalCompositeOperation = 'source-over';
      const bgGrad = ctx.createLinearGradient(0, 0, 0, SIM_H);
      bgGrad.addColorStop(0, '#4a2511');
      bgGrad.addColorStop(0.5, '#6b3416');
      bgGrad.addColorStop(1, '#3b1c0c');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, SIM_W, SIM_H);

      // Subtle warm cookie-wafer diamond grid pattern
      ctx.strokeStyle = 'rgba(255, 200, 130, 0.08)';
      ctx.lineWidth = 1;
      for (let gx = -SIM_H; gx < SIM_W + SIM_H; gx += 28) {
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx + SIM_H, SIM_H);
        ctx.moveTo(gx + SIM_H, 0);
        ctx.lineTo(gx, SIM_H);
        ctx.stroke();
      }

      // Composite persistent royal icing frosting ribbons & stuck sprinkles
      ctx.drawImage(sim.frostCanvas, 0, 0);

      // Draw oozing live icing teardrops
      for (const d of sim.drips) {
        const dx = d.x * SCALE_X;
        const dy = d.y * SCALE_Y;
        const dr = d.r * SCALE_X;
        ctx.fillStyle = color1 || '#fff8ef';
        ctx.beginPath();
        ctx.ellipse(dx, dy, dr * 0.72, dr * 1.25, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(dx - dr * 0.2, dy - dr * 0.3, dr * 0.22, 0, Math.PI * 2);
        ctx.fill();
      }

      // Draw tumbling rainbow sugar sprinkles
      for (const p of sim.particles) {
        const sx = p.x * SCALE_X;
        const sy = p.y * SCALE_Y;
        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(p.spin || 0);
        ctx.strokeStyle = p.color;
        ctx.lineCap = 'round';
        ctx.lineWidth = 3.0;
        ctx.beginPath();
        ctx.moveTo(-p.len * 0.35, 0);
        ctx.lineTo(p.len * 0.35, 0);
        ctx.stroke();
        ctx.restore();
      }

      // Draw animated frosting piping bag nozzle actively piping the edges!
      this._drawPipingBagNozzle(ctx, sim.nozzlePos, color1, color2);
    } else if (mode === 'physics_gingerbread_gumdrops') {
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = 'rgba(26, 12, 6, 0.42)';
      ctx.fillRect(0, 0, SIM_W, SIM_H);

      for (const p of sim.particles) {
        const x1 = p.x * SCALE_X;
        const y1 = p.y * SCALE_Y;
        const rad = p.r * SCALE_X;
        if (p.isPeppermint) {
          this._drawPeppermintCandy(ctx, x1, y1, rad, p.spin, color1);
        } else {
          this._drawGumdrop(ctx, x1, y1, rad, p.color, p.squash || 0, p.spin || 0);
        }
      }
    } else if (mode === 'physics_gingerbread_crumbs') {
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = 'rgba(34, 15, 6, 0.34)';
      ctx.fillRect(0, 0, SIM_W, SIM_H);

      // Animated scalloped icing swag dripping along the top edge of the surface!
      const topY = b.minY * SCALE_Y + 4;
      const minX = b.minX * SCALE_X;
      const maxX = b.maxX * SCALE_X;
      ctx.fillStyle = '#fff8ef';
      ctx.beginPath();
      ctx.moveTo(minX, topY - 4);
      for (let x = minX; x <= maxX; x += 12) {
        const drip = 8 + Math.sin(x * 0.08 + sim.elapsedSec * 1.4) * 5 + Math.cos(x * 0.19) * 4 * (0.4 + param2);
        ctx.lineTo(x, topY + drip);
      }
      ctx.lineTo(maxX, topY - 4);
      ctx.closePath();
      ctx.fill();

      for (const p of sim.particles) {
        this._drawGingerbreadStarOrCane(ctx, p, color1, color2);
      }
    } else {
      const trailFade =
        mode === 'physics_ricochet'
          ? 0.05 + (1 - param2) * 0.22
          : mode === 'physics_holiday_fireworks'
          ? 0.08 + (1 - param2) * 0.2
          : mode === 'physics_holiday_ornaments'
          ? 0.42 + (1 - param2) * 0.35
          : 0.13 + (1 - param2) * 0.26;

      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = `rgba(0, 0, 0, ${trailFade.toFixed(3)})`;
      ctx.fillRect(0, 0, SIM_W, SIM_H);

      if (mode === 'physics_holiday_ornaments') {
        for (let i = 0; i < sim.particles.length; i++) {
          const p = sim.particles[i];
          const x1 = p.x * SCALE_X;
          const y1 = p.y * SCALE_Y;
          const rad = p.r * SCALE_X;
          const col = p.paletteIdx === 2 ? '#fbbf24' : p.paletteIdx === 1 ? color2 : color1;

          ctx.save();
          ctx.translate(x1, y1);
          ctx.rotate(p.spin || 0);
          ctx.fillStyle = '#fde68a';
          ctx.fillRect(-rad * 0.28, -rad * 1.18, rad * 0.56, rad * 0.32);

          const grad = ctx.createRadialGradient(-rad * 0.32, -rad * 0.32, rad * 0.1, 0, 0, rad);
          grad.addColorStop(0, '#ffffff');
          grad.addColorStop(0.28, col);
          grad.addColorStop(1, '#120810');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(0, 0, rad, 0, Math.PI * 2);
          ctx.fill();

          ctx.strokeStyle = 'rgba(254, 240, 138, 0.8)';
          ctx.lineWidth = Math.max(1.2, rad * 0.14);
          ctx.beginPath();
          ctx.moveTo(-rad * 0.88, 0);
          ctx.lineTo(rad * 0.88, 0);
          ctx.stroke();
          ctx.restore();
        }
      } else {
        ctx.globalCompositeOperation = 'lighter';
        for (let i = 0; i < sim.particles.length; i++) {
          const p = sim.particles[i];
          const x0 = p.px * SCALE_X;
          const y0 = p.py * SCALE_Y;
          const x1 = p.x * SCALE_X;
          const y1 = p.y * SCALE_Y;
          const col = p.hueMix > 0.5 ? color2 : color1;

          ctx.strokeStyle = col;
          ctx.lineCap = 'round';
          ctx.lineWidth = mode === 'physics_ricochet' ? p.r * 0.85 : p.r * 0.72;
          ctx.beginPath();
          ctx.moveTo(x0, y0);
          ctx.lineTo(x1, y1);
          ctx.stroke();

          const rad = p.r * (mode === 'physics_ricochet' ? 0.9 : 1.05);
          const grad = ctx.createRadialGradient(x1, y1, 0, x1, y1, rad * 2.1);
          grad.addColorStop(0, '#ffffff');
          grad.addColorStop(0.32, col);
          grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(x1, y1, rad * 2.1, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // Draw impact sparks, sugar bursts & firework ember trails
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < sim.sparks.length; i++) {
      const sp = sim.sparks[i];
      const alpha = Math.max(0, Math.min(1, sp.life / sp.maxLife));
      const sx0 = (sp.px ?? sp.x) * SCALE_X;
      const sy0 = (sp.py ?? sp.y) * SCALE_Y;
      const sx = sp.x * SCALE_X;
      const sy = sp.y * SCALE_Y;
      const col = sp.customColor || (sp.hueMix > 0.5 ? color2 : color1);

      if (sp.isEmber) {
        ctx.strokeStyle = col;
        ctx.globalAlpha = alpha;
        ctx.lineWidth = 2.0 + alpha * 2.2;
        ctx.beginPath();
        ctx.moveTo(sx0, sy0);
        ctx.lineTo(sx, sy);
        ctx.stroke();
      }

      ctx.fillStyle = col;
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      ctx.arc(sx, sy, (sp.isEmber ? 2.6 : 2.0) + alpha * 2.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(sx, sy, 1.3 * alpha, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1.0;
    ctx.globalCompositeOperation = 'source-over';

    return sim.canvas;
  }
}
