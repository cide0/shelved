// A lava lamp: a metal foot and cap, a bottle with violet liquid, and wax that rises and sinks.
#define GLASS
#define LIQUID 1.33
#define STRIPS 5.0
const vec3 LIQUID_DARK = vec3(0.9, 3.2, 0.7);
const float METAL = 1.0, LAVA = 2.0;
const float LOW = 0.40, HIGH = 1.16;

float bottle(float y) { return mix(0.178, 0.098, smoothstep(0.0, 1.0, clamp((y - LOW) / (HIGH - LOW), -0.1, 1.1)) * 0.5 + 0.5 * clamp((y - LOW) / (HIGH - LOW), -0.1, 1.1)); }
float glass(vec3 p) { return max((length(p.xz) - bottle(p.y)) * 0.97, max(LOW - 0.02 - p.y, p.y - HIGH - 0.02)); }

float metal(vec3 p) {
  float r = length(p.xz), y = p.y;
  // The foot is narrow in the middle, and holds the bottle like a cup
  float w = y < 0.19 ? mix(0.235, 0.112, pow(clamp(y / 0.19, 0.0, 1.0), 0.8)) : mix(0.112, 0.193, pow(clamp((y - 0.19) / 0.235, 0.0, 1.0), 0.85));
  w = max(w, 0.112 + 0.012 * exp(-pow((y - 0.19) / 0.02, 2.0)));
  float foot = smax((r - w) * 0.8, max(y - 0.425, -y), 0.012);
  foot = smax(foot, -max((r - 0.181), 0.39 - y), 0.006);
  // The cap, a cone that goes on where the bottle ends
  float c = mix(0.112, 0.068, clamp((y - 1.135) / 0.2, 0.0, 1.0));
  float cap = smax((r - c) * 0.95, max(y - 1.335, 1.135 - y), 0.02);
  return min(foot, cap);
}

/** The place of a drop of wax, and its size.
 *  Three big and three small ones follow each other. After a loop, each has moved to the place of the next one, so a drop needs three
 *  loops for its way up and down: slow, but with few frames. */
const int DROPS = 6;
vec4 drop_(int i, out float a) {
  bool small = i > 2;
  a = 2.0 * PI * ((uPhase + float(i % 3)) / 3.0 + (small ? 0.20 : 0.06));
  float y = 0.765 - 0.335 * cos(a + 0.3 * sin(a)); // longer at the ends
  // Up on one side, down on the other
  float x = (small ? -0.050 : 0.046) * sin(a) * (1.3 - 0.6 * y) + 0.012 * sin(a * 3.0), z = 0.03 * cos(a * 2.0);
  return vec4(x, y, z, (small ? 0.043 : 0.062) * (1.0 - 0.2 * smoothstep(0.75, 1.1, y)));
}
float lava(vec3 p) {
  // A pool at the bottom, some wax at the top, and the drops between them
  float d = length((p - vec3(0, 0.385, 0)) * vec3(0.62, 1.0, 0.62)) - 0.092;
  d = smin(d, length((p - vec3(0, 1.185, 0)) * vec3(0.8, 1.0, 0.8)) - 0.055, 0.05);
  for (int i = 0; i < DROPS; i++) {
    float a;
    vec4 c = drop_(i, a);
    vec3 q = p - c.xyz;
    float long_ = 1.0 + 0.16 * sin(a * 2.0 + float(i / 3));
    q.y /= long_;
    d = smin(d, length(q) - c.w, 0.040);
  }
  return max(d, length(p.xz) - bottle(p.y) + 0.014);
}
vec2 scene(vec3 p) {
  vec2 best = closer(vec2(metal(p), METAL), vec2(lava(p), LAVA));
  return vec2(best.x * 0.8, best.y);
}
float detail(vec3 p) {
  vec2 d = scene(p);
  d.x /= 0.8;
  // Fine lines around the metal, from the lathe
  return d.y == METAL ? d.x - noise(vec3(0.5, p.y * 260.0, 0.5)) * 0.00035 : d.x;
}
void surface(vec3 p, vec3 n, inout Surface s) {
  if (scene(p).y == METAL) {
    s.color = vec3(0.60, 0.59, 0.60) * (0.8 + 0.3 * fbm(p * 14.0));
    s.metal = 1.0;
    s.roughness = 0.17 + 0.08 * noise(p * vec3(5.0, 90.0, 5.0));
  } else {
    // Lit from below, and brighter where the wax is thick
    float up = clamp((p.y - LOW) / (HIGH - LOW), 0.0, 1.0);
    float below = 0.5 - 0.5 * n.y;
    s.color = vec3(0.85, 0.20, 0.09);
    s.roughness = 0.35;
    s.emission = mix(vec3(1.0, 0.27, 0.012), vec3(0.98, 0.10, 0.025), up * 0.75) * (0.34 + 0.66 * below) * (1.25 - 0.6 * up);
  }
}
/** The liquid is lit by the bulb in the foot. */
vec3 glow(vec3 ro, vec3 rd, float far) {
  if (glass(ro + rd * 0.002) > 0.0) return vec3(0);
  float len = min(far, 0.5);
  vec3 sum = vec3(0);
  const int STEPS = 6;
  for (int i = 0; i < STEPS; i++) {
    float t = len * (float(i) + rnd()) / float(STEPS);
    vec3 p = ro + rd * t;
    float up = clamp((p.y - LOW) / (HIGH - LOW), 0.0, 1.0);
    sum += mix(vec3(0.95, 0.20, 0.75), vec3(0.24, 0.07, 0.62), sqrt(up)) * (1.75 - 1.0 * up) * exp(-LIQUID_DARK * t);
  }
  return sum * len / float(STEPS) * 1.12;
}
