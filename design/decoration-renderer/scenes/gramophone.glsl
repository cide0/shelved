// An old gramophone: a wooden case with a record on top, and a big brass horn with petals.
#define STRIPS 0.8
const float WOOD = 1.0, BRASS = 2.0, RECORD = 3.0, HORN = 4.0, KNOB = 5.0;
// The middle of the bell, the direction it looks to, and how long its straight part is
const vec3 BELL = vec3(-0.185, 0.965, 0.10);
const vec3 AHEAD = vec3(-0.6637, 0.2212, 0.7146);
const float LONG = 0.60, WIDE = 0.41, PETALS = 10.0;
const vec3 POST = vec3(0.30, 0.41, -0.20);
const vec2 PLATE = vec2(-0.045, 0.02); // the middle of the record
const float TOP = 0.318;

/** The distance to a curve from a to c, bent towards b, and the place on it from 0 to 1. */
vec2 bent(vec3 p, vec3 A, vec3 B, vec3 C) {
  vec3 a = B - A, b = A - 2.0 * B + C, c = a * 2.0, d = A - p;
  float kk = 1.0 / dot(b, b), kx = kk * dot(a, b), ky = kk * (2.0 * dot(a, a) + dot(d, b)) / 3.0, kz = kk * dot(d, a);
  float q = ky - kx * kx, h = kx * (2.0 * kx * kx - 3.0 * ky) + kz, q3 = q * q * q, h2 = h * h + 4.0 * q3;
  if (h2 >= 0.0) {
    vec2 x = (vec2(sqrt(h2), -sqrt(h2)) - h) / 2.0, uv = sign(x) * pow(abs(x), vec2(1.0 / 3.0));
    float t = clamp(uv.x + uv.y - kx, 0.0, 1.0);
    return vec2(length(d + (c + b * t) * t), t);
  }
  float z = sqrt(-q), v = acos(h / (q * z * 2.0)) / 3.0, m = cos(v), n = sin(v) * 1.732050808;
  vec2 t = clamp(vec2(m + m, -n - m) * z - kx, 0.0, 1.0);
  float d1 = length(d + (c + b * t.x) * t.x), d2 = length(d + (c + b * t.y) * t.y);
  return d1 < d2 ? vec2(d1, t.x) : vec2(d2, t.y);
}
/** Along the axis of the horn (0 is where the bell starts), away from it, and the place on the petal from -0.5 to 0.5. */
vec3 along(vec3 p) {
  vec3 q = p - BELL + AHEAD * LONG;
  float a = dot(q, AHEAD);
  q -= AHEAD * a;
  vec3 u = normalize(cross(vec3(0, 1, 0), AHEAD)), v = cross(AHEAD, u);
  float around = atan(dot(q, u), dot(q, v)) / (2.0 * PI) * PETALS;
  return vec3(a, length(q), around - floor(around + 0.5));
}
/** The petals are round, with a crease between them. */
float petal(vec3 at) {
  float edge = 1.0 - sqrt(1.0 - 3.4 * at.z * at.z);
  return at.y / (1.0 - 0.15 * edge * smoothstep(0.15, LONG, at.x));
}
float horn(vec3 p) {
  vec3 at = along(p);
  vec2 q = vec2(at.x, petal(at));
  float d = bent(vec3(q, 0), vec3(0, 0.036, 0), vec3(0.47, 0.055, 0), vec3(LONG, WIDE, 0)).x - 0.0045;
  // The rolled edge
  return min(d, length(q - vec2(LONG, WIDE)) - 0.0095);
}
float neck(vec3 p) {
  vec2 c = bent(p, POST, POST + vec3(0.055, 0.47, -0.19), BELL - AHEAD * (LONG - 0.03));
  float d = c.x - mix(0.027, 0.034, c.y);
  // Rings where the parts meet
  vec3 at = along(p);
  d = min(d, length(max(vec2(at.y - 0.040, abs(at.x - 0.02) - 0.010), 0.0)) - 0.005);
  return d;
}
float brass(vec3 p) {
  float d = neck(p);
  // The post under the neck
  float x = length(p.xz - POST.xz);
  d = min(d, max(x - 0.031, max(p.y - 0.43, 0.3 - p.y)));
  d = min(d, length(max(vec2(x - 0.036, abs(p.y - 0.425) - 0.008), 0.0)) - 0.005);
  d = min(d, length(max(vec2(x - 0.058, abs(p.y - TOP - 0.006) - 0.004), 0.0)) - 0.005);
  // The arm with the sound box
  vec3 e = vec3(0.09, 0.405, 0.105);
  d = min(d, bent(p, POST + vec3(0, -0.01, 0.02), vec3(0.26, 0.43, 0.08), e).x - 0.0145);
  vec3 k = p - e - vec3(-0.012, -0.012, 0.012);
  k.xz *= turn(0.5);
  d = min(d, length(max(vec2(length(k.xy) - 0.040, abs(k.z) - 0.007), 0.0)) - 0.006);
  d = min(d, length(vec2(length(k.xy) - 0.034, k.z - 0.013)) - 0.005);
  d = min(d, capsule(k, vec3(0, -0.035, 0), vec3(-0.012, -0.062, 0), 0.0045));
  // The spindle
  d = min(d, capsule(p, vec3(PLATE.x, 0.33, PLATE.y), vec3(PLATE.x, 0.372, PLATE.y), 0.008));
  // The rim of the turntable
  vec2 r = vec2(length(p.xz - PLATE), p.y);
  d = min(d, length(max(vec2(r.x - 0.262, abs(r.y - 0.333) - 0.006), 0.0)) - 0.004);
  // The crank
  vec3 c = p - vec3(0.045, 0.185, 0.06);
  d = min(d, length(max(vec2(length(c.yz) - 0.026, abs(c.x - 0.392) - 0.006), 0.0)) - 0.005);
  d = min(d, capsule(c, vec3(0.38, 0, 0), vec3(0.462, 0, 0), 0.0115));
  d = min(d, capsule(c, vec3(0.462, 0, 0), vec3(0.478, -0.095, 0.045), 0.0115));
  d = min(d, capsule(c, vec3(0.478, -0.095, 0.045), vec3(0.50, -0.095, 0.045), 0.009));
  // The plate on the front
  vec2 f = p.xy - vec2(0, 0.182);
  float oval = (length(f / vec2(0.085, 0.034)) - 1.0) * 0.034;
  d = min(d, length(max(vec2(oval, abs(p.z - 0.312) - 0.003), 0.0)) - 0.004);
  return min(d, length(vec2(oval, p.z - 0.318)) - 0.0055);
}
float knob(vec3 p) {
  vec3 c = p - vec3(0.59, 0.09, 0.105);
  return (length(c * vec3(0.45, 1, 1)) - 0.021 - 0.004 * smoothstep(0.0, 0.05, c.x)) * 0.8;
}
float record(vec3 p) {
  vec2 r = vec2(length(p.xz - PLATE), p.y);
  return length(max(vec2(r.x - 0.250, abs(r.y - 0.350) - 0.003), 0.0)) - 0.002;
}
float wood(vec3 p) {
  // The case, with a sunken panel on each side
  float d = roundBox(p - vec3(0, 0.18, 0), vec3(0.417, 0.105, 0.312), 0.010);
  vec3 w = vec3(abs(p.x), p.y - 0.182, p.z);
  d = smax(d, -roundBox(w - vec3(0, 0, 0.322), vec3(0.345, 0.062, 0.018), 0.008), 0.008);
  // The moulding at the bottom, in steps
  d = min(d, roundBox(p - vec3(0, 0.026, 0), vec3(0.477, 0.026, 0.372), 0.009));
  d = smin(d, roundBox(p - vec3(0, 0.062, 0), vec3(0.453, 0.014, 0.348), 0.012), 0.012);
  d = smin(d, roundBox(p - vec3(0, 0.083, 0), vec3(0.431, 0.010, 0.326), 0.009), 0.014);
  // And at the top
  d = smin(d, roundBox(p - vec3(0, 0.272, 0), vec3(0.433, 0.010, 0.328), 0.009), 0.012);
  return min(d, roundBox(p - vec3(0, 0.300, 0), vec3(0.457, 0.018, 0.352), 0.012));
}
vec2 scene(vec3 p) {
  vec2 best = closer(vec2(wood(p), WOOD), vec2(brass(p), BRASS));
  best = closer(best, vec2(record(p), RECORD));
  best = closer(best, vec2(horn(p), HORN));
  best = closer(best, vec2(knob(p), KNOB));
  return vec2(best.x * 0.8, best.y);
}
float detail(vec3 p) {
  vec2 d = scene(p);
  d.x /= 0.8;
  if (d.y == WOOD) return d.x - fbm(p * vec3(5.0, 70.0, 70.0)) * 0.0014;
  if (d.y == BRASS) return d.x - fbm(p * 30.0) * 0.0008;
  if (d.y == HORN) return d.x - fbm(p * 11.0) * 0.0014;
  if (d.y == RECORD) {
    float r = length(p.xz - PLATE);
    return d.x - 0.0004 * sin(r * 700.0) * step(0.09, r);
  }
  return d.x;
}
void surface(vec3 p, vec3 n, inout Surface s) {
  float kind = scene(p).y;
  if (kind == WOOD || kind == KNOB) {
    float ring = fract(length((p.yz - vec2(0.7, -0.5)) * vec2(1.0, 0.7)) * 24.0 + noise(p * vec3(2.0, 9.0, 9.0)) * 1.4);
    float line = smoothstep(0.0, 0.75, ring) * smoothstep(1.0, 0.8, ring);
    vec3 c = mix(vec3(0.20, 0.062, 0.024), vec3(0.080, 0.024, 0.011), line * 0.75);
    s.color = c * (0.65 + 0.75 * fbm(p * vec3(6.0, 95.0, 95.0)));
    s.roughness = 0.24 + 0.14 * noise(p * vec3(8.0, 60.0, 60.0));
  } else if (kind == RECORD) {
    float r = length(p.xz - PLATE);
    s.color = r < 0.085 ? vec3(0.34, 0.035, 0.025) : vec3(0.006);
    if (abs(r - 0.072) < 0.0025) s.color = vec3(0.55, 0.36, 0.12);
    s.roughness = r < 0.085 ? 0.5 : 0.24;
  } else {
    s.color = mix(vec3(0.50, 0.29, 0.09), vec3(0.83, 0.56, 0.22), smoothstep(kind == HORN ? 0.0 : 0.25, 0.6, fbm(p * 16.0)));
    s.metal = 1.0;
    s.roughness = 0.2 + 0.16 * noise(p * 40.0);
    if (kind == HORN) {
      vec3 at = along(p);
      // Darker down in the horn, and in the creases
      vec2 c = bent(vec3(at.x, petal(at), 0), vec3(0, 0.036, 0), vec3(0.47, 0.055, 0), vec3(LONG, WIDE, 0));
      bool inside = dot(n, AHEAD) > 0.0 && at.x < LONG;
      if (inside) s.color *= mix(0.12, 1.0, smoothstep(0.35, 0.95, c.y));
      s.color *= 1.0 - 0.45 * smoothstep(0.44, 0.5, abs(at.z)) * smoothstep(0.2, 0.5, at.x);
      s.roughness = 0.27 + 0.10 * noise(p * 18.0);
    }
  }
}
vec3 glow(vec3 ro, vec3 rd, float far) { return vec3(0); }
