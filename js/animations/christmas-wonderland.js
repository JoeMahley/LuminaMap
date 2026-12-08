/**
 * LuminaMap — Showcase Projection Module: Christmas Wonderland (1080p High-Detail)
 *
 * High-resolution (1920x1080) architecture-aware exterior Christmas light display:
 * - Ultra-fine Fair Isle / Nordic LED tapestry aligned in world space
 * - Lush scalloped evergreen garlands with dual-row chasing fairy & marquee lights
 * - Multi-tier crystalline vector snowflakes fitted cleanly into roof gables
 * - Symmetrical white reindeer silhouettes with rim-glow & trailing stardust
 * - Candy-cane & snowflake-medallion porch columns with 3D cylindrical shading
 * - Warm golden interior window glow with Christmas tree & ornament silhouettes
 * - 600+ fine frost motes, drifting snowflakes, fairy-dust embers & star glints
 * - Full Zoom support (0.25x - 3.0x) to scale patterns smaller/bigger inside boundaries
 */

import { computeQuadInverseHomography, applyMat3, pointInPolygon } from '../warping.js';
import { getPolygonBounds, seededRand } from './utils.js';

const W = 1920;
const H = 1080;

export const CHRISTMAS_PRESETS = {
  classic: {
    id: 'classic',
    name: 'Classic Christmas',
    greenDark: '#022b0f',
    greenMid: '#058c32',
    greenBright: '#12e65c',
    redDark: '#59030e',
    redMid: '#d91429',
    redBright: '#ff2e46',
    white: '#ffffff',
    accent: '#ffd166',
    glow: '#fffae0',
    windowCore: '#fff5d6',
    windowMid: '#ffba49',
    windowEdge: '#5e2404',
    snowColor: '#ffffff',
  },
  winter: {
    id: 'winter',
    name: 'Winter Wonderland',
    greenDark: '#041d3a',
    greenMid: '#0e5ca8',
    greenBright: '#38bdf8',
    redDark: '#172e4d',
    redMid: '#64748b',
    redBright: '#bae6fd',
    white: '#ffffff',
    accent: '#e0f2fe',
    glow: '#e0f7ff',
    windowCore: '#fff7e0',
    windowMid: '#ffd07b',
    windowEdge: '#5c340d',
    snowColor: '#f0f9ff',
  },
  golden: {
    id: 'golden',
    name: 'Golden Christmas',
    greenDark: '#022112',
    greenMid: '#0a6136',
    greenBright: '#16a34a',
    redDark: '#4d0610',
    redMid: '#a81424',
    redBright: '#e11d48',
    white: '#fff8e7',
    accent: '#f7c952',
    glow: '#ffe79e',
    windowCore: '#fff5d6',
    windowMid: '#ffbe4f',
    windowEdge: '#5e2905',
    snowColor: '#fffbeb',
  },
};

export const CHRISTMAS_REGION_ROLES = [
  { id: 'auto', label: 'Auto-Detect (Name & Shape)' },
  { id: 'wall', label: 'Exterior Wall' },
  { id: 'roof', label: 'Main Roof' },
  { id: 'gable', label: 'Roof Gable / Peak' },
  { id: 'eave', label: 'Eave / Fascia / Trim' },
  { id: 'column', label: 'Porch Column' },
  { id: 'window', label: 'Window (Warm Glow)' },
  { id: 'door', label: 'Door / Entryway' },
];

export function createDefaultChristmasConfig() {
  return {
    preset: 'classic',
    regionRole: 'auto',
    intensity: 1.05,
    snowfall: 0.85,
    twinkle: 0.95,
    paused: false,
    layers: {
      tapestry: true,
      garlands: true,
      snowflakes: true,
      reindeer: true,
      snowfall: true,
      sparkles: true,
      windowGlow: true,
    },
  };
}

function mergeConfig(raw) {
  const def = createDefaultChristmasConfig();
  if (!raw || typeof raw !== 'object') return def;
  return {
    preset: CHRISTMAS_PRESETS[raw.preset] ? raw.preset : def.preset,
    regionRole: raw.regionRole || def.regionRole,
    intensity: typeof raw.intensity === 'number' ? raw.intensity : def.intensity,
    snowfall: typeof raw.snowfall === 'number' ? raw.snowfall : def.snowfall,
    twinkle: typeof raw.twinkle === 'number' ? raw.twinkle : def.twinkle,
    paused: Boolean(raw.paused),
    layers: {
      ...def.layers,
      ...(raw.layers && typeof raw.layers === 'object' ? raw.layers : {}),
    },
  };
}

function resolveRegionRole(surface, poly, bounds, cfg) {
  if (cfg.regionRole && cfg.regionRole !== 'auto') {
    return cfg.regionRole;
  }
  const name = (surface?.name || '').toLowerCase();
  if (/gable|peak|dormer|triangle/.test(name)) return 'gable';
  if (/roof|shingle|slope/.test(name)) return 'roof';
  if (/eave|fascia|trim|cornice|gutter|soffit|ridge/.test(name)) return 'eave';
  if (/column|pillar|post/.test(name)) return 'column';
  if (/window|pane|glass/.test(name)) return 'window';
  if (/door|entry/.test(name)) return 'door';
  if (/wall|facade|siding|brick|front|porch/.test(name)) return 'wall';

  const aspect = bounds.w / Math.max(1, bounds.h);
  if (poly.length === 3) return 'gable';
  if (aspect > 3.2 && bounds.h < 150) return 'eave';
  if (aspect < 0.45 && bounds.w < 190) return 'column';

  const topThresh = bounds.minY + bounds.h * 0.25;
  const botThresh = bounds.maxY - bounds.h * 0.25;
  const topPts = poly.filter((p) => p.y <= topThresh);
  const botPts = poly.filter((p) => p.y >= botThresh);
  if (topPts.length >= 1 && botPts.length >= 2) {
    const topSpan = Math.max(...topPts.map((p) => p.x)) - Math.min(...topPts.map((p) => p.x));
    const botSpan = Math.max(...botPts.map((p) => p.x)) - Math.min(...botPts.map((p) => p.x));
    if (topSpan < botSpan * 0.35 && bounds.h > 80) return 'gable';
  }
  if (bounds.minY + bounds.h * 0.5 < 340 && bounds.w > 280) return 'roof';
  return 'wall';
}

function tracePolyPath(ctx, poly) {
  if (!poly || poly.length < 3) return;
  ctx.beginPath();
  ctx.moveTo(poly[0].x, poly[0].y);
  for (let i = 1; i < poly.length; i++) {
    ctx.lineTo(poly[i].x, poly[i].y);
  }
  ctx.closePath();
}

function isBoxClearInPoly(cx, cy, halfW, halfH, ownerPoly, obstaclePolys) {
  const samples = [
    [cx, cy],
    [cx - halfW, cy - halfH],
    [cx + halfW, cy - halfH],
    [cx + halfW, cy + halfH],
    [cx - halfW, cy + halfH],
    [cx, cy - halfH],
    [cx, cy + halfH],
    [cx - halfW, cy],
    [cx + halfW, cy],
  ];
  for (let i = 0; i < samples.length; i++) {
    const [sx, sy] = samples[i];
    if (!pointInPolygon(sx, sy, ownerPoly)) return false;
    for (let j = 0; j < obstaclePolys.length; j++) {
      if (pointInPolygon(sx, sy, obstaclePolys[j])) return false;
    }
  }
  return true;
}

/**
 * Build an ultra-fine, crisp 1080p Fair Isle / Nordic Christmas LED tapestry tile.
 */
function buildRectilinearSpace(surface, world, metrics) {
  const ob = world.ownerBounds;
  const shortU = metrics?.shortSpan?.[0] ?? ob.w;
  const shortV = metrics?.shortSpan?.[1] ?? ob.h;
  const longU = metrics?.longSpan?.[0] ?? ob.w;
  const longV = metrics?.longSpan?.[1] ?? ob.h;

  // Physical aspect compensation: ensures circles/snowflakes/reindeer drawn in
  // [0..W, 0..H] project as true undistorted shapes perpendicular to the real wall.
  const physW = Math.max(16, (shortU + longU) * 0.5);
  const physH = Math.max(16, (shortV + longV) * 0.5);
  const sx = W / physW;
  const sy = H / physH;
  const iso = Math.min(sx, sy);
  const compX = sx / iso;
  const compY = sy / iso;

  const rectPoly = [
    { x: 0, y: 0 },
    { x: W, y: 0 },
    { x: W, y: H },
    { x: 0, y: H },
  ];
  const rectBounds = { minX: 0, minY: 0, maxX: W, maxY: H, w: W, h: H };

  let poly = rectPoly;
  const obstacles = [];

  if (world.isRectilinearQuad) {
    // buildCollisionWorld already mapped ownerPoly & obstaclePolys into [0..W, 0..H]
    for (const obs of world.obstaclePolys) {
      obstacles.push(obs);
    }
  } else if (surface?.type === 'quad' && surface.points?.length === 4) {
    const M = computeQuadInverseHomography(surface.points);
    if (M) {
      for (const obs of world.obstaclePolys) {
        const mapped = [];
        let valid = true;
        for (const p of obs) {
          const [s, t, r] = applyMat3(M, p.x, p.y);
          if (r <= 1e-4) {
            valid = false;
            break;
          }
          mapped.push({ x: (s / r) * W, y: (t / r) * H });
        }
        if (valid && mapped.length >= 3) obstacles.push(mapped);
      }
    }
  } else if (surface?.type === 'polygon' && world.ownerPoly?.length >= 3) {
    poly = world.ownerPoly.map((p) => ({
      x: ((p.x - ob.minX) / ob.w) * W,
      y: ((p.y - ob.minY) / ob.h) * H,
    }));
    for (const obs of world.obstaclePolys) {
      obstacles.push(
        obs.map((p) => ({
          x: ((p.x - ob.minX) / ob.w) * W,
          y: ((p.y - ob.minY) / ob.h) * H,
        }))
      );
    }
  }

  return {
    poly,
    bounds: rectBounds,
    obstacles,
    shortU,
    shortV,
    physW,
    physH,
    compX,
    compY,
  };
}

function buildTapestryTile(palette, density, zoom, isRoof, rs) {
  // Short-edge count conservation: base LED counts on the shortest edge span
  const cellPx = Math.max(3.5, (7.5 - density * 3.2) * zoom);
  const cols = 24;
  const rows = isRoof ? 32 : 40;
  const targetCols = Math.max(cols, Math.round(rs.shortU / cellPx / cols) * cols);
  const targetRows = Math.max(rows, Math.round(rs.shortV / cellPx / rows) * rows);

  const pitchX = W / targetCols;
  const pitchY = H / targetRows;
  const tw = Math.max(48, Math.round(cols * pitchX));
  const th = Math.max(48, Math.round(rows * pitchY));
  const cellW = tw / cols;
  const cellH = th / rows;

  const c = document.createElement('canvas');
  c.width = tw;
  c.height = th;
  const g = c.getContext('2d');

  g.fillStyle = '#010302';
  g.fillRect(0, 0, tw, th);

  const ledRx = Math.max(0.9, cellW * 0.34);
  const ledRy = Math.max(0.9, cellH * 0.34);
  const glowRx = Math.max(1.5, cellW * 0.68);
  const glowRy = Math.max(1.5, cellH * 0.68);

  const drawLed = (col, row, hex, strength = 1.0) => {
    const x = (col + 0.5) * cellW;
    const y = (row + 0.5) * cellH;

    g.globalAlpha = 0.28 * strength;
    g.fillStyle = hex;
    g.beginPath();
    g.ellipse(x, y, glowRx, glowRy, 0, 0, Math.PI * 2);
    g.fill();

    g.globalAlpha = 0.94 * strength;
    g.fillStyle = hex;
    g.beginPath();
    g.ellipse(x, y, ledRx, ledRy, 0, 0, Math.PI * 2);
    g.fill();

    if (cellW >= 3.5 && cellH >= 3.5) {
      g.globalAlpha = 0.58 * strength;
      g.fillStyle = '#ffffff';
      g.beginPath();
      g.ellipse(x, y, ledRx * 0.4, ledRy * 0.4, 0, 0, Math.PI * 2);
      g.fill();
    }
  };

  for (let r = 0; r < rows; r++) {
    for (let col = 0; col < cols; col++) {
      const mCol = col % 12;

      if (isRoof) {
        const band = r % 32;
        if (band === 0 || band === 15 || band === 16 || band === 31) {
          const isAlt = (col + r) % 2 === 0;
          drawLed(col, r, isAlt ? palette.white : palette.accent, 0.95);
        } else if (band >= 1 && band <= 14) {
          const sr = band - 2;
          const dr = Math.abs(sr - 5);
          const dc = Math.abs(mCol - 6);
          const isFlake =
            (dr === 0 && dc <= 5) ||
            (dc === 0 && dr <= 5) ||
            (dr === dc && dr <= 4) ||
            (dr === 3 && dc === 1) ||
            (dc === 3 && dr === 1);
          if (isFlake) {
            drawLed(col, r, palette.white, 1.0);
          } else {
            const checker = (col + r) % 2 === 0;
            drawLed(col, r, checker ? palette.redBright : palette.redMid, 0.84);
          }
        } else {
          const er = band - 17;
          const dc = Math.abs(mCol - 6);
          const dr = Math.abs(er - 6);
          if (dc + dr === 5) {
            drawLed(col, r, palette.white, 0.92);
          } else if (dc + dr <= 1) {
            drawLed(col, r, palette.accent, 0.96);
          } else {
            const tex = (col * 3 + r * 5) % 4 === 0;
            drawLed(col, r, tex ? palette.greenBright : palette.greenMid, 0.86);
          }
        }
        continue;
      }

      // Wall / Gable 40-row intricate Fair Isle tapestry
      if (r === 0 || r === 1 || r === 30 || r === 31) {
        const tooth = (col + r) % 2 === 0;
        drawLed(col, r, tooth ? palette.white : palette.redBright, 0.96);
      } else if (r === 14 || r === 15) {
        const chev = (col + r) % 3 === 0;
        drawLed(col, r, chev ? palette.accent : palette.white, 0.95);
      } else if (r >= 16 && r <= 29) {
        const sr = r - 17; // 0..12
        const dr = Math.abs(sr - 6);
        const dc = Math.abs(mCol - 6);
        const isFlake =
          (dr === 0 && dc <= 5) ||
          (dc === 0 && dr <= 5) ||
          (dr === dc && dr <= 4) ||
          (dr === 3 && dc === 1) ||
          (dc === 3 && dr === 1);
        const isHolly = (mCol === 0 || mCol === 11) && (sr === 1 || sr === 11);
        if (isFlake) {
          drawLed(col, r, palette.white, 1.0);
        } else if (isHolly) {
          drawLed(col, r, palette.accent, 0.95);
        } else {
          const shade = (col + r) % 2 === 0 ? palette.redBright : palette.redMid;
          drawLed(col, r, shade, 0.85);
        }
      } else {
        const er = r <= 13 ? r - 2 : r - 32;
        const dc = Math.abs(mCol - 6);
        const dr = Math.abs(er - 5);
        if (dc + dr === 4 && r <= 13) {
          drawLed(col, r, palette.greenBright, 0.95);
        } else if ((dc === 0 && dr === 0) || (dc === 1 && dr === 1 && r <= 13)) {
          drawLed(col, r, palette.white, 0.92);
        } else if (mCol === 0 && (er === 2 || er === 8)) {
          drawLed(col, r, palette.accent, 0.9);
        } else {
          const tex = (col + r * 2) % 3 === 0;
          drawLed(col, r, tex ? palette.greenBright : palette.greenMid, 0.88);
        }
      }
    }
  }

  g.globalAlpha = 1;
  return c;
}

/**
 * Draw an intricate, multi-tier 6-pointed crystalline vector snowflake with filigree & bloom.
 */
function drawDetailedSnowflake(ctx, cx, cy, radius, color, glowColor, rotation = 0, alpha = 1.0, compX = 1, compY = 1) {
  if (radius < 4 || alpha <= 0.01) return;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(compX, compY);
  ctx.rotate(rotation);
  ctx.globalAlpha = alpha;

  // Soft outer radial light bloom
  const bloom = ctx.createRadialGradient(0, 0, radius * 0.06, 0, 0, radius * 1.32);
  bloom.addColorStop(0, glowColor);
  bloom.addColorStop(0.4, 'rgba(255,255,255,0.24)');
  bloom.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = bloom;
  ctx.beginPath();
  ctx.arc(0, 0, radius * 1.32, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const armW = Math.max(1.1, radius * 0.048);

  for (let i = 0; i < 6; i++) {
    ctx.save();
    ctx.rotate((i * Math.PI) / 3);

    // Primary spine
    ctx.lineWidth = armW;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -radius * 0.95);
    ctx.stroke();

    // Outer chevron branches
    ctx.lineWidth = armW * 0.78;
    const y1 = -radius * 0.68;
    const b1 = radius * 0.25;
    ctx.beginPath();
    ctx.moveTo(-b1 * 0.72, y1 - b1 * 0.68);
    ctx.lineTo(0, y1);
    ctx.lineTo(b1 * 0.72, y1 - b1 * 0.68);
    ctx.stroke();

    // Middle chevron branches
    const y2 = -radius * 0.45;
    const b2 = radius * 0.21;
    ctx.beginPath();
    ctx.moveTo(-b2 * 0.75, y2 - b2 * 0.65);
    ctx.lineTo(0, y2);
    ctx.lineTo(b2 * 0.75, y2 - b2 * 0.65);
    ctx.stroke();

    // Fine inner crystal needles
    if (radius >= 18) {
      ctx.lineWidth = armW * 0.55;
      const y3 = -radius * 0.26;
      const b3 = radius * 0.12;
      ctx.beginPath();
      ctx.moveTo(-b3 * 0.75, y3 - b3 * 0.65);
      ctx.lineTo(0, y3);
      ctx.lineTo(b3 * 0.75, y3 - b3 * 0.65);
      ctx.stroke();

      // Pearl dots on outer branch tips
      ctx.beginPath();
      ctx.arc(-b1 * 0.72, y1 - b1 * 0.68, armW * 0.65, 0, Math.PI * 2);
      ctx.arc(b1 * 0.72, y1 - b1 * 0.68, armW * 0.65, 0, Math.PI * 2);
      ctx.fill();
    }

    // Spearhead crystal tip
    ctx.beginPath();
    ctx.moveTo(0, -radius);
    ctx.lineTo(armW * 1.15, -radius * 0.85);
    ctx.lineTo(0, -radius * 0.77);
    ctx.lineTo(-armW * 1.15, -radius * 0.85);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  }

  // Inner hexagonal filigree ring
  if (radius >= 14) {
    ctx.lineWidth = armW * 0.68;
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      const px = Math.sin(a) * radius * 0.24;
      const py = -Math.cos(a) * radius * 0.24;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.stroke();
  }

  // Bright center jewel
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(0, 0, armW * 1.25, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

/**
 * Draw an elegant leaping/prancing reindeer silhouette with branching antlers & rim glow.
 */
function drawReindeerSilhouette(ctx, cx, cy, size, facingRight, color, glowColor, accentColor = '#ffd166', compX = 1, compY = 1) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(compX, compY);
  const s = size / 100;
  ctx.scale(facingRight ? s : -s, s);

  const halo = ctx.createRadialGradient(0, -5, size * 0.08, 0, -5, size * 0.72);
  halo.addColorStop(0, glowColor);
  halo.addColorStop(0.5, 'rgba(255,255,255,0.16)');
  halo.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(0, -5, size * 0.72, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(14, -4);
  ctx.bezierCurveTo(22, -16, 26, -28, 28, -36);
  ctx.lineTo(39, -38);
  ctx.bezierCurveTo(42, -39, 42, -43, 38, -44);
  ctx.lineTo(29, -46);
  ctx.lineTo(24, -52);
  ctx.lineTo(22, -46);
  ctx.bezierCurveTo(18, -34, 12, -22, 4, -15);
  ctx.bezierCurveTo(-8, -14, -22, -16, -30, -13);
  ctx.lineTo(-37, -19);
  ctx.lineTo(-33, -10);
  ctx.bezierCurveTo(-34, -2, -38, 12, -44, 28);
  ctx.lineTo(-40, 30);
  ctx.bezierCurveTo(-33, 16, -28, 6, -24, -1);
  ctx.lineTo(-22, 26);
  ctx.lineTo(-17, 26);
  ctx.bezierCurveTo(-18, 12, -17, 3, -15, -2);
  ctx.bezierCurveTo(-4, 1, 6, 1, 11, -1);
  ctx.lineTo(13, 28);
  ctx.lineTo(18, 28);
  ctx.lineTo(18, 4);
  ctx.bezierCurveTo(24, 8, 30, 12, 35, 19);
  ctx.lineTo(38, 16);
  ctx.bezierCurveTo(32, 7, 25, 2, 18, -2);
  ctx.closePath();
  ctx.fill();

  // Branching antlers
  ctx.strokeStyle = color;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(24, -46);
  ctx.bezierCurveTo(21, -58, 15, -66, 6, -72);
  ctx.moveTo(26, -46);
  ctx.bezierCurveTo(28, -56, 24, -64, 18, -70);
  ctx.moveTo(21, -56);
  ctx.lineTo(29, -59);
  ctx.moveTo(16, -63);
  ctx.lineTo(20, -72);
  ctx.moveTo(12, -67);
  ctx.lineTo(11, -76);
  ctx.moveTo(24, -59);
  ctx.lineTo(31, -64);
  ctx.stroke();

  // Subtle golden collar accent
  ctx.strokeStyle = accentColor;
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.moveTo(13, -15);
  ctx.quadraticCurveTo(20, -10, 23, -15);
  ctx.stroke();

  ctx.restore();
}

function collectGarlandEdges(poly, bounds, role) {
  const edges = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy);
    if (len < 24) continue;

    const midY = (a.y + b.y) * 0.5;
    const absSlope = Math.abs(dy) / Math.max(1, Math.abs(dx));

    if (role === 'eave') {
      if (absSlope < 0.45) edges.push({ a, b, len });
    } else if (role === 'gable') {
      const isBottom = Math.abs(a.y - bounds.maxY) < bounds.h * 0.18 && Math.abs(b.y - bounds.maxY) < bounds.h * 0.18;
      if (!isBottom) edges.push({ a, b, len });
    } else if (role === 'roof') {
      edges.push({ a, b, len });
    } else {
      if (midY <= bounds.minY + bounds.h * 0.35 && absSlope < 0.75) {
        edges.push({ a, b, len });
      }
    }
  }
  return edges;
}

/**
 * Draw lush scalloped pine-bough garlands & collect dense multi-row bulb positions.
 */
function buildGarlands(ctx, edges, palette, density, zoom) {
  const bulbs = [];
  const spacing = Math.max(7, Math.round((13 - density * 4.5) * zoom));
  const boughW = Math.max(8, 18 * zoom);

  for (const edge of edges) {
    const { a, b, len } = edge;
    const tx = (b.x - a.x) / len;
    const ty = (b.y - a.y) / len;
    const nx = -ty;
    const ny = tx;

    // Textured pine-bough swag clusters
    ctx.save();
    ctx.lineCap = 'round';
    ctx.strokeStyle = palette.greenDark;
    ctx.lineWidth = boughW;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();

    ctx.strokeStyle = palette.greenMid;
    ctx.lineWidth = boughW * 0.55;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();

    // Fine pine needle tufts
    const tuftStep = Math.max(6, 10 * zoom);
    ctx.strokeStyle = palette.greenBright;
    ctx.globalAlpha = 0.35;
    ctx.lineWidth = Math.max(1, 1.5 * zoom);
    for (let d = 0; d < len; d += tuftStep) {
      const px = a.x + tx * d;
      const py = a.y + ty * d;
      const side = (Math.floor(d / tuftStep) % 2) * 2 - 1;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(px + (nx * side + tx * 0.4) * boughW * 0.52, py + (ny * side + ty * 0.4) * boughW * 0.52);
      ctx.stroke();
    }
    ctx.restore();

    // Dual-row staggered fairy & marquee bulbs
    const count = Math.max(2, Math.floor(len / spacing));
    for (let i = 0; i <= count; i++) {
      const t = i / count;
      const offset = ((i % 2) * 2 - 1) * (4.2 * zoom);
      bulbs.push({
        x: a.x + (b.x - a.x) * t + nx * offset,
        y: a.y + (b.y - a.y) * t + ny * offset,
        idx: bulbs.length,
        colorType: i % 4, // 0=red, 1=white, 2=accent, 3=red
        isMini: i % 2 === 1,
      });
    }
  }
  return bulbs;
}

function drawCandyCaneColumn(ctx, poly, bounds, palette, density, zoom) {
  ctx.save();
  tracePolyPath(ctx, poly);
  ctx.clip();

  ctx.fillStyle = palette.redDark;
  ctx.fillRect(bounds.minX, bounds.minY, bounds.w, bounds.h);

  const stripeW = Math.max(10, Math.round((34 - density * 14) * zoom));
  const diag = bounds.w + bounds.h;
  ctx.save();
  ctx.translate(bounds.minX, bounds.minY);
  let idx = 0;
  for (let d = -bounds.h; d < diag; d += stripeW) {
    const mod = idx % 4;
    if (mod === 0) ctx.fillStyle = palette.redBright;
    else if (mod === 1) ctx.fillStyle = palette.white;
    else if (mod === 2) ctx.fillStyle = palette.greenMid;
    else ctx.fillStyle = palette.white;

    ctx.beginPath();
    ctx.moveTo(d, 0);
    ctx.lineTo(d + stripeW, 0);
    ctx.lineTo(d + stripeW - bounds.h * 0.75, bounds.h);
    ctx.lineTo(d - bounds.h * 0.75, bounds.h);
    ctx.closePath();
    ctx.fill();
    idx += 1;
  }
  ctx.restore();

  const cyl = ctx.createLinearGradient(bounds.minX, 0, bounds.maxX, 0);
  cyl.addColorStop(0, 'rgba(0, 0, 0, 0.62)');
  cyl.addColorStop(0.28, 'rgba(255, 255, 255, 0.12)');
  cyl.addColorStop(0.5, 'rgba(255, 255, 255, 0.25)');
  cyl.addColorStop(0.72, 'rgba(255, 255, 255, 0.10)');
  cyl.addColorStop(1, 'rgba(0, 0, 0, 0.64)');
  ctx.fillStyle = cyl;
  ctx.fillRect(bounds.minX, bounds.minY, bounds.w, bounds.h);

  const cx = bounds.minX + bounds.w * 0.5;
  const r = Math.min(bounds.w * 0.36, 36 * zoom);
  const stepY = Math.max(55, r * 3.0);
  for (let y = bounds.minY + stepY * 0.6; y < bounds.maxY - r; y += stepY) {
    drawDetailedSnowflake(ctx, cx, y, r, palette.white, palette.glow, 0, 0.94);
  }

  ctx.restore();
}

function drawWarmWindowBase(ctx, poly, bounds, palette) {
  ctx.save();
  tracePolyPath(ctx, poly);
  ctx.clip();

  const cx = bounds.minX + bounds.w * 0.5;
  const cy = bounds.minY + bounds.h * 0.5;
  const rad = Math.max(bounds.w, bounds.h) * 0.75;

  const grad = ctx.createRadialGradient(cx, cy + bounds.h * 0.08, rad * 0.05, cx, cy, rad);
  grad.addColorStop(0, palette.windowCore);
  grad.addColorStop(0.45, palette.windowMid);
  grad.addColorStop(1, palette.windowEdge);
  ctx.fillStyle = grad;
  ctx.fillRect(bounds.minX, bounds.minY, bounds.w, bounds.h);

  // Subtle Christmas tree silhouette with warm ornament dots
  const tx = bounds.minX + bounds.w * 0.35;
  const ty = bounds.maxY;
  const th = bounds.h * 0.68;
  ctx.fillStyle = 'rgba(22, 12, 4, 0.45)';
  ctx.beginPath();
  ctx.moveTo(tx, ty - th);
  ctx.lineTo(tx + bounds.w * 0.18, ty);
  ctx.lineTo(tx - bounds.w * 0.18, ty);
  ctx.closePath();
  ctx.fill();

  for (let i = 0; i < 8; i++) {
    const frac = 0.22 + (i / 8) * 0.68;
    const ox = tx + ((i % 2) * 2 - 1) * bounds.w * 0.08 * frac;
    const oy = ty - th * (1 - frac);
    ctx.fillStyle = i % 2 === 0 ? palette.accent : palette.redBright;
    ctx.beginPath();
    ctx.arc(ox, oy, Math.max(1.8, bounds.w * 0.012), 0, Math.PI * 2);
    ctx.fill();
  }

  // Crisp architectural window mullions
  ctx.strokeStyle = 'rgba(18, 10, 4, 0.78)';
  ctx.lineWidth = Math.max(3, Math.min(bounds.w, bounds.h) * 0.03);
  ctx.beginPath();
  ctx.moveTo(cx, bounds.minY);
  ctx.lineTo(cx, bounds.maxY);
  ctx.moveTo(bounds.minX, cy);
  ctx.lineTo(bounds.maxX, cy);
  ctx.stroke();

  ctx.restore();
}

function drawDoorBase(ctx, poly, bounds, palette) {
  ctx.save();
  tracePolyPath(ctx, poly);
  ctx.clip();

  const cx = bounds.minX + bounds.w * 0.5;
  const cy = bounds.minY + bounds.h * 0.45;
  const rad = Math.max(bounds.w, bounds.h) * 0.75;

  const grad = ctx.createRadialGradient(cx, cy, rad * 0.05, cx, cy, rad);
  grad.addColorStop(0, '#663812');
  grad.addColorStop(0.6, '#2e1706');
  grad.addColorStop(1, '#120903');
  ctx.fillStyle = grad;
  ctx.fillRect(bounds.minX, bounds.minY, bounds.w, bounds.h);

  const wr = Math.min(bounds.w * 0.28, bounds.h * 0.16, 48);
  const wy = bounds.minY + bounds.h * 0.36;
  ctx.strokeStyle = palette.greenMid;
  ctx.lineWidth = wr * 0.44;
  ctx.beginPath();
  ctx.arc(cx, wy, wr, 0, Math.PI * 2);
  ctx.stroke();

  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    ctx.fillStyle = i % 3 === 0 ? palette.redBright : palette.accent;
    ctx.beginPath();
    ctx.arc(cx + Math.cos(a) * wr, wy + Math.sin(a) * wr, 3.0, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

/**
 * Rebuild the cached 1920x1080 architectural base layer whenever geometry, preset, density, zoom, or toggles change.
 */
function rebuildBaseLayer(sim, world, opts) {
  const cfg = mergeConfig(opts.christmas);
  const palette = CHRISTMAS_PRESETS[cfg.preset] || CHRISTMAS_PRESETS.classic;
  const density = opts.param1 ?? 0.68;
  const zoom = Math.max(0.1, Math.min(5.0, opts.uvScale ?? 1.0));
  const rs = buildRectilinearSpace(opts.surface, world, opts.metrics);
  sim.rectSpace = rs;

  const poly = rs.poly;
  const bounds = rs.bounds;
  const role = resolveRegionRole(opts.surface, world.ownerPoly, world.ownerBounds, cfg);

  const bCtx = sim.baseCtx;
  bCtx.clearRect(0, 0, W, H);
  bCtx.fillStyle = '#000000';
  bCtx.fillRect(0, 0, W, H);

  sim.resolvedRole = role;
  sim.garlandBulbs = [];
  sim.heroSnowflakes = [];
  sim.reindeers = [];
  sim.twinkles = [];

  if (!poly || poly.length < 3) return;

  bCtx.save();
  tracePolyPath(bCtx, poly);
  bCtx.clip();

  if (role === 'window') {
    if (cfg.layers.windowGlow) {
      drawWarmWindowBase(bCtx, poly, bounds, palette);
    }
  } else if (role === 'door') {
    if (cfg.layers.windowGlow) {
      drawDoorBase(bCtx, poly, bounds, palette);
    }
  } else if (role === 'column') {
    if (cfg.layers.tapestry) {
      drawCandyCaneColumn(bCtx, poly, bounds, palette, density, zoom);
    }
  } else if (role === 'eave') {
    bCtx.fillStyle = '#020804';
    bCtx.fillRect(bounds.minX, bounds.minY, bounds.w, bounds.h);
    if (cfg.layers.garlands) {
      const edges = collectGarlandEdges(poly, bounds, 'eave');
      sim.garlandBulbs = buildGarlands(bCtx, edges, palette, density, zoom);
    }
  } else {
    if (cfg.layers.tapestry) {
      const tile = buildTapestryTile(palette, density, zoom, role === 'roof', rs);
      const pat = bCtx.createPattern(tile, 'repeat');
      bCtx.fillStyle = pat;
      bCtx.fillRect(bounds.minX, bounds.minY, bounds.w, bounds.h);
    } else {
      bCtx.fillStyle = palette.greenDark;
      bCtx.fillRect(bounds.minX, bounds.minY, bounds.w, bounds.h);
    }

    const baseScale = Math.min(W / Math.max(16, rs.physW), H / Math.max(16, rs.physH));

    if (cfg.layers.snowflakes) {
      if (role === 'gable') {
        const cx = poly.reduce((s, p) => s + p.x, 0) / poly.length;
        const cy = bounds.minY + bounds.h * 0.44;
        const maxR = Math.min(180 * zoom, (bounds.h * 0.28) / Math.max(0.2, rs.compY));
        if (isBoxClearInPoly(cx, cy, maxR * 0.55 * rs.compX, maxR * 0.55 * rs.compY, poly, rs.obstacles)) {
          drawDetailedSnowflake(bCtx, cx, cy, maxR, palette.white, palette.glow, 0, 0.96, rs.compX, rs.compY);
          sim.heroSnowflakes.push({ x: cx, y: cy, r: maxR });
        }
      } else if (role === 'wall') {
        const stepX = Math.max(240, Math.round(380 * zoom));
        const r = Math.min(82 * zoom * baseScale * 0.65, (bounds.h * 0.16) / Math.max(0.2, rs.compY));
        for (let x = bounds.minX + stepX * 0.5; x < bounds.maxX - r; x += stepX) {
          const y = bounds.minY + bounds.h * 0.27;
          if (isBoxClearInPoly(x, y, r * 0.8 * rs.compX, r * 0.8 * rs.compY, poly, rs.obstacles)) {
            drawDetailedSnowflake(bCtx, x, y, r, palette.white, palette.glow, 0, 0.92, rs.compX, rs.compY);
            sim.heroSnowflakes.push({ x, y, r });
          }
        }
      }
    }

    if (cfg.layers.reindeer && role === 'wall' && rs.physW > 180 && rs.physH > 120) {
      const rSize = Math.max(70, Math.min(175 * zoom, (bounds.h * 0.28) / Math.max(0.2, rs.compY)));
      const midX = bounds.minX + bounds.w * 0.5;
      const candidateYs = [bounds.minY + bounds.h * 0.66, bounds.minY + bounds.h * 0.38];
      const offsets = [0.36, 0.22, 0.42];

      for (const frac of offsets) {
        const lx = bounds.minX + bounds.w * (0.5 - frac);
        const rx = bounds.minX + bounds.w * (0.5 + frac);
        for (const cy of candidateYs) {
          if (
            lx < midX - rSize * 0.5 * rs.compX &&
            isBoxClearInPoly(lx, cy, rSize * 0.45 * rs.compX, rSize * 0.42 * rs.compY, poly, rs.obstacles)
          ) {
            drawReindeerSilhouette(bCtx, lx, cy, rSize, true, palette.white, palette.glow, palette.accent, rs.compX, rs.compY);
            sim.reindeers.push({ x: lx, y: cy, size: rSize, facingRight: true });
          }
          if (
            rx > midX + rSize * 0.5 * rs.compX &&
            isBoxClearInPoly(rx, cy, rSize * 0.45 * rs.compX, rSize * 0.42 * rs.compY, poly, rs.obstacles)
          ) {
            drawReindeerSilhouette(bCtx, rx, cy, rSize, false, palette.white, palette.glow, palette.accent, rs.compX, rs.compY);
            sim.reindeers.push({ x: rx, y: cy, size: rSize, facingRight: false });
          }
          if (sim.reindeers.length >= 4) break;
        }
        if (sim.reindeers.length >= 2) break;
      }
    }

    if (cfg.layers.garlands) {
      const edges = collectGarlandEdges(poly, bounds, role);
      sim.garlandBulbs = buildGarlands(bCtx, edges, palette, density, zoom);
    }
  }

  bCtx.restore();

  const rng = seededRand(Math.round(world.ownerBounds.minX * 13 + world.ownerBounds.minY * 7 + 91));
  const twinkleCount = Math.min(750, Math.max(90, Math.round(450 * (0.65 + density * 0.8))));
  for (let i = 0; i < twinkleCount * 2 && sim.twinkles.length < twinkleCount; i++) {
    const tx = bounds.minX + rng() * bounds.w;
    const ty = bounds.minY + rng() * bounds.h;
    if (pointInPolygon(tx, ty, poly)) {
      sim.twinkles.push({
        x: tx,
        y: ty,
        phase: rng() * Math.PI * 2,
        freq: 1.8 + rng() * 4.2,
        size: (1.4 + rng() * 2.6) * Math.min(1.5, Math.max(0.6, zoom)),
        isGlint: rng() < 0.16,
        colorPick: rng(),
      });
    }
  }
}

function initParticles(sim) {
  sim.snowParticles = [];
  sim.dustParticles = [];

  // 420 multi-depth fine snow & frost particles in rectilinear [0..W, 0..H] space
  const snowCount = 420;
  for (let i = 0; i < snowCount; i++) {
    const tier = sim.rand();
    const isCrystal = tier > 0.88;
    const isBokeh = tier > 0.6 && tier <= 0.88;
    sim.snowParticles.push({
      x: sim.rand() * W,
      y: sim.rand() * H,
      vy: isCrystal ? 54 + sim.rand() * 72 : isBokeh ? 36 + sim.rand() * 54 : 24 + sim.rand() * 42,
      vx: (sim.rand() - 0.5) * 32,
      r: isCrystal ? 4.2 + sim.rand() * 3.6 : isBokeh ? 2.6 + sim.rand() * 2.8 : 1.4 + sim.rand() * 2.0,
      swayPhase: sim.rand() * Math.PI * 2,
      swayAmp: 14 + sim.rand() * 28,
      alpha: isCrystal ? 0.68 + sim.rand() * 0.32 : 0.38 + sim.rand() * 0.55,
      isCrystal,
      rot: sim.rand() * Math.PI * 2,
      vRot: (sim.rand() - 0.5) * 1.8,
    });
  }

  // 220 fine rising/drifting fairy-dust sparkle motes
  const dustCount = 220;
  for (let i = 0; i < dustCount; i++) {
    sim.dustParticles.push({
      x: sim.rand() * W,
      y: sim.rand() * H,
      vy: -(14 + sim.rand() * 32),
      vx: (sim.rand() - 0.5) * 24,
      r: 1.4 + sim.rand() * 2.2,
      phase: sim.rand() * Math.PI * 2,
      freq: 2.0 + sim.rand() * 3.5,
      colorPick: sim.rand(),
    });
  }
}

function drawStarGlint(ctx, x, y, r, color, alpha) {
  if (alpha <= 0.02) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;

  ctx.beginPath();
  ctx.moveTo(0, -r * 2.4);
  ctx.quadraticCurveTo(r * 0.14, -r * 0.14, r * 2.4, 0);
  ctx.quadraticCurveTo(r * 0.14, r * 0.14, 0, r * 2.4);
  ctx.quadraticCurveTo(-r * 0.14, r * 0.14, -r * 2.4, 0);
  ctx.quadraticCurveTo(-r * 0.14, -r * 0.14, 0, -r * 2.4);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.42, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export default {
  id: 'christmas_wonderland',
  name: 'Holiday: Christmas Wonderland',
  description: 'Showcase 1080p perspective-warped Christmas display with fine LED tapestry, garlands, snowflakes, reindeer & particles',
  canvasWidth: W,
  canvasHeight: H,
  useProjectiveUv: true,
  allowZeroSpeed: true,
  handlesOwnSparks: true,
  params: [
    { key: 'speed', label: 'Anim Speed', min: 0.0, max: 2.5, step: 0.05 },
    { key: 'param1', label: 'Pattern Density', min: 0.25, max: 1.0, step: 0.01 },
    { key: 'param2', label: 'Brightness', min: 0.25, max: 1.5, step: 0.02 },
  ],

  init(sim) {
    const baseCanvas = document.createElement('canvas');
    baseCanvas.width = W;
    baseCanvas.height = H;
    sim.baseCanvas = baseCanvas;
    sim.baseCtx = baseCanvas.getContext('2d');
    sim.baseSig = '';
    sim.rectSpace = null;
    sim.garlandBulbs = [];
    sim.heroSnowflakes = [];
    sim.reindeers = [];
    sim.twinkles = [];
    sim.snowParticles = [];
    sim.dustParticles = [];
    sim.animTime = 0;
    initParticles(sim);
  },

  onWorldChange(sim) {
    sim.baseSig = '';
    initParticles(sim);
  },

  step(sim, world, dt, opts) {
    const cfg = mergeConfig(opts.christmas);
    const zoomKey = Math.round((opts.uvScale ?? 1.0) * 100);
    const sig = JSON.stringify([
      world.sig,
      cfg.preset,
      cfg.regionRole,
      Math.round((opts.param1 ?? 0.68) * 100),
      zoomKey,
      cfg.layers,
      opts.surface?.name || '',
    ]);

    if (sim.baseSig !== sig) {
      sim.baseSig = sig;
      rebuildBaseLayer(sim, world, opts);
    }

    if (cfg.paused || opts.speed <= 0.001) return;

    sim.animTime += dt;

    // Step fine snowfall & frost motes in rectilinear [0..W, 0..H] space
    if (cfg.layers.snowfall && cfg.snowfall > 0.01) {
      for (let i = 0; i < sim.snowParticles.length; i++) {
        const p = sim.snowParticles[i];
        p.y += p.vy * dt;
        p.x += (p.vx + Math.sin(sim.animTime * 1.4 + p.swayPhase) * p.swayAmp) * dt;
        p.rot += p.vRot * dt;

        if (p.y > H + 12) {
          p.y = -8;
          p.x = sim.rand() * W;
        }
        if (p.x < -16) p.x = W + 12;
        if (p.x > W + 16) p.x = -12;
      }
    }

    // Step fine fairy-dust sparkle motes
    if (cfg.layers.sparkles && cfg.twinkle > 0.01) {
      for (let i = 0; i < sim.dustParticles.length; i++) {
        const d = sim.dustParticles[i];
        d.y += d.vy * dt;
        d.x += (d.vx + Math.cos(sim.animTime * 1.8 + d.phase) * 14) * dt;
        if (d.y < -8) {
          d.y = H + 6;
          d.x = sim.rand() * W;
        }
        if (d.x < -10) d.x = W + 8;
        if (d.x > W + 10) d.x = -8;
      }
    }
  },

  render(sim, world, ctx, opts) {
    const cfg = mergeConfig(opts.christmas);
    const palette = CHRISTMAS_PRESETS[cfg.preset] || CHRISTMAS_PRESETS.classic;
    const brightness = Math.max(0.15, Math.min(1.6, opts.param2 ?? 1.0));
    const intensity = Math.max(0, Math.min(1.5, cfg.intensity));
    const zoom = Math.max(0.1, Math.min(5.0, opts.uvScale ?? 1.0));
    const t = sim.animTime;
    const rs = sim.rectSpace || buildRectilinearSpace(opts.surface, world, opts.metrics);
    const poly = rs.poly;
    const cxComp = rs.compX;
    const cyComp = rs.compY;

    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, W, H);

    // 1. Blit pre-rendered 1080p rectilinear architectural base
    ctx.save();
    ctx.globalAlpha = Math.min(1.0, brightness);
    ctx.drawImage(sim.baseCanvas, 0, 0);
    if (brightness > 1.0) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = (brightness - 1.0) * 0.78;
      ctx.drawImage(sim.baseCanvas, 0, 0);
    }
    ctx.restore();

    if (!poly || poly.length < 3) return;

    ctx.save();
    tracePolyPath(ctx, poly);
    ctx.clip();

    // 2. Warm Window Glow subtle candle flicker
    if (sim.resolvedRole === 'window' && cfg.layers.windowGlow && intensity > 0.01) {
      const pulse = 0.07 * Math.sin(t * 2.1) + 0.04 * Math.sin(t * 5.3);
      if (pulse > 0) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = pulse * intensity;
        ctx.fillStyle = palette.windowMid;
        ctx.fillRect(0, 0, W, H);
        ctx.restore();
      }
    }

    // 3. Garland Light Chase
    if (cfg.layers.garlands && sim.garlandBulbs.length > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const bScale = Math.max(0.55, Math.min(1.6, zoom));
      for (let i = 0; i < sim.garlandBulbs.length; i++) {
        const b = sim.garlandBulbs[i];
        const wave = 0.5 + 0.5 * Math.sin(t * 4.5 - b.idx * 0.45);
        const lum = 0.45 + 0.55 * wave * intensity;
        const col =
          b.colorType === 0
            ? palette.redBright
            : b.colorType === 1
              ? palette.white
              : b.colorType === 2
                ? palette.accent
                : palette.redBright;
        const rMult = (b.isMini ? 0.72 : 1.0) * bScale;

        ctx.globalAlpha = 0.34 * lum * Math.min(1.25, brightness);
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.ellipse(b.x, b.y, 10.5 * rMult * cxComp, 10.5 * rMult * cyComp, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.globalAlpha = 0.94 * lum;
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.ellipse(b.x, b.y, 3.8 * rMult * cxComp, 3.8 * rMult * cyComp, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.globalAlpha = 0.75 * lum;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.ellipse(b.x, b.y, 1.5 * rMult * cxComp, 1.5 * rMult * cyComp, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 4. Snowflake & Reindeer Shimmer
    if (intensity > 0.02) {
      if (cfg.layers.snowflakes && sim.heroSnowflakes.length > 0) {
        for (let i = 0; i < sim.heroSnowflakes.length; i++) {
          const sf = sim.heroSnowflakes[i];
          const shim = (0.16 + 0.18 * Math.sin(t * 2.5 + i * 1.3)) * intensity;
          drawDetailedSnowflake(ctx, sf.x, sf.y, sf.r, '#ffffff', palette.glow, 0, shim, cxComp, cyComp);
        }
      }
      if (cfg.layers.reindeer && sim.reindeers.length > 0) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (let i = 0; i < sim.reindeers.length; i++) {
          const rd = sim.reindeers[i];
          const shim = (0.14 + 0.16 * Math.sin(t * 2.1 + i * 1.7)) * intensity;
          ctx.globalAlpha = shim;
          drawReindeerSilhouette(ctx, rd.x, rd.y, rd.size, rd.facingRight, '#ffffff', palette.glow, palette.accent, cxComp, cyComp);
        }
        ctx.restore();
      }
    }

    // 5. Dense Micro-Twinkles, Star Glints & Floating Fairy-Dust Particles
    if (cfg.layers.sparkles && cfg.twinkle > 0.01) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const twStrength = cfg.twinkle * Math.max(0.25, intensity);

      for (let i = 0; i < sim.twinkles.length; i++) {
        const tw = sim.twinkles[i];
        const v = Math.sin(t * tw.freq + tw.phase);
        if (v <= 0.3) continue;
        const norm = (v - 0.3) / 0.7;
        const col = tw.colorPick < 0.55 ? '#ffffff' : tw.colorPick < 0.85 ? palette.accent : palette.greenBright;
        if (tw.isGlint) {
          ctx.save();
          ctx.translate(tw.x, tw.y);
          ctx.scale(cxComp, cyComp);
          drawStarGlint(ctx, 0, 0, tw.size * 1.45, col, norm * 0.88 * Math.min(1.25, twStrength));
          ctx.restore();
        } else {
          ctx.globalAlpha = norm * 0.72 * Math.min(1.25, twStrength);
          ctx.fillStyle = col;
          ctx.beginPath();
          ctx.ellipse(tw.x, tw.y, tw.size * cxComp, tw.size * cyComp, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      const dustLimit = Math.min(
        sim.dustParticles.length,
        Math.round(sim.dustParticles.length * Math.min(1.0, cfg.twinkle / 1.15))
      );
      for (let i = 0; i < dustLimit; i++) {
        const d = sim.dustParticles[i];
        const pulse = 0.4 + 0.6 * (0.5 + 0.5 * Math.sin(t * d.freq + d.phase));
        ctx.globalAlpha = pulse * 0.78 * Math.min(1.2, twStrength);
        ctx.fillStyle = d.colorPick < 0.5 ? palette.accent : d.colorPick < 0.82 ? '#ffffff' : palette.redBright;
        ctx.beginPath();
        ctx.ellipse(d.x, d.y, d.r * cxComp, d.r * cyComp, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 6. Layered Fine Snowfall & Frost Motes
    if (cfg.layers.snowfall && cfg.snowfall > 0.01 && sim.resolvedRole !== 'window' && sim.resolvedRole !== 'door') {
      const activeCount = Math.min(
        sim.snowParticles.length,
        Math.round(sim.snowParticles.length * Math.min(1.0, cfg.snowfall / 1.15))
      );
      ctx.save();
      for (let i = 0; i < activeCount; i++) {
        const p = sim.snowParticles[i];
        const a = p.alpha * Math.min(1.0, cfg.snowfall);
        if (p.isCrystal) {
          drawDetailedSnowflake(
            ctx,
            p.x,
            p.y,
            p.r * 2.1 * Math.min(1.5, Math.max(0.6, zoom)),
            palette.snowColor,
            palette.glow,
            p.rot,
            a * 0.88,
            cxComp,
            cyComp
          );
        } else {
          ctx.globalAlpha = a * 0.8;
          ctx.fillStyle = palette.snowColor;
          ctx.beginPath();
          ctx.ellipse(p.x, p.y, p.r * cxComp, p.r * cyComp, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }

    ctx.restore();
  },
};
