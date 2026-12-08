/**
 * LuminaMap - WebGL2 GLSL ES 3.00 Shader Library
 * Includes perspective-correct projective UV interpolation, exact polygon perimeter
 * distance & arc-length calculation, 6 procedural HeavyM-style generators,
 * media sampling, edge feathering, blackout masks, test patterns, and FBO crossfade.
 */

import { PHYSICS_ANIMATIONS } from './animations/index.js';

export const SHADER_CATALOG = [
  {
    id: 'solid',
    name: 'Solid Color',
    description: 'Clean architectural solid color fill',
    params: [],
  },
  {
    id: 'outline',
    name: 'Neon / Laser Outline',
    description: 'Traces exact polygon perimeter with glowing animated beams',
    params: [
      { key: 'speed', label: 'Speed', min: -3.0, max: 3.0, step: 0.05 },
      { key: 'param1', label: 'Line Thickness', min: 0.05, max: 1.0, step: 0.01 },
      { key: 'param2', label: 'Beam Glow', min: 0.05, max: 1.0, step: 0.01 },
    ],
  },
  {
    id: 'gradient',
    name: 'Animated Gradient',
    description: 'Smooth architectural color wash with flowing wave motion',
    params: [
      { key: 'speed', label: 'Speed', min: -3.0, max: 3.0, step: 0.05 },
      { key: 'param1', label: 'Angle / Direction', min: 0.0, max: 1.0, step: 0.01 },
      { key: 'param2', label: 'Wave Scale', min: 0.1, max: 1.0, step: 0.01 },
    ],
  },
  {
    id: 'plasma',
    name: 'Plasma Waves',
    description: 'Organic luminous interference waves across the surface',
    params: [
      { key: 'speed', label: 'Speed', min: -3.0, max: 3.0, step: 0.05 },
      { key: 'param1', label: 'Wave Frequency', min: 0.1, max: 1.0, step: 0.01 },
      { key: 'param2', label: 'Contrast / Glow', min: 0.1, max: 1.0, step: 0.01 },
    ],
  },
  {
    id: 'weather',
    name: 'Rain / Snow Particles',
    description: 'Multi-layered falling snow or rain streaks with drift',
    params: [
      { key: 'speed', label: 'Fall Speed', min: 0.0, max: 3.0, step: 0.05 },
      { key: 'param1', label: 'Particle Density', min: 0.1, max: 1.0, step: 0.01 },
      { key: 'param2', label: 'Snow ↔ Rain Mode', min: 0.0, max: 1.0, step: 0.01 },
    ],
  },
  {
    id: 'starfield',
    name: 'Twinkling Starfield',
    description: 'Night sky with twinkling stars and shooting star accents',
    params: [
      { key: 'speed', label: 'Twinkle Speed', min: 0.0, max: 3.0, step: 0.05 },
      { key: 'param1', label: 'Star Density', min: 0.1, max: 1.0, step: 0.01 },
      { key: 'param2', label: 'Glow & Meteors', min: 0.0, max: 1.0, step: 0.01 },
    ],
  },
  {
    id: 'brick',
    name: 'Brick / Stone Pulse',
    description: 'Architectural masonry grid with traveling light pulses',
    params: [
      { key: 'speed', label: 'Pulse Speed', min: -3.0, max: 3.0, step: 0.05 },
      { key: 'param1', label: 'Brick Scale', min: 0.1, max: 1.0, step: 0.01 },
      { key: 'param2', label: 'Mortar Glow', min: 0.1, max: 1.0, step: 0.01 },
    ],
  },
  {
    id: 'fair_isle_sweater',
    name: 'Holiday: Fair Isle Sweater',
    description: 'Perspective-warped red, forest-green & white knit facade with snowflakes, Nordic trim & leaping reindeer',
    params: [
      { key: 'speed', label: 'Motion Speed', min: -2.0, max: 2.5, step: 0.05 },
      { key: 'param1', label: 'Short-Edge Density', min: 0.1, max: 1.0, step: 0.01 },
      { key: 'param2', label: 'Relief & Glow', min: 0.1, max: 1.0, step: 0.01 },
    ],
  },
  // All modular physics animations from js/animations/ are registered automatically
  ...PHYSICS_ANIMATIONS.map(({ id, name, description, params }) => ({
    id,
    name,
    description,
    params,
  })),
];

export const SURFACE_VERTEX_SHADER = `#version 300 es
precision highp float;

layout(location = 0) in vec2 aPosition;  // Clip-space NDC (-1..1)
layout(location = 1) in vec3 aProjUv;    // Homogeneous (s, t, r) for exact projective UV
layout(location = 2) in vec2 aCanvasPos; // Logical canvas pixels (0..1920, 0..1080)

out vec3 vProjUv;
out vec2 vCanvasPos;

void main() {
  vProjUv = aProjUv;
  vCanvasPos = aCanvasPos;
  gl_Position = vec4(aPosition, 0.0, 1.0);
}
`;

export const SURFACE_FRAGMENT_SHADER = `#version 300 es
precision highp float;

in vec3 vProjUv;
in vec2 vCanvasPos;

out vec4 fragColor;

// Source Mode:
// 0 = media, 1 = solid color, 2 = mask (blackout),
// 10 = outline, 11 = gradient, 12 = plasma, 13 = weather, 14 = starfield, 15 = brick, 16 = fair_isle_sweater
uniform int uMode;
uniform float uTime;
uniform float uOpacity;
uniform int uBlendMode;      // 0=normal, 1=additive, 2=multiply, 3=screen
uniform vec3 uColor1;
uniform vec3 uColor2;
uniform float uSpeed;
uniform float uParam1;
uniform float uParam2;

// UV transform & feather
uniform vec4 uUvCrop;        // (cropX, cropY, cropW, cropH)
uniform vec4 uUvXform;       // (scale, rotationRad, flipX, flipY)
uniform vec4 uFeather;       // (top, bottom, left, right) in 0..0.5

// Perspective & short-edge surface metrics (in logical canvas pixels)
uniform vec4 uEdgeLens;      // (topLen, rightLen, bottomLen, leftLen)
uniform vec4 uShortLongSpan; // (shortU, longU, shortV, longV)
uniform vec2 uSurfCenter;    // Normalized surface centroid in canvas UV (0..1)

// Media texture
uniform sampler2D uTexture;
uniform int uHasTexture;

// Exact polygon perimeter in logical canvas pixels (0..1920, 0..1080)
uniform vec2 uPolyPts[32];
uniform int uPolyCount;

// Test pattern overlay
uniform int uTestPattern;
uniform int uIsOutput;
uniform vec2 uCanvasSize;
uniform vec3 uTestColor;

// Utility hash
float hash21(vec2 p) {
  p = fract(p * vec2(234.34, 435.345));
  p += dot(p, p + 34.23);
  return fract(p.x * p.y);
}

vec2 hash22(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.xx + p3.yz) * p3.zy);
}

// Compute exact pixel distance to polygon perimeter + normalized arc-length progress [0, 1]
vec2 computePerimeterMetrics(vec2 p) {
  if (uPolyCount < 2) return vec2(9999.0, 0.0);

  float totalLen = 0.0;
  float minDist = 1e9;
  float bestArc = 0.0;

  for (int i = 0; i < 32; i++) {
    if (i >= uPolyCount) break;
    int nextIdx = (i + 1 == uPolyCount) ? 0 : i + 1;
    vec2 a = uPolyPts[i];
    vec2 b = uPolyPts[nextIdx];
    vec2 ab = b - a;
    float segLen = length(ab);
    if (segLen < 0.001) continue;

    float t = clamp(dot(p - a, ab) / (segLen * segLen), 0.0, 1.0);
    vec2 proj = a + ab * t;
    float d = length(p - proj);
    if (d < minDist) {
      minDist = d;
      bestArc = totalLen + t * segLen;
    }
    totalLen += segLen;
  }

  float normArc = (totalLen > 0.001) ? (bestArc / totalLen) : 0.0;
  return vec2(minDist, normArc);
}

// Apply UV crop, scale, rotation, and flip
vec2 transformUV(vec2 uv) {
  vec2 c = uv - 0.5;
  if (uUvXform.z > 0.5) c.x = -c.x;
  if (uUvXform.w > 0.5) c.y = -c.y;
  float s = max(0.05, uUvXform.x);
  c /= s;
  float ang = uUvXform.y;
  float cs = cos(ang);
  float sn = sin(ang);
  c = vec2(c.x * cs - c.y * sn, c.x * sn + c.y * cs);
  vec2 mapped = c + 0.5;
  return uUvCrop.xy + mapped * uUvCrop.zw;
}

// 4-edge feather mask in surface UV space
float computeFeatherAlpha(vec2 uv) {
  float a = 1.0;
  if (uFeather.x > 0.001) a *= smoothstep(0.0, uFeather.x, uv.y);        // top
  if (uFeather.y > 0.001) a *= smoothstep(0.0, uFeather.y, 1.0 - uv.y);  // bottom
  if (uFeather.z > 0.001) a *= smoothstep(0.0, uFeather.z, uv.x);        // left
  if (uFeather.w > 0.001) a *= smoothstep(0.0, uFeather.w, 1.0 - uv.x);  // right
  return a;
}

// Short-edge count conservation: computes consistent repeating element counts
// from the shortest span (uShortLongSpan.x, uShortLongSpan.z) so trapezoidal
// or tapered surfaces keep identical element counts from narrow to wide edge.
vec2 shortEdgeGridCount(float targetCellPx) {
  float sU = max(16.0, uShortLongSpan.x);
  float sV = max(16.0, uShortLongSpan.z);
  float cell = max(3.5, targetCellPx);
  return vec2(max(2.0, floor(sU / cell + 0.5)), max(2.0, floor(sV / cell + 0.5)));
}

// Screen-space derivative anti-aliased step (prevents shimmering on receding edges)
float aaSmooth(float edge, float x) {
  float w = max(1e-4, fwidth(x) * 1.2);
  return smoothstep(edge - w, edge + w, x);
}

// Procedural surface micro-relief shading from a scalar height field using dFdx/dFdy
vec3 applyReliefLighting(vec3 baseCol, float heightVal, float reliefDepth, vec2 uv) {
  float dx = dFdx(heightVal);
  float dy = dFdy(heightVal);
  vec3 n = normalize(vec3(-dx * reliefDepth * 12.0, -dy * reliefDepth * 12.0, 1.0));
  vec3 lightDir = normalize(vec3(-0.35, -0.55, 0.76));
  float diff = clamp(dot(n, lightDir), 0.28, 1.24);
  float edgeVignette = 0.88 + 0.12 * sin(clamp(uv.x, 0.0, 1.0) * 3.14159) * sin(clamp(uv.y, 0.0, 1.0) * 3.14159);
  return baseCol * diff * edgeVignette;
}

// Procedural Shader 10: Neon / Laser Outline Tracer
vec4 evalOutline(vec2 uv, vec2 perim) {
  float distPx = perim.x;
  float arc = perim.y;

  float zoom = max(0.2, uUvXform.x);
  float thickness = mix(2.0, 26.0, uParam1) * zoom;
  float glowRadius = mix(8.0, 72.0, uParam2) * zoom;

  // Traveling dual laser beams along exact polygon perimeter
  float head1 = fract(uTime * uSpeed * 0.28);
  float head2 = fract(head1 + 0.5);

  float d1 = fract(head1 - arc);
  float d2 = fract(head2 - arc);
  float beamLen = mix(0.14, 0.48, uParam2);

  float pulse1 = smoothstep(beamLen, 0.0, d1);
  float pulse2 = smoothstep(beamLen, 0.0, d2);

  // Core crisp tube + exponential neon bloom
  float core = smoothstep(thickness, thickness * 0.18, distPx);
  float halo = exp(-distPx / max(1.5, glowRadius * 0.42)) * (0.45 + 0.55 * uParam2);

  // Subtle ambient rim so entire house silhouette stays readable between pulses
  vec3 baseCol = mix(uColor1, uColor2, 0.5 + 0.5 * sin(arc * 6.28318 + uTime * uSpeed * 1.4));
  vec3 beamCol = uColor1 * pulse1 * 1.6 + uColor2 * pulse2 * 1.6;
  vec3 col = baseCol * (core * 0.55 + halo * 0.35) + beamCol * (core * 1.35 + halo * 0.95);

  // Hot white laser core at the leading edge of each tracer
  float spark = (pow(pulse1, 5.0) + pow(pulse2, 5.0)) * smoothstep(thickness * 0.85, 0.0, distPx);
  col += vec3(1.0) * spark * 0.95;

  float alpha = clamp(core * 0.95 + halo * (0.55 + 0.45 * max(pulse1, pulse2)), 0.0, 1.0);
  return vec4(col, alpha);
}

// Procedural Shader 11: Animated Color Gradient
vec4 evalGradient(vec2 uv) {
  float ang = uParam1 * 6.283185;
  vec2 dir = vec2(cos(ang), sin(ang));
  float scale = mix(0.6, 4.0, uParam2);
  float wave = dot(uv - 0.5, dir) * scale;
  wave += 0.22 * sin(uv.x * 5.0 + uTime * uSpeed * 1.3) * cos(uv.y * 4.0 - uTime * uSpeed * 0.9);
  float t = 0.5 + 0.5 * sin(wave * 3.14159 - uTime * uSpeed * 1.4);
  vec3 midCol = mix(uColor1, uColor2, 0.5) * 1.25 + vec3(0.05);
  vec3 col = mix(uColor1, uColor2, smoothstep(0.08, 0.92, t));
  col = mix(col, midCol, 0.18 * sin(t * 3.14159));
  return vec4(col, 1.0);
}

// Procedural Shader 12: Plasma Waves
vec4 evalPlasma(vec2 uv) {
  float freq = mix(2.5, 11.0, uParam1);
  float t = uTime * uSpeed;
  vec2 p = (uv - 0.5) * freq;
  float v = 0.0;
  v += sin(p.x + t);
  v += sin((p.y + t) * 0.85);
  v += sin((p.x + p.y + t) * 0.7);
  vec2 c = p + vec2(sin(t * 0.45), cos(t * 0.35)) * 1.8;
  v += sin(length(c) * 1.6 - t * 1.3);
  v = 0.5 + 0.5 * sin(v * 1.25);

  float contrast = mix(0.7, 2.2, uParam2);
  v = clamp((v - 0.5) * contrast + 0.5, 0.0, 1.0);
  vec3 accent = mix(uColor1, uColor2, 0.5) + vec3(0.25, 0.15, 0.35);
  vec3 col = mix(uColor1, uColor2, v);
  col += accent * pow(sin(v * 3.14159), 4.0) * 0.35 * uParam2;
  return vec4(col, 1.0);
}

// Procedural Shader 13: Rain / Snow Particles (Short-Edge Aspect & Derivative AA)
vec4 evalWeather(vec2 uv) {
  vec2 baseGrid = shortEdgeGridCount(mix(56.0, 20.0, uParam1));
  float isRain = uParam2; // 0 = fluffy snow, 1 = rain streaks
  float t = uTime * max(0.05, uSpeed);
  vec3 bg = uColor2 * 0.32;
  float accum = 0.0;

  for (int layer = 0; layer < 4; layer++) {
    float fl = float(layer);
    vec2 scale = baseGrid * (0.65 + fl * 0.42);
    float fallRate = mix(0.22, 1.15, isRain) * (0.7 + fl * 0.35);
    vec2 p = uv * vec2(scale.x, scale.y * mix(1.0, 0.32, isRain));
    p.y -= t * fallRate;
    p.x += sin(t * (0.7 + fl * 0.25) + fl * 2.1 + p.y * 0.35) * mix(0.45, 0.06, isRain);

    vec2 cell = floor(p);
    vec2 f = fract(p) - 0.5;
    vec2 rnd = hash22(cell + fl * 19.37);
    vec2 offset = (rnd - 0.5) * 0.65;
    vec2 diff = f - offset;

    diff.x *= mix(1.0, 5.5, isRain);
    float d = length(diff);
    float aa = max(0.02, fwidth(d) * 1.15);
    float radius = mix(0.22, 0.16, isRain) * (0.55 + 0.6 * rnd.x);
    float particle = smoothstep(radius + aa, max(0.01, radius * 0.15 - aa), d);
    accum += particle * (0.45 + 0.55 * (1.0 - fl * 0.2));
  }

  vec3 col = bg + uColor1 * min(1.5, accum);
  float alpha = clamp(0.45 + accum * 0.9, 0.0, 1.0);
  return vec4(col, alpha);
}

// Procedural Shader 14: Twinkling Starfield (Short-Edge Aspect & Derivative AA)
vec4 evalStarfield(vec2 uv) {
  vec2 baseGrid = shortEdgeGridCount(mix(44.0, 16.0, uParam1));
  float t = uTime * uSpeed;
  vec3 bg = mix(uColor2 * 0.25, uColor2 * 0.08, uv.y);
  vec3 stars = vec3(0.0);

  for (int layer = 0; layer < 3; layer++) {
    float fl = float(layer);
    vec2 grid = uv * baseGrid * (1.0 + fl * 0.65);
    vec2 cell = floor(grid);
    vec2 f = fract(grid) - 0.5;
    vec2 rnd = hash22(cell + fl * 41.7);

    if (rnd.x > 0.42) {
      vec2 pos = (rnd - 0.5) * 0.72;
      float d = length(f - pos);
      float aa = max(0.015, fwidth(d) * 1.1);
      float twinkle = 0.45 + 0.55 * sin(t * (2.0 + rnd.y * 5.0) + rnd.x * 62.8);
      float core = smoothstep(0.11 + aa, max(0.0, 0.02 - aa), d) * twinkle;
      float flare = exp(-d * 18.0) * twinkle * (0.35 + 0.65 * uParam2);
      vec3 tint = mix(vec3(1.0), uColor1, rnd.y);
      stars += tint * (core + flare);
    }
  }

  if (uParam2 > 0.15) {
    float cycle = fract(t * 0.22);
    vec2 start = vec2(0.15 + 0.6 * hash21(vec2(floor(t * 0.22), 3.1)), 0.15);
    vec2 dir = normalize(vec2(0.85, 0.45));
    vec2 head = start + dir * cycle * 1.25;
    vec2 rel = uv - head;
    float along = dot(rel, -dir);
    float perp = length(rel + dir * along);
    float trail = smoothstep(0.24, 0.0, along) * step(0.0, along) * smoothstep(0.012, 0.0, perp);
    stars += mix(vec3(1.0), uColor1, 0.5) * trail * uParam2 * 1.4;
  }

  return vec4(bg + stars, 1.0);
}

// Procedural Shader 15: Architectural Brick / Stone Pulse (Short-Edge Count & Relief Lighting)
vec4 evalBrick(vec2 uv) {
  vec2 counts = shortEdgeGridCount(mix(88.0, 26.0, uParam1));
  float cols = counts.x;
  float rows = max(2.0, floor(counts.y * 1.8 + 0.5));
  vec2 st = vec2(uv.x * cols, uv.y * rows);
  float rowId = floor(st.y);
  st.x += mod(rowId, 2.0) * 0.5; // running-bond brick stagger
  vec2 brickId = floor(st);
  vec2 f = fract(st);

  float mortarW = 0.07;
  float edgeX = min(f.x, 1.0 - f.x);
  float edgeY = min(f.y, 1.0 - f.y);
  float edgeDist = min(edgeX, edgeY * 0.65);
  float aa = max(0.005, fwidth(edgeDist) * 1.2);
  float mortar = 1.0 - smoothstep(mortarW * 0.4 - aa, mortarW + aa, edgeDist);
  float brickHeight = smoothstep(0.0, mortarW * 1.6, edgeDist);

  float rnd = hash21(brickId);
  float wave = 0.5 + 0.5 * sin(uv.y * 5.0 - uTime * uSpeed * 2.2 + uv.x * 2.5 + rnd * 1.8);
  float pulse = pow(wave, 2.5);

  vec3 stoneCol = uColor1 * (0.28 + 0.42 * rnd) + uColor2 * pulse * 0.65;
  stoneCol = applyReliefLighting(stoneCol, brickHeight, 0.75, uv);
  vec3 mortarCol = mix(uColor2, vec3(1.0), 0.35) * (0.3 + 0.9 * pulse) * (0.4 + uParam2);
  vec3 col = mix(stoneCol, mortarCol, mortar);
  return vec4(col, 1.0);
}

// Knitted stitch leaping reindeer silhouette in normalized motif coordinates
float isReindeerStitch(vec2 p) {
  // p.x in [-8..8], p.y in [-6..6] (positive y downward)
  float x = p.x;
  float y = p.y;
  // Body torso
  float body = step(abs(x + 0.5), 3.2) * step(abs(y - 0.5), 1.3);
  // Arched neck & head
  float neck = step(abs(x - 2.6), 1.0) * step(-2.8, y) * step(y, 0.2);
  float head = step(2.8, x) * step(x, 5.2) * step(-3.6, y) * step(y, -2.0);
  // Antlers
  float ant1 = step(1.0, x) * step(x, 3.2) * step(-5.5, y) * step(y, -3.5) * step(abs((x - 2.2) + (y + 4.5) * 0.6), 0.75);
  float ant2 = step(2.8, x) * step(x, 4.4) * step(-5.2, y) * step(y, -3.5) * step(abs(x - 3.6), 0.6);
  // Tail
  float tail = step(-4.8, x) * step(x, -3.2) * step(-1.4, y) * step(y, 0.2);
  // Forelegs (leaping) & hind legs (extended)
  float fLeg1 = step(2.2, x) * step(x, 4.6) * step(1.3, y) * step(y, 3.8) * step(abs((x - 2.4) - (y - 1.3) * 0.8), 0.75);
  float fLeg2 = step(1.2, x) * step(x, 2.3) * step(1.5, y) * step(y, 4.8);
  float hLeg1 = step(-5.2, x) * step(x, -2.4) * step(1.3, y) * step(y, 4.6) * step(abs((x + 2.5) + (y - 1.3) * 0.85), 0.75);
  float hLeg2 = step(-2.2, x) * step(x, -1.1) * step(1.5, y) * step(y, 4.5);
  return clamp(body + neck + head + ant1 + ant2 + tail + fLeg1 + fLeg2 + hLeg1 + hLeg2, 0.0, 1.0);
}

// Procedural Shader 16: Holiday Fair Isle Sweater (Perspective, Short-Edge Count & Knit Relief)
vec4 evalFairIsleSweater(vec2 uv) {
  // Conserve stitch & motif counts along the short edge of trapezoidal/angled quads
  vec2 counts = shortEdgeGridCount(mix(18.0, 6.0, uParam1));
  float cols = max(24.0, floor(counts.x / 12.0 + 0.5) * 12.0);
  float rows = max(36.0, floor(counts.y / 12.0 + 0.5) * 12.0);

  vec2 st = vec2(uv.x * cols, uv.y * rows);
  vec2 cell = floor(st);
  vec2 f = fract(st);

  // Screen-space derivative AA to prevent shimmering when stitches recede
  float fw = max(fwidth(st.x), fwidth(st.y));
  float stitchVis = 1.0 - smoothstep(0.45, 1.25, fw);

  // V-shaped knitted yarn stitch micro-relief
  float vx = abs(f.x - 0.5) * 2.0;
  float vy = fract(f.y + vx * 0.45);
  float yarnProfile = sin(clamp(vy, 0.0, 1.0) * 3.14159) * (0.45 + 0.55 * sin(clamp(vx, 0.0, 1.0) * 3.14159));
  float heightField = mix(0.5, yarnProfile, stitchVis);

  int r = int(mod(cell.y, 36.0));
  int c = int(mod(cell.x, 24.0));
  int mc = int(mod(cell.x, 12.0));

  vec3 forestGreen = vec3(0.02, 0.34, 0.13);
  vec3 brightGreen = vec3(0.06, 0.58, 0.22);
  vec3 crimsonRed = vec3(0.76, 0.06, 0.14);
  vec3 deepRed = vec3(0.52, 0.03, 0.09);
  vec3 knitWhite = vec3(0.97, 0.98, 1.0);
  vec3 goldTrim = vec3(0.98, 0.80, 0.28);

  vec3 yarnCol = forestGreen;
  float glowMask = 0.0;

  if (r == 0 || r == 1 || r == 26 || r == 27) {
    // Sawtooth geometric white & crimson border
    bool tooth = ((c + r) % 2) == 0;
    yarnCol = tooth ? knitWhite : crimsonRed;
    glowMask = tooth ? 0.55 : 0.15;
  } else if (r == 12 || r == 13) {
    // Chevron white & gold trim band
    bool chev = ((c + r) % 3) == 0;
    yarnCol = chev ? goldTrim : knitWhite;
    glowMask = 0.65;
  } else if (r >= 14 && r <= 25) {
    // Crimson festive band alternating 8-point Nordic snowflakes & leaping reindeer
    int bandBlock = int(floor(cell.x / 24.0));
    bool isReindeerBay = (bandBlock % 2) == 1 && (c >= 4 && c <= 19);
    if (isReindeerBay) {
      vec2 rp = vec2(float(c - 12), float(r - 20));
      // Mirror reindeer symmetrically on alternating bays
      if ((bandBlock % 4) == 3) rp.x = -rp.x;
      float rd = isReindeerStitch(rp);
      if (rd > 0.5) {
        yarnCol = knitWhite;
        glowMask = 0.85;
      } else {
        yarnCol = ((c + r) % 2 == 0) ? crimsonRed : deepRed;
      }
    } else {
      int sr = r - 14; // 0..11
      int dr = abs(sr - 5);
      int dc = abs(mc - 6);
      bool isFlake =
        (dr == 0 && dc <= 4) ||
        (dc == 0 && dr <= 4) ||
        (dr == dc && dr <= 3) ||
        (dr == 3 && dc == 1) ||
        (dc == 3 && dr == 1);
      if (isFlake) {
        yarnCol = knitWhite;
        glowMask = 0.82;
      } else {
        yarnCol = ((c + r) % 2 == 0) ? crimsonRed : deepRed;
      }
    }
  } else {
    // Forest-green field with repeating diamond lattice & twinkling star stitches
    int er = (r <= 11) ? (r - 2) : (r - 28);
    int dc = abs(mc - 6);
    int dr = abs(er - 4);
    if (dc + dr == 4 && r <= 11) {
      yarnCol = brightGreen;
      glowMask = 0.25;
    } else if ((dc == 0 && dr == 0) || (dc == 1 && dr == 1 && r <= 11)) {
      yarnCol = knitWhite;
      glowMask = 0.7;
    } else if (mc == 0 && (er == 2 || er == 6)) {
      yarnCol = goldTrim;
      glowMask = 0.65;
    } else {
      yarnCol = ((c + r * 2) % 3 == 0) ? brightGreen * 0.72 : forestGreen;
    }
  }

  // Gentle organic motion: warm shimmer wave + twinkling star stitches
  float t = uTime * uSpeed;
  float shimmer = 0.88 + 0.16 * sin(uv.y * 6.28318 - t * 1.4 + uv.x * 3.14159);
  float rnd = hash21(cell);
  float twinkle = (glowMask > 0.45 && rnd > 0.62)
    ? (0.75 + 0.55 * sin(t * (2.2 + rnd * 3.5) + rnd * 62.8))
    : 1.0;

  vec3 lit = applyReliefLighting(yarnCol, heightField, mix(0.25, 1.35, uParam2), uv);
  lit *= shimmer * twinkle;
  lit += yarnCol * glowMask * uParam2 * 0.35;

  return vec4(clamp(lit, 0.0, 1.35), 1.0);
}

// Calibration Test Pattern Overlay
vec4 applyTestPattern(vec4 base, vec2 uv, vec2 perim) {
  // 8x8 UV grid
  vec2 g = abs(fract(uv * 8.0 - 0.5) - 0.5) / max(fwidth(uv * 8.0), vec2(0.002));
  float gridLine = 1.0 - min(min(g.x, g.y), 1.0);

  // Center crosshair
  vec2 c = abs(uv - 0.5) / max(fwidth(uv), vec2(0.001));
  float crossLine = 1.0 - min(min(c.x, c.y), 1.0);

  // Diagonal lines to verify perspective correctness (straight diagonals!)
  float diag1 = abs(uv.x - uv.y) / max(fwidth(uv.x - uv.y), 0.002);
  float diag2 = abs(uv.x + uv.y - 1.0) / max(fwidth(uv.x + uv.y), 0.002);
  float diagLine = 1.0 - clamp(min(diag1, diag2), 0.0, 1.0);

  // Razor-sharp 3px physical perimeter border
  float border = smoothstep(3.5, 1.0, perim.x);

  vec3 pat = mix(base.rgb * 0.35, vec3(0.05, 0.07, 0.09), 0.5);
  pat = mix(pat, vec3(0.35, 0.45, 0.55), gridLine * 0.65);
  pat = mix(pat, vec3(1.0, 0.85, 0.15), diagLine * 0.45);
  pat = mix(pat, vec3(1.0, 1.0, 1.0), crossLine * 0.85);
  pat = mix(pat, uTestColor, border);

  return vec4(pat, 1.0);
}

void main() {
  // Exact perspective-correct projective division!
  float invW = 1.0 / max(1e-5, vProjUv.z);
  vec2 uv = vProjUv.xy * invW;

  vec2 perim = computePerimeterMetrics(vCanvasPos);
  vec4 col = vec4(0.0, 0.0, 0.0, 1.0);

  if (uMode == 2) {
    // Blackout Mask (Negative Surface) — always leaves a completely blank black cutout on output
    float feather = computeFeatherAlpha(uv);
    if (uTestPattern == 1 && uIsOutput == 0) {
      // Subtle hatch only on Control UI during calibration; Output stays pure blank black
      float hatch = step(0.5, fract((vCanvasPos.x + vCanvasPos.y) * 0.04));
      float border = smoothstep(3.0, 1.0, perim.x);
      vec3 c = mix(vec3(0.18, 0.02, 0.04) * hatch, vec3(1.0, 0.15, 0.25), border);
      fragColor = vec4(c, 0.92 * uOpacity * feather);
      return;
    }
    fragColor = vec4(0.0, 0.0, 0.0, uOpacity * feather);
    return;
  }

  vec2 xUv = transformUV(uv);

  if (uMode == 20) {
    // World-space architectural physics trick texture (1:1 locked to physical house borders & obstacles;
    // Zoom scales particle/object sizes via sizeScale in physics-tricks.js without shifting collision edges)
    vec2 worldUv = clamp(vCanvasPos / max(uCanvasSize, vec2(1.0)), 0.0, 1.0);
    vec4 simTex = texture(uTexture, worldUv);
    col = vec4(simTex.rgb, 1.0);
  } else if (uMode == 21) {
    // Perspective-correct projective-UV module texture (skews with quad homography & Bezier grid)
    vec2 pUv = uv - 0.5;
    if (uUvXform.z > 0.5) pUv.x = -pUv.x;
    if (uUvXform.w > 0.5) pUv.y = -pUv.y;
    float ang = uUvXform.y;
    float cs = cos(ang);
    float sn = sin(ang);
    pUv = vec2(pUv.x * cs - pUv.y * sn, pUv.x * sn + pUv.y * cs);
    pUv = clamp(uUvCrop.xy + (pUv + 0.5) * uUvCrop.zw, 0.0, 1.0);
    vec4 simTex = texture(uTexture, pUv);
    col = vec4(simTex.rgb, 1.0);
  } else if (uMode == 0) {
    if (uHasTexture == 1) {
      vec2 clamped = clamp(xUv, 0.0, 1.0);
      float inBounds = step(0.0, xUv.x) * step(xUv.x, 1.0) * step(0.0, xUv.y) * step(xUv.y, 1.0);
      vec4 tex = texture(uTexture, clamped);
      col = vec4(tex.rgb, tex.a * inBounds);
    } else {
      // Checker placeholder when no media assigned yet
      vec2 chk = floor(uv * 10.0);
      float k = mod(chk.x + chk.y, 2.0);
      col = vec4(mix(vec3(0.10), vec3(0.18), k), 1.0);
    }
  } else if (uMode == 1) {
    col = vec4(uColor1, 1.0);
  } else if (uMode == 10) {
    col = evalOutline(xUv, perim);
  } else if (uMode == 11) {
    col = evalGradient(xUv);
  } else if (uMode == 12) {
    col = evalPlasma(xUv);
  } else if (uMode == 13) {
    col = evalWeather(xUv);
  } else if (uMode == 14) {
    col = evalStarfield(xUv);
  } else if (uMode == 15) {
    col = evalBrick(xUv);
  } else if (uMode == 16) {
    col = evalFairIsleSweater(xUv);
  }

  if (uTestPattern == 1) {
    col = applyTestPattern(col, uv, perim);
  }

  float feather = computeFeatherAlpha(uv);
  float finalAlpha = clamp(col.a * uOpacity * feather, 0.0, 1.0);

  // Output encoding matched to WebGL blendFunc for exact alpha-aware blend modes:
  if (uBlendMode == 2) {
    // Multiply: DST_COLOR * mix(1.0, rgb, alpha)
    fragColor = vec4(mix(vec3(1.0), col.rgb, finalAlpha), 1.0);
  } else if (uBlendMode == 3) {
    // Screen: ONE * (rgb*alpha) + ONE_MINUS_SRC_COLOR * dst
    fragColor = vec4(col.rgb * finalAlpha, finalAlpha);
  } else {
    // Normal & Additive: straight alpha
    fragColor = vec4(col.rgb, finalAlpha);
  }
}
`;

export const FULLSCREEN_QUAD_VS = `#version 300 es
precision highp float;
const vec2 POS[4] = vec2[4](
  vec2(-1.0, -1.0),
  vec2( 1.0, -1.0),
  vec2(-1.0,  1.0),
  vec2( 1.0,  1.0)
);
out vec2 vUv;
void main() {
  vec2 p = POS[gl_VertexID];
  vUv = p * 0.5 + 0.5;
  gl_Position = vec4(p, 0.0, 1.0);
}
`;

export const CROSSFADE_FS = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;

uniform sampler2D uTexA;
uniform sampler2D uTexB;
uniform float uMix;

void main() {
  vec4 a = texture(uTexA, vUv);
  vec4 b = texture(uTexB, vUv);
  float t = smoothstep(0.0, 1.0, clamp(uMix, 0.0, 1.0));
  fragColor = mix(a, b, t);
}
`;

export const MASTER_WARP_FS = `#version 300 es
precision highp float;

in vec3 vProjUv;
in vec2 vCanvasPos;
out vec4 fragColor;

uniform sampler2D uSceneTex;
uniform sampler2D uHousePhotoTex;
uniform int uProjectHousePhoto;
uniform float uPhotoOpacity;
uniform vec2 uPhotoUvScale;
uniform int uShowCalFrame;

void main() {
  // Exact perspective-correct projective division for 4-corner Master Output Warp
  float invW = 1.0 / max(1e-5, vProjUv.z);
  vec2 uv = vProjUv.xy * invW;

  // FBO texture origin is bottom-left (1.0 - uv.y), image texture origin is top-left (uv.y)
  vec4 sceneCol = texture(uSceneTex, vec2(uv.x, 1.0 - uv.y));
  vec3 col = sceneCol.rgb;

  if (uProjectHousePhoto == 1) {
    // Match CSS object-fit (contain = full uncropped photo, cover = cropped fill) identically
    vec2 photoUv = (uv - 0.5) * uPhotoUvScale + 0.5;
    float inPhoto = step(0.0, photoUv.x) * step(photoUv.x, 1.0) * step(0.0, photoUv.y) * step(photoUv.y, 1.0);
    vec4 photo = texture(uHousePhotoTex, clamp(photoUv, 0.0, 1.0)) * inPhoto;
    // Blend projected house photo brightly underneath/with surface guides so operator can line up house live
    col = max(photo.rgb * uPhotoOpacity, col);
  }

  if (uShowCalFrame == 1) {
    // Crisp amber outer projector frame border + center crosshair while actively calibrating
    vec2 edgeDist = min(uv, 1.0 - uv);
    float border = 1.0 - smoothstep(0.002, 0.005, min(edgeDist.x, edgeDist.y));
    vec2 midDist = abs(uv - 0.5);
    float crossHair = (1.0 - smoothstep(0.001, 0.0025, min(midDist.x, midDist.y))) * 0.45;
    col = mix(col, vec3(1.0, 0.72, 0.12), border * 0.9);
    col = mix(col, vec3(0.0, 0.92, 1.0), crossHair);
  }

  fragColor = vec4(col, 1.0);
}
`;
