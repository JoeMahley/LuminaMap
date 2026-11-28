/**
 * Animation: Gingerbread — Candy Canes & Frosted Star Cookies
 * Striped candy canes & iced gingerbread star cookies bounce under a scalloped icing swag.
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
  const kind = sim.rand() > 0.45 ? 'star' : 'cane';
  return {
    x, y, px: x, py: y,
    vx: (sim.rand() - 0.5) * 185,
    vy: -50 - sim.rand() * 110,
    r: kind === 'cane' ? 18 + sim.rand() * 8 : 14 + sim.rand() * 8,
    kind,
    hueMix: sim.rand(),
    spin: sim.rand() * Math.PI * 2,
    vSpin: (sim.rand() - 0.5) * 4.2,
  };
}

function drawTreat(ctx, p, color1, color2) {
  const x = p.x * SCALE_X;
  const y = p.y * SCALE_Y;
  const rad = p.r * SCALE_X;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(p.spin || 0);

  if (p.kind === 'cane') {
    ctx.lineCap = 'round';
    ctx.lineWidth = Math.max(3, rad * 0.36);
    ctx.strokeStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(-rad * 0.2, rad * 0.85);
    ctx.lineTo(-rad * 0.2, -rad * 0.35);
    ctx.arc(rad * 0.22, -rad * 0.35, rad * 0.42, Math.PI, 0, false);
    ctx.stroke();

    ctx.strokeStyle = color2 || '#ef4444';
    ctx.setLineDash([rad * 0.36, rad * 0.34]);
    ctx.beginPath();
    ctx.moveTo(-rad * 0.2, rad * 0.85);
    ctx.lineTo(-rad * 0.2, -rad * 0.35);
    ctx.arc(rad * 0.22, -rad * 0.35, rad * 0.42, Math.PI, 0, false);
    ctx.stroke();
    ctx.setLineDash([]);
  } else {
    ctx.beginPath();
    const spikes = 5;
    for (let i = 0; i < spikes * 2; i++) {
      const r = i % 2 === 0 ? rad : rad * 0.48;
      const a = (i * Math.PI) / spikes - Math.PI / 2;
      const px = Math.cos(a) * r;
      const py = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = color1 || '#b45309';
    ctx.fill();
    ctx.strokeStyle = '#fff8ef';
    ctx.lineWidth = Math.max(1.5, rad * 0.16);
    ctx.stroke();
    ctx.fillStyle = color2 || '#ef4444';
    ctx.beginPath();
    ctx.arc(0, 0, rad * 0.22, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export default {
  id: 'physics_gingerbread_crumbs',
  name: 'Gingerbread: Canes & Cookies',
  description: 'Bouncing candy canes & frosted star cookies under scalloped icing drips',
  params: [
    { key: 'speed', label: 'Sim Speed', min: 0.1, max: 2.5, step: 0.05 },
    { key: 'param1', label: 'Treat Count', min: 0.05, max: 1.0, step: 0.01 },
    { key: 'param2', label: 'Icing Swag', min: 0.05, max: 1.0, step: 0.01 },
  ],

  step(sim, world, dt, { param1, param2, gravityScale = 1, bounceScale = 1 }) {
    const targetCount = Math.round(10 + param1 * 30);
    syncParticleCount(sim, world, targetCount, spawn);

    const gravity = 360 * gravityScale;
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
            emitSparks(sim, hit.cx, hit.cy, hit.nx, hit.ny, p.hueMix, seg.isObstacle ? 6 : 3, 0.85, 0.55, '#fef08a');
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
    const fade = Math.max(0.06, Math.min(0.95, 0.34 / Math.max(0.25, trailScale)));
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = `rgba(34, 15, 6, ${fade.toFixed(3)})`;
    ctx.fillRect(0, 0, SIM_W, SIM_H);

    // Animated scalloped royal icing swag hugging ALL true ceiling edges (works on sloped gables & perspective boxes!)
    const { gx, gy } = world.gravityDir;
    ctx.fillStyle = '#fff8ef';
    for (const edge of world.ceilingEdges || []) {
      const steps = Math.max(8, Math.round(edge.len / 24));
      ctx.beginPath();
      ctx.moveTo(edge.ax * SCALE_X, edge.ay * SCALE_Y);
      for (let s = 0; s <= steps; s++) {
        const t = s / steps;
        const ex = (edge.ax + (edge.bx - edge.ax) * t) * SCALE_X;
        const ey = (edge.ay + (edge.by - edge.ay) * t) * SCALE_Y;
        const drip = (7 + Math.sin(t * 22 + sim.elapsedSec * 1.4) * 4.5 + Math.cos(t * 41) * 3.5 * (0.4 + param2)) * sizeScale;
        ctx.lineTo(ex + gx * drip, ey + gy * drip);
      }
      ctx.lineTo(edge.bx * SCALE_X, edge.by * SCALE_Y);
      ctx.closePath();
      ctx.fill();
    }

    for (const p of sim.particles) {
      drawTreat(ctx, { ...p, r: p.r * sizeScale }, color1, color2);
    }
  },
};
