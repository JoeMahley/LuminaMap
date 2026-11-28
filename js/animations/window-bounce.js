/**
 * Animation: Physics — Window Bounce
 * Glowing neon orbs bounce and spark off upper window frames and outer edges.
 */

import {
  SIM_W,
  SIM_H,
  closestPointOnSegment,
  findSafeSpawn,
  isPointInObstacle,
  emitSparks,
  drawStreakParticles,
  syncParticleCount,
} from './utils.js';

function spawn(sim, world) {
  const { x, y } = findSafeSpawn(sim.rand, world, 'anywhere');
  const ang = sim.rand() * Math.PI * 2;
  const spd = 120 + sim.rand() * 190;
  return {
    x, y, px: x, py: y,
    vx: Math.cos(ang) * spd,
    vy: Math.sin(ang) * spd - 60,
    r: 5 + sim.rand() * 5.5,
    hueMix: sim.rand(),
  };
}

export default {
  id: 'physics_bounce',
  name: 'Physics: Window Bounce',
  description: 'Glowing orbs bounce & spark off upper window frames and edges',
  params: [
    { key: 'speed', label: 'Sim Speed', min: 0.1, max: 2.5, step: 0.05 },
    { key: 'param1', label: 'Orb Count', min: 0.05, max: 1.0, step: 0.01 },
    { key: 'param2', label: 'Bounce & Trail', min: 0.05, max: 1.0, step: 0.01 },
  ],

  step(sim, world, dt, { param1, param2, gravityScale = 1, bounceScale = 1, windScale = 1 }) {
    const targetCount = Math.round(20 + param1 * 100);
    syncParticleCount(sim, world, targetCount, spawn);

    const gravity = 290 * gravityScale;
    const { gx, gy } = world.gravityDir;
    const { sx, sy } = world.sideDir;
    const restitution = Math.min(1.15, (0.68 + param2 * 0.28) * bounceScale);
    const b = world.ownerBounds;
    const segs = world.segments;

    for (let i = 0; i < sim.particles.length; i++) {
      const p = sim.particles[i];
      p.px = p.x;
      p.py = p.y;
      p.vx += gx * gravity * dt;
      p.vy += gy * gravity * dt;
      if (windScale !== 1) {
        p.vx += sx * (windScale - 1) * 90 * dt;
        p.vy += sy * (windScale - 1) * 90 * dt;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;

      const hitRadius = p.r + 3.0;
      let collided = false;
      for (let sIdx = 0; sIdx < segs.length; sIdx++) {
        const seg = segs[sIdx];
        const hit = closestPointOnSegment(p.x, p.y, seg.ax, seg.ay, seg.bx, seg.by);
        if (hit.dist < hitRadius) {
          const vn = p.vx * hit.nx + p.vy * hit.ny;
          if (vn < 0) {
            p.vx -= (1 + restitution) * vn * hit.nx;
            p.vy -= (1 + restitution) * vn * hit.ny;
            if (Math.hypot(p.vx, p.vy) < 150) {
              const kickSide = (sim.rand() - 0.5) * 90;
              p.vx += hit.nx * 160 - gx * 90 + sx * kickSide;
              p.vy += hit.ny * 160 - gy * 90 + sy * kickSide;
            }
            p.x = hit.cx + hit.nx * (hitRadius + 0.5);
            p.y = hit.cy + hit.ny * (hitRadius + 0.5);
            collided = true;
            if (seg.isObstacle) {
              emitSparks(sim, hit.cx, hit.cy, hit.nx, hit.ny, 1.0, 5);
            }
          }
        }
      }

      const out = p.x < b.minX - 45 || p.x > b.maxX + 45 || p.y < b.minY - 45 || p.y > b.maxY + 45;
      if (out || (!collided && isPointInObstacle(p.x, p.y, world))) {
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
