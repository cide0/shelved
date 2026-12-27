// A thick candle in a brass candlestick with a handle.
#define LAMPS 1
const float BRASS = 1.0, WAX = 2.0, WICK = 3.0;
const float TOP = 0.55, FLAME = 0.60;

float line(vec2 p, vec2 a, vec2 b) { vec2 pa = p - a, ba = b - a; return length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0)); }
float brass(vec3 p) {
  vec2 q = vec2(length(p.xz), p.y);
  // The plate with its rim, the foot and the cup around the candle
  float d = line(q, vec2(0.0, 0.03), vec2(0.17, 0.03)) - 0.011;
  d = smin(d, line(q, vec2(0.17, 0.03), vec2(0.243, 0.072)) - 0.009, 0.02);
  d = smin(d, length(q - vec2(0.25, 0.077)) - 0.0145, 0.008);
  d = min(d, length((q - vec2(0.15, 0.012)) * vec2(0.6, 1.0)) - 0.012);
  d = smin(d, line(q, vec2(0.158, 0.03), vec2(0.158, 0.105)) - 0.008, 0.02);
  d = smin(d, length(q - vec2(0.163, 0.11)) - 0.013, 0.006);
  // The handle on the right, turned a little to the front
  vec3 h = p;
  h.xz *= turn(-0.5);
  h -= vec3(0.305, 0.098, 0);
  float ring = length(vec2(length(h.xy * vec2(1.0, 0.92)) - 0.052, h.z)) - 0.0125;
  ring = smin(ring, roundBox(h - vec3(-0.004, 0.066, 0), vec3(0.045, 0.0075, 0.026), 0.007), 0.012);
  return smin(d, ring, 0.008);
}
float drip(vec3 p, float angle, float end, float r) {
  vec2 c = vec2(cos(angle), sin(angle)) * 0.138;
  float d = capsule(p, vec3(c.x, TOP - 0.02, c.y), vec3(c.x * 1.02, end, c.y * 1.02), r);
  return min(d, length(p - vec3(c.x * 1.03, end, c.y * 1.03)) - r * 1.3);
}
float wax(vec3 p) {
  float r = length(p.xz), edge = TOP + (noise(vec3(p.x * 9.0, 3.0, p.z * 9.0)) - 0.5) * 0.034;
  float d = smax(r - 0.14 - 0.003 * noise(p * 14.0), p.y - edge, 0.03);
  // The hollow with molten wax
  d = smax(d, -(length((p - vec3(0, TOP + 0.012, 0)) * vec3(1.0, 2.6, 1.0)) - 0.112) * 0.5, 0.018);
  d = smin(d, drip(p, 1.15, 0.37, 0.015), 0.022);
  d = smin(d, drip(p, 1.75, 0.43, 0.012), 0.02);
  d = smin(d, drip(p, 2.45, 0.30, 0.014), 0.022);
  d = smin(d, drip(p, 0.45, 0.45, 0.013), 0.02);
  return max(d, 0.03 - p.y);
}
float wick(vec3 p) { return min(capsule(p, vec3(0, 0.49, 0), vec3(0, 0.575, 0), 0.0075), capsule(p, vec3(0, 0.575, 0), vec3(0.012, 0.605, 0), 0.007)); }

vec2 scene(vec3 p) {
  vec2 best = closer(vec2(brass(p), BRASS), vec2(wax(p), WAX));
  best = closer(best, vec2(wick(p), WICK));
  return vec2(best.x * 0.75, best.y);
}
float detail(vec3 p) {
  vec2 d = scene(p);
  d.x /= 0.75;
  if (d.y == BRASS) return d.x - fbm(p * 30.0) * 0.0012;
  if (d.y == WAX) return d.x - fbm(p * 22.0) * 0.0035;
  return d.x - noise(p * 200.0) * 0.002;
}
void surface(vec3 p, vec3 n, inout Surface s) {
  float kind = scene(p).y;
  if (kind == BRASS) {
    float worn = fbm(p * 16.0);
    s.color = mix(vec3(0.42, 0.24, 0.075), vec3(0.80, 0.52, 0.19), smoothstep(0.25, 0.65, worn));
    s.metal = 1.0;
    s.roughness = 0.24 + 0.2 * noise(p * 40.0);
  } else if (kind == WAX) {
    s.color = vec3(0.80, 0.69, 0.50) * (0.92 + 0.16 * fbm(p * 12.0));
    s.roughness = 0.38;
    // The flame shines through the upper wax
    float far = TOP + 0.02 - p.y, hollow = smoothstep(0.125, 0.09, length(p.xz)) * step(p.y, TOP + 0.02) * step(TOP - 0.06, p.y);
    s.emission = mix(vec3(1.0, 0.30, 0.055), vec3(1.0, 0.40, 0.10), exp(-far * 14.0)) * (0.55 * exp(-far * 7.0) + 0.12 * hollow);
    if (hollow > 0.5) s.roughness = 0.12;
  } else {
    s.color = vec3(0.025, 0.02, 0.018);
    s.roughness = 0.9;
    s.emission = vec3(1.0, 0.25, 0.03) * 1.5 * smoothstep(0.59, 0.61, p.y);
  }
}

// ---- The flame ----
float wave(float k, float at) { return sin(2.0 * PI * (uPhase * k + at)); }
vec3 glow(vec3 ro, vec3 rd, float far) {
  vec3 a = (vec3(-0.1, 0.55, -0.1) - ro) / rd, b = (vec3(0.1, 0.87, 0.1) - ro) / rd;
  vec3 lo = min(a, b), hi = max(a, b);
  float t0 = max(0.0, max(lo.x, max(lo.y, lo.z))), t1 = min(far, min(hi.x, min(hi.y, hi.z)));
  if (t1 <= t0) return vec3(0);
  const int STEPS = 36;
  float len = (t1 - t0) / float(STEPS), t = t0 + len * rnd();
  float high = 0.235 * (1.0 + 0.05 * wave(2.0, 0.1) + 0.035 * wave(5.0, 0.4));
  vec3 sum = vec3(0);
  for (int i = 0; i < STEPS; i++, t += len) {
    vec3 p = ro + rd * t;
    float v = (p.y - 0.578) / high;
    if (v <= 0.0 || v >= 1.0) continue;
    float bend = v * v * (0.012 * wave(1.0, 0.0) + 0.007 * wave(3.0, 0.3)) + 0.004 * v * sin(v * 7.0 - 2.0 * PI * uPhase * 4.0);
    float r = 0.054 * 1.95 * pow(v, 0.55) * pow(1.0 - v, 0.8);
    float d = length(p.xz - vec2(0.004 + bend, 0)) / r;
    if (d > 1.0) continue;
    float body = smoothstep(1.0, 0.55, d), core = smoothstep(0.95, 0.1, d);
    float dark = 1.0 - 0.72 * smoothstep(0.34, 0.05, v) * smoothstep(1.0, 0.3, d); // around the wick
    vec3 c = mix(vec3(1.0, 0.24, 0.02), vec3(1.0, 0.56, 0.15), core) * (0.6 + 1.7 * core) * dark * smoothstep(0.0, 0.3, v);
    c += vec3(0.05, 0.14, 0.75) * smoothstep(0.26, 0.05, v) * body * 0.5;
    sum += c * body * (1.0 - 0.45 * smoothstep(0.6, 1.0, v));
  }
  return sum * len * 30.0;
}
void lamp(int i, out vec4 place, out vec3 power) {
  place = vec4(0.004, 0.70, 0, 0.03);
  power = vec3(1.0, 0.48, 0.16) * 0.038 * (1.0 + 0.10 * wave(2.0, 0.1) + 0.06 * wave(5.0, 0.4));
}
