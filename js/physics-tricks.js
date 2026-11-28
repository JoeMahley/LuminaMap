/**
 * LuminaMap — Architectural Physics Animation Orchestrator
 * Delegates per-animation logic to modular files inside js/animations/.
 */

import { PHYSICS_ANIMATION_MAP } from './animations/index.js';
import {
  SIM_W,
  SIM_H,
  seededRand,
  buildCollisionWorld,
  stepSparks,
  drawSparks,
} from './animations/utils.js';

export class ArchitecturalPhysicsManager {
  constructor() {
    this.sims = new Map();
  }

  reset() {
    this.sims.clear();
  }

  _getOrCreateSim(key, anim, world) {
    let sim = this.sims.get(key);
    if (sim) {
      if (sim.worldSig !== world.sig) {
        sim.worldSig = world.sig;
        if (typeof anim.onWorldChange === 'function') {
          anim.onWorldChange(sim, world);
        }
      }
      return sim;
    }

    const canvas = document.createElement('canvas');
    canvas.width = SIM_W;
    canvas.height = SIM_H;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, SIM_W, SIM_H);

    let hash = 1337;
    for (let i = 0; i < key.length; i++) {
      hash = ((hash << 5) - hash + key.charCodeAt(i)) | 0;
    }

    sim = {
      key,
      mode: anim.id,
      worldSig: world.sig,
      canvas,
      ctx,
      rand: seededRand(Math.abs(hash) + 42),
      particles: [],
      sparks: [],
      lastTimeMs: 0,
      elapsedSec: 0,
    };

    if (typeof anim.init === 'function') {
      anim.init(sim, world);
    }

    this.sims.set(key, sim);
    return sim;
  }

  stepAndRender(state, surface, appearance, nowMs) {
    const mode = appearance.shaderId;
    const anim = PHYSICS_ANIMATION_MAP.get(mode);
    if (!anim) {
      const fallback = document.createElement('canvas');
      fallback.width = 16;
      fallback.height = 16;
      return fallback;
    }

    const su = appearance.shaderUniforms || {};
    const cv = su.customVars || {};
    const gravityMode = cv.gravityMode === 'top_edge' ? 'top_edge' : 'screen';

    const key = `${surface.id}_${mode}`;
    const world = buildCollisionWorld(state, surface, gravityMode);
    const sim = this._getOrCreateSim(key, anim, world);

    if (!sim.lastTimeMs) sim.lastTimeMs = nowMs;
    const rawDt = Math.min(0.05, Math.max(0.001, (nowMs - sim.lastTimeMs) * 0.001));
    sim.lastTimeMs = nowMs;

    const speedMult = Math.max(0.05, Math.abs(su.speed ?? 1.0));
    const dt = rawDt * speedMult;
    sim.elapsedSec += dt;

    const opts = {
      nowMs,
      speed: speedMult,
      param1: su.param1 ?? 0.5,
      param2: su.param2 ?? 0.6,
      color1: su.color1 || '#00f0ff',
      color2: su.color2 || '#ff2a85',
      gravityMode,
      gravityScale: cv.gravityScale ?? 1.0,
      bounceScale: cv.bounceScale ?? 1.0,
      sizeScale: cv.sizeScale ?? 1.0,
      trailScale: cv.trailScale ?? 1.0,
      sparkScale: cv.sparkScale ?? 1.0,
      windScale: cv.windScale ?? 1.0,
    };

    sim.activeOpts = opts;
    anim.step(sim, world, dt, opts);
    stepSparks(sim, world, dt, opts);
    anim.render(sim, world, sim.ctx, opts);
    drawSparks(sim.ctx, sim, opts.color1, opts.color2, opts);

    return sim.canvas;
  }
}
