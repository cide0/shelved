// An old globe in a brass arm, on a foot of turned wood. The map comes from globe-map.json.
uniform sampler2D uMap;
const float BALL = 1.0, BRASS = 2.0, WOOD = 3.0;
const vec3 C = vec3(-0.01, 0.80, 0);
const float R = 0.40, TILT = 0.41;

/** From the shelf to the globe with its poles up. */
vec3 upright(vec3 p) { p -= C; p.xy *= turn(TILT); return p; }
float brass(vec3 p) {
  vec3 q = upright(p);
  // The arm goes from pole to pole on the right side
  float r = length(q.xy);
  vec2 w = vec2(abs(r - 0.447) - 0.011, abs(q.z) - 0.02);
  float ring = length(max(w, 0.0)) + min(max(w.x, w.y), 0.0) - 0.004;
  ring = max(ring, -q.x - 0.02);
  float d = ring;
  vec3 k = vec3(q.x, abs(q.y), q.z);
  d = min(d, capsule(k, vec3(0, 0.39, 0), vec3(0, 0.475, 0), 0.011));
  d = min(d, length(k - vec3(0, 0.483, 0)) - 0.021);
  d = min(d, max(length(k.xz) - 0.034, abs(k.y - 0.407) - 0.005));
  // Between the arm and the foot
  float x = length(p.xz - vec2(C.x, 0));
  d = min(d, max(x - 0.03 - 0.012 * smoothstep(0.32, 0.345, p.y), abs(p.y - 0.325) - 0.022));
  return min(d, length(max(vec2(x - 0.040, abs(p.y - 0.296) - 0.003), 0.0)) - 0.006);
}
float wood(vec3 p) {
  float r = length(p.xz - vec2(C.x, 0)), y = p.y;
  float d = length(max(vec2(r - 0.235, abs(y - 0.026) - 0.008), 0.0)) - 0.018;
  d = smin(d, length(max(vec2(r - 0.185, abs(y - 0.058) - 0.006), 0.0)) - 0.015, 0.01);
  // The turned stem
  float w = 0.026 + 0.10 * exp(-(y - 0.06) * 27.0) + 0.021 * exp(-pow((y - 0.185) / 0.036, 2.0)) + 0.017 * exp(-pow((y - 0.128) / 0.009, 2.0)) + 0.014 * exp(-pow((y - 0.262) / 0.012, 2.0));
  return smin(d, max((r - w) * 0.6, max(y - 0.29, 0.03 - y)), 0.008);
}
vec2 scene(vec3 p) {
  vec2 best = closer(vec2(length(p - C) - R, BALL), vec2(brass(p), BRASS));
  best = closer(best, vec2(wood(p), WOOD));
  return vec2(best.x * 0.9, best.y);
}
vec4 mapAt(vec3 p) {
  vec3 q = normalize(upright(p));
  q += (vec3(noise(q * 34.0), noise(q * 34.0 + 9.0), noise(q * 34.0 + 21.0)) - 0.5) * 0.022;
  q = normalize(q);
  float lon = atan(q.x, q.z) + radians(14.0), lat = asin(q.y);
  return texture(uMap, vec2(lon / (2.0 * PI) + 0.5, 0.5 - lat / PI));
}
float detail(vec3 p) {
  vec2 d = scene(p);
  d.x /= 0.9;
  if (d.y == WOOD) return d.x - fbm(p * vec3(6.0, 80.0, 80.0)) * 0.002;
  if (d.y == BRASS) return d.x - fbm(p * 30.0) * 0.0009;
  return d.x - fbm(p * 26.0) * 0.0008;
}
void surface(vec3 p, vec3 n, inout Surface s) {
  float kind = scene(p).y;
  if (kind == BALL) {
    vec3 c = pow(mapAt(p).rgb, vec3(2.2));
    vec3 q = upright(p);
    // Old paper: spots, and a darker tone here and there
    c *= 0.72 + 0.56 * fbm(q * 13.0);
    c = mix(c, c * vec3(1.10, 0.90, 0.62), smoothstep(0.42, 0.75, fbm(q * 5.0 + 4.0)) * 0.7);
    s.color = c;
    s.roughness = 0.3 + 0.12 * noise(q * 20.0);
  } else if (kind == BRASS) {
    s.color = mix(vec3(0.50, 0.29, 0.09), vec3(0.83, 0.56, 0.22), smoothstep(0.25, 0.6, fbm(p * 16.0)));
    s.metal = 1.0;
    s.roughness = 0.22 + 0.16 * noise(p * 40.0);
  } else {
    float ring = fract(length((p.yz - vec2(0.4, -0.3)) * vec2(1.0, 0.9)) * 19.0 + noise(p * vec3(2.0, 14.0, 14.0)) * 1.3);
    float line = smoothstep(0.0, 0.75, ring) * smoothstep(1.0, 0.8, ring);
    vec3 c = mix(vec3(0.24, 0.088, 0.034), vec3(0.095, 0.033, 0.015), line * 0.75);
    s.color = c * (0.65 + 0.75 * fbm(p * vec3(6.0, 95.0, 95.0)));
    s.roughness = 0.28 + 0.16 * noise(p * vec3(8.0, 80.0, 80.0));
  }
}
vec3 glow(vec3 ro, vec3 rd, float far) { return vec3(0); }
