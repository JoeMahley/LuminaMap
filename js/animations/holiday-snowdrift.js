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
  const { gx, gy } = world.gravityDir;
  const { sx, sy } = world.sideDir;
  const downSpd = 55 + sim.rand() * 95;
  const sideSpd = (sim.rand() - 0.5) * 55;
  return {
    x, y, px: x, py: y,
    vx: gx * downSpd + sx * sideSpd,
    vy: gy * downSpd + sy * sideSpd,
    r: 2.8 + sim.rand() * 4.4,
    hueMix: sim.rand(),
    spin: sim.rand() * Math.PI * 2,
  };
}

function depositSnowFlake(sim, world, x, y, isObstacleLedge, color1, color2, maxDriftFrac) {
  const { gx, gy } = world.gravityDir;
  const { sx, sy } = world.sideDir;

  let gxCell = Math.floor((x * SCALE_X) / SNOW_CELL);
  let gyCell = Math.floor((y * SCALE_Y) / SNOW_CELL);
  if (gxCell < 1 || gxCell >= SNOW_GW - 1 || gyCell < 1 || gyCell >= SNOW_GH - 1) return;

  const grid = sim.snowGrid;
  // Cap maximum snow height relative to gravity projection along the shape
  const gravSpan = Math.max(40, world.gravMax - world.gravMin);
  const proj = x * gx + y * gy;
  const minAllowedProj = world.gravMax - gravSpan * Math.max(0.18, Math.min(0.62, maxDriftFrac));
  if (!isObstacleLedge && proj < minAllowedProj) return;

  const stepDx = Math.round(gx);
  const stepDy = Math.round(gy);
  const sideDx = Math.round(sx);
  const sideDy = Math.round(sy);

  // Angle-of-repose sandpile settling along active gravity vector
  for (let step = 0; step < 3; step++) {
    const bx = gxCell + stepDx;
    const by = gyCell + stepDy;
    if (bx > 1 && bx < SNOW_GW - 2 && by > 1 && by < SNOW_GH - 2 && grid[by * SNOW_GW + bx] === 0 && !isObstacleLedge) {
      gxCell = bx;
      gyCell = by;
      continue;
    }
    const dir = sim.rand() < 0.5 ? -1 : 1;
    const d1x = bx + dir * sideDx;
    const d1y = by + dir * sideDy;
    const d2x = bx - dir * sideDx;
    const d2y = by - dir * sideDy;
    if (d1x > 1 && d1x < SNOW_GW - 2 && d1y > 1 && d1y < SNOW_GH - 2 && grid[d1y * SNOW_GW + d1x] === 0) {
      gxCell = d1x;
      gyCell = d1y;
    } else if (d2x > 1 && d2x < SNOW_GW - 2 && d2y > 1 && d2y < SNOW_GH - 2 && grid[d2y * SNOW_GW + d2x] === 0) {
      gxCell = d2x;
      gyCell = d2y;
    } else {
      break;
    }
  }

  const idx = gyCell * SNOW_GW + gxCell;
  if (grid[idx] >= 3) {
    const ux = gxCell - stepDx;
    const uy = gyCell - stepDy;
    if (ux > 1 && ux < SNOW_GW - 2 && uy > 1 && uy < SNOW_GH - 2) {
      gxCell = ux;
      gyCell = uy;
    }
  }
  const finalIdx = gyCell * SNOW_GW + gxCell;
  if (grid[finalIdx] < 4) grid[finalIdx] += 1;

  const px = gxCell * SNOW_CELL + SNOW_CELL * 0.5;
  const py = gyCell * SNOW_CELL + SNOW_CELL * 0.5;
  const puffR = SNOW_CELL * (1.15 + sim.rand() * 0.7);
  const sCtx = sim.snowCtx;

  const grad = sCtx.createRadialGradient(px - gx * puffR * 0.3, py - gy * puffR * 0.3, 0.5, px, py, puffR);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(0.55, color1 || '#eef9ff');
  grad.addColorStop(1, 'rgba(147, 197, 253, 0.0)');
  sCtx.fillStyle = grad;
  sCtx.beginPath();
  sCtx.arc(px, py, puffR, 0, Math.PI * 2);
  sCtx.fill();

  // Grow sparkling icicles hanging along active gravity direction beneath snow-laden ledges
  if (isObstacleLedge && sim.icicles.length < 48 && sim.rand() < 0.08) {
    const existing = sim.icicles.find((ic) => Math.abs(ic.x - px) < 9 && Math.abs(ic.y - py) < 10);
    if (existing) {
      existing.maxLen = Math.min(34, existing.maxLen + 3.5);
    } else {
      sim.icicles.push({ x: px + gx * 2, y: py + gy * 2, gx, gy, len: 3, maxLen: 12 + sim.rand() * 18 });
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
    const { gx, gy } = world.gravityDir;
    const { sx, sy } = world.sideDir;
    const maxDriftFrac = 0.2 + param2 * 0.35;
    const maxTermSpd = 115 + param1 * 60;

    for (let i = 0; i < sim.particles.length; i++) {
      const p = sim.particles[i];
      p.px = p.x;
      p.py = p.y;
      const sway = Math.sin(nowMs * 0.0018 + i * 0.7) * 58 * windScale * dt;
      p.vx += gx * 75 * gravityScale * dt + sx * sway;
      p.vy += gy * 75 * gravityScale * dt + sy * sway;
      // Dampen sideways velocity slightly & clamp terminal fall speed along gravityDir
      const vDown = Math.min(maxTermSpd, p.vx * gx + p.vy * gy);
      const vSide = (p.vx * sx + p.vy * sy) * 0.985;
      p.vx = gx * vDown + sx * vSide;
      p.vy = gy * vDown + sy * vSide;
      p.spin += dt * 1.8;
      p.x += p.vx * dt;
      p.y += p.vy * dt;

      // Check landing on already-growing static snow mound
      if (vDown > 0) {
        const gxc = Math.floor(((p.x + gx * p.r) * SCALE_X) / SNOW_CELL);
        const gyc = Math.floor(((p.y + gy * p.r) * SCALE_Y) / SNOW_CELL);
        if (gxc > 1 && gxc < SNOW_GW - 1 && gyc > 1 && gyc < SNOW_GH - 1 && sim.snowGrid[gyc * SNOW_GW + gxc] > 0) {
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
            const upDot = -(hit.nx * gx + hit.ny * gy);
            if (upDot > 0.3) {
              depositSnowFlake(sim, world, hit.cx - gx * 2, hit.cy - gy * 2, seg.isObstacle, color1, color2, maxDriftFrac);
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

      const proj = p.x * gx + p.y * gy;
      const out = p.x < b.minX - 45 || p.x > b.maxX + 45 || p.y < b.minY - 45 || p.y > b.maxY + 45;
      if (out || proj > world.gravMax - 6) {
        if (!out) {
          depositSnowFlake(sim, world, p.x - gx * 4, p.y - gy * 4, false, color1, color2, maxDriftFrac);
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

    // Growing icicles aligned to active gravity direction under snow-covered upper ledges
    for (const ic of sim.icicles) {
      const igx = ic.gx ?? 0;
      const igy = ic.gy ?? 1;
      const isx = -igy;
      const isy = igx;
      const tipX = ic.x + igx * ic.len * sizeScale;
      const tipY = ic.y + igy * ic.len * sizeScale;
      const g = ctx.createLinearGradient(ic.x, ic.y, tipX, tipY);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(0.5, color2 || '#7dd3fc');
      g.addColorStop(1, 'rgba(186, 230, 253, 0.1)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(ic.x - isx * 2.6 * sizeScale, ic.y - isy * 2.6 * sizeScale);
      ctx.lineTo(ic.x + isx * 2.6 * sizeScale, ic.y + isy * 2.6 * sizeScale);
      ctx.lineTo(tipX, tipY);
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
