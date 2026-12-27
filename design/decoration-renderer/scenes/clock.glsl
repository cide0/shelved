// A small mantel clock of dark wood, with a brass ring and a cream dial. It is ten past ten.
#define GLASS
const float WOOD = 1.0, BRASS = 2.0, DIAL = 3.0, HAND = 4.0;
const vec2 C = vec2(0, 0.525);
const float FRONT = 0.175;

float extrude(float d, float z, float half_, float r) {
  vec2 w = vec2(d, abs(z) - half_) + r;
  return min(max(w.x, w.y), 0.0) + length(max(w, 0.0)) - r;
}
/** The arch of the case, wider by r. */
float arch(vec2 q, float r) {
  q -= C;
  return q.y > 0.0 ? length(q) - 0.36 - r : max(abs(q.x) - 0.36 - r, -q.y - 0.42);
}
float wood(vec3 p) {
  float d = extrude(max(arch(p.xy, 0.0), 0.11 - p.y), p.z, FRONT, 0.018);
  // A groove along the edge of the front
  d = smax(d, 0.0055 - length(vec2(arch(p.xy, -0.036), p.z - FRONT)), 0.004);
  d = min(d, roundBox(p - vec3(0, 0.118, 0), vec3(0.405, 0.028, 0.215), 0.016));
  return min(d, roundBox(p - vec3(0, 0.070, 0), vec3(0.45, 0.031, 0.25), 0.014));
}
float brass(vec3 p) {
  vec2 q = vec2(length(p.xy - C), p.z - FRONT);
  float d = length((q - vec2(0.293, 0.002)) * vec2(1.0, 0.85)) - 0.0225;
  d = min(d, length(q - vec2(0.264, 0.012)) - 0.0085);
  vec3 f = vec3(abs(p.x) - 0.375, p.y - 0.022, abs(p.z) - 0.185);
  d = min(d, length(f * vec3(1.0, 1.25, 1.0)) - 0.032);
  // The knob on top
  vec2 k = vec2(length(p.xz), p.y - 0.885);
  float knob = length(max(vec2(k.x - 0.04, abs(k.y) - 0.006), 0.0)) - 0.006;
  knob = smin(knob, length((k - vec2(0, 0.03)) * vec2(1.0, 0.7)) - 0.016, 0.015);
  knob = smin(knob, length(k - vec2(0, 0.072)) - 0.034, 0.01);
  return min(d, smin(knob, length(k - vec2(0, 0.112)) - 0.009, 0.012));
}
float dial(vec3 p) { return max(length(p.xy - C) - 0.27, abs(p.z - FRONT) - 0.004); }
/** A hand: thin, with a leaf-like wide part. */
float hand(vec2 q, float angle, float len, float wide) {
  q *= turn(angle);
  float v = clamp(q.y / len, -0.18, 1.0);
  float w = 0.0042 + wide * exp(-pow((v - 0.66) / 0.13, 2.0)) - 0.002 * smoothstep(0.8, 1.0, v);
  return (length(vec2(q.x, q.y - v * len)) - w) * 0.8;
}
float hands(vec3 p) {
  vec2 q = p.xy - C;
  float d = max(hand(q, radians(305.0), 0.135, 0.0125), abs(p.z - FRONT - 0.014) - 0.002);
  d = min(d, max(hand(q, radians(60.0), 0.205, 0.0085), abs(p.z - FRONT - 0.021) - 0.002));
  return min(d, length((p - vec3(C, FRONT + 0.016)) * vec3(1, 1, 1.2)) - 0.0135);
}
/** The glass over the dial, a little domed. */
float glass(vec3 p) {
  vec3 q = p - vec3(C, FRONT + 0.02 - 0.96);
  return max((length(q) - 0.985) , length(p.xy - C) - 0.275);
}
vec2 scene(vec3 p) {
  vec2 best = closer(vec2(wood(p), WOOD), vec2(brass(p), BRASS));
  best = closer(best, vec2(dial(p), DIAL));
  best = closer(best, vec2(hands(p), HAND));
  return vec2(best.x * 0.85, best.y);
}
float detail(vec3 p) {
  vec2 d = scene(p);
  d.x /= 0.85;
  if (d.y == WOOD) return d.x - fbm(p * vec3(70.0, 5.0, 70.0)) * 0.0014;
  if (d.y == BRASS) return d.x - fbm(p * 30.0) * 0.0009;
  return d.x;
}

// ---- The dial ----
float stroke(vec2 p, vec2 a, vec2 b, float w) { vec2 pa = p - a, ba = b - a; return length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0)) - w; }
/** Roman numbers, the lines of each: 1 is I, 2 is V, 3 is X. */
const int roman[12] = int[](311, 1, 11, 111, 1111, 2, 21, 211, 2111, 13, 3, 31);
float numeral(vec2 q, int hour) {
  int code = roman[hour];
  float wide = 0.0;
  for (int c = code; c > 0; c /= 10) wide += c % 10 == 1 ? 0.0145 : 0.030;
  float x = wide * 0.5, d = 1e3;
  const float h = 0.027;
  // From the last letter to the first
  for (int c = code; c > 0; c /= 10) {
    int l = c % 10;
    float w = l == 1 ? 0.0145 : 0.030, m = x - w * 0.5;
    if (l == 1) d = min(d, stroke(q, vec2(m, -h), vec2(m, h), 0.0034));
    if (l == 2) d = min(d, min(stroke(q, vec2(m - 0.011, h), vec2(m, -h), 0.0036), stroke(q, vec2(m + 0.011, h), vec2(m, -h), 0.0018)));
    if (l == 3) d = min(d, min(stroke(q, vec2(m - 0.011, h), vec2(m + 0.011, -h), 0.0036), stroke(q, vec2(m + 0.011, h), vec2(m - 0.011, -h), 0.0018)));
    x -= w;
  }
  d = min(d, stroke(vec2(q.x, abs(q.y)), vec2(-wide * 0.5 + 0.002, h), vec2(wide * 0.5 - 0.002, h), 0.0014));
  return d;
}
float print(vec2 q) {
  float r = length(q), a = atan(q.x, q.y), wide = PI / 6.0;
  float k = floor(a / wide + 0.5), b = a - k * wide;
  float d = numeral(vec2(sin(b), cos(b)) * r - vec2(0, 0.192), int(mod(k + 12.0, 12.0)));
  // The track of the minutes
  d = min(d, abs(r - 0.233) - 0.0012);
  d = min(d, abs(r - 0.250) - 0.0012);
  float m = PI / 30.0, e = a - floor(a / m + 0.5) * m;
  bool five = abs(mod(floor(a / m + 0.5) + 60.0, 5.0)) < 0.5;
  d = min(d, max(abs(sin(e) * r) - (five ? 0.0035 : 0.0012), abs(r - 0.2415) - 0.0085));
  return min(d, abs(r - 0.150) - 0.0008);
}

void surface(vec3 p, vec3 n, inout Surface s) {
  float kind = scene(p).y;
  if (kind == WOOD) {
    bool foot = p.y < 0.148;
    vec3 q = foot ? p.xyz : p.yxz;
    float ring = fract(length((q.yz - vec2(foot ? 0.6 : 0.75, -0.6)) * vec2(1.0, 0.6)) * 15.0 + noise(q * vec3(2.2, 7.0, 7.0)) * 1.5 + noise(q * vec3(5.0, 3.0, 3.0)));
    float line = smoothstep(0.0, 0.75, ring) * smoothstep(1.0, 0.8, ring);
    vec3 c = mix(vec3(0.21, 0.062, 0.026), vec3(0.075, 0.022, 0.011), line * 0.8);
    s.color = c * (0.65 + 0.75 * fbm(q * vec3(6.0, 95.0, 95.0)));
    s.roughness = 0.24 + 0.14 * noise(q * vec3(8.0, 60.0, 60.0));
  } else if (kind == BRASS) {
    s.color = mix(vec3(0.50, 0.29, 0.09), vec3(0.83, 0.56, 0.22), smoothstep(0.25, 0.6, fbm(p * 16.0)));
    s.metal = 1.0;
    s.roughness = 0.2 + 0.16 * noise(p * 40.0);
  } else if (kind == DIAL) {
    vec2 q = p.xy - C;
    float r = length(q);
    vec3 paper = mix(vec3(0.84, 0.77, 0.62), vec3(0.72, 0.60, 0.41), smoothstep(0.12, 0.28, r) * 0.6 + 0.35 * (fbm(vec3(q * 14.0, 1.0)) - 0.4));
    s.color = mix(vec3(0.03, 0.024, 0.02), paper, smoothstep(-0.0006, 0.0008, print(q)));
    s.roughness = 0.45;
  } else {
    s.color = vec3(0.02, 0.021, 0.028);
    s.roughness = 0.3;
  }
}
vec3 glow(vec3 ro, vec3 rd, float far) { return vec3(0); }
