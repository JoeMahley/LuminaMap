/**
 * Animation: Holiday — Festive Fireworks
 * Rockets launch upward and burst into shimmering embers that bounce off upper ledges.
 */

import {
  SIM_W,
  SIM_H,
  closestPointOnSegment,
  findSafeSpawn,
  isPointInObstacle,
  drawStreakParticles,
  syncParticleCount,
} from './utils.js';

function spawn(sim, world) {
  const { x, y } = findSafeSpawn(sim.rand, world, 'bottom');
  const { gx, gy } = world.gravityDir;
  const { sx, sy } = world.sideDir;
  const launchSpd = 340 + sim.rand() * 260;
  const sideSpd = (sim.rand() - 0.5) * 110;
  const span = Math.max(60, world.gravMax - world.gravMin);
  return {
    x, y, px: x, py: y,
    vx: -gx * launchSpd + sx * sideSpd,
    vy: -gy * launchSpd + sy * sideSpd,
    r: 4.5 + sim.rand() * 2.5,
    hueMix: sim.rand(),
    burstProj: world.gravMin + span * (0.15 + sim.rand() * 0.45),
  };
}

function emitBurst(sim, x, y, colorMix, count = 24) {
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

export default {
  id: 'physics_holiday_fireworks',
  name: 'Holiday: Festive Fireworks',
  description: 'Rockets burst into glowing embers that bounce off upper ledges',
  params: [
    { key: 'speed', label: 'Launch Speed', min: 0.1, max: 2.5, step: 0.05 },
    { key: 'param1', label: 'Burst Density', min: 0.05, max: 1.0, step: 0.01 },
    { key: 'param2', label: 'Ember Trail', min: 0.05, max: 1.0, step: 0.01 },
  ],

  step(sim, world, dt, { param1, gravityScale = 1 }) {
    const targetCount = Math.round(3 + param1 * 11);
    syncParticleCount(sim, world, targetCount, spawn);

    const b = world.ownerBounds;
    const segs = world.segments;
    const { gx, gy } = world.gravityDir;

    for (let i = 0; i < sim.particles.length; i++) {
      const p = sim.particles[i];
      p.px = p.x;
      p.py = p.y;
      p.vx += gx * 230 * gravityScale * dt;
      p.vy += gy * 230 * gravityScale * dt;

      const vDown = p.vx * gx + p.vy * gy;
      const proj = p.x * gx + p.y * gy;
      if (vDown >= -25 || proj <= p.burstProj) {
        emitBurst(sim, p.x, p.y, p.hueMix, Math.round(14 + param1 * 22));
        sim.particles[i] = spawn(sim, world);
        continue;
      }

      p.x += p.vx * dt;
      p.y += p.vy * dt;

      let burst = false;
      const hitRadius = p.r + 3.0;
      for (let sIdx = 0; sIdx < segs.length; sIdx++) {
        const seg = segs[sIdx];
        const hit = closestPointOnSegment(p.x, p.y, seg.ax, seg.ay, seg.bx, seg.by);
        if (hit.dist < hitRadius && p.vx * hit.nx + p.vy * hit.ny < 0) {
          emitBurst(sim, hit.cx + hit.nx * 6, hit.cy + hit.ny * 6, p.hueMix, Math.round(14 + param1 * 20));
          sim.particles[i] = spawn(sim, world);
          burst = true;
          break;
        }
      }
      if (burst) continue;

      const out = p.x < b.minX - 45 || p.x > b.maxX + 45 || p.y < b.minY - 45 || p.y > b.maxY + 45;
      if (out || isPointInObstacle(p.x, p.y, world)) {
        sim.particles[i] = spawn(sim, world);
      }
    }
  },

  render(sim, world, ctx, { color1, color2, param2, sizeScale = 1, trailScale = 1 }) {
    const trailFade = Math.max(0.02, Math.min(0.8, (0.08 + (1 - param2) * 0.2) / Math.max(0.25, trailScale)));
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = `rgba(0, 0, 0, ${trailFade.toFixed(3)})`;
    ctx.fillRect(0, 0, SIM_W, SIM_H);
    drawStreakParticles(ctx, sim.particles, color1, color2, 0.72, 1.05, sizeScale);
  },
};
