/**
 * LuminaMap - Geometric Warping, Perspective Homography, Ear-Clipping Triangulation,
 * Bicubic Catmull-Rom Grid Mesh Evaluator, Hit-Testing & Precision Snapping
 */

import { CANVAS_W, CANVAS_H } from './state.js';

/**
 * Compute 3x3 homography H mapping unit square [(0,0),(1,0),(1,1),(0,1)] -> [p0,p1,p2,p3]
 * and its inverse M = H^-1 mapping (x,y,1) -> (s,t,r) where (u,v) = (s/r, t/r).
 * Returns null if degenerate or non-convex.
 */
export function computeQuadInverseHomography(pts) {
  if (!pts || pts.length !== 4) return null;
  const [p0, p1, p2, p3] = pts;

  const dx1 = p1.x - p2.x;
  const dx2 = p3.x - p2.x;
  const sx = p0.x - p1.x + p2.x - p3.x;
  const dy1 = p1.y - p2.y;
  const dy2 = p3.y - p2.y;
  const sy = p0.y - p1.y + p2.y - p3.y;

  const denom = dx1 * dy2 - dx2 * dy1;
  if (Math.abs(denom) < 1e-6) return null;

  const g = (sx * dy2 - sy * dx2) / denom;
  const h = (dx1 * sy - dy1 * sx) / denom;

  const a = p1.x - p0.x + g * p1.x;
  const b = p3.x - p0.x + h * p3.x;
  const c = p0.x;
  const d = p1.y - p0.y + g * p1.y;
  const e = p3.y - p0.y + h * p3.y;
  const f = p0.y;

  // Adjugate of H = [[a,b,c],[d,e,f],[g,h,1]]
  const m00 = e - f * h;
  const m01 = c * h - b;
  const m02 = b * f - c * e;
  const m10 = f * g - d;
  const m11 = a - c * g;
  const m12 = c * d - a * f;
  const m20 = d * h - e * g;
  const m21 = b * g - a * h;
  const m22 = a * e - b * d;

  const det = a * m00 + b * m10 + c * m20;
  if (Math.abs(det) < 1e-6) return null;

  const invDet = 1.0 / det;
  let M = [
    m00 * invDet, m01 * invDet, m02 * invDet,
    m10 * invDet, m11 * invDet, m12 * invDet,
    m20 * invDet, m21 * invDet, m22 * invDet,
  ];

  // Verify projective denominator r = m20*x + m21*y + m22 has consistent positive sign across all 4 corners
  const rVals = pts.map((p) => M[6] * p.x + M[7] * p.y + M[8]);
  if (rVals[0] < 0) {
    M = M.map((v) => -v);
    for (let i = 0; i < 4; i++) rVals[i] = -rVals[i];
  }
  if (rVals.some((r) => r <= 1e-4)) {
    return null; // Concave or self-intersecting quad
  }
  return M;
}

export function applyMat3(M, x, y) {
  return [
    M[0] * x + M[1] * y + M[2],
    M[3] * x + M[4] * y + M[5],
    M[6] * x + M[7] * y + M[8],
  ];
}

/* ============================================================================
 * Ear-Clipping Polygon Triangulator (supports concave N-point polygons)
 * ============================================================================ */

function signedPolygonArea(pts) {
  let area = 0;
  for (let i = 0, n = pts.length; i < n; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % n];
    area += a.x * b.y - b.x * a.y;
  }
  return area * 0.5;
}

function cross2D(a, b, c) {
  return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
}

function pointInTriangle(p, a, b, c) {
  const c1 = cross2D(a, b, p);
  const c2 = cross2D(b, c, p);
  const c3 = cross2D(c, a, p);
  const hasNeg = c1 < 0 || c2 < 0 || c3 < 0;
  const hasPos = c1 > 0 || c2 > 0 || c3 > 0;
  return !(hasNeg && hasPos);
}

export function triangulatePolygon(pts) {
  const n = pts.length;
  if (n < 3) return [];
  if (n === 3) return [0, 1, 2];

  const indices = [];
  const area = signedPolygonArea(pts);
  // Ensure consistent CCW order in screen space (where y increases downward, CW visually has positive area)
  const isPositive = area >= 0;
  for (let i = 0; i < n; i++) {
    indices.push(isPositive ? i : n - 1 - i);
  }

  const triangles = [];
  let guard = 0;
  const maxIter = n * n * 2;

  while (indices.length > 3 && guard++ < maxIter) {
    let earFound = false;
    const len = indices.length;

    for (let i = 0; i < len; i++) {
      const iPrev = indices[(i - 1 + len) % len];
      const iCurr = indices[i];
      const iNext = indices[(i + 1) % len];

      const a = pts[iPrev];
      const b = pts[iCurr];
      const c = pts[iNext];

      // Convex ear check
      if (cross2D(a, b, c) <= 1e-6) continue;

      // Ensure no other polygon vertex lies inside triangle (a, b, c)
      let containsOther = false;
      for (let j = 0; j < len; j++) {
        const idx = indices[j];
        if (idx === iPrev || idx === iCurr || idx === iNext) continue;
        if (pointInTriangle(pts[idx], a, b, c)) {
          containsOther = true;
          break;
        }
      }

      if (!containsOther) {
        triangles.push(iPrev, iCurr, iNext);
        indices.splice(i, 1);
        earFound = true;
        break;
      }
    }

    if (!earFound) {
      // Degenerate/self-intersecting fallback: clip first ear
      triangles.push(indices[0], indices[1], indices[2]);
      indices.splice(1, 1);
    }
  }

  if (indices.length === 3) {
    triangles.push(indices[0], indices[1], indices[2]);
  }
  return triangles;
}

/* ============================================================================
 * Bicubic Catmull-Rom Interpolating Grid Mesh (3x3, 4x4, 5x5)
 * Passes exactly through every control handle while curving smoothly between them.
 * ============================================================================ */

function catmullRom1D(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    0.5 *
    (2 * p1 +
      (-p0 + p2) * t +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
      (-p0 + 3 * p1 - 3 * p2 + p3) * t3)
  );
}

function evalCurve1D(values, t) {
  const n = values.length;
  if (n === 1) return values[0];
  const scaled = Math.max(0, Math.min(1, t)) * (n - 1);
  const seg = Math.min(Math.floor(scaled), n - 2);
  const localT = scaled - seg;

  const v1 = values[seg];
  const v2 = values[seg + 1];
  const v0 = seg > 0 ? values[seg - 1] : 2 * v1 - v2;
  const v3 = seg + 2 < n ? values[seg + 2] : 2 * v2 - v1;

  return catmullRom1D(v0, v1, v2, v3, localT);
}

export function evaluateGridPoint(points, cols, rows, u, v) {
  const colXs = new Array(rows);
  const colYs = new Array(rows);

  for (let r = 0; r < rows; r++) {
    const rowXs = new Array(cols);
    const rowYs = new Array(cols);
    const offset = r * cols;
    for (let c = 0; c < cols; c++) {
      const pt = points[offset + c];
      rowXs[c] = pt.x;
      rowYs[c] = pt.y;
    }
    colXs[r] = evalCurve1D(rowXs, u);
    colYs[r] = evalCurve1D(rowYs, u);
  }

  return {
    x: evalCurve1D(colXs, v),
    y: evalCurve1D(colYs, v),
  };
}

export function resampleGridSurface(oldPoints, oldCols, oldRows, newCols, newRows) {
  const next = [];
  for (let r = 0; r < newRows; r++) {
    const v = newRows > 1 ? r / (newRows - 1) : 0;
    for (let c = 0; c < newCols; c++) {
      const u = newCols > 1 ? c / (newCols - 1) : 0;
      const pt = evaluateGridPoint(oldPoints, oldCols, oldRows, u, v);
      next.push({
        x: Math.round(pt.x * 100) / 100,
        y: Math.round(pt.y * 100) / 100,
      });
    }
  }
  return next;
}

/* ============================================================================
 * WebGL2 Geometry Builder (interleaved: [ndcX, ndcY, projU, projV, projW, canvasX, canvasY])
 * Stride = 7 floats per vertex
 * ============================================================================ */

function toNDC(x, y, w = CANVAS_W, h = CANVAS_H) {
  return [(x / w) * 2 - 1, 1 - (y / h) * 2];
}

function getBounds(pts) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of pts) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  return {
    minX,
    minY,
    maxX,
    maxY,
    w: Math.max(1e-3, maxX - minX),
    h: Math.max(1e-3, maxY - minY),
  };
}

/**
 * Builds renderable triangle vertex buffer + perimeter polyline (up to 32 points)
 * for any surface type (quad, polygon, mask, grid).
 */
export function buildSurfaceGeometry(surface, canvasW = CANVAS_W, canvasH = CANVAS_H) {
  const pts = surface.points || [];
  const verts = [];
  let perimeter = [];
  let edgeLens = [100, 100, 100, 100];
  let shortSpan = [100, 100];
  let longSpan = [100, 100];
  let surfBounds = [100, 100];

  if (surface.type === 'quad' && pts.length === 4) {
    const M = computeQuadInverseHomography(pts);
    perimeter = pts.map((p) => ({ x: p.x, y: p.y }));
    const topL = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
    const rightL = Math.hypot(pts[2].x - pts[1].x, pts[2].y - pts[1].y);
    const botL = Math.hypot(pts[3].x - pts[2].x, pts[3].y - pts[2].y);
    const leftL = Math.hypot(pts[0].x - pts[3].x, pts[0].y - pts[3].y);
    const b = getBounds(pts);
    edgeLens = [Math.max(4, topL), Math.max(4, rightL), Math.max(4, botL), Math.max(4, leftL)];
    const sU = Math.max(8, Math.min(edgeLens[0], edgeLens[2]));
    const lU = Math.max(sU, Math.max(edgeLens[0], edgeLens[2]));
    const sV = Math.max(8, Math.min(edgeLens[1], edgeLens[3]));
    const lV = Math.max(sV, Math.max(edgeLens[1], edgeLens[3]));
    shortSpan = [sU, sV];
    longSpan = [lU, lV];
    surfBounds = [b.w, b.h];

    if (M) {
      // Exact perspective-correct projective coordinates (s, t, r) = M * (x, y, 1)
      const proj = pts.map((p) => applyMat3(M, p.x, p.y));
      const order = [0, 1, 2, 0, 2, 3];
      for (const i of order) {
        const p = pts[i];
        const [nx, ny] = toNDC(p.x, p.y, canvasW, canvasH);
        const [s, t, r] = proj[i];
        verts.push(nx, ny, s, t, r, p.x, p.y);
      }
    } else {
      // Fallback if user dragged quad temporarily concave: ear-clip with bilinear-like UV
      const uvs = [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1],
      ];
      const tris = triangulatePolygon(pts);
      for (const i of tris) {
        const p = pts[i];
        const [nx, ny] = toNDC(p.x, p.y, canvasW, canvasH);
        verts.push(nx, ny, uvs[i][0], uvs[i][1], 1.0, p.x, p.y);
      }
    }
  } else if (surface.type === 'grid') {
    const cols = surface.gridCols || 3;
    const rows = surface.gridRows || 3;
    const subdiv = 22; // 22x22 smooth mesh grid = 968 triangles
    const grid = [];

    for (let r = 0; r <= subdiv; r++) {
      const v = r / subdiv;
      const rowArr = [];
      for (let c = 0; c <= subdiv; c++) {
        const u = c / subdiv;
        const p = evaluateGridPoint(pts, cols, rows, u, v);
        rowArr.push({ x: p.x, y: p.y, u, v });
      }
      grid.push(rowArr);
    }

    for (let r = 0; r < subdiv; r++) {
      for (let c = 0; c < subdiv; c++) {
        const a = grid[r][c];
        const b = grid[r][c + 1];
        const d = grid[r + 1][c + 1];
        const e = grid[r + 1][c];
        const triVerts = [a, b, d, a, d, e];
        for (const vtx of triVerts) {
          const [nx, ny] = toNDC(vtx.x, vtx.y, canvasW, canvasH);
          verts.push(nx, ny, vtx.u, vtx.v, 1.0, vtx.x, vtx.y);
        }
      }
    }

    // Extract 32-point curved perimeter polyline (8 segments per side)
    const sideSteps = 7;
    for (let i = 0; i < sideSteps; i++) {
      const idx = Math.round((i / sideSteps) * subdiv);
      perimeter.push({ x: grid[0][idx].x, y: grid[0][idx].y });
    }
    for (let i = 0; i < sideSteps; i++) {
      const idx = Math.round((i / sideSteps) * subdiv);
      perimeter.push({ x: grid[idx][subdiv].x, y: grid[idx][subdiv].y });
    }
    for (let i = 0; i < sideSteps; i++) {
      const idx = Math.round(((sideSteps - i) / sideSteps) * subdiv);
      perimeter.push({ x: grid[subdiv][idx].x, y: grid[subdiv][idx].y });
    }
    for (let i = 0; i < sideSteps; i++) {
      const idx = Math.round(((sideSteps - i) / sideSteps) * subdiv);
      perimeter.push({ x: grid[idx][0].x, y: grid[idx][0].y });
    }

    // Measure curved top, right, bottom, left arc lengths for short-edge count conservation
    let topL = 0, rightL = 0, botL = 0, leftL = 0;
    for (let i = 0; i < subdiv; i++) {
      topL += Math.hypot(grid[0][i + 1].x - grid[0][i].x, grid[0][i + 1].y - grid[0][i].y);
      botL += Math.hypot(grid[subdiv][i + 1].x - grid[subdiv][i].x, grid[subdiv][i + 1].y - grid[subdiv][i].y);
      leftL += Math.hypot(grid[i + 1][0].x - grid[i][0].x, grid[i + 1][0].y - grid[i][0].y);
      rightL += Math.hypot(grid[i + 1][subdiv].x - grid[i][subdiv].x, grid[i + 1][subdiv].y - grid[i][subdiv].y);
    }
    const b = getBounds(pts);
    edgeLens = [Math.max(4, topL), Math.max(4, rightL), Math.max(4, botL), Math.max(4, leftL)];
    const sU = Math.max(8, Math.min(edgeLens[0], edgeLens[2]));
    const lU = Math.max(sU, Math.max(edgeLens[0], edgeLens[2]));
    const sV = Math.max(8, Math.min(edgeLens[1], edgeLens[3]));
    const lV = Math.max(sV, Math.max(edgeLens[1], edgeLens[3]));
    shortSpan = [sU, sV];
    longSpan = [lU, lV];
    surfBounds = [b.w, b.h];
  } else {
    // Polygon or Blackout Mask (N-point freeform)
    const bounds = getBounds(pts);
    const tris = triangulatePolygon(pts);
    for (const i of tris) {
      const p = pts[i];
      const [nx, ny] = toNDC(p.x, p.y, canvasW, canvasH);
      const u = (p.x - bounds.minX) / bounds.w;
      const v = (p.y - bounds.minY) / bounds.h;
      verts.push(nx, ny, u, v, 1.0, p.x, p.y);
    }
    perimeter = pts.slice(0, 32).map((p) => ({ x: p.x, y: p.y }));
    const topPts = pts.filter((p) => p.y <= bounds.minY + bounds.h * 0.35);
    const botPts = pts.filter((p) => p.y >= bounds.maxY - bounds.h * 0.35);
    const topSpan = topPts.length >= 2
      ? Math.max(...topPts.map((p) => p.x)) - Math.min(...topPts.map((p) => p.x))
      : bounds.w * 0.45;
    const botSpan = botPts.length >= 2
      ? Math.max(...botPts.map((p) => p.x)) - Math.min(...botPts.map((p) => p.x))
      : bounds.w;
    edgeLens = [Math.max(8, topSpan), bounds.h, Math.max(8, botSpan), bounds.h];
    shortSpan = [Math.max(8, Math.min(edgeLens[0], edgeLens[2])), Math.max(8, bounds.h)];
    longSpan = [Math.max(shortSpan[0], bounds.w), Math.max(8, bounds.h)];
    surfBounds = [bounds.w, bounds.h];
  }

  // Compute centroid for calibration label placement
  let cx = 0;
  let cy = 0;
  if (perimeter.length > 0) {
    for (const p of perimeter) {
      cx += p.x;
      cy += p.y;
    }
    cx /= perimeter.length;
    cy /= perimeter.length;
  }

  return {
    vertexData: new Float32Array(verts),
    vertexCount: verts.length / 7,
    perimeter,
    centroid: { x: cx, y: cy },
    metrics: {
      edgeLens,
      shortSpan,
      longSpan,
      bounds: surfBounds,
    },
  };
}

/* ============================================================================
 * Hit-Testing & Snapping Helpers for Control Canvas
 * ============================================================================ */

export function getSurfaceOutlinePolygon(surface) {
  if (surface.type !== 'grid') return surface.points;
  const cols = surface.gridCols || 3;
  const rows = surface.gridRows || 3;
  const pts = surface.points;
  const poly = [];
  const steps = 6;
  for (let i = 0; i < steps; i++) poly.push(evaluateGridPoint(pts, cols, rows, i / steps, 0));
  for (let i = 0; i < steps; i++) poly.push(evaluateGridPoint(pts, cols, rows, 1, i / steps));
  for (let i = 0; i < steps; i++) poly.push(evaluateGridPoint(pts, cols, rows, 1 - i / steps, 1));
  for (let i = 0; i < steps; i++) poly.push(evaluateGridPoint(pts, cols, rows, 0, 1 - i / steps));
  return poly;
}

export function pointInPolygon(px, py, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x;
    const yi = poly[i].y;
    const xj = poly[j].x;
    const yj = poly[j].y;
    const intersect = yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function pointInSurface(px, py, surface) {
  const poly = getSurfaceOutlinePolygon(surface);
  return pointInPolygon(px, py, poly);
}

export function distanceToSegment(px, py, a, b) {
  const vx = b.x - a.x;
  const vy = b.y - a.y;
  const lenSq = vx * vx + vy * vy;
  if (lenSq < 1e-9) {
    return { dist: Math.hypot(px - a.x, py - a.y), t: 0, x: a.x, y: a.y };
  }
  const t = Math.max(0, Math.min(1, ((px - a.x) * vx + (py - a.y) * vy) / lenSq));
  const cx = a.x + t * vx;
  const cy = a.y + t * vy;
  return { dist: Math.hypot(px - cx, py - cy), t, x: cx, y: cy };
}

/**
 * Snap dragged coordinate (px, py) to other surfaces' vertices, shared edges, or grid.
 * Returns { x, y, snappedTo: null | { type: 'vertex'|'grid', x, y } }
 */
export function snapCoordinate(px, py, state, excludeSurfaceId, excludePointIndex) {
  const snap = state.snap || {};
  const threshold = snap.threshold ?? 14;
  let bestX = px;
  let bestY = py;
  let snappedTo = null;

  if (snap.toVertex) {
    let bestDist = threshold;
    for (const s of state.surfaces) {
      if (!s.appearance.visible) continue;
      for (let i = 0; i < s.points.length; i++) {
        if (s.id === excludeSurfaceId && i === excludePointIndex) continue;
        const p = s.points[i];
        const d = Math.hypot(px - p.x, py - p.y);
        if (d < bestDist) {
          bestDist = d;
          bestX = p.x;
          bestY = p.y;
          snappedTo = { type: 'vertex', x: p.x, y: p.y };
        }
      }
    }
  }

  if (!snappedTo && snap.toGrid) {
    const gs = Math.max(4, snap.gridSize || 20);
    const gx = Math.round(px / gs) * gs;
    const gy = Math.round(py / gs) * gs;
    if (Math.hypot(px - gx, py - gy) <= threshold) {
      bestX = gx;
      bestY = gy;
      snappedTo = { type: 'grid', x: gx, y: gy };
    }
  }

  return {
    x: Math.round(bestX * 100) / 100,
    y: Math.round(bestY * 100) / 100,
    snappedTo,
  };
}
