/**
 * Animation: Gingerbread — Piping Bag Frosting
 * Animated pastry piping bag traces the surface perimeter and upper window frames,
 * squeezing scalloped royal icing ribbons with oozing icing drips and bouncing rainbow sprinkles.
 */

import {
  SIM_W,
  SIM_H,
  SCALE_X,
  SCALE_Y,
  closestPointOnSegment,
  sampleLoopAt,
  findSafeSpawn,
  emitSparks,
  syncParticleCount,
} from './utils.js';

const SPRINKLE_COLORS = ['#ff3b6b', '#22c55e', '#facc15', '#38bdf8', '#ffffff', '#f97316'];

function spawn(sim, world) {
  const { x, y } = findSafeSpawn(sim.rand, world, 'top');
  const { gx, gy } = world.gravityDir;
  const { sx, sy } = world.sideDir;
  const downSpd = 75 + sim.rand() * 135;
  const sideSpd = (sim.rand() - 0.5) * 85;
  return {
    x, y, px: x, py: y,
    vx: gx * downSpd + sx * sideSpd,
    vy: gy * downSpd + sy * sideSpd,
    r: 4.0 + sim.rand() * 2.5,
    len: 8 + sim.rand() * 6,
    color: SPRINKLE_COLORS[Math.floor(sim.rand() * SPRINKLE_COLORS.length)],
    spin: sim.rand() * Math.PI * 2,
    vSpin: (sim.rand() - 0.5) * 8,
    bounces: 0,
  };
}

function drawPipingBagNozzle(ctx, sample, color1, color2) {
  const x = sample.x * SCALE_X;
  const y = sample.y * SCALE_Y;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.62);

  // Fluted metallic piping tip
  ctx.fillStyle = '#e2e8f0';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(-5, -13);
  ctx.lineTo(5, -13);
  ctx.closePath();
  ctx.fill();

  // Glossy pastry cone bag
  const bagGrad = ctx.createLinearGradient(-14, -46, 14, -12);
  bagGrad.addColorStop(0, color2 || '#ff4d88');
  bagGrad.addColorStop(0.5, '#ffffff');
  bagGrad.addColorStop(1, color1 || '#fff8ef');
  ctx.fillStyle = bagGrad;
  ctx.beginPath();
  ctx.moveTo(-5, -13);
  ctx.lineTo(-15, -48);
  ctx.quadraticCurveTo(0, -56, 15, -48);
  ctx.lineTo(5, -13);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(0, 0, 3.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export default {
  id: 'physics_gingerbread_frosting',
  name: 'Gingerbread: Piping Frosting',
  description: 'Animated piping bag frosts edges & upper windows with dripping icing & sprinkles',
  params: [
    { key: 'speed', label: 'Piping Speed', min: 0.1, max: 2.5, step: 0.05 },
    { key: 'param1', label: 'Sprinkle Qty', min: 0.05, max: 1.0, step: 0.01 },
    { key: 'param2', label: 'Icing & Drips', min: 0.05, max: 1.0, step: 0.01 },
  ],

  init(sim, world) {
    const frostCanvas = document.createElement('canvas');
    frostCanvas.width = SIM_W;
    frostCanvas.height = SIM_H;
    sim.frostCanvas = frostCanvas;
    sim.frostCtx = frostCanvas.getContext('2d');
    sim.pipeProgress = 0;
    sim.pipeLoopIdx = 0;
    sim.dripTimer = 0;
    sim.drips = [];
    sim.stuckSprinkles = [];
    sim.nozzlePos = { x: world.ownerBounds.minX, y: world.ownerBounds.minY, tx: 1, ty: 0 };
  },

  onWorldChange(sim) {
    if (sim.frostCtx) {
      sim.frostCtx.clearRect(0, 0, SIM_W, SIM_H);
      sim.pipeProgress = 0;
      sim.stuckSprinkles.length = 0;
      sim.drips.length = 0;
    }
  },

  step(sim, world, dt, { param1, param2, color1, color2, gravityScale = 1, bounceScale = 1, sizeScale = 1 }) {
    const targetCount = Math.round(25 + param1 * 90);
    syncParticleCount(sim, world, targetCount, spawn);

    // 1. Advance animated frosting piping bag around perimeter & upper windows
    const loops = [world.ownerPoly, ...world.obstaclePolys];
    const loopCount = loops.length;
    const pipeSpeed = 0.085 + param1 * 0.11;
    const prevT = sim.pipeProgress;
    sim.pipeProgress += dt * pipeSpeed;
    const activeLoop = loops[sim.pipeLoopIdx % loopCount];
    const fCtx = sim.frostCtx;
    const icingWidth = (7 + param2 * 8) * sizeScale;

    for (let s = 1; s <= 6; s++) {
      const t = prevT + ((sim.pipeProgress - prevT) * s) / 6;
      const sample = sampleLoopAt(activeLoop, t);
      sim.nozzlePos = sample;

      const fx = sample.x * SCALE_X;
      const fy = sample.y * SCALE_Y;
      const ruffle = Math.sin(t * 170) * (icingWidth * 0.24);
      const rx = fx + -sample.ty * ruffle;
      const ry = fy + sample.tx * ruffle;

      fCtx.fillStyle = 'rgba(72, 32, 10, 0.28)';
      fCtx.beginPath();
      fCtx.arc(rx + 1.5, ry + 2.5, icingWidth * 0.62, 0, Math.PI * 2);
      fCtx.fill();

      const grad = fCtx.createRadialGradient(rx - icingWidth * 0.22, ry - icingWidth * 0.22, 0.6, rx, ry, icingWidth * 0.65);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.58, color1 || '#fff8ef');
      grad.addColorStop(1, color2 || '#f9a8d4');
      fCtx.fillStyle = grad;
      fCtx.beginPath();
      fCtx.arc(rx, ry, icingWidth * 0.62, 0, Math.PI * 2);
      fCtx.fill();

      if (Math.floor(t * 48) !== Math.floor((t - 0.004) * 48) && sim.rand() < 0.35) {
        fCtx.fillStyle = color2 || '#ff4d88';
        fCtx.beginPath();
        fCtx.arc(rx, ry, icingWidth * 0.24, 0, Math.PI * 2);
        fCtx.fill();
      }
    }

    const { gx, gy } = world.gravityDir;
    const { sx, sy } = world.sideDir;

    sim.dripTimer += dt;
    if (sim.dripTimer > Math.max(0.08, 0.32 - param2 * 0.22) && sim.drips.length < 40) {
      sim.dripTimer = 0;
      const dDown = 18 + sim.rand() * 35;
      const dSide = (sim.rand() - 0.5) * 18;
      sim.drips.push({
        x: sim.nozzlePos.x + gx * 4,
        y: sim.nozzlePos.y + gy * 4,
        vx: gx * dDown + sx * dSide,
        vy: gy * dDown + sy * dSide,
        r: 4.5 + param2 * 4.5,
        life: 2.2 + sim.rand() * 1.4,
      });
    }

    if (sim.pipeProgress >= 1.0) {
      sim.pipeProgress = 0;
      sim.pipeLoopIdx = (sim.pipeLoopIdx + 1) % loopCount;
      if (sim.pipeLoopIdx === 0) {
        fCtx.globalCompositeOperation = 'destination-out';
        fCtx.fillStyle = 'rgba(0, 0, 0, 0.18)';
        fCtx.fillRect(0, 0, SIM_W, SIM_H);
        fCtx.globalCompositeOperation = 'source-over';
      }
    }

    // 2. Step oozing icing drips along active gravity vector
    const segs = world.segments;
    for (let i = sim.drips.length - 1; i >= 0; i--) {
      const d = sim.drips[i];
      d.vx += gx * 260 * gravityScale * dt;
      d.vy += gy * 260 * gravityScale * dt;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.life -= dt;

      if (d.life > 1.8) {
        fCtx.fillStyle = color1 || '#fff8ef';
        fCtx.beginPath();
        fCtx.arc(d.x * SCALE_X, d.y * SCALE_Y, d.r * SCALE_X * 0.55, 0, Math.PI * 2);
        fCtx.fill();
      }

      for (let sIdx = 0; sIdx < segs.length; sIdx++) {
        const seg = segs[sIdx];
        const hit = closestPointOnSegment(d.x, d.y, seg.ax, seg.ay, seg.bx, seg.by);
        if (hit.dist < d.r + 3 && d.vy * hit.ny + d.vx * hit.nx < 0) {
          fCtx.fillStyle = color1 || '#fff8ef';
          fCtx.beginPath();
          fCtx.ellipse(hit.cx * SCALE_X, hit.cy * SCALE_Y, d.r * SCALE_X * 1.2, d.r * SCALE_X * 0.65, 0, 0, Math.PI * 2);
          fCtx.fill();
          emitSparks(sim, hit.cx, hit.cy, hit.nx, hit.ny, 0.2, 4, 0.65, 0.5, color1 || '#fff8ef');
          d.life = 0;
          break;
        }
      }

      if (d.life <= 0 || d.x * gx + d.y * gy > world.gravMax + 30) {
        sim.drips.splice(i, 1);
      }
    }

    // 3. Step tumbling rainbow sprinkles that bounce & stick to frosted ledges
    const b = world.ownerBounds;
    const restitution = Math.min(1.1, (0.45 + param2 * 0.3) * bounceScale);
    for (let i = 0; i < sim.particles.length; i++) {
      const p = sim.particles[i];
      p.px = p.x;
      p.py = p.y;
      p.vx += gx * 310 * gravityScale * dt;
      p.vy += gy * 310 * gravityScale * dt;
      p.spin += (p.vSpin || 1) * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;

      const hitRadius = p.r + 3.0;
      let stuck = false;
      for (let sIdx = 0; sIdx < segs.length; sIdx++) {
        const seg = segs[sIdx];
        const hit = closestPointOnSegment(p.x, p.y, seg.ax, seg.ay, seg.bx, seg.by);
        if (hit.dist < hitRadius) {
          const vn = p.vx * hit.nx + p.vy * hit.ny;
          if (vn < 0) {
            const upDot = -(hit.nx * gx + hit.ny * gy);
            p.vx -= (1 + restitution) * vn * hit.nx;
            p.vy -= (1 + restitution) * vn * hit.ny;
            p.bounces = (p.bounces || 0) + 1;
            p.vSpin = (sim.rand() - 0.5) * 12;
            if (p.bounces >= 2 || (seg.isObstacle && upDot > 0.4 && sim.rand() < 0.45)) {
              if (sim.stuckSprinkles.length < 220) {
                sim.stuckSprinkles.push(1);
                fCtx.save();
                fCtx.translate(hit.cx * SCALE_X, hit.cy * SCALE_Y);
                fCtx.rotate(p.spin);
                fCtx.strokeStyle = p.color;
                fCtx.lineCap = 'round';
                fCtx.lineWidth = 2.6;
                fCtx.beginPath();
                fCtx.moveTo(-3.5, 0);
                fCtx.lineTo(3.5, 0);
                fCtx.stroke();
                fCtx.restore();
              }
              sim.particles[i] = spawn(sim, world);
              stuck = true;
              break;
            }
            p.x = hit.cx + hit.nx * (hitRadius + 0.5);
            p.y = hit.cy + hit.ny * (hitRadius + 0.5);
          }
        }
      }
      if (stuck) continue;

      const proj = p.x * gx + p.y * gy;
      const out = p.x < b.minX - 45 || p.x > b.maxX + 45 || p.y < b.minY - 45 || p.y > b.maxY + 45;
      if (out || proj > world.gravMax - 6) {
        sim.particles[i] = spawn(sim, world);
      }
    }
  },

  render(sim, world, ctx, { color1, color2 }) {
    ctx.globalCompositeOperation = 'source-over';
    const bgGrad = ctx.createLinearGradient(0, 0, 0, SIM_H);
    bgGrad.addColorStop(0, '#4a2511');
    bgGrad.addColorStop(0.5, '#6b3416');
    bgGrad.addColorStop(1, '#3b1c0c');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, SIM_W, SIM_H);

    // Subtle gingerbread wafer diamond lattice
    ctx.strokeStyle = 'rgba(255, 200, 130, 0.08)';
    ctx.lineWidth = 1;
    for (let gx = -SIM_H; gx < SIM_W + SIM_H; gx += 28) {
      ctx.beginPath();
      ctx.moveTo(gx, 0);
      ctx.lineTo(gx + SIM_H, SIM_H);
      ctx.moveTo(gx + SIM_H, 0);
      ctx.lineTo(gx, SIM_H);
      ctx.stroke();
    }

    ctx.drawImage(sim.frostCanvas, 0, 0);

    for (const d of sim.drips) {
      const dx = d.x * SCALE_X;
      const dy = d.y * SCALE_Y;
      const dr = d.r * SCALE_X;
      ctx.fillStyle = color1 || '#fff8ef';
      ctx.beginPath();
      ctx.ellipse(dx, dy, dr * 0.72, dr * 1.25, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(dx - dr * 0.2, dy - dr * 0.3, dr * 0.22, 0, Math.PI * 2);
      ctx.fill();
    }

    for (const p of sim.particles) {
      ctx.save();
      ctx.translate(p.x * SCALE_X, p.y * SCALE_Y);
      ctx.rotate(p.spin || 0);
      ctx.strokeStyle = p.color;
      ctx.lineCap = 'round';
      ctx.lineWidth = 3.0;
      ctx.beginPath();
      ctx.moveTo(-p.len * 0.35, 0);
      ctx.lineTo(p.len * 0.35, 0);
      ctx.stroke();
      ctx.restore();
    }

    drawPipingBagNozzle(ctx, sim.nozzlePos, color1, color2);
  },
};
