// A small stone fireplace with an oak mantel. One unit is 100 pixels of the shelf.
#define LAMPS 3
const float STONE = 1.0, ARCH = 2.0, MORTAR = 3.0, HEARTH = 4.0, WOOD = 5.0, IRON = 6.0, LOG = 7.0, EMBER = 8.0;
const float ROW = 0.1333;

/** The opening: straight up to 0.5, then round. */
float opening(vec2 q, float r) { q.y -= 0.5; return q.y > 0.0 ? length(q) - r : abs(q.x) - r; }

// ---- The stones ----
/** The left and right edge of the stone at x in a row, on one side. */
vec2 stoneAt(float x, float row, float side) {
  float jitter = (hash(row * 3.1 + side * 7.7) - 0.5) * 0.07;
  bool split = mod(row + (side > 0.0 ? 1.0 : 0.0), 2.0) > 0.5;
  if (row < 2.5) return !split ? vec2(0.36, 0.64) : x < 0.5 + jitter ? vec2(0.36, 0.5 + jitter) : vec2(0.5 + jitter, 0.64);
  if (row < 4.5) return vec2(0.0, 0.64);
  float a = row < 5.5 ? 0.48 + jitter : 0.24 + jitter, b = row < 5.5 ? 0.64 : 0.45 + jitter;
  return x < a ? vec2(0.0, a) : x < b ? vec2(a, b) : vec2(b, 0.64);
}
float stoneId(vec2 e, float row, float side) { return row * 5.3 + side * 2.7 + e.y * 31.0; }
float stoneBox(vec3 p, vec2 e, float row, float side) {
  float id = stoneId(e, row, side), y0 = 0.1 + row * ROW;
  vec3 lo = vec3(e.x, y0, -0.3), hi = vec3(e.y, y0 + ROW, 0.243 + 0.022 * hash(id));
  vec3 q = vec3(abs(p.x), p.yz) - (lo + hi) * 0.5;
  q.z -= q.x * (hash(id + 1.0) - 0.5) * 0.08 + q.y * (hash(id + 2.0) - 0.5) * 0.12;
  float d = roundBox(q, (hi - lo) * 0.5 - vec3(0.0055, 0.0055, 0.0), 0.024);
  if (row > 2.5) d = smax(d, 0.518 - length(p.xy - vec2(0, 0.5)), 0.03);
  return d - (noise(p * 13.0 + id * 9.0) - 0.5) * 0.012;
}
/** The distance, and the number of the stone. */
vec2 stones(vec3 p) {
  float side = p.x < 0.0 ? -1.0 : 1.0, x = abs(p.x), y = (p.y - 0.1) / ROW, row = clamp(floor(y), 0.0, 6.0);
  vec2 e = stoneAt(x, row, side);
  vec2 best = vec2(stoneBox(p, e, row, side), stoneId(e, row, side));
  vec2 e2 = stoneAt(x > (e.x + e.y) * 0.5 ? e.y + 0.01 : e.x - 0.01, row, side);
  best = closer(best, vec2(stoneBox(p, e2, row, side), stoneId(e2, row, side)));
  float row2 = clamp(row + (fract(y) > 0.5 ? 1.0 : -1.0), 0.0, 6.0);
  vec2 e3 = stoneAt(x, row2, side);
  return closer(best, vec2(stoneBox(p, e3, row2, side), stoneId(e3, row2, side)));
}
vec2 archStones(vec3 p) {
  vec2 q = p.xy - vec2(0, 0.5);
  float r = length(q), wide = PI / 9.0, k = clamp(floor(atan(q.y, q.x) / wide), 0.0, 8.0);
  if (q.y < 0.0) k = q.x > 0.0 ? 0.0 : 8.0;
  float middle = (k + 0.5) * wide;
  vec2 u = vec2(cos(middle), sin(middle));
  float along = dot(q, u), across = dot(q, vec2(-u.y, u.x));
  bool key = k == 4.0;
  float outer = key ? 0.53 : 0.505, front = key ? 0.29 : 0.262 + 0.014 * hash(k + 40.0);
  float side = (abs(across) - along * tan(wide * 0.5)) * cos(wide * 0.5) + 0.005;
  vec3 s = vec3(side, abs(along - (0.36 + outer) * 0.5) - (outer - 0.36) * 0.5, abs(p.z) - front) + 0.022;
  float d = length(max(s, 0.0)) + min(max(s.x, max(s.y, s.z)), 0.0) - 0.022;
  return vec2(d - (noise(p * 13.0 + k * 9.0) - 0.5) * 0.01, 100.0 + k);
}

float fireboxCut(vec3 p) {
  float r = 0.366 - 0.11 * clamp((0.2 - p.z) / 0.46, 0.0, 1.0);
  return max(opening(p.xy, r), -0.26 - p.z);
}
float mortar(vec3 p) {
  float d = roundBox(p - vec3(0, 0.565, -0.04), vec3(0.625, 0.465, 0.27), 0.01);
  return max(d, -fireboxCut(p)) ;
}

float hearth(vec3 p) {
  float x = p.x + 0.02, k = x < -0.24 ? 0.0 : x < 0.27 ? 1.0 : 2.0;
  vec2 e = k == 0.0 ? vec2(-0.72, -0.24) : k == 1.0 ? vec2(-0.24, 0.27) : vec2(0.27, 0.76);
  float front = 0.44 + 0.012 * hash(k + 3.0);
  float d = roundBox(p - vec3((e.x + e.y) * 0.5 - 0.02, 0.05, front * 0.5 - 0.17), vec3((e.y - e.x) * 0.5 - 0.003, 0.05, front * 0.5 + 0.17), 0.018);
  return d - (noise(p * 9.0 + k * 5.0) - 0.5) * 0.007;
}

// ---- The wood ----
float mantel(vec3 p) {
  float d = roundBox(p - vec3(0, 1.099, 0.045), vec3(0.735, 0.066, 0.345), 0.016);
  d -= (noise(p * vec3(3.0, 9.0, 9.0)) - 0.5) * 0.007;
  // The two brackets
  vec3 q = vec3(abs(p.x) - 0.55, p.y - 0.95, p.z);
  float bracket = roundBox(q - vec3(0, 0, 0.27), vec3(0.04, 0.095, 0.085), 0.01);
  bracket = smax(bracket, 0.12 - length(q.yz - vec2(-0.105, 0.405)), 0.012);
  return min(d, bracket);
}

// ---- The fire ----
struct Log { vec3 at; float yaw, tilt, half_, radius; };
Log logOf(int i) {
  if (i == 0) return Log(vec3(0.0, 0.215, 0.075), 0.07, 0.02, 0.265, 0.05);
  if (i == 1) return Log(vec3(0.015, 0.218, -0.065), -0.06, -0.03, 0.25, 0.054);
  return Log(vec3(-0.005, 0.305, 0.01), 0.42, 0.13, 0.215, 0.044);
}
vec3 inLog(vec3 p, Log l) { p -= l.at; p.xz *= turn(l.yaw); p.xy *= turn(l.tilt); return p; }
float logs(vec3 p, out int which) {
  float best = 1e3;
  for (int i = 0; i < 3; i++) {
    Log l = logOf(i);
    vec3 q = inLog(p, l);
    q.yz += vec2(0.012, 0.008) * sin(q.x * 9.0 + float(i) * 2.0);
    float r = l.radius + 0.005 * sin(atan(q.z, q.y) * 3.0 + q.x * 5.0 + float(i));
    vec2 s = vec2(length(q.yz) - r, abs(q.x) - l.half_) + 0.008;
    float d = length(max(s, 0.0)) + min(max(s.x, s.y), 0.0) - 0.008;
    if (d < best) { best = d; which = i; }
  }
  return best;
}
float iron(vec3 p) {
  vec3 q = vec3(abs(p.x) - 0.2, p.yz);
  float d = capsule(q, vec3(0, 0.15, -0.2), vec3(0, 0.15, 0.185), 0.012);
  d = min(d, capsule(q, vec3(0, 0.11, 0.185), vec3(0, 0.27, 0.185), 0.012));
  d = min(d, length(q - vec3(0, 0.29, 0.185)) - 0.024);
  d = min(d, capsule(q, vec3(-0.035, 0.108, 0.185), vec3(0.035, 0.108, 0.185), 0.011));
  return min(d, capsule(p, vec3(-0.2, 0.19, 0.185), vec3(0.2, 0.19, 0.185), 0.008));
}
float embers(vec3 p) {
  vec3 q = (p - vec3(0, 0.095, -0.01)) / vec3(0.29, 0.055, 0.17);
  float d = (length(q) - 1.0) * 0.055;
  return d - (noise(p * 34.0) - 0.4) * 0.03;
}

/** The distance to the closest part, and what it is. */
vec2 scene(vec3 p) {
  vec2 best = vec2(mantel(p), WOOD);
  best = closer(best, vec2(hearth(p), HEARTH));
  best = closer(best, vec2(mortar(p), MORTAR));
  if (p.y > 0.06) {
    best = closer(best, vec2(stones(p).x, STONE));
    best = closer(best, vec2(archStones(p).x, ARCH));
  }
  // The logs are only looked at closely nearby
  float box = roundBox(p - vec3(0, 0.23, 0), vec3(0.31, 0.15, 0.22), 0.0);
  if (box > 0.05) best = closer(best, vec2(box, IRON));
  else {
    int which;
    best = closer(best, vec2(iron(p), IRON));
    best = closer(best, vec2(logs(p, which), LOG));
    best = closer(best, vec2(embers(p), EMBER));
  }
  return vec2(best.x * 0.72, best.y);
}

vec2 brickAt(vec3 p, out float id) {
  vec2 q = p.z < -0.245 ? p.xy : p.zy + vec2(3.0, 0);
  q = (q - vec2(0, 0.1)) / vec2(0.13, 0.058);
  float row = floor(q.y);
  q.x += 0.5 * mod(row, 2.0);
  id = floor(q.x) * 3.3 + row * 7.1;
  vec2 f = fract(q);
  return min(f, 1.0 - f) * vec2(0.13, 0.058);
}
bool inFirebox(vec3 p) { return p.z < 0.2 && opening(p.xy, 0.4) < 0.0 && p.y > 0.1; }

/** The same with everything small, only for the light on it. */
float detail(vec3 p) {
  vec2 d = scene(p);
  d.x /= 0.72;
  if (d.y == STONE || d.y == ARCH) return d.x - fbm(p * 38.0) * 0.0055 - noise(p * 160.0) * 0.0006;
  if (d.y == HEARTH) return d.x - fbm(p * 30.0) * 0.004 - noise(p * 150.0) * 0.0005;
  if (d.y == WOOD) return d.x - fbm(p * vec3(5.0, 70.0, 70.0)) * 0.0045 - noise(p * vec3(12.0, 190.0, 190.0)) * 0.0008;
  if (d.y == MORTAR) {
    if (inFirebox(p)) { float id; vec2 b = brickAt(p, id); return d.x - smoothstep(0.0, 0.007, min(b.x, b.y)) * 0.006 - fbm(p * 40.0) * 0.003; }
    return d.x - fbm(p * 60.0) * 0.004;
  }
  if (d.y == LOG) {
    int i; logs(p, i);
    Log l = logOf(i);
    vec3 q = inLog(p, l);
    if (abs(q.x) > l.half_ - 0.004) return d.x - sin(length(q.yz) * 700.0) * 0.0004;
    return d.x - abs(noise(q * vec3(16.0, 75.0, 75.0)) - 0.5) * 0.016 - fbm(q * 60.0) * 0.004;
  }
  if (d.y == EMBER) return d.x - fbm(p * 90.0) * 0.004;
  return d.x - fbm(p * 90.0) * 0.0008;
}

void surface(vec3 p, vec3 n, inout Surface s) {
  float kind = scene(p).y;
  float soot = smoothstep(0.34, 0.12, p.z) * smoothstep(0.42, 0.36, opening(p.xy, 0.0)) * step(0.1, p.y);
  if (kind == STONE || kind == ARCH || kind == HEARTH) {
    float id = kind == STONE ? stones(p).y : kind == ARCH ? archStones(p).y : 200.0 + floor((p.x + 0.26) / 0.51);
    vec3 warm = vec3(0.42, 0.31, 0.20), gray = vec3(0.27, 0.255, 0.235), light = vec3(0.50, 0.42, 0.32);
    float h = hash(id * 1.7);
    vec3 c = h < 0.4 ? mix(warm, light, h * 2.0) : mix(gray, light, (h - 0.4) * 1.1);
    if (kind == ARCH) c = mix(c, light, 0.35);
    if (kind == HEARTH) c = mix(gray, warm, 0.25) * 0.85;
    float f = fbm(p * 11.0 + id);
    c *= 0.62 + 0.8 * f;
    c *= 0.86 + 0.28 * noise(p * 70.0 + id);
    c = mix(c, c * vec3(1.12, 0.93, 0.74), smoothstep(0.5, 0.75, fbm(p * 6.0 + id * 3.0)));
    s.color = mix(c, vec3(0.03, 0.026, 0.023), soot * 0.75);
    s.roughness = 0.75;
  } else if (kind == MORTAR) {
    s.color = vec3(0.33, 0.30, 0.26) * (0.7 + 0.6 * fbm(p * 40.0));
    s.roughness = 0.95;
    if (inFirebox(p)) {
      float id; vec2 b = brickAt(p, id);
      vec3 brick = mix(vec3(0.12, 0.062, 0.042), vec3(0.19, 0.095, 0.062), hash(id)) * (0.6 + 0.8 * fbm(p * 25.0));
      s.color = mix(vec3(0.075, 0.065, 0.06), brick, smoothstep(0.002, 0.007, min(b.x, b.y)));
      s.color = mix(s.color, vec3(0.016, 0.014, 0.013), clamp(0.3 + p.y * 0.8 + (fbm(p * 7.0) - 0.5) * 1.6 - 0.05, 0.0, 0.95));
    }
  } else if (kind == WOOD) {
    vec3 q = p * vec3(1.6, 13.0, 13.0);
    float ring = fract(length((p.yz - vec2(0.9, -0.25)) * vec2(1.0, 0.8)) * 17.0 + noise(q) * 1.4 + noise(p * vec3(4.0, 3.0, 3.0)) * 1.2);
    float line = smoothstep(0.0, 0.75, ring) * smoothstep(1.0, 0.8, ring);
    vec3 c = mix(vec3(0.20, 0.095, 0.042), vec3(0.085, 0.038, 0.018), line * 0.75);
    c *= 0.65 + 0.75 * fbm(p * vec3(6.0, 95.0, 95.0));
    s.color = c * vec3(1.05, 0.9, 0.8);
    s.roughness = 0.5 + 0.25 * noise(p * vec3(8.0, 80.0, 80.0));
  } else if (kind == IRON) {
    s.color = vec3(0.09, 0.085, 0.085);
    s.roughness = 0.42;
    s.metal = 0.6;
  } else if (kind == LOG) {
    int i; logs(p, i);
    Log l = logOf(i);
    vec3 q = inLog(p, l);
    float char_ = smoothstep(0.24, 0.05, abs(p.x + 0.02) + (fbm(p * 14.0) - 0.5) * 0.2);
    if (abs(q.x) > l.half_ - 0.004) {
      float r = length(q.yz) / l.radius;
      s.color = mix(vec3(0.56, 0.35, 0.17), vec3(0.36, 0.2, 0.09), 0.5 + 0.5 * sin(r * 34.0 + noise(q * 40.0) * 2.0));
      s.color *= mix(1.0, 0.35, smoothstep(0.82, 0.95, r));
    } else {
      float ridge = abs(noise(q * vec3(16.0, 75.0, 75.0)) - 0.5) * 2.0;
      s.color = mix(vec3(0.045, 0.026, 0.016), vec3(0.23, 0.14, 0.085), smoothstep(0.02, 0.6, ridge)) * (0.6 + 0.8 * fbm(q * 20.0));
      s.color = mix(s.color, vec3(0.014, 0.012, 0.011), char_ * 0.9);
      // Glowing cracks, mostly below
      float crack = smoothstep(0.07, 0.01, abs(noise(q * vec3(30.0, 42.0, 42.0) + 7.0) - 0.5)) * char_ * smoothstep(0.5, -0.4, n.y);
      s.emission = vec3(1.0, 0.17, 0.02) * crack * 3.0;
    }
    s.roughness = 0.85;
  } else if (kind == EMBER) {
    float hot = smoothstep(0.6, 0.25, noise(p * 34.0)) * smoothstep(1.0, 0.5, length(p.xz / vec2(0.29, 0.19)));
    s.color = mix(vec3(0.16, 0.145, 0.135), vec3(0.03), noise(p * 50.0));
    s.emission = mix(vec3(0.9, 0.08, 0.008), vec3(1.0, 0.33, 0.05), hot) * (0.15 + hot * 7.0) * smoothstep(1.02, 0.7, length(p.xz / vec2(0.3, 0.2)));
    s.roughness = 0.9;
  }
}

// ---- The flames: they shine, but are not solid ----
const int TONGUES = 7;
// x, z, height, width
const vec4 tongue[TONGUES] = vec4[](
  vec4(-0.02, -0.02, 0.58, 0.088), vec4(-0.125, 0.0, 0.46, 0.072), vec4(0.1, -0.01, 0.48, 0.076),
  vec4(-0.2, -0.02, 0.33, 0.055), vec4(0.185, 0.0, 0.35, 0.056), vec4(-0.06, 0.05, 0.30, 0.055), vec4(0.05, 0.06, 0.26, 0.05));
float beat(float k) { return 0.5 + 0.5 * sin(2.0 * PI * (uPhase * (1.0 + mod(k, 3.0)) + hash(k + 9.0))); }

/** x: how dense, y: how hot. */
vec2 flame(vec3 p) {
  vec2 sum = vec2(0);
  float up = p.y - 0.2;
  float rise = uPhase * 8.0;
  vec3 w = vec3(p.x * 6.0, p.y * 5.0 - rise, p.z * 6.0);
  float bend = (noise8(w) - 0.5) * 0.16 + (noise8(w * vec3(2.0, 1.0, 2.0) + 3.3) - 0.5) * 0.06;
  for (int i = 0; i < TONGUES; i++) {
    vec4 t = tongue[i];
    float k = float(i), v = up / (t.z * (0.86 + 0.24 * beat(k)));
    if (v < -0.1 || v > 1.0) continue;
    float w = max(v + 0.1, 0.0), r = t.w * 1.75 * pow(w, 0.45) * pow(1.0 - v, 0.85);
    vec2 c = t.xy + vec2(-t.x * 0.2 * v * v + bend * v * 1.3 + 0.03 * v * sin(v * 5.0 + k * 2.1), 0.0);
    float d = length((p.xz - c) / vec2(1.0, 0.8)) / max(r, 1e-3);
    float in_ = smoothstep(1.0, 0.8, d);
    sum.x += in_ * smoothstep(-0.1, 0.12, v) * (1.0 - 0.3 * v);
    sum.y = max(sum.y, smoothstep(1.0, 0.15, d) * (1.0 - 0.62 * v));
  }
  return sum;
}
vec3 glow(vec3 ro, vec3 rd, float far) {
  vec3 a = (vec3(-0.32, 0.17, -0.18) - ro) / rd, b = (vec3(0.32, 0.8, 0.17) - ro) / rd;
  vec3 lo = min(a, b), hi = max(a, b);
  float t0 = max(0.0, max(lo.x, max(lo.y, lo.z))), t1 = min(far, min(hi.x, min(hi.y, hi.z)));
  if (t1 <= t0) return vec3(0);
  const int STEPS = 30;
  float len = (t1 - t0) / float(STEPS), t = t0 + len * rnd();
  vec3 sum = vec3(0);
  for (int i = 0; i < STEPS; i++, t += len) {
    vec2 f = flame(ro + rd * t);
    if (f.x > 0.0) sum += mix(vec3(1.0, 0.15, 0.01), vec3(1.0, 0.5, 0.09), smoothstep(0.05, 0.6, f.y)) * f.x * (0.55 + 1.7 * f.y);
  }
  return sum * len * 17.0;
}

void lamp(int i, out vec4 place, out vec3 power) {
  place = i == 0 ? vec4(-0.1, 0.40, 0.02, 0.05) : i == 1 ? vec4(0.1, 0.42, 0.02, 0.05) : vec4(0, 0.55, 0.02, 0.06);
  power = vec3(1.0, 0.42, 0.12) * 0.125 * (0.85 + 0.3 * beat(float(i) + 20.0));
}
