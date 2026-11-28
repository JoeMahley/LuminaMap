/**
 * Animation: Holiday — Bouncing Ornaments
 * Glossy festive Christmas baubles with gold trim tumble, bounce, and spark off edges.
 */

import {
  SIM_W,
  SIM_H,
  SCALE_X,
  SCALE_Y,
  closestPointOnSegment,
  findSafeSpawn,
  isPointInObstacle,
  emitSparks,
  syncParticleCount,
} from './utils.js';

function spawn(sim, world) {
  const { x, y } = findSafeSpawn(sim.rand, world, 'anywhere');
  return {
    x, y, px: x, py: y,
    vx: (sim.rand() - 0.5) * 200,
    vy: -40 - sim.rand() * 120,
    r: 12 + sim.rand() * 12,
    hueMix: sim.rand(),
    paletteIdx: Math.floor(sim.rand() * 3),
    spin: sim.rand() * Math.PI * 2,
    vSpin: (sim.rand() - 0.5) * 4.5,
  };
}

export default {
  id: 'physics_holiday_ornaments',
  name: 'Holiday: Bouncing Ornaments',
  description: 'Glossy festive baubles tumble & spark off upper window frames',
  params: [
    { key: 'speed', label: 'Sim Speed', min: 0.1, max: 2.5, step: 0.05 },
    { key: 'param1', label: 'Ornament Qty', min: 0.05, max: 1.0, step: 0.01 },
    { key: 'param2', label: 'Bounce & Glint', min: 0.05, max: 1.0, step: 0.01 },
  ],

  step(sim, world, dt, { param1, param2, gravityScale = 1, bounceScale = 1 }) {
    const targetCount = Math.round(10 + param1 * 36);
    syncParticleCount(sim, world, targetCount, spawn);

    const gravity = 440 * gravityScale;
    const { gx, gy } = world.gravityDir;
    const { sx, sy } = world.sideDir;
    const restitution = Math.min(1.12, (0.72 + param2 * 0.24) * bounceScale);
    const b = world.ownerBounds;
    const segs = world.segments;

    for (let i = 0; i < sim.particles.length; i++) {
      const p = sim.particles[i];
      p.px = p.x;
      p.py = p.y;
      p.vx += gx * gravity * dt;
      p.vy += gy * gravity * dt;
      p.spin += (p.vSpin || 1) * dt;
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
            p.vSpin = (p.vx * sx + p.vy * sy) * 0.025 + (sim.rand() - 0.5) * 3;
            if (Math.hypot(p.vx, p.vy) < 165) {
              const upKick = 195 + sim.rand() * 135;
              const sideKick = (sim.rand() - 0.5) * 165;
              p.vx += -gx * upKick + sx * sideKick;
              p.vy += -gy * upKick + sy * sideKick;
            }
            emitSparks(sim, hit.cx, hit.cy, hit.nx, hit.ny, p.hueMix, seg.isObstacle ? 6 : 3, 0.85, 0.55);
            p.x = hit.cx + hit.nx * (hitRadius + 0.5);
            p.y = hit.cy + hit.ny * (hitRadius + 0.5);
            collided = true;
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
    const trailFade = Math.max(0.05, Math.min(0.95, (0.42 + (1 - param2) * 0.35) / Math.max(0.25, trailScale)));
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = `rgba(0, 0, 0, ${trailFade.toFixed(3)})`;
    ctx.fillRect(0, 0, SIM_W, SIM_H);

    for (let i = 0; i < sim.particles.length; i++) {
      const p = sim.particles[i];
      const x1 = p.x * SCALE_X;
      const y1 = p.y * SCALE_Y;
      const rad = p.r * SCALE_X * sizeScale;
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
  },
};
