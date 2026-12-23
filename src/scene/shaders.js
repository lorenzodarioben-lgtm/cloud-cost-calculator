/** GLSL for the cloudscape: noise, shape volume, raymarch, composite, weather. */

export const MAX_TOWERS = 7;
export const BALLS_PER_TOWER = 5;
export const MAX_SLOTS = 12;
/** Vertical field of view, as frame height at unit distance. */
export const LENS = 0.9;
/** World-space box covered by the baked shape volume. */
export const VOLUME = { low: [-9.5, -1.2, -4.5], high: [9.5, 5.2, 4.5], size: [112, 40, 52] };

const vec3 = (values) => `vec3(${values.map((value) => value.toFixed(3)).join(', ')})`;

export const FULLSCREEN_VERTEX = `#version 300 es
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

/** Bakes one slice of a tileable Perlin-Worley volume. Runs once at start-up. */
export const NOISE_FRAGMENT = `#version 300 es
precision highp float;
precision highp int;
uniform float uSlice;
uniform float uSize;
out vec4 outColor;

uvec3 pcg(uvec3 v) {
  v = v * 1664525u + 1013904223u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  v ^= v >> 16u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  return v;
}
vec3 hash(ivec3 cell, int period) {
  ivec3 c = ((cell % period) + period) % period;
  return vec3(pcg(uvec3(c) + uint(period) * 57u)) / 4294967295.0;
}
float worley(vec3 p, int period) {
  p *= float(period);
  ivec3 cell = ivec3(floor(p));
  vec3 f = fract(p);
  float nearest = 1.0;
  for (int n = 0; n < 27; n++) {
    ivec3 o = ivec3(n % 3, (n / 3) % 3, n / 9) - 1;
    vec3 d = vec3(o) + hash(cell + o, period) - f;
    nearest = min(nearest, dot(d, d));
  }
  return 1.0 - sqrt(nearest);
}
float gradientNoise(vec3 p, int period) {
  p *= float(period);
  ivec3 cell = ivec3(floor(p));
  vec3 f = fract(p);
  vec3 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  float corners[8];
  for (int n = 0; n < 8; n++) {
    ivec3 o = ivec3(n & 1, (n >> 1) & 1, n >> 2);
    corners[n] = dot(hash(cell + o, period) * 2.0 - 1.0, f - vec3(o));
  }
  vec4 x = mix(vec4(corners[0], corners[2], corners[4], corners[6]),
               vec4(corners[1], corners[3], corners[5], corners[7]), u.x);
  vec2 y = mix(x.xz, x.yw, u.y);
  return mix(y.x, y.y, u.z);
}
void main() {
  vec3 p = vec3(gl_FragCoord.xy / uSize, uSlice);
  float w4 = worley(p, 4);
  float w8 = worley(p, 8);
  float w16 = worley(p, 16);
  float perlin = 0.5 + gradientNoise(p, 4) * 0.62 + gradientNoise(p, 8) * 0.31 + gradientNoise(p, 16) * 0.16;
  float billow = w4 * 0.625 + w8 * 0.25 + w16 * 0.125;
  float fine = w8 * 0.6 + w16 * 0.4;
  float base = clamp((perlin - (billow - 1.0)) / (2.0 - billow), 0.0, 1.0);
  outColor = vec4(base, billow, fine, clamp(perlin, 0.0, 1.0));
}`;

/** Decaying velocity field left behind by the pointer. */
export const TRAIL_FRAGMENT = `#version 300 es
precision highp float;
uniform sampler2D uPrevious;
uniform vec2 uSize;
uniform vec2 uAspect;
uniform vec4 uPointer; // xy position (uv), zw velocity
uniform float uDecay;
out vec4 outColor;
void main() {
  vec2 uv = gl_FragCoord.xy / uSize;
  vec4 carried = texture(uPrevious, uv);
  vec4 previous = texture(uPrevious, uv - carried.xy * 0.012);
  vec2 d = (uv - uPointer.xy) * uAspect;
  float splat = exp(-dot(d, d) * 190.0);
  previous.xy = mix(previous.xy * uDecay, uPointer.zw, splat * min(1.0, length(uPointer.zw)) * 0.4);
  previous.z = max(previous.z * uDecay, splat * min(1.0, length(uPointer.zw) * 1.4));
  outColor = vec4(clamp(previous.xy, -1.5, 1.5), previous.z, 1.0);
}`;

/**
 * Bakes one slice of the towers into a volume: signed distance, how much sun
 * reaches each point, and the coloured light inside. The march then needs one
 * lookup where it would otherwise evaluate every sphere at every step.
 */
export const SHAPE_FRAGMENT = `#version 300 es
precision highp float;
uniform float uSlice;
uniform vec2 uSize;
uniform vec4 uBalls[${MAX_TOWERS * BALLS_PER_TOWER}];
uniform int uBallCount;
uniform vec4 uCores[${MAX_TOWERS}];
uniform vec4 uGlow[${MAX_TOWERS}];
uniform int uTowerCount;
uniform vec3 uSun;
layout(location = 0) out vec4 outShape;
layout(location = 1) out vec4 outGlow;

float smin(float a, float b, float k) {
  float h = max(k - abs(a - b), 0.0) / k;
  return min(a, b) - h * h * k * 0.25;
}
float towers(vec3 p) {
  float d = 9.0;
  for (int i = 0; i < uBallCount; i++) d = smin(d, length(p - uBalls[i].xyz) - uBalls[i].w, 0.34);
  return d;
}
void main() {
  vec3 p = mix(${vec3(VOLUME.low)}, ${vec3(VOLUME.high)}, vec3(gl_FragCoord.xy / uSize, uSlice));
  float d = towers(p);
  float shadow = 0.0;
  float reach = 0.4;
  for (int i = 0; i < 7; i++) {
    shadow += clamp(0.12 - towers(p + uSun * reach), 0.0, 0.7) * reach * 0.62;
    reach *= 1.36;
  }
  vec3 glow = vec3(0.0);
  for (int i = 0; i < uTowerCount; i++) {
    vec3 to = p - uCores[i].xyz;
    float r = uCores[i].w;
    float inside = exp(-dot(to, to) / (r * r * 0.72));
    float pool = exp(-dot(to.xz, to.xz) / (r * r * 1.9) - (p.y - 0.05) * (p.y - 0.05) * 3.0) * 0.34;
    glow += uGlow[i].rgb * uGlow[i].a * (inside + pool);
  }
  outShape = vec4(d, exp(-shadow * 1.7), 0.0, 1.0);
  outGlow = vec4(glow, 1.0);
}`;

/** One continuous volume: a sea of cloud with the service towers rising from it. */
export const CLOUD_FRAGMENT = `#version 300 es
precision highp float;
precision highp sampler3D;

uniform vec2 uResolution;
uniform float uTime;
uniform float uFrame;
uniform float uBlend;
uniform sampler3D uNoise;
uniform sampler3D uShape;
uniform sampler3D uGlowMap;
uniform sampler2D uTrail;
uniform sampler2D uPreviousFront;
uniform sampler2D uPreviousBack;
uniform sampler2D uPreviousDepth;

uniform vec3 uEye;
uniform mat3 uView;          // columns: right, up, forward
uniform vec2 uShift;         // lens shift, frame heights
uniform vec3 uEyeBefore;
uniform mat3 uViewBefore;
uniform vec2 uShiftBefore;
uniform float uPlane;        // depth (world z) of the numerals
uniform float uSwell;        // relief of the cloud sea
uniform vec2 uDrift;

uniform vec3 uSun;
uniform vec3 uSunSky;
uniform vec3 uLight;
uniform vec3 uAmbient;
uniform vec3 uShade;
uniform vec3 uHorizonColor;
uniform float uStorm;
uniform vec4 uFlash;         // xyz position, w strength
uniform vec4 uLamp;          // light carried by the pointer
uniform vec3 uLampColor;

layout(location = 0) out vec4 outFront;
layout(location = 1) out vec4 outBack;
layout(location = 2) out vec4 outDepth;

const vec3 LOW = ${vec3(VOLUME.low)};
const vec3 HIGH = ${vec3(VOLUME.high)};

float relief(vec2 q) {
  float a = textureLod(uNoise, vec3(q * 0.043 + uDrift, 0.31), 0.0).g;
  float b = textureLod(uNoise, vec3(q * 0.15 + uDrift * 2.4, 0.67), 0.0).g;
  float far = smoothstep(7.0, 24.0, length(q * vec2(0.85, 1.0)));
  return (a - 0.55) * mix(1.5, 6.4, far) * uSwell + (b - 0.55) * mix(0.9, 1.6, far) + far * 0.3 - 0.2;
}

float macro(vec3 p, out vec3 at, out float sunlit) {
  vec3 q = clamp(p, LOW + 0.12, HIGH - 0.12);
  at = (q - LOW) / (HIGH - LOW);
  vec2 s = textureLod(uShape, at, 0.0).rg;
  sunlit = s.g;
  float tower = s.r + length(p - q);
  float sea = (p.y - relief(p.xz)) * 0.8;
  float h = max(1.1 - abs(tower - sea), 0.0) / 1.1;
  return min(tower, sea) - h * h * 0.275;
}

// Inverted Worley bulges push the surface out into cauliflower billows.
float body(vec3 p, float d) {
  float billow = textureLod(uNoise, p * 0.27 + vec3(uTime * 0.004, uTime * -0.005, 0.0), 0.0).g;
  return d - (billow - 0.52) * 0.95;
}

float detail(vec3 p, float d, float t) {
  float fine = textureLod(uNoise, p * 0.86 + vec3(uTime * 0.012, uTime * -0.01, 0.0), 0.0).b;
  d += (0.6 - fine) * 0.3;
  if (t < 15.0) d += (0.58 - textureLod(uNoise, p * 2.5 - vec3(uTime * 0.016, 0.0, 0.0), 0.0).b) * 0.13 * (1.0 - t / 15.0);
  return d;
}

float phase(float c, float g) {
  float g2 = g * g;
  return (1.0 - g2) / pow(1.0 + g2 - 2.0 * g * c, 1.5);
}

vec3 haze(vec3 rd) {
  float toward = max(0.0, dot(normalize(rd + vec3(0.0, 0.02, 0.0)), uSunSky));
  return mix(uHorizonColor, uLight, pow(toward, 5.0) * 0.42) * (1.0 + 0.35 * pow(toward, 14.0));
}

vec2 project(vec3 world) {
  vec3 to = world - uEyeBefore;
  vec3 v = vec3(dot(to, uViewBefore[0]), dot(to, uViewBefore[1]), dot(to, uViewBefore[2]));
  vec2 p = v.xy / (max(v.z, 0.01) * ${LENS.toFixed(3)}) + uShiftBefore;
  return p * uResolution.y / uResolution + 0.5;
}

vec4 settle(sampler2D map, vec2 was, vec4 now) {
  if (any(lessThan(was, vec2(0.0))) || any(greaterThan(was, vec2(1.0)))) return now;
  return mix(texture(map, was), now, uBlend);
}

void main() {
  vec2 uv = gl_FragCoord.xy / uResolution;
  vec2 p = (gl_FragCoord.xy - 0.5 * uResolution) / uResolution.y - uShift;
  float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))) + uFrame * 0.61803399);
  vec4 trail = texture(uTrail, uv);
  p -= trail.xy * 0.011;
  vec3 rd = normalize(uView * vec3(p * ${LENS.toFixed(3)}, 1.0));
  vec3 ro = uEye;

  float cosine = dot(rd, uSunSky);
  float scatter = mix(phase(cosine, 0.66), phase(cosine, -0.12), 0.7);
  float crossing = rd.z > 0.001 ? (uPlane - ro.z) / rd.z : 1e5;
  vec3 air = haze(rd);
  float parting = trail.z * trail.z * 0.13;

  vec4 layers[2];
  layers[0] = vec4(0.0);
  layers[1] = vec4(0.0);
  vec2 depth = vec2(0.0);
  vec2 mass = vec2(1e-4);
  int layer = 0;
  float through = 1.0;
  float t = 0.25 + jitter * 0.12;

  for (int i = 0; i < 84; i++) {
    if (t > 62.0) break;
    vec3 x = ro + rd * t;
    if (x.y > 5.3 && rd.y >= 0.0) break;
    if (layer == 0 && t > crossing) {
      layers[0].a = 1.0 - through;
      layer = 1;
      if (through < 0.02) break;
      through = 1.0;
    }
    if (through < 0.02) break;
    vec3 at;
    float sunlit;
    float d = macro(x, at, sunlit) + parting * smoothstep(16.0, 8.0, t);
    float stride = max(0.085, t * 0.0135);
    if (d > 0.62) { t += max(stride, (d - 0.5) * 0.85); continue; }
    float solid = body(x, d);
    if (solid > 0.3) { t += max(stride, solid * 0.55); continue; }
    float den = clamp(-detail(x, solid, t) * 4.2, 0.0, 1.0);
    if (den > 0.004) {
      float occlusion = 0.0;
      float reach = 0.17;
      for (int s = 0; s < 3; s++) {
        vec3 q = x + uSun * reach;
        vec3 unusedAt;
        float unusedSun;
        occlusion += clamp(-body(q, macro(q, unusedAt, unusedSun)) * 2.4, 0.0, 1.0) * reach;
        reach *= 2.3;
      }
      float direct = (exp(-occlusion * 4.6) + 0.4 * exp(-occlusion * 1.25)) * mix(0.16, 1.0, sunlit);
      float open = exp(min(0.0, solid) * 1.7);
      float height = smoothstep(-0.7, 2.6, x.y);
      vec3 color = uLight * direct * scatter
        + mix(uShade, uAmbient, 0.2 + 0.8 * height) * (0.18 + 0.72 * open) * mix(0.72, 1.0, sunlit)
        + uHorizonColor * 0.1 * open * (1.0 - height);
      color += textureLod(uGlowMap, at, 0.0).rgb * (0.35 + 0.65 * open);
      vec3 toLamp = x - uLamp.xyz;
      color += uLampColor * uLamp.w * exp(-dot(toLamp, toLamp) * 0.62) * (0.35 + 0.65 * open);
      if (uFlash.w > 0.001) {
        vec3 to = x - uFlash.xyz;
        color += vec3(0.82, 0.88, 1.0) * uFlash.w * exp(-dot(to, to) * 0.42) * 1.9;
      }
      float distant = 1.0 - exp(-pow(t * 0.037, 1.55));
      color = mix(color, air, distant);
      float alpha = 1.0 - exp(-den * mix(6.4, 8.5, uStorm / 3.0) * stride);
      float weight = through * alpha;
      layers[layer].rgb += weight * color;
      depth[layer] += weight * t;
      mass[layer] += weight;
      through *= 1.0 - alpha;
      t += stride;
    } else {
      t += max(stride, solid * 0.5);
    }
  }
  layers[layer].a = 1.0 - through;
  depth = mix(vec2(16.0, 30.0), depth / mass, step(vec2(0.01), mass));

  outFront = settle(uPreviousFront, project(ro + rd * depth.x), layers[0]);
  outBack = settle(uPreviousBack, project(ro + rd * depth.y), layers[1]);
  outDepth = vec4(depth, 0.0, 1.0);
}`;

export const COMPOSITE_FRAGMENT = `#version 300 es
precision highp float;
precision highp sampler3D;
precision highp sampler2DArray;

uniform vec2 uResolution;
uniform vec2 uLowResolution;
uniform float uTime;
uniform sampler2D uFront;
uniform sampler2D uBack;
uniform sampler2D uTrail;
uniform sampler2DArray uGlyphs;
uniform sampler3D uNoise;

uniform vec3 uEye;
uniform mat3 uView;
uniform vec2 uShift;

uniform vec4 uSlots[${MAX_SLOTS}];     // centre x, baseline, scale, morph
uniform vec4 uChars[${MAX_SLOTS}];     // from, to, presence
uniform int uSlotCount;
uniform vec4 uPrice;                   // left x, baseline y, plane z, em size
uniform vec2 uPriceBox;                // width and height, em
uniform float uPriceAlpha;
uniform float uEmission;
uniform vec3 uTint;

uniform vec3 uTop;
uniform vec3 uMid;
uniform vec3 uHorizonColor;
uniform vec3 uLight;
uniform vec3 uShade;
uniform vec3 uSunSky;
uniform vec4 uSunScreen;               // frame xy, shaft strength, unused
uniform float uSunDisc;
uniform vec2 uMoonAt;
uniform float uMoonDisc;
uniform float uStars;
uniform float uStorm;
uniform float uFlashSky;
uniform vec2 uFlashAt;
uniform float uFog;
uniform float uScrim;
uniform float uMist;
uniform float uScroll;
uniform vec3 uPaper;
uniform vec2 uWind;
out vec4 outColor;

float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}

// Cubic B-spline upscale: soft vapour hides the low internal resolution.
vec4 cubic(sampler2D map, vec2 uv) {
  vec2 st = uv * uLowResolution - 0.5;
  vec2 i = floor(st);
  vec2 f = st - i;
  vec2 w0 = (1.0 - f) * (1.0 - f) * (1.0 - f) / 6.0;
  vec2 w1 = (4.0 - 6.0 * f * f + 3.0 * f * f * f) / 6.0;
  vec2 w3 = f * f * f / 6.0;
  vec2 w2 = 1.0 - w0 - w1 - w3;
  vec2 s0 = w0 + w1;
  vec2 s1 = w2 + w3;
  vec2 a = (i - 0.5 + w1 / s0) / uLowResolution;
  vec2 b = (i + 1.5 + w3 / s1) / uLowResolution;
  return (texture(map, a) * s0.x + texture(map, vec2(b.x, a.y)) * s1.x) * s0.y
       + (texture(map, vec2(a.x, b.y)) * s0.x + texture(map, b) * s1.x) * s1.y;
}

vec3 stars(vec3 rd) {
  vec2 q = vec2(atan(rd.x, rd.z), rd.y * 1.1);
  vec3 sum = vec3(0.0);
  for (int layer = 0; layer < 2; layer++) {
    vec2 g = q * (layer == 0 ? 52.0 : 104.0);
    vec2 cell = floor(g);
    float h = hash(cell + float(layer) * 71.0);
    if (h > 0.87) {
      vec2 centre = 0.2 + 0.6 * vec2(hash(cell + 3.1), hash(cell + 7.7));
      float d = length(fract(g) - centre);
      float size = 0.035 + 0.075 * fract(h * 91.7);
      float twinkle = 0.7 + 0.3 * sin(uTime * (0.6 + h * 2.0) + h * 400.0);
      sum += mix(vec3(0.75, 0.85, 1.0), vec3(1.0, 0.9, 0.78), fract(h * 37.0)) * smoothstep(size, 0.0, d) * twinkle * fract(h * 13.0);
    }
  }
  return sum;
}

vec3 heaven(vec3 rd, vec2 frame) {
  float e = rd.y;
  float fair = 1.0 - smoothstep(0.9, 2.5, uStorm);
  float toward = max(0.0, dot(rd, uSunSky));
  vec3 sky = mix(uHorizonColor, uMid, smoothstep(-0.01, 0.24, e));
  sky = mix(sky, uTop, smoothstep(0.12, 0.62, e));
  sky = mix(sky, uLight, pow(toward, 6.0) * 0.34 * smoothstep(0.42, 0.0, abs(e)) * mix(0.35, 1.0, fair));
  if (uStars > 0.01) sky += stars(rd) * uStars * smoothstep(0.03, 0.35, e);

  // High cloud on a real plane overhead, so it recedes to the same horizon.
  if (e > 0.01) {
    vec2 q = rd.xz / (e + 0.09) * 0.052;
    vec2 streak = vec2(q.x * 0.55 + q.y * 0.2, q.y * 1.3 - q.x * 0.24);
    float a = texture(uNoise, vec3(streak * 0.8 + uWind, 0.21)).a;
    float b = texture(uNoise, vec3(streak * vec2(2.4, 3.6) + uWind * 1.8, 0.63)).a;
    float gloom = smoothstep(1.0, 3.0, uStorm);
    float cover = smoothstep(mix(0.5, 0.24, gloom), mix(0.86, 0.7, gloom), a * 0.64 + b * 0.36) * smoothstep(0.01, 0.16, e);
    vec3 lit = mix(mix(uHorizonColor, uLight, 0.55), mix(uShade, uTop, 0.55) * (0.5 + 1.1 * b), gloom);
    sky = mix(sky, lit * (1.0 + 0.7 * pow(toward, 8.0) * fair), cover * mix(0.4 - 0.22 * uStars, 0.88, gloom));
  }

  sky += uLight * uSunDisc * fair * (pow(toward, 60.0) * 0.32 + pow(toward, 900.0) * 0.9);

  // Both discs are drawn in the frame, so a wide lens never stretches them.
  sky = mix(sky, vec3(1.9, 1.66, 1.3), smoothstep(0.031, 0.0285, length(frame - uSunScreen.xy)) * uSunDisc * fair);
  if (uMoonDisc * fair > 0.01) {
    vec2 face = frame - uMoonAt;
    float moon = length(face);
    float seas = texture(uNoise, vec3(face * 5.0 + 0.4, 0.4)).r * 0.6 + texture(uNoise, vec3(face * 13.0, 0.7)).g * 0.4;
    float ball = sqrt(max(0.0, 1.0 - moon * moon / 0.0014));
    sky += uLight * uMoonDisc * fair * (exp(-moon * 8.0) * 0.2 + exp(-moon * 26.0) * 0.4);
    sky = mix(sky, vec3(0.98, 0.98, 1.0) * mix(0.62, 1.25, smoothstep(0.3, 0.62, seas)) * (0.55 + 0.55 * ball), smoothstep(0.0374, 0.0358, moon) * uMoonDisc * fair);
  }
  sky += vec3(0.7, 0.78, 1.0) * uFlashSky * 0.09;
  return sky;
}

// Halo distance, in units of each character's own size.
float aura;

/** Signed distance to the written price, in em. Positive inside. */
float price(vec2 q) {
  float best = -0.16;
  aura = -0.2;
  for (int i = 0; i < uSlotCount; i++) {
    vec4 slot = uSlots[i];
    if (slot.z < 0.02) continue;
    vec2 local = (q - slot.xy) / slot.z;
    if (abs(local.x) > 0.56 || local.y < -0.2 || local.y > 0.94) continue;
    vec2 uv = vec2(local.x / 1.15 + 0.5, 0.82 - local.y / 1.15);
    vec4 chars = uChars[i];
    float from = texture(uGlyphs, vec3(uv, chars.x)).r;
    float to = texture(uGlyphs, vec3(uv, chars.y)).r;
    // Halfway through, the shape loosens into vapour before it re-forms.
    float loose = sin(3.14159 * slot.w);
    float d = mix(from, to, smoothstep(0.0, 1.0, slot.w)) - (1.0 - chars.z) * 0.12;
    // Fade to nothing before the edge of the cell, so no box can show.
    float edge = max(abs(local.x) - 0.38, max(local.y - 0.76, -0.04 - local.y));
    d -= smoothstep(0.0, 0.16, edge) * 0.18;
    if (loose > 0.01) d -= loose * (0.01 + 0.07 * (1.0 - texture(uNoise, vec3(q * 1.7, uTime * 0.1)).b));
    best = max(best, d * slot.z);
    aura = max(aura, d);
  }
  return best;
}

void main() {
  vec2 uv = gl_FragCoord.xy / uResolution;
  vec2 frame = (gl_FragCoord.xy - 0.5 * uResolution) / uResolution.y;
  vec3 rd = normalize(uView * vec3((frame - uShift) * ${LENS.toFixed(3)}, 1.0));
  vec4 trail = texture(uTrail, uv);
  float grain = hash(gl_FragCoord.xy + fract(uTime) * 61.0);

  vec3 color = vec3(0.0);
  // Inside the cloud the landscape is fully covered: skip all of it.
  if (uMist < 0.998) {
    color = heaven(rd, frame);
    vec4 back = cubic(uBack, uv);
    color = color * (1.0 - back.a) + back.rgb;

    // The price is solid: slices behind the face give it real thickness, so it
    // turns with the camera and disappears behind the towers in front of it.
    if (uPriceAlpha > 0.002 && rd.z > 0.05) {
      const int SLICES = 7;
      float toFace = (uPrice.z - uEye.z) / rd.z;
      vec2 face = ((uEye + rd * toFace).xy - uPrice.xy) / uPrice.w;
      if (toFace > 0.0 && face.x > -0.5 && face.x < uPriceBox.x + 0.5 && face.y > -0.5 && face.y < 1.4) {
        face += trail.xy * 0.007;
        float aa = max(0.0012, 1.1 * toFace * ${LENS.toFixed(3)} / (uResolution.y * uPrice.w));
        float wear = min(trail.z, 0.8) * 0.007 * (1.4 - texture(uNoise, vec3(face * 1.3, 0.2 + uTime * 0.03)).b);
        float mist = smoothstep(0.5, -0.06, face.y);
        vec3 air = mix(uHorizonColor, uLight, 0.3);
        for (int k = SLICES; k >= 1; k--) {
          float depth = float(k) / float(SLICES);
          float t = (uPrice.z + depth * 0.62 - uEye.z) / rd.z;
          vec2 q = ((uEye + rd * t).xy - uPrice.xy) / uPrice.w + trail.xy * 0.007;
          float a = smoothstep(-aa, aa, price(q) - wear);
          vec3 wall = mix(uMid, uTop, 0.35 + 0.4 * depth) * (0.95 - 0.35 * depth) + uTint * uEmission * 0.22;
          color = mix(color, mix(wall, air, mist * 0.55), a * uPriceAlpha);
        }
        float d = price(face) - wear;
        float near = min(0.0, aura);
        float e = 0.011;
        vec2 slope = vec2(price(face + vec2(e, 0.0)) - price(face - vec2(e, 0.0)), price(face + vec2(0.0, e)) - price(face - vec2(0.0, e)));
        vec2 toLight = normalize(vec2(uSunSky.x, 0.5));
        float bevel = smoothstep(0.02, 0.0, d) * dot(normalize(slope + 1e-6), -toLight);
        // Warm where the face looks at the sun, sky-coloured where it turns away.
        float along = clamp(0.5 + (face.x / uPriceBox.x - 0.5) * sign(uSunSky.x), 0.0, 1.0);
        vec3 cool = mix(vec3(0.82, 0.87, 1.0), uMid, 0.34) * 0.92;
        vec3 ink = mix(cool, mix(vec3(1.0), uLight, 0.5) * 1.12, smoothstep(0.0, 1.0, along * 0.75 + 0.25 * smoothstep(0.0, 0.75, face.y)));
        ink += bevel * 0.34 * uLight - max(0.0, -bevel) * 0.3;
        // Shade of passing cloud, drifting across the face.
        float passing = texture(uNoise, vec3(face * 0.23 + uWind * 3.0, 0.8)).g;
        ink *= 0.86 + 0.24 * smoothstep(0.42, 0.72, passing);
        ink = mix(ink, uTint * 1.15, 0.12 * uEmission);
        ink = mix(ink, air, mist * 0.42);
        ink = ink * 1.42 + uFlashSky * 0.16;
        float halo = max(0.0, exp(near * 17.0) - 0.07) * (0.09 + 0.22 * uEmission);
        color += mix(uLight, uTint, 0.35) * halo * uPriceAlpha * (1.0 - smoothstep(-aa, aa, d));
        color = mix(color, ink, smoothstep(-aa, aa, d) * uPriceAlpha);
      }
    }

    vec4 front = cubic(uFront, uv);
    color = color * (1.0 - front.a) + front.rgb;

    // Light shafts: march towards the sun and gather what the cloud lets through.
    if (uSunScreen.z > 0.01) {
      vec2 to = (uSunScreen.xy - frame) * uResolution.y / uResolution;
      float gathered = 0.0;
      for (int i = 0; i < 12; i++) {
        vec2 at = uv + to * (float(i) + grain) / 12.0 * 0.92;
        vec2 inside = step(vec2(0.0), at) * step(at, vec2(1.0));
        gathered += (1.0 - texture(uFront, at).a) * (1.0 - texture(uBack, at).a) * inside.x * inside.y * (1.0 - float(i) / 16.0);
      }
      float near = exp(-length(uSunScreen.xy - frame) * 2.1);
      color += uLight * gathered / 12.0 * near * uSunScreen.z;
    }

    color += vec3(0.62, 0.72, 1.0) * uFlashSky * exp(-length(frame - uFlashAt) * 3.4) * 0.42;
    color = mix(color, mix(uHorizonColor, uMid, 0.25 + uv.y * 0.35), uFog);

    // The near sea falls into shade, which grounds the frame and carries type.
    float foot = smoothstep(0.46, 0.0, uv.y);
    color = mix(color, uShade * 0.34 + uTop * 0.1, foot * uScrim);
    color *= 1.0 - 0.32 * (1.0 - uMist) * smoothstep(0.5, 1.2, length(frame * vec2(0.72, 1.0)));

    // Filmic shoulder: sunlit vapour rolls off instead of clipping.
    vec3 over = max(color - 0.68, 0.0);
    color = min(color, 0.68) + 0.32 * (1.0 - exp(-over * 1.2));
  }

  // Inside the cloud: banks of vapour, lit from the sun's side, that stream
  // past with the scroll and part around the pointer. Its brightness stays
  // within a fixed band of the paper colour, because body text sits on it.
  if (uMist > 0.002) {
    vec2 q = frame * vec2(0.24, 0.34) - vec2(0.0, uScroll * 0.3) + trail.xy * 0.16;
    vec2 warp = texture(uNoise, vec3(q * 0.8 + uWind * 3.0, 0.2)).ra;
    vec3 at = vec3(q + (warp - 0.5) * 0.34 + uWind * 4.0, 0.42 + uTime * 0.004);
    float bank = texture(uNoise, at).g * 0.62 + texture(uNoise, at * 2.3).g * 0.26 + texture(uNoise, at * 5.1).b * 0.12;
    vec2 aim = vec2(sign(uSunSky.x), 0.8) * 0.045;
    float beyond = texture(uNoise, at + vec3(aim, 0.0)).g * 0.62 + texture(uNoise, at * 2.3 + vec3(aim, 0.0) * 2.3).g * 0.26 + 0.07;
    float relief = clamp((bank - beyond) * 3.4, -1.0, 1.0);
    float veil = smoothstep(0.3, 0.75, bank);
    vec3 vapour = uPaper * (0.83 + 0.15 * veil + 0.12 * relief);
    vapour += uLight * uPaper * max(0.0, relief) * 0.14 + uPaper * trail.z * 0.1;
    float close = smoothstep(0.0, 1.0, uMist * 1.35 - 0.35 * (1.0 - bank));
    color = mix(color, vapour, close);
  }
  color = pow(max(color, 0.0), vec3(1.0 / 2.2));
  color += (grain - 0.5) / 72.0;
  outColor = vec4(color, 1.0);
}`;

/** Rain through the whole frame, in layers of depth. */
export const RAIN_VERTEX = `#version 300 es
precision highp float;
uniform float uTime;
uniform float uSlant;
uniform float uAspect;
out float vAlong;
out float vFade;
float hash(float n) { return fract(sin(n * 127.1) * 43758.5453); }
void main() {
  float id = float(gl_InstanceID);
  float a = hash(id + 1.0), b = hash(id + 17.0), c = hash(id + 31.0);
  float along = (gl_VertexID == 1 || gl_VertexID == 2 || gl_VertexID == 4) ? 1.0 : 0.0;
  float side = (gl_VertexID == 2 || gl_VertexID == 4 || gl_VertexID == 5) ? 1.0 : -1.0;
  float near = c * c;
  float cycle = fract(uTime * mix(0.8, 2.1, near) + b);
  float y = mix(0.62, -0.62, cycle);
  float x = (a - 0.5) * (uAspect + 0.5) - uSlant * (y - 0.6);
  vec2 dir = normalize(vec2(uSlant, -1.0));
  float size = mix(0.028, 0.13, near);
  vec2 p = vec2(x, y) + dir * size * along + vec2(-dir.y, dir.x) * side * mix(0.0005, 0.0013, near);
  vAlong = along;
  vFade = mix(0.35, 1.0, near);
  gl_Position = vec4(p.x * 2.0 / uAspect, p.y * 2.0, 0.0, 1.0);
}`;

export const RAIN_FRAGMENT = `#version 300 es
precision highp float;
uniform vec3 uColor;
uniform float uAlpha;
in float vAlong;
in float vFade;
out vec4 outColor;
void main() {
  float a = vAlong * vFade * uAlpha;
  outColor = vec4(uColor * a, a);
}`;

export const BOLT_VERTEX = `#version 300 es
precision highp float;
layout(location = 0) in vec4 aSegment;  // from xy, to xy
layout(location = 1) in float aWidth;
uniform float uAspect;
uniform float uSpread;
out float vSide;
void main() {
  float along = (gl_VertexID == 1 || gl_VertexID == 2 || gl_VertexID == 4) ? 1.0 : 0.0;
  float side = (gl_VertexID == 2 || gl_VertexID == 4 || gl_VertexID == 5) ? 1.0 : -1.0;
  vec2 dir = normalize(aSegment.zw - aSegment.xy + 1e-6);
  float w = aWidth * uSpread;
  vec2 p = mix(aSegment.xy - dir * w * 0.3, aSegment.zw + dir * w * 0.3, along) + vec2(-dir.y, dir.x) * side * w;
  vSide = side;
  gl_Position = vec4(p.x * 2.0 / uAspect, p.y * 2.0, 0.0, 1.0);
}`;

export const BOLT_FRAGMENT = `#version 300 es
precision highp float;
uniform vec4 uTint;
uniform float uSoft;
in float vSide;
out vec4 outColor;
void main() {
  float d = 1.0 - abs(vSide);
  float a = mix(smoothstep(0.0, 0.5, d), d * d, uSoft) * uTint.a;
  outColor = vec4(uTint.rgb * a, 0.0);
}`;
