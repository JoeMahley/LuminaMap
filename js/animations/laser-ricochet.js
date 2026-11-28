/**
 * Animation: Physics — Laser Ricochet
 * Zero-gravity high-speed light beams ricochet off upper layers & outer edges.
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
  const spd = 280 + sim.rand() * 240;
  return {
    x, y, px: x, py: y,
    vx: Math.cos(ang) * spd,
    vy: Math.sin(ang) * spd,
    r: 4.5 + sim.rand() * 3.5,
    hueMix: sim.rand(),
  };
}

export default {
  id: 'physics_ricochet',
  name: 'Physics: Laser Ricochet',
  description: 'High-speed light beams ricochet off upper layers & edges',
  params: [
    { key: 'speed', label: 'Beam Speed', min: 0.1, max: 2.5, step: 0.05 },
    { key: 'param1', label: 'Beam Count', min: 0.05, max: 1.0, step: 0.01 },
    { key: 'param2', label: 'Trail Length', min: 0.05, max: 1.0, step: 0.01 },
  ],

  step(sim, world, dt, { param1 }) {
    const targetCount = Math.round(6 + param1 * 28);
    syncParticleCount(sim, world, targetCount, spawn);

    const b = world.ownerBounds;
    const segs = world.segments;

    for (let i = 0; i < sim.particles.length; i++) {
      const p = sim.particles[i];
      p.px = p.x;
      p.py = p.y;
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
            p.vx -= 2.0 * vn * hit.nx;
            p.vy -= 2.0 * vn * hit.ny;
            p.x = hit.cx + hit.nx * (hitRadius + 0.5);
            p.y = hit.cy + hit.ny * (hitRadius + 0.5);
            collided = true;
            emitSparks(sim, hit.cx, hit.cy, hit.nx, hit.ny, seg.isObstacle ? 1.0 : p.hueMix, seg.isObstacle ? 5 : 3);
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
    const trailFade = Math.max(0.015, Math.min(0.8, (0.05 + (1 - param2) * 0.22) / Math.max(0.25, trailScale)));
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = `rgba(0, 0, 0, ${trailFade.toFixed(3)})`;
    ctx.fillRect(0, 0, SIM_W, SIM_H);
    drawStreakParticles(ctx, sim.particles, color1, color2, 0.85, 0.9, sizeScale);
  },
};
