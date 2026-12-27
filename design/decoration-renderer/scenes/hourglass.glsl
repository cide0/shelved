// An hourglass: two wooden discs with three turned columns, glass and sand.
#define GLASS
const float WOOD = 1.0, SAND = 2.0, BRASS = 3.0;
const float MID = 0.525;

/** How wide the glass is at this height. */
float bulb(float y) {
  float v = clamp(abs(y - MID) / 0.39, 0.0, 1.0);
  float open = smoothstep(0.0, 0.62, v), close = sqrt(max(0.0, 1.0 - pow(max(0.0, (v - 0.55) / 0.52), 2.6)));
  return 0.016 + 0.158 * pow(open, 1.25) * close;
}
float glass(vec3 p) {
  float d = (length(p.xz) - bulb(p.y)) * 0.55;
  return max(d, abs(p.y - MID) - 0.395);
}
float sand(vec3 p) {
  float r = length(p.xz), inside = (r - bulb(p.y) + 0.011) * 0.55;
  float grain = (noise(p * 45.0) - 0.5) * 0.006;
  // Below a pile, above a hollow, and the thin stream between them
  float pile = p.y - (0.335 - r * 0.62 + 0.02 * exp(-r * r * 900.0)) - grain;
  float below = smax(inside, max(pile * 0.8, 0.14 - p.y), 0.006);
  float rest = p.y - (0.655 + r * 0.42) - grain;
  float above = smax(inside, max(rest * 0.85, MID - p.y), 0.006);
  float stream = max(r - 0.0048, max(p.y - MID - 0.02, 0.30 - p.y));
  return min(min(below, above), stream);
}
/** A turned column. */
float column(vec3 p, vec2 at) {
  float y = abs(p.y - MID), r = length(p.xz - at);
  float w = 0.0195 + 0.006 * cos(y * 9.0);
  w += 0.010 * exp(-pow((y - 0.30) / 0.011, 2.0)) + 0.012 * exp(-pow((y - 0.34) / 0.016, 2.0)) + 0.010 * exp(-pow(y / 0.02, 2.0)) + 0.006 * exp(-pow((y - 0.045) / 0.01, 2.0));
  return max((r - w) * 0.7, y - 0.42);
}
float wood(vec3 p) {
  float r = length(p.xz), y = abs(p.y - MID);
  // A plate, a smaller step towards the glass and a rounded edge
  float plate = length(max(vec2(r - 0.262, abs(y - 0.482) - 0.018), 0.0)) - 0.022;
  float step_ = length(max(vec2(r - 0.168, abs(y - 0.42) - 0.02), 0.0)) - 0.012;
  float d = smin(plate, step_, 0.012);
  d = min(d, column(p, vec2(0.2, 0.115)));
  d = min(d, column(p, vec2(-0.2, 0.115)));
  return min(d, column(p, vec2(0, -0.231)));
}
vec2 scene(vec3 p) {
  vec2 best = closer(vec2(wood(p), WOOD), vec2(sand(p), SAND));
  return vec2(best.x * 0.85, best.y);
}
float detail(vec3 p) {
  vec2 d = scene(p);
  d.x /= 0.85;
  if (d.y == SAND) return d.x - noise(p * 170.0) * 0.0022;
  bool plate = abs(p.y - MID) > 0.395;
  return d.x - fbm(p * (plate ? vec3(6.0, 80.0, 80.0) : vec3(80.0, 6.0, 80.0))) * 0.0022;
}
void surface(vec3 p, vec3 n, inout Surface s) {
  if (scene(p).y == SAND) {
    s.color = mix(vec3(0.62, 0.40, 0.19), vec3(0.86, 0.66, 0.40), noise(p * 150.0)) * (0.85 + 0.3 * noise(p * 330.0));
    s.roughness = 0.9;
    return;
  }
  bool plate = abs(p.y - MID) > 0.395;
  vec3 q = plate ? p.xyz : p.yxz;
  float ring = fract(length((q.yz - vec2(0.4, -0.3)) * vec2(1.0, 0.9)) * 21.0 + noise(q * vec3(2.0, 14.0, 14.0)) * 1.3);
  float line = smoothstep(0.0, 0.75, ring) * smoothstep(1.0, 0.8, ring);
  vec3 c = mix(vec3(0.27, 0.105, 0.042), vec3(0.115, 0.04, 0.017), line * 0.75);
  s.color = c * (0.65 + 0.75 * fbm(q * vec3(6.0, 95.0, 95.0)));
  s.roughness = 0.3 + 0.18 * noise(q * vec3(8.0, 80.0, 80.0));
}
vec3 glow(vec3 ro, vec3 rd, float far) { return vec3(0); }
