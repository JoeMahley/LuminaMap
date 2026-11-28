/**
 * Animation: Holiday — Snowdrift & Icicles
 * Continuous swirling snowfall that accumulates into growing static snow mounds
 * on upper window ledges and the facade floor, plus growing sparkling icicles.
 */

import {
  SIM_W,
  SIM_H,
  SCALE_X,
  SCALE_Y,
  closestPointOnSegment,
  findSafeSpawn,
  emitSparks,
  syncParticleCount,
} from './utils.js';

const SNOW_CELL = 4;
const SNOW_GW = Math.floor(SIM_W / SNOW_CELL);
const SNOW_GH = Math.floor(SIM_H / SNOW_CELL);

function spawn(sim, world) {
  const { x, y } = findSafeSpawn(sim.rand, world, 'top');
  return {
    x, y, px: x, py: y,
    vx: (sim.rand() - 0.5) * 55,
    vy: 55 + sim.rand() * 95,
    r: 2.8 + sim.rand() * 4.4,
    hueMix: sim.rand(),
    spin: sim.rand() * Math.PI * 2,
  };
}

function depositSnowFlake(sim, world, x, y, isObstacleLedge, color1, color2, maxDriftFrac) {
  let gx = Math.floor((x * SCALE_X) / SNOW_CELL);
  let gy = Math.floor((y * SCALE_Y) / SNOW_CELL);
  if (gx < 1 || gx >= SNOW_GW - 1 || gy < 1 || gy >= SNOW_GH - 1) return;

  const grid = sim.snowGrid;
  const b = world.ownerBounds;
  const minAllowedY = Math.floor(
    ((b.minY + b.h * (1.0 - Math.max(0.18, Math.min(0.62, maxDriftFrac)))) * SCALE_Y) / SNOW_CELL
  );
  if (!isObstacleLedge && gy < minAllowedY) return;

  // Angle-of-repose sandpile settling for natural curved snowdrifts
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
  if (grid[idx] >= 3 && gy > 2) gy -= 1;
  const finalIdx = gy * SNOW_GW + gx;
  if (grid[finalIdx] < 4) grid[finalIdx] += 1;

  const px = gx * SNOW_CELL + SNOW_CELL * 0.5;
  const py = gy * SNOW_CELL + SNOW_CELL * 0.5;
  const puffR = SNOW_CELL * (1.15 + sim.rand() * 0.7);
  const sCtx = sim.snowCtx;

  const grad = sCtx.createRadialGradient(px, py - puffR * 0.3, 0.5, px, py, puffR);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(0.55, color1 || '#eef9ff');
  grad.addColorStop(1, 'rgba(147, 197, 253, 0.0)');
  sCtx.fillStyle = grad;
  sCtx.beginPath();
  sCtx.arc(px, py, puffR, 0, Math.PI * 2);
  sCtx.fill();

  // Grow sparkling icicles beneath snow-laden upper ledges
  if (isObstacleLedge && sim.icicles.length < 48 && sim.rand() < 0.08) {
    const existing = sim.icicles.find((ic) => Math.abs(ic.x - px) < 9 && Math.abs(ic.y - py) < 10);
    if (existing) {
      existing.maxLen = Math.min(34, existing.maxLen + 3.5);
    } else {
      sim.icicles.push({ x: px, y: py + 2, len: 3, maxLen: 12 + sim.rand() * 18 });
    }
  }
}

export default {
  id: 'physics_holiday_snow',
  name: 'Holiday: Snowdrift & Icicles',
  description: 'Continuous snowfall piling into growing static snow mounds & icicles',
  params: [
    { key: 'speed', label: 'Fall Speed', min: 0.1, max: 2.5, step: 0.05 },
    { key: 'param1', label: 'Snow Density', min: 0.05, max: 1.0, step: 0.01 },
    { key: 'param2', label: 'Max Mound Ht', min: 0.05, max: 1.0, step: 0.01 },
  ],

  init(sim) {
    const snowCanvas = document.createElement('canvas');
    snowCanvas.width = SIM_W;
    snowCanvas.height = SIM_H;
    sim.snowCanvas = snowCanvas;
    sim.snowCtx = snowCanvas.getContext('2d');
    sim.snowGrid = new Uint8Array(SNOW_GW * SNOW_GH);
    sim.icicles = [];
  },

  onWorldChange(sim) {
    if (sim.snowGrid) {
      sim.snowGrid.fill(0);
      sim.snowCtx.clearRect(0, 0, SIM_W, SIM_H);
      sim.icicles.length = 0;
    }
  },

  step(sim, world, dt, { param1, param2, color1, color2, nowMs, gravityScale = 1, windScale = 1 }) {
    const targetCount = Math.round(65 + param1 * 185);
    syncParticleCount(sim, world, targetCount, spawn);

    const b = world.ownerBounds;
    const segs = world.segments;
    const maxDriftFrac = 0.2 + param2 * 0.35;

    for (let i = 0; i < sim.particles.length; i++) {
      const p = sim.particles[i];
      p.px = p.x;
      p.py = p.y;
      p.vy += 75 * gravityScale * dt;
      p.vx += Math.sin(nowMs * 0.0018 + i * 0.7) * 58 * windScale * dt;
      p.vx *= 0.985;
      p.vy = Math.min(p.vy, 115 + param1 * 60);
      p.spin += dt * 1.8;
      p.x += p.vx * dt;
      p.y += p.vy * dt;

      // Check landing on already-growing static snow mound
      if (p.vy > 0) {
        const gx = Math.floor((p.x * SCALE_X) / SNOW_CELL);
        const gy = Math.floor(((p.y + p.r) * SCALE_Y) / SNOW_CELL);
        if (gx > 1 && gx < SNOW_GW - 1 && gy > 1 && gy < SNOW_GH - 1 && sim.snowGrid[gy * SNOW_GW + gx] > 0) {
          depositSnowFlake(sim, world, p.x, p.y, false, color1, color2, maxDriftFrac);
          sim.particles[i] = spawn(sim, world);
          continue;
        }
      }

      const hitRadius = p.r + 3.0;
      let deposited = false;
      for (let sIdx = 0; sIdx < segs.length; sIdx++) {
        const seg = segs[sIdx];
        const hit = closestPointOnSegment(p.x, p.y, seg.ax, seg.ay, seg.bx, seg.by);
        if (hit.dist < hitRadius) {
          const vn = p.vx * hit.nx + p.vy * hit.ny;
          if (vn < 0) {
            if (hit.ny < -0.3) {
              depositSnowFlake(sim, world, hit.cx, hit.cy - 2, seg.isObstacle, color1, color2, maxDriftFrac);
              if (seg.isObstacle) {
                emitSparks(sim, hit.cx, hit.cy, hit.nx, hit.ny, 0.1, 2, 0.4, 0.4, '#e0f2fe');
              }
              sim.particles[i] = spawn(sim, world);
              deposited = true;
              break;
            }
            p.vx -= 1.08 * vn * hit.nx;
            p.vy -= 1.08 * vn * hit.ny;
            p.x = hit.cx + hit.nx * (hitRadius + 0.5);
            p.y = hit.cy + hit.ny * (hitRadius + 0.5);
          }
        }
      }
      if (deposited) continue;

      const out = p.x < b.minX - 45 || p.x > b.maxX + 45 || p.y < b.minY - 45 || p.y > b.maxY + 45;
      if (out || p.y > b.maxY - 6) {
        if (!out) {
          depositSnowFlake(sim, world, p.x, b.maxY - 6, false, color1, color2, maxDriftFrac);
        }
        sim.particles[i] = spawn(sim, world);
      }
    }

    for (const ic of sim.icicles) {
      if (ic.len < ic.maxLen) ic.len += dt * 3.5;
    }
  },

  render(sim, world, ctx, { color1, color2, sizeScale = 1 }) {
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#040914';
    ctx.fillRect(0, 0, SIM_W, SIM_H);

    // Growing icicles under snow-covered upper ledges
    for (const ic of sim.icicles) {
      const g = ctx.createLinearGradient(ic.x, ic.y, ic.x, ic.y + ic.len * sizeScale);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(0.5, color2 || '#7dd3fc');
      g.addColorStop(1, 'rgba(186, 230, 253, 0.1)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(ic.x - 2.6 * sizeScale, ic.y);
      ctx.lineTo(ic.x + 2.6 * sizeScale, ic.y);
      ctx.lineTo(ic.x, ic.y + ic.len * sizeScale);
      ctx.closePath();
      ctx.fill();
    }

    // Persistent growing static snow mounds
    ctx.drawImage(sim.snowCanvas, 0, 0);

    // Live falling crystal snowflakes
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < sim.particles.length; i++) {
      const p = sim.particles[i];
      const x1 = p.x * SCALE_X;
      const y1 = p.y * SCALE_Y;
      const rad = p.r * SCALE_X * 1.15 * sizeScale;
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
  },
};
