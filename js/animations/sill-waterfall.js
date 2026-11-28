/**
 * Animation: Physics — Sill Waterfall
 * Luminous droplets pour down the facade and splash off upper window sills.
 */

import {
  SIM_W,
  SIM_H,
  closestPointOnSegment,
  findSafeSpawn,
  emitSparks,
  drawStreakParticles,
  syncParticleCount,
} from './utils.js';

function spawn(sim, world) {
  const { x, y } = findSafeSpawn(sim.rand, world, 'top');
  const { gx, gy } = world.gravityDir;
  const { sx, sy } = world.sideDir;
  const sideSpd = (sim.rand() - 0.5) * 90;
  const downSpd = 60 + sim.rand() * 140;
  return {
    x, y, px: x, py: y,
    vx: gx * downSpd + sx * sideSpd,
    vy: gy * downSpd + sy * sideSpd,
    r: 3.5 + sim.rand() * 4.0,
    hueMix: sim.rand(),
  };
}

export default {
  id: 'physics_cascade',
  name: 'Physics: Sill Waterfall',
  description: 'Luminous particles pour down the facade & splash off upper sills',
  params: [
    { key: 'speed', label: 'Flow Speed', min: 0.1, max: 2.5, step: 0.05 },
    { key: 'param1', label: 'Flow Density', min: 0.05, max: 1.0, step: 0.01 },
    { key: 'param2', label: 'Splash Trail', min: 0.05, max: 1.0, step: 0.01 },
  ],

  step(sim, world, dt, { param1, param2, nowMs, gravityScale = 1, bounceScale = 1, windScale = 1 }) {
    const targetCount = Math.round(35 + param1 * 145);
    syncParticleCount(sim, world, targetCount, spawn);

    const gravity = 460 * gravityScale;
    const { gx, gy } = world.gravityDir;
    const { sx, sy } = world.sideDir;
    const restitution = Math.min(1.1, (0.35 + param2 * 0.4) * bounceScale);
    const b = world.ownerBounds;
    const segs = world.segments;

    for (let i = 0; i < sim.particles.length; i++) {
      const p = sim.particles[i];
      p.px = p.x;
      p.py = p.y;
      const sway = Math.sin(nowMs * 0.002 + i) * 25 * windScale * dt;
      p.vx += gx * gravity * dt + sx * sway;
      p.vy += gy * gravity * dt + sy * sway;
      p.x += p.vx * dt;
      p.y += p.vy * dt;

      const hitRadius = p.r + 3.0;
      let hitBottomFloor = false;
      for (let sIdx = 0; sIdx < segs.length; sIdx++) {
        const seg = segs[sIdx];
        const hit = closestPointOnSegment(p.x, p.y, seg.ax, seg.ay, seg.bx, seg.by);
        if (hit.dist < hitRadius) {
          const vn = p.vx * hit.nx + p.vy * hit.ny;
          if (vn < 0) {
            const upDot = -(hit.nx * gx + hit.ny * gy);
            if (!seg.isObstacle && upDot > 0.45) {
              emitSparks(sim, hit.cx, hit.cy, hit.nx, hit.ny, p.hueMix, 2);
              hitBottomFloor = true;
              break;
            }
            p.vx -= (1 + restitution) * vn * hit.nx;
            p.vy -= (1 + restitution) * vn * hit.ny;
            if (upDot > 0.4) {
              const kick = (sim.rand() - 0.5) * 140;
              p.vx += sx * kick;
              p.vy += sy * kick;
            }
            p.x = hit.cx + hit.nx * (hitRadius + 0.5);
            p.y = hit.cy + hit.ny * (hitRadius + 0.5);
            if (seg.isObstacle) {
              emitSparks(sim, hit.cx, hit.cy, hit.nx, hit.ny, 1.0, 5);
            }
          }
        }
      }

      const proj = p.x * gx + p.y * gy;
      const out = p.x < b.minX - 45 || p.x > b.maxX + 45 || p.y < b.minY - 45 || p.y > b.maxY + 45;
      if (hitBottomFloor || out || proj > world.gravMax - 6) {
        sim.particles[i] = spawn(sim, world);
      }
    }
  },

  render(sim, world, ctx, { color1, color2, param2, sizeScale = 1, trailScale = 1 }) {
    const trailFade = Math.max(0.02, Math.min(0.85, (0.13 + (1 - param2) * 0.26) / Math.max(0.25, trailScale)));
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = `rgba(0, 0, 0, ${trailFade.toFixed(3)})`;
    ctx.fillRect(0, 0, SIM_W, SIM_H);
    drawStreakParticles(ctx, sim.particles, color1, color2, 0.72, 1.05, sizeScale);
  },
};
