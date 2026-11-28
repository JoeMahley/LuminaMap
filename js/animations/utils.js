/**
 * LuminaMap — Shared Physics & Architectural Collision Utilities
 * Used by all modular animations in js/animations/.
 *
 * Collision Rule:
 * - Every animation collides with its own outer perimeter edges AND ONLY
 *   with visible non-mask surfaces positioned ABOVE it in the Z-layer stack.
 * - Blackout Masks NEVER act as colliders; they purely hide layers beneath them.
 */

import { CANVAS_W, CANVAS_H } from '../state.js';
import { getSurfaceOutlinePolygon, pointInPolygon } from '../warping.js';

export const SIM_W = 960;
export const SIM_H = 540;
export const SCALE_X = SIM_W / CANVAS_W;
export const SCALE_Y = SIM_H / CANVAS_H;

export function seededRand(seed) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export function getPolygonBounds(poly) {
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

export function closestPointOnSegment(px, py, ax, ay, bx, by) {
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

export function sampleLoopAt(poly, normT) {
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

export function buildCollisionWorld(state, ownerSurface) {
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

export function findSafeSpawn(rand, world, mode = 'anywhere') {
  const b = world.ownerBounds;
  let x = b.minX + rand() * b.w;
  let y =
    mode === 'top'
      ? b.minY + 10 + rand() * 28
      : mode === 'bottom'
      ? b.maxY - 14 - rand() * Math.min(40, b.h * 0.14)
      : b.minY + rand() * b.h;

  for (let tries = 0; tries < 10; tries++) {
    const cx = b.minX + 12 + rand() * Math.max(8, b.w - 24);
    const cy =
      mode === 'bottom'
        ? b.maxY - 14 - rand() * Math.min(40, b.h * 0.14)
        : mode === 'top'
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
  return { x, y };
}

export function isPointInObstacle(x, y, world) {
  return world.obstaclePolys.some((op) => pointInPolygon(x, y, op));
}

export function emitSparks(sim, x, y, nx, ny, colorMix, count = 4, speedScale = 1.0, maxLife = 0.6, customColor = null) {
  const sparkScale = sim.activeOpts?.sparkScale ?? 1.0;
  if (sparkScale <= 0.02 || sim.sparks.length > 380) return;
  const scaledCount = Math.max(1, Math.round(count * sparkScale));
  const scaledLife = maxLife * (0.6 + 0.4 * sparkScale);
  for (let i = 0; i < scaledCount; i++) {
    const spread = (sim.rand() - 0.5) * 2.1;
    const cs = Math.cos(spread);
    const sn = Math.sin(spread);
    const rx = nx * cs - ny * sn;
    const ry = nx * sn + ny * cs;
    const spd = (70 + sim.rand() * 180) * speedScale * (0.7 + 0.3 * sparkScale);
    sim.sparks.push({
      x, y, px: x, py: y,
      vx: rx * spd,
      vy: ry * spd,
      life: scaledLife * (0.55 + sim.rand() * 0.45),
      maxLife: scaledLife,
      hueMix: colorMix,
      customColor,
    });
  }
}

export function stepSparks(sim, world, dt, opts = {}) {
  const segs = world.segments;
  const gravScale = opts.gravityScale ?? 1.0;
  for (let i = sim.sparks.length - 1; i >= 0; i--) {
    const sp = sim.sparks[i];
    sp.px = sp.x;
    sp.py = sp.y;
    sp.vy += (sp.isEmber ? 210 : 180) * gravScale * dt;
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
}

export function drawSparks(ctx, sim, color1, color2, opts = {}) {
  const sz = opts.sizeScale ?? 1.0;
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
      ctx.lineWidth = (2.0 + alpha * 2.2) * sz;
      ctx.beginPath();
      ctx.moveTo(sx0, sy0);
      ctx.lineTo(sx, sy);
      ctx.stroke();
    }

    ctx.fillStyle = col;
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.arc(sx, sy, ((sp.isEmber ? 2.6 : 2.0) + alpha * 2.5) * sz, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(sx, sy, 1.3 * alpha * sz, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1.0;
  ctx.globalCompositeOperation = 'source-over';
}

export function drawStreakParticles(ctx, particles, color1, color2, lineScale = 0.72, orbScale = 1.05, sizeScale = 1.0) {
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < particles.length; i++) {
    const p = particles[i];
    const x0 = p.px * SCALE_X;
    const y0 = p.py * SCALE_Y;
    const x1 = p.x * SCALE_X;
    const y1 = p.y * SCALE_Y;
    const col = p.hueMix > 0.5 ? color2 : color1;

    ctx.strokeStyle = col;
    ctx.lineCap = 'round';
    ctx.lineWidth = p.r * lineScale * sizeScale;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();

    const rad = p.r * orbScale * sizeScale;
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

export function syncParticleCount(sim, world, targetCount, spawnFn) {
  while (sim.particles.length < targetCount) {
    sim.particles.push(spawnFn(sim, world));
  }
  if (sim.particles.length > targetCount) {
    sim.particles.length = targetCount;
  }
}
