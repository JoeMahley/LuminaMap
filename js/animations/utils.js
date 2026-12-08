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
import {
  getSurfaceOutlinePolygon,
  pointInPolygon,
  computeQuadInverseHomography,
  applyMat3,
} from '../warping.js';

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

/**
 * Compute inward unit normal for edge a->b of polygon poly.
 * Verified via interior test so it works identically for CW and CCW polygons.
 */
function computeInwardNormal(a, b, poly) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  let nx = -dy / len;
  let ny = dx / len;
  const mx = (a.x + b.x) * 0.5;
  const my = (a.y + b.y) * 0.5;
  if (!pointInPolygon(mx + nx * 3, my + ny * 3, poly)) {
    nx = -nx;
    ny = -ny;
  }
  return { nx, ny, len, mx, my };
}

export function buildCollisionWorld(state, ownerSurface, gravityMode = 'screen') {
  const rawOwnerPoly = getSurfaceOutlinePolygon(ownerSurface);
  const quadM =
    ownerSurface?.type === 'quad' && ownerSurface.points?.length === 4
      ? computeQuadInverseHomography(ownerSurface.points)
      : null;
  const isRectilinearQuad = Boolean(quadM);

  const ownerPoly = isRectilinearQuad
    ? [
        { x: 0, y: 0 },
        { x: CANVAS_W, y: 0 },
        { x: CANVAS_W, y: CANVAS_H },
        { x: 0, y: CANVAS_H },
      ]
    : rawOwnerPoly;
  const ownerBounds = getPolygonBounds(ownerPoly);
  const segments = [];
  const obstaclePolys = [];
  const ownerEdges = [];
  let sig = `G:${gravityMode}|Q:${isRectilinearQuad ? 1 : 0}|O:${rawOwnerPoly.map((p) => `${Math.round(p.x)},${Math.round(p.y)}`).join(';')}`;

  for (let i = 0; i < ownerPoly.length; i++) {
    const a = ownerPoly[i];
    const b = ownerPoly[(i + 1) % ownerPoly.length];
    const info = computeInwardNormal(a, b, ownerPoly);
    const edgeObj = {
      ax: a.x,
      ay: a.y,
      bx: b.x,
      by: b.y,
      nx: info.nx,
      ny: info.ny,
      len: info.len,
      mx: info.mx,
      my: info.my,
      isObstacle: false,
    };
    segments.push(edgeObj);
    ownerEdges.push(edgeObj);
  }

  // Determine topmost border edge of the shape (for true-ceiling perspective gravity)
  let topBorderEdge = ownerEdges[0] || null;
  let bestTopScore = -Infinity;
  for (const e of ownerEdges) {
    // Prefer edges whose inward normal points downward (ny > 0.15) and sit near the top of the shape
    if (e.ny <= 0.12) continue;
    const heightNorm = (ownerBounds.maxY - e.my) / Math.max(10, ownerBounds.h);
    const lenNorm = Math.min(1, e.len / Math.max(10, ownerBounds.w));
    const score = heightNorm * 2.0 + e.ny * 1.2 + lenNorm * 0.4;
    if (score > bestTopScore) {
      bestTopScore = score;
      topBorderEdge = e;
    }
  }

  // Active gravity unit vector:
  //  - 'screen': straight down on screen (0, 1)
  //  - 'top_edge': perpendicular to the shape's topmost border, pointing into the shape!
  let gx = 0;
  let gy = 1;
  if (gravityMode === 'top_edge' && topBorderEdge) {
    gx = topBorderEdge.nx;
    gy = topBorderEdge.ny;
  }
  const gravityDir = { gx, gy };
  const sideDir = { sx: -gy, sy: gx };

  // Classify true ceiling edges (every upper edge facing along gravityDir) & floor edges
  const ceilingEdges = ownerEdges.filter((e) => e.nx * gx + e.ny * gy > 0.22);
  const floorEdges = ownerEdges.filter((e) => -(e.nx * gx + e.ny * gy) > 0.22);
  if (ceilingEdges.length === 0 && topBorderEdge) ceilingEdges.push(topBorderEdge);

  // Min / max projection of ownerPoly along gravityDir (for true bottom detection at any angle)
  let gravMin = Infinity;
  let gravMax = -Infinity;
  for (const p of ownerPoly) {
    const proj = p.x * gx + p.y * gy;
    if (proj < gravMin) gravMin = proj;
    if (proj > gravMax) gravMax = proj;
  }

  const surfaces = state.surfaces || [];
  const ownerIdx = surfaces.findIndex((s) => s.id === ownerSurface.id);

  if (ownerIdx >= 0) {
    for (let idx = ownerIdx + 1; idx < surfaces.length; idx++) {
      const s = surfaces[idx];
      if (!s.appearance?.visible) continue;
      if (s.isMask || s.appearance?.sourceType === 'mask') continue;
      const rawPoly = getSurfaceOutlinePolygon(s);
      if (rawPoly.length < 3) continue;
      let poly = rawPoly;
      if (isRectilinearQuad) {
        const mapped = [];
        let ok = true;
        for (const p of rawPoly) {
          const [sx, sy, sr] = applyMat3(quadM, p.x, p.y);
          if (sr <= 1e-4) {
            ok = false;
            break;
          }
          mapped.push({ x: (sx / sr) * CANVAS_W, y: (sy / sr) * CANVAS_H });
        }
        if (!ok || mapped.length < 3) continue;
        poly = mapped;
      }
      obstaclePolys.push(poly);
      sig += `|${s.id}:${rawPoly.map((p) => `${Math.round(p.x)},${Math.round(p.y)}`).join(';')}`;
      for (let i = 0; i < poly.length; i++) {
        const a = poly[i];
        const b = poly[(i + 1) % poly.length];
        segments.push({ ax: a.x, ay: a.y, bx: b.x, by: b.y, isObstacle: true });
      }
    }
  }

  return {
    ownerPoly,
    ownerBounds,
    ownerEdges,
    topBorderEdge,
    ceilingEdges,
    floorEdges,
    gravityDir,
    sideDir,
    gravMin,
    gravMax,
    segments,
    obstaclePolys,
    sig,
    isRectilinearQuad,
  };
}

function pickWeightedEdge(edges, rand) {
  if (!edges || edges.length === 0) return null;
  let total = 0;
  for (const e of edges) total += e.len;
  let pick = rand() * total;
  for (const e of edges) {
    if (pick <= e.len) return e;
    pick -= e.len;
  }
  return edges[edges.length - 1];
}

export function findSafeSpawn(rand, world, mode = 'anywhere') {
  const b = world.ownerBounds;
  const { gx, gy } = world.gravityDir || { gx: 0, gy: 1 };

  // TRUE CEILING SPAWN: evenly distributed across ALL ceiling/top edges of the shape!
  if (mode === 'top' && world.ceilingEdges && world.ceilingEdges.length > 0) {
    for (let tries = 0; tries < 12; tries++) {
      const edge = pickWeightedEdge(world.ceilingEdges, rand);
      const t = 0.03 + rand() * 0.94;
      const inset = 6 + rand() * 14;
      const ex = edge.ax + (edge.bx - edge.ax) * t;
      const ey = edge.ay + (edge.by - edge.ay) * t;
      const cx = ex + edge.nx * inset;
      const cy = ey + edge.ny * inset;
      if (pointInPolygon(cx, cy, world.ownerPoly) && !world.obstaclePolys.some((op) => pointInPolygon(cx, cy, op))) {
        return { x: cx, y: cy };
      }
    }
  }

  // TRUE FLOOR SPAWN (for fireworks): evenly distributed across ALL floor/bottom edges!
  if (mode === 'bottom' && world.floorEdges && world.floorEdges.length > 0) {
    for (let tries = 0; tries < 12; tries++) {
      const edge = pickWeightedEdge(world.floorEdges, rand);
      const t = 0.06 + rand() * 0.88;
      const inset = 10 + rand() * 18;
      const ex = edge.ax + (edge.bx - edge.ax) * t;
      const ey = edge.ay + (edge.by - edge.ay) * t;
      const cx = ex + edge.nx * inset;
      const cy = ey + edge.ny * inset;
      if (pointInPolygon(cx, cy, world.ownerPoly) && !world.obstaclePolys.some((op) => pointInPolygon(cx, cy, op))) {
        return { x: cx, y: cy };
      }
    }
  }

  // Fallback / 'anywhere' interior spawn
  let x = b.minX + rand() * b.w;
  let y = b.minY + rand() * b.h;
  for (let tries = 0; tries < 12; tries++) {
    const cx = b.minX + 10 + rand() * Math.max(8, b.w - 20);
    const cy = b.minY + 10 + rand() * Math.max(8, b.h - 20);
    if (pointInPolygon(cx, cy, world.ownerPoly) && !world.obstaclePolys.some((op) => pointInPolygon(cx, cy, op))) {
      x = cx;
      y = cy;
      break;
    }
  }
  return { x, y, gx, gy };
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
  const { gx, gy } = world.gravityDir || { gx: 0, gy: 1 };
  for (let i = sim.sparks.length - 1; i >= 0; i--) {
    const sp = sim.sparks[i];
    sp.px = sp.x;
    sp.py = sp.y;
    const gAcc = (sp.isEmber ? 210 : 180) * gravScale * dt;
    sp.vx += gx * gAcc;
    sp.vy += gy * gAcc;
    sp.vx *= sp.isEmber ? 0.992 : 1.0;
    sp.vy *= sp.isEmber ? 0.992 : 1.0;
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
