/**
 * LuminaMap - WebGL2 GLSL ES 3.00 Shader Library
 * Includes perspective-correct projective UV interpolation, exact polygon perimeter
 * distance & arc-length calculation, 6 procedural HeavyM-style generators,
 * media sampling, edge feathering, blackout masks, test patterns, and FBO crossfade.
 */

export const SHADER_CATALOG = [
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
    id: 'physics_bounce',
    name: 'Physics: Window Bounce',
    description: 'Glowing orbs bounce & spark off window frames, edges, and masks',
    params: [
      { key: 'speed', label: 'Sim Speed', min: 0.1, max: 2.5, step: 0.05 },
      { key: 'param1', label: 'Orb Count', min: 0.05, max: 1.0, step: 0.01 },
      { key: 'param2', label: 'Bounce & Trail', min: 0.05, max: 1.0, step: 0.01 },
    ],
  },
  {
    id: 'physics_cascade',
    name: 'Physics: Sill Waterfall',
    description: 'Luminous particles pour down the facade & splash off window sills',
    params: [
      { key: 'speed', label: 'Flow Speed', min: 0.1, max: 2.5, step: 0.05 },
      { key: 'param1', label: 'Flow Density', min: 0.05, max: 1.0, step: 0.01 },
      { key: 'param2', label: 'Splash Trail', min: 0.05, max: 1.0, step: 0.01 },
    ],
  },
  {
    id: 'physics_ricochet',
    name: 'Physics: Laser Ricochet',
    description: 'High-speed light beams ricochet off upper layers & edges',
    params: [
      { key: 'speed', label: 'Beam Speed', min: 0.1, max: 2.5, step: 0.05 },
      { key: 'param1', label: 'Beam Count', min: 0.05, max: 1.0, step: 0.01 },
      { key: 'param2', label: 'Trail Length', min: 0.05, max: 1.0, step: 0.01 },
    ],
  },
  {
    id: 'physics_holiday_snow',
    name: 'Holiday: Snowdrift & Icicles',
    description: 'Continuous snowfall piling into growing static snow mounds & icicles',
    params: [
      { key: 'speed', label: 'Fall Speed', min: 0.1, max: 2.5, step: 0.05 },
      { key: 'param1', label: 'Snow Density', min: 0.05, max: 1.0, step: 0.01 },
      { key: 'param2', label: 'Max Mound Ht', min: 0.05, max: 1.0, step: 0.01 },
    ],
  },
  {
    id: 'physics_holiday_ornaments',
    name: 'Holiday: Bouncing Ornaments',
    description: 'Glossy festive baubles tumble & spark off upper window frames',
    params: [
      { key: 'speed', label: 'Sim Speed', min: 0.1, max: 2.5, step: 0.05 },
      { key: 'param1', label: 'Ornament Qty', min: 0.05, max: 1.0, step: 0.01 },
      { key: 'param2', label: 'Bounce & Glint', min: 0.05, max: 1.0, step: 0.01 },
    ],
  },
  {
    id: 'physics_holiday_fireworks',
    name: 'Holiday: Festive Fireworks',
    description: 'Rockets burst into glowing embers that bounce off upper ledges',
    params: [
      { key: 'speed', label: 'Launch Speed', min: 0.1, max: 2.5, step: 0.05 },
      { key: 'param1', label: 'Burst Density', min: 0.05, max: 1.0, step: 0.01 },
      { key: 'param2', label: 'Ember Trail', min: 0.05, max: 1.0, step: 0.01 },
    ],
  },
  {
    id: 'physics_gingerbread_frosting',
    name: 'Gingerbread: Piping Frosting',
    description: 'Animated piping bag frosts edges & upper windows with dripping icing & bouncing sprinkles',
    params: [
      { key: 'speed', label: 'Piping Speed', min: 0.1, max: 2.5, step: 0.05 },
      { key: 'param1', label: 'Sprinkle Qty', min: 0.05, max: 1.0, step: 0.01 },
      { key: 'param2', label: 'Icing & Drips', min: 0.05, max: 1.0, step: 0.01 },
    ],
  },
  {
    id: 'physics_gingerbread_gumdrops',
    name: 'Gingerbread: Gumdrops & Mints',
    description: 'Squishy sugar-dusted gumdrops & spinning peppermints bounce off ledges',
    params: [
      { key: 'speed', label: 'Cascade Spd', min: 0.1, max: 2.5, step: 0.05 },
      { key: 'param1', label: 'Candy Count', min: 0.05, max: 1.0, step: 0.01 },
      { key: 'param2', label: 'Jelly Bounce', min: 0.05, max: 1.0, step: 0.01 },
    ],
  },
  {
    id: 'physics_gingerbread_crumbs',
    name: 'Gingerbread: Canes & Cookies',
    description: 'Bouncing candy canes & frosted star cookies under scalloped icing drips',
    params: [
      { key: 'speed', label: 'Sim Speed', min: 0.1, max: 2.5, step: 0.05 },
      { key: 'param1', label: 'Treat Count', min: 0.05, max: 1.0, step: 0.01 },
      { key: 'param2', label: 'Icing Swag', min: 0.05, max: 1.0, step: 0.01 },
    ],
  },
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
// 10 = outline, 11 = gradient, 12 = plasma, 13 = weather, 14 = starfield, 15 = brick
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

// Procedural Shader 10: Neon / Laser Outline Tracer
vec4 evalOutline(vec2 uv, vec2 perim) {
  float distPx = perim.x;
  float arc = perim.y;

  float thickness = mix(2.0, 26.0, uParam1);
  float glowRadius = mix(8.0, 72.0, uParam2);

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

// Procedural Shader 13: Rain / Snow Particles
vec4 evalWeather(vec2 uv) {
  float density = mix(6.0, 22.0, uParam1);
  float isRain = uParam2; // 0 = fluffy snow, 1 = rain streaks
  float t = uTime * max(0.05, uSpeed);
  vec3 bg = uColor2 * 0.32;
  float accum = 0.0;

  for (int layer = 0; layer < 4; layer++) {
    float fl = float(layer);
    float scale = density * (0.65 + fl * 0.42);
    float fallRate = mix(0.22, 1.15, isRain) * (0.7 + fl * 0.35);
    vec2 p = uv * vec2(scale, scale * mix(1.0, 0.32, isRain));
    p.y -= t * fallRate;
    p.x += sin(t * (0.7 + fl * 0.25) + fl * 2.1 + p.y * 0.35) * mix(0.45, 0.06, isRain);

    vec2 cell = floor(p);
    vec2 f = fract(p) - 0.5;
    vec2 rnd = hash22(cell + fl * 19.37);
    vec2 offset = (rnd - 0.5) * 0.65;
    vec2 diff = f - offset;

    // Snow: circular soft bokeh; Rain: vertical crisp streak
    diff.x *= mix(1.0, 5.5, isRain);
    float d = length(diff);
    float radius = mix(0.22, 0.16, isRain) * (0.55 + 0.6 * rnd.x);
    float particle = smoothstep(radius, radius * 0.1, d);
    accum += particle * (0.45 + 0.55 * (1.0 - fl * 0.2));
  }

  vec3 col = bg + uColor1 * min(1.5, accum);
  float alpha = clamp(0.45 + accum * 0.9, 0.0, 1.0);
  return vec4(col, alpha);
}

// Procedural Shader 14: Twinkling Starfield
vec4 evalStarfield(vec2 uv) {
  float density = mix(10.0, 34.0, uParam1);
  float t = uTime * uSpeed;
  vec3 bg = mix(uColor2 * 0.25, uColor2 * 0.08, uv.y);
  vec3 stars = vec3(0.0);

  for (int layer = 0; layer < 3; layer++) {
    float fl = float(layer);
    vec2 grid = uv * density * (1.0 + fl * 0.65);
    vec2 cell = floor(grid);
    vec2 f = fract(grid) - 0.5;
    vec2 rnd = hash22(cell + fl * 41.7);

    if (rnd.x > 0.42) {
      vec2 pos = (rnd - 0.5) * 0.72;
      float d = length(f - pos);
      float twinkle = 0.45 + 0.55 * sin(t * (2.0 + rnd.y * 5.0) + rnd.x * 62.8);
      float core = smoothstep(0.11, 0.0, d) * twinkle;
      float flare = exp(-d * 18.0) * twinkle * (0.35 + 0.65 * uParam2);
      vec3 tint = mix(vec3(1.0), uColor1, rnd.y);
      stars += tint * (core + flare);
    }
  }

  // Occasional shooting star when uParam2 > 0.2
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

// Procedural Shader 15: Architectural Brick / Stone Pulse
vec4 evalBrick(vec2 uv) {
  float cols = mix(4.0, 14.0, uParam1);
  float rows = cols * 1.8;
  vec2 st = vec2(uv.x * cols, uv.y * rows);
  float rowId = floor(st.y);
  st.x += mod(rowId, 2.0) * 0.5; // running-bond brick stagger
  vec2 brickId = floor(st);
  vec2 f = fract(st);

  float mortarW = 0.07;
  float edgeX = min(f.x, 1.0 - f.x);
  float edgeY = min(f.y, 1.0 - f.y);
  float mortar = 1.0 - smoothstep(mortarW * 0.4, mortarW, min(edgeX, edgeY * 0.65));

  float rnd = hash21(brickId);
  float wave = 0.5 + 0.5 * sin(uv.y * 5.0 - uTime * uSpeed * 2.2 + uv.x * 2.5 + rnd * 1.8);
  float pulse = pow(wave, 2.5);

  vec3 stoneCol = uColor1 * (0.28 + 0.42 * rnd) + uColor2 * pulse * 0.65;
  vec3 mortarCol = mix(uColor2, vec3(1.0), 0.35) * (0.3 + 0.9 * pulse) * (0.4 + uParam2);
  vec3 col = mix(stoneCol, mortarCol, mortar);
  return vec4(col, 1.0);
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
    // World-space architectural physics trick texture (1:1 aligned with physical house coordinates)
    vec2 worldUv = clamp(vCanvasPos / max(uCanvasSize, vec2(1.0)), 0.0, 1.0);
    vec4 simTex = texture(uTexture, worldUv);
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
