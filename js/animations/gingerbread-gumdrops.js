/**
 * Animation: Gingerbread — Gumdrops & Peppermints
 * Squishy sugar-dusted gumdrops (with jelly squash-and-stretch) & spinning peppermint swirls.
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

const GUMDROP_COLORS = ['#ef4444', '#22c55e', '#f59e0b', '#ec4899', '#a855f7', '#06b6d4'];

function spawn(sim, world) {
  const { x, y } = findSafeSpawn(sim.rand, world, 'top');
  const { gx, gy } = world.gravityDir;
  const { sx, sy } = world.sideDir;
  const isPeppermint = sim.rand() > 0.55;
  const downSpd = 30 + sim.rand() * 90;
  const sideSpd = (sim.rand() - 0.5) * 140;
  return {
    x, y, px: x, py: y,
    vx: gx * downSpd + sx * sideSpd,
    vy: gy * downSpd + sy * sideSpd,
    r: isPeppermint ? 14 + sim.rand() * 8 : 11 + sim.rand() * 8,
    isPeppermint,
    color: GUMDROP_COLORS[Math.floor(sim.rand() * GUMDROP_COLORS.length)],
    spin: sim.rand() * Math.PI * 2,
    vSpin: (sim.rand() - 0.5) * 6,
    squash: 0,
  };
}

function drawPeppermint(ctx, x, y, rad, spin, primaryCol) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(spin);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(0, 0, rad, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = primaryCol || '#ef4444';
  for (let k = 0; k < 6; k++) {
    const a0 = (k * Math.PI) / 3;
    const a1 = a0 + Math.PI / 6;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(Math.cos(a0 + 0.35) * rad * 0.65, Math.sin(a0 + 0.35) * rad * 0.65, Math.cos(a0) * rad, Math.sin(a0) * rad);
    ctx.arc(0, 0, rad, a0, a1);
    ctx.quadraticCurveTo(Math.cos(a1 + 0.35) * rad * 0.65, Math.sin(a1 + 0.35) * rad * 0.65, 0, 0);
    ctx.closePath();
    ctx.fill();
  }

  ctx.fillStyle = 'rgba(255,255,255,0.45)';
  ctx.beginPath();
  ctx.ellipse(-rad * 0.28, -rad * 0.3, rad * 0.38, rad * 0.2, -0.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawGumdrop(ctx, x, y, rad, color, squash, spin) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(spin * 0.2);
  ctx.scale(1 + squash * 0.35, 1 - squash * 0.28);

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

  ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
  for (let k = 0; k < 5; k++) {
    const dx = ((k * 17) % 10 - 5) * rad * 0.13;
    const dy = ((k * 23) % 10 - 5) * rad * 0.11;
    ctx.fillRect(dx, dy, 1.5, 1.5);
  }
  ctx.restore();
}

export default {
  id: 'physics_gingerbread_gumdrops',
  name: 'Gingerbread: Gumdrops & Mints',
  description: 'Squishy sugar-dusted gumdrops & spinning peppermints bounce off ledges',
  params: [
    { key: 'speed', label: 'Cascade Spd', min: 0.1, max: 2.5, step: 0.05 },
    { key: 'param1', label: 'Candy Count', min: 0.05, max: 1.0, step: 0.01 },
    { key: 'param2', label: 'Jelly Bounce', min: 0.05, max: 1.0, step: 0.01 },
  ],

  step(sim, world, dt, { param1, param2, gravityScale = 1, bounceScale = 1 }) {
    const targetCount = Math.round(12 + param1 * 36);
    syncParticleCount(sim, world, targetCount, spawn);

    const gravity = 440 * gravityScale;
    const { gx, gy } = world.gravityDir;
    const { sx, sy } = world.sideDir;
    const restitution = Math.min(1.15, (0.72 + param2 * 0.24) * bounceScale);
    const b = world.ownerBounds;
    const segs = world.segments;

    for (let i = 0; i < sim.particles.length; i++) {
      const p = sim.particles[i];
      p.px = p.x;
      p.py = p.y;
      p.vx += gx * gravity * dt;
      p.vy += gy * gravity * dt;
      p.spin += (p.vSpin || 1) * dt;
      if (p.squash > 0) p.squash = Math.max(0, p.squash - dt * 4.5);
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
            const upDot = -(hit.nx * gx + hit.ny * gy);
            p.vx -= (1 + restitution) * vn * hit.nx;
            p.vy -= (1 + restitution) * vn * hit.ny;
            p.squash = 1.0;
            p.vSpin = (p.vx * sx + p.vy * sy) * 0.03 + (sim.rand() - 0.5) * 4;
            emitSparks(sim, hit.cx, hit.cy, hit.nx, hit.ny, 0.5, seg.isObstacle ? 6 : 3, 0.8, 0.5, '#ffffff');
            if (upDot > 0.4 && Math.hypot(p.vx, p.vy) < 175) {
              const upKick = 210 + sim.rand() * 140;
              const sideKick = (sim.rand() - 0.5) * 170;
              p.vx += -gx * upKick + sx * sideKick;
              p.vy += -gy * upKick + sy * sideKick;
            }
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

  render(sim, world, ctx, { color1, sizeScale = 1, trailScale = 1 }) {
    const fade = Math.max(0.06, Math.min(0.95, 0.42 / Math.max(0.25, trailScale)));
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = `rgba(26, 12, 6, ${fade.toFixed(3)})`;
    ctx.fillRect(0, 0, SIM_W, SIM_H);

    for (const p of sim.particles) {
      const x1 = p.x * SCALE_X;
      const y1 = p.y * SCALE_Y;
      const rad = p.r * SCALE_X * sizeScale;
      if (p.isPeppermint) {
        drawPeppermint(ctx, x1, y1, rad, p.spin, color1);
      } else {
        drawGumdrop(ctx, x1, y1, rad, p.color, p.squash || 0, p.spin || 0);
      }
    }
  },
};
