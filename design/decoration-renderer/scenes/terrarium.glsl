// A terrarium: a small glass house with a brass frame on a wooden base. Three snails live in it, on moss, a branch and a stone.
#define GLASS
#define STRIPS 0.6
#define MIRROR 0.7
const float WOOD = 1.0, BRASS = 2.0, EARTH = 3.0, BRANCH = 4.0, STONE = 5.0, FERN = 6.0, LEAF = 7.0;
// Each snail has its own number from 0 to 2, which is added to these
const float SHELL = 10.0, BODY = 20.0, EYE = 30.0;
// Half the size of the glass, where its walls end, and the ridge of the roof
const vec2 HALF = vec2(0.735, 0.355);
const float FLOOR = 0.105, EAVES = 0.89, RIDGE = 1.17, RIDGE_HALF = 0.43;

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
/** A capsule that gets thicker or thinner. */
float cone(vec3 p, vec3 a, vec3 b, float ra, float rb) {
  vec3 pa = p - a, ba = b - a;
  float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
  return length(pa - ba * h) - mix(ra, rb, h);
}
/** The distance to the closest pebble's middle, to the edge between two, and a number for each pebble. */
vec3 pebbles(vec3 p) {
  vec3 cell = floor(p), best = vec3(9.0, 9.0, 0.0);
  for (int i = 0; i < 27; i++) {
    vec3 c = cell + vec3(i % 3, (i / 3) % 3, i / 9) - 1.0;
    float id = dot(c, vec3(1.0, 57.0, 113.0));
    float d = length(p - c - 0.15 - 0.7 * vec3(hash(id), hash(id + 0.3), hash(id + 0.6)));
    if (d < best.x) best = vec3(d, best.x, hash(id + 0.9)); else best.y = min(best.y, d);
  }
  return vec3(best.x, best.y - best.x, best.z);
}

// ---- The house ----
/** The walls and the four slopes of the roof. */
float house(vec3 p) {
  vec3 q = abs(p);
  vec2 slope = normalize(vec2(RIDGE - EAVES, HALF.y)), hip = normalize(vec2(RIDGE - EAVES, HALF.x - RIDGE_HALF));
  float d = max(q.x - HALF.x, q.z - HALF.y);
  d = max(d, dot(vec2(q.z - HALF.y, p.y - EAVES), slope));
  d = max(d, dot(vec2(q.x - HALF.x, p.y - EAVES), hip));
  return max(d, FLOOR - 0.02 - p.y);
}
float glass(vec3 p) { return house(p); }
float brass(vec3 p) {
  vec3 q = vec3(abs(p.x), p.y, abs(p.z));
  const float R = 0.0135;
  vec3 low = vec3(HALF.x, FLOOR + 0.008, HALF.y), high = vec3(HALF.x, EAVES, HALF.y), top = vec3(RIDGE_HALF, RIDGE, 0);
  float d = capsule(q, low, high, R);
  d = min(d, capsule(q, high, top, R));
  d = min(d, capsule(q, vec3(0, high.yz), high, R));
  d = min(d, capsule(q, vec3(high.xy, 0), high, R));
  d = min(d, capsule(q, vec3(0, top.yz), top, R));
  d = min(d, roundBox(q - vec3(HALF.x, FLOOR + 0.004, 0), vec3(R, 0.016, HALF.y + R), 0.004));
  d = min(d, roundBox(q - vec3(0, FLOOR + 0.004, HALF.y), vec3(HALF.x + R, 0.016, R), 0.004));
  // Drops of solder where the bars meet, and two knobs on the ridge
  d = min(d, min(length(q - high), length(q - top)) - 0.021);
  d = min(d, length(q - top - vec3(0, 0.036, 0)) - 0.021);
  // Feet
  return min(d, length((q - vec3(0.68, 0.02, 0.31)) * vec3(1.0, 1.3, 1.0)) - 0.034);
}
float wood(vec3 p) {
  float d = roundBox(p - vec3(0, 0.080, 0), vec3(HALF.x + 0.030, 0.020, HALF.y + 0.030), 0.008);
  return smin(d, roundBox(p - vec3(0, 0.050, 0), vec3(HALF.x + 0.055, 0.017, HALF.y + 0.055), 0.012), 0.014);
}

// ---- The garden ----
float land(vec2 at) {
  vec2 hill = (at - vec2(-0.36, 0.0)) * vec2(2.6, 3.0);
  float y = 0.262 + 0.05 * exp(-dot(hill, hill)) + 0.05 * smoothstep(0.1, -0.3, at.y);
  return y + 0.05 * (noise(vec3(at * 6.0, 3.0)) - 0.5) + 0.04 * (noise(vec3(at * 15.0, 7.0)) - 0.5);
}
float earth(vec3 p) {
  float d = p.y - land(p.xz);
  // Moss is made of small cushions
  if (d < 0.08) d -= 0.026 * (noise(p * 34.0) - 0.4) + 0.012 * noise(p * 80.0);
  vec2 wall = abs(p.xz) - HALF + 0.012;
  return max(max(d * 0.7, max(wall.x, wall.y)), FLOOR - 0.03 - p.y);
}
float branch(vec3 p) {
  vec2 c = bent(p, vec3(0.05, 0.235, 0.0), vec3(0.33, 0.405, -0.09), vec3(0.655, 0.565, -0.12));
  float d = c.x - mix(0.052, 0.066, c.y) - 0.022 * (noise(p * vec3(9.0, 16.0, 16.0)) - 0.5);
  d = smin(d, cone(p, vec3(0.50, 0.53, -0.12), vec3(0.60, 0.76, -0.20), 0.036, 0.017), 0.05);
  return smin(d, cone(p, vec3(0.60, 0.53, -0.12), vec3(0.63, 0.25, -0.05), 0.050, 0.060), 0.05);
}
float stones(vec3 p) {
  float bump = 0.03 * (noise(p * 11.0) - 0.5);
  float d = (length((p - vec3(0.47, 0.262, 0.21)) / vec3(0.185, 0.075, 0.115)) - 1.0) * 0.075;
  d = min(d, (length((p - vec3(0.215, 0.26, 0.27)) / vec3(0.062, 0.045, 0.05)) - 1.0) * 0.045);
  d = min(d, (length((p - vec3(-0.655, 0.27, 0.24)) / vec3(0.06, 0.07, 0.07)) - 1.0) * 0.06);
  return d + bump;
}
/** A leaf of a fern from a over b to c, with small leaves on both sides. */
float frond(vec3 p, vec3 a, vec3 b, vec3 c, float wide) {
  vec2 near = bent(p, a, b, c);
  float t = near.y;
  if (near.x > wide + 0.05) return near.x - wide;
  vec3 on = mix(mix(a, b, t), mix(b, c, t), t), along = normalize(mix(b - a, c - b, t));
  vec3 side = normalize(cross(along, vec3(0.15, 0.25, 1.0))), above = cross(side, along);
  float s = abs(dot(p - on, side)), h = dot(p - on, above) + s * s * 2.5;
  float len = length(b - a) + length(c - b), count = floor(len * 34.0);
  // They point forwards, and are longest a bit above the ground
  float reach = wide * smoothstep(0.02, 0.35, t) * pow(1.0 - t, 0.6) + 0.004;
  float u = (t - s * 0.45 / len) * count, leaf = abs(fract(u) - 0.5) / count * len;
  float full = 0.46 / count * len * sqrt(clamp(1.0 - s / reach, 0.0, 1.0));
  float d = length(vec2(max(leaf - full, 0.0), max(abs(h) - 0.0025, 0.0)));
  d = max(d, s - reach);
  return min(d, near.x - 0.0055 * (1.0 - 0.6 * t)) * 0.7;
}
float ferns(vec3 p) {
  vec3 a = vec3(-0.40, 0.27, -0.20);
  float d = frond(p, a, vec3(-0.48, 0.80, -0.22), vec3(-0.67, 0.86, -0.12), 0.085);
  d = min(d, frond(p, a, vec3(-0.38, 0.85, -0.26), vec3(-0.42, 1.04, -0.10), 0.090));
  d = min(d, frond(p, a, vec3(-0.27, 0.86, -0.24), vec3(-0.08, 0.97, -0.14), 0.085));
  d = min(d, frond(p, a, vec3(-0.22, 0.56, -0.22), vec3(0.06, 0.66, -0.20), 0.075));
  a = vec3(0.60, 0.27, -0.25);
  d = min(d, frond(p, a, vec3(0.50, 0.80, -0.27), vec3(0.24, 0.93, -0.18), 0.075));
  d = min(d, frond(p, a, vec3(0.40, 0.76, -0.29), vec3(0.10, 0.76, -0.24), 0.065));
  return min(d, frond(p, a, vec3(0.62, 0.72, -0.27), vec3(0.67, 0.86, -0.12), 0.065));
}
/** Small round leaves on stems, in two places. The second value is the distance from the middle of a leaf. */
vec2 leaves(vec3 p) {
  vec2 best = vec2(1e3, 0);
  for (int k = 0; k < 2; k++) {
    vec3 foot = k == 0 ? vec3(-0.60, 0.26, 0.22) : vec3(0.655, 0.25, 0.12);
    float around = length(p - foot - vec3(0, 0.08, 0)) - 0.15;
    if (around > 0.05) { best = closer(best, vec2(around, 0)); continue; }
    for (int i = 0; i < 7; i++) {
      float f = float(i), a = f * 2.4 + float(k), away = 0.018 + 0.0085 * f;
      vec3 at = foot + vec3(cos(a) * away, 0.150 - 0.013 * f + 0.02 * hash(f), sin(a) * away);
      vec3 up = normalize(vec3(cos(a) * 0.55, 0.75, sin(a) * 0.55 + 0.55)), q = p - at;
      float h = dot(q, up), r = length(q - up * h);
      float d = length(vec2(max(r - 0.031, 0.0), h - r * r * 4.0)) - 0.0035;
      best = closer(best, vec2(d * 0.8, r / 0.031));
      best = closer(best, vec2(capsule(p, foot, at, 0.0045), 2.0));
    }
  }
  return best;
}

// ---- The snails ----
/** Where a snail sits, how large it is, and which way it goes: to the right or left, towards the viewer, uphill. */
struct Snail { vec3 at; float size, way, yaw, pitch; };
const Snail snails[3] = Snail[](
  Snail(vec3(-0.385, 0.305, 0.10), 0.275, 1.0, 0.34, 0.02),
  Snail(vec3(0.425, 0.512, -0.085), 0.222, -1.0, 0.22, -0.46),
  Snail(vec3(0.465, 0.325, 0.215), 0.132, -1.0, 0.45, 0.0)
);
/** The own space of a snail: x is ahead, y is up, and the shell is about 1.6 high. */
vec3 toSnail(vec3 p, Snail s) {
  p = (p - s.at) / s.size;
  p.x *= s.way;
  p.xz *= turn(-s.yaw);
  p.xy *= turn(-s.pitch);
  return p;
}
// How far the middle of the tube is from the middle of the shell at its mouth, how much it grows with a turn, and how thick it is
const float FAR_OUT = 0.60, GROWTH = 1.95, THICK = 0.43;
/** A tube that winds outwards: the distance, the turns up to the mouth, the angle on the tube, and the distance to the next winding. */
vec4 shell(vec3 p) {
  p -= vec3(-0.14, 0.86, 0.0);
  p.yz *= turn(0.16);
  float r = length(p.xy), turns = (atan(-p.y, p.x) - 1.05) / (2.0 * PI);
  float n = min(floor(log(max(r, 0.03) / FAR_OUT) / log(GROWTH) - turns), floor(-turns));
  vec4 best = vec4(1e3);
  for (int i = 0; i < 2; i++) {
    float t = turns + n + float(i), beyond = 0.0;
    if (t > 0.0) { beyond = sin(min(t * 2.0 * PI, PI * 0.5)) * r; t = 0.0; }
    float c = FAR_OUT * pow(GROWTH, t);
    // The inner windings stick out towards the viewer
    vec2 q = vec2((beyond > 0.0 ? sqrt(max(r * r - beyond * beyond, 0.0)) : r) - c, (p.z - 0.62 * (FAR_OUT - c)) / 1.25);
    float d = length(vec3(q, beyond)) - c * THICK;
    best = d < best.x ? vec4(d, t, atan(q.y, q.x), best.x - d) : vec4(best.xyz, min(best.w, d - best.x));
  }
  return best;
}
float body(vec3 p) {
  vec3 q = vec3(p.xy, abs(p.z));
  // The foot is flat and wide, with a pointed tail
  vec3 low = vec3(p.x, p.y * 1.5, p.z * 0.85);
  float d = cone(low, vec3(-1.32, 0.05, 0), vec3(-0.45, 0.12, 0), 0.035, 0.23);
  d = smin(d, cone(low, vec3(-0.45, 0.12, 0), vec3(0.70, 0.15, 0), 0.24, 0.20), 0.08);
  // The neck and the head
  d = smin(d, cone(p, vec3(0.20, 0.26, 0), vec3(0.93, 0.46, 0), 0.27, 0.20), 0.20);
  d = smin(d, length((p - vec3(1.02, 0.57, 0)) * vec3(0.9, 1.0, 1.0)) - 0.20, 0.10);
  // Two long stalks with the eyes, and two short feelers
  d = smin(d, cone(q, vec3(1.04, 0.68, 0.075), vec3(1.20, 1.24, 0.21), 0.066, 0.046), 0.06);
  return smin(d, cone(q, vec3(1.15, 0.50, 0.075), vec3(1.33, 0.36, 0.13), 0.045, 0.034), 0.04);
}
float eyes(vec3 p) { return length(vec3(p.xy, abs(p.z)) - vec3(1.215, 1.29, 0.218)) - 0.088; }
/** The closest part of all the snails. */
vec2 snail(vec3 p) {
  vec2 best = vec2(1e3, 0);
  for (int i = 0; i < 3; i++) {
    Snail s = snails[i];
    float around = length(p - s.at - vec3(0, 0.7 * s.size, 0)) - 1.75 * s.size;
    if (around > 0.06) { best = closer(best, vec2(around, 0)); continue; }
    vec3 q = toSnail(p, s);
    vec2 one = closer(vec2(shell(q).x * 0.8, SHELL), closer(vec2(body(q) * 0.75, BODY), vec2(eyes(q), EYE)));
    best = closer(best, vec2(one.x * s.size, one.y + float(i)));
  }
  return best;
}

vec2 scene(vec3 p) {
  vec2 best = closer(vec2(wood(p), WOOD), vec2(brass(p), BRASS));
  float room = house(p);
  if (room > 0.03) return vec2(min(best.x, room) * 0.9, best.y);
  best = closer(best, vec2(earth(p), EARTH));
  best = closer(best, vec2(branch(p) * 0.8, BRANCH));
  best = closer(best, vec2(stones(p) * 0.8, STONE));
  best = closer(best, vec2(ferns(p), FERN));
  best = closer(best, vec2(leaves(p).x, LEAF));
  best = closer(best, snail(p));
  return vec2(best.x * 0.9, best.y);
}
bool atGlass(vec3 p) { return max(abs(p.x) - HALF.x, abs(p.z) - HALF.y) > -0.0135; }
float detail(vec3 p) {
  vec2 d = scene(p);
  d.x /= 0.9;
  if (d.y == WOOD) return d.x - fbm(p * vec3(5.0, 70.0, 70.0)) * 0.0014;
  if (d.y == BRASS) return d.x - fbm(p * 30.0) * 0.0008;
  if (d.y == EARTH) {
    if (!atGlass(p)) return d.x - 0.006 * noise(p * 170.0);
    return d.x - (p.y < 0.165 ? 0.008 * smoothstep(0.0, 0.5, pebbles(p * 28.0).y) : 0.003 * noise(p * 120.0));
  }
  if (d.y == BRANCH) return d.x - 0.010 * fbm(p * vec3(14.0, 60.0, 60.0));
  if (d.y == STONE) return d.x - 0.005 * fbm(p * 50.0);
  if (d.y >= SHELL && d.y < BODY) {
    // Fine lines of growth across the shell
    Snail s = snails[int(d.y - SHELL)];
    return d.x - 0.006 * s.size * sin(shell(toSnail(p, s)).y * 2.0 * PI * 26.0);
  }
  if (d.y >= BODY && d.y < EYE) {
    Snail s = snails[int(d.y - BODY)];
    return d.x - 0.011 * s.size * noise(toSnail(p, s) * vec3(20.0, 27.0, 27.0));
  }
  return d.x;
}

void surface(vec3 p, vec3 n, inout Surface s) {
  float kind = scene(p).y;
  if (kind == WOOD) {
    float ring = fract(length((p.yz - vec2(0.7, -0.5)) * vec2(1.0, 0.7)) * 24.0 + noise(p * vec3(2.0, 9.0, 9.0)) * 1.4);
    float line = smoothstep(0.0, 0.75, ring) * smoothstep(1.0, 0.8, ring);
    vec3 c = mix(vec3(0.15, 0.044, 0.018), vec3(0.055, 0.017, 0.008), line * 0.75);
    s.color = c * (0.65 + 0.75 * fbm(p * vec3(6.0, 95.0, 95.0)));
    s.roughness = 0.24 + 0.14 * noise(p * vec3(8.0, 60.0, 60.0));
  } else if (kind == BRASS) {
    s.color = mix(vec3(0.50, 0.29, 0.09), vec3(0.83, 0.56, 0.22), smoothstep(0.0, 0.6, fbm(p * 16.0)));
    s.metal = 1.0;
    s.roughness = 0.2 + 0.16 * noise(p * 40.0);
  } else if (kind == EARTH) {
    s.roughness = 0.9;
    float deep = land(p.xz) - p.y + 0.02 * (noise(p * 30.0) - 0.5);
    if (atGlass(p) && deep > 0.022) {
      // The layers behind the glass: pebbles, then soil
      vec3 stone = pebbles(p * 28.0);
      if (p.y < 0.165 + 0.012 * noise(p * 25.0)) s.color = mix(vec3(0.30, 0.25, 0.20), vec3(0.62, 0.56, 0.47), stone.z) * smoothstep(-0.1, 0.35, stone.y);
      else s.color = mix(vec3(0.022, 0.012, 0.007), vec3(0.085, 0.045, 0.023), noise(p * 90.0));
    } else {
      s.color = mix(vec3(0.075, 0.15, 0.022), vec3(0.24, 0.34, 0.045), smoothstep(0.3, 0.7, fbm(p * 9.0))) * (0.45 + 0.9 * noise(p * 95.0));
    }
  } else if (kind == BRANCH) {
    s.color = mix(vec3(0.085, 0.045, 0.025), vec3(0.30, 0.185, 0.105), fbm(p * vec3(12.0, 55.0, 55.0)));
    // Some moss on top of it
    s.color = mix(s.color, vec3(0.13, 0.20, 0.030) * (0.4 + noise(p * 95.0)), smoothstep(0.35, 0.6, n.y * 0.5 + noise(p * 14.0) * 0.45 + noise(p * 50.0) * 0.2 - 0.27));
    s.roughness = 0.85;
  } else if (kind == STONE) {
    s.color = mix(vec3(0.12, 0.12, 0.12), vec3(0.34, 0.32, 0.29), fbm(p * 24.0));
    s.roughness = 0.7;
  } else if (kind == FERN) {
    s.color = mix(vec3(0.022, 0.085, 0.014), vec3(0.13, 0.26, 0.030), smoothstep(0.35, 1.05, p.y) * 0.7 + 0.5 * noise(p * 14.0) - 0.1);
    s.roughness = 0.5;
  } else if (kind == LEAF) {
    float r = leaves(p).y;
    s.color = r > 1.5 ? vec3(0.25, 0.12, 0.07) : mix(vec3(0.52, 0.12, 0.16), vec3(0.09, 0.22, 0.05), smoothstep(0.35, 0.75, r + 0.2 * noise(p * 90.0)));
    s.roughness = 0.4;
  } else if (kind < BODY) {
    int i = int(kind - SHELL);
    vec4 at = shell(toSnail(p, snails[i]));
    vec3 light = i == 0 ? vec3(0.80, 0.47, 0.16) : i == 1 ? vec3(0.82, 0.44, 0.31) : vec3(0.87, 0.66, 0.16);
    vec3 dark = i == 1 ? vec3(0.21, 0.050, 0.035) : vec3(0.115, 0.040, 0.016);
    // Dark bands follow the windings, so that the spiral is seen from far away
    float band = smoothstep(0.30, 0.20, abs(at.z - 0.95)) + smoothstep(0.17, 0.09, abs(at.z - 0.22));
    float streak = noise(vec3(at.y * 60.0, at.z * 1.5, 4.0));
    s.color = mix(light * (0.78 + 0.35 * streak), dark, clamp(band, 0.0, 1.0) * 0.92);
    s.color *= mix(0.25, 1.0, smoothstep(0.0, 0.09, at.w));
    s.roughness = 0.26;
  } else if (kind < EYE) {
    vec3 q = toSnail(p, snails[int(kind - BODY)]);
    s.color = mix(vec3(0.50, 0.33, 0.19), vec3(0.68, 0.49, 0.30), smoothstep(0.1, 0.8, noise(q * vec3(20.0, 27.0, 27.0))));
    // Darker on its back and at the edge of its foot
    s.color *= mix(0.62, 1.08, smoothstep(0.0, 0.30, q.y)) * mix(1.0, 0.72, smoothstep(0.5, 1.0, n.y));
    s.roughness = 0.32;
  } else {
    s.color = vec3(0.012, 0.010, 0.010);
    s.roughness = 0.12;
    // A large gleam, so that they look alive
    s.emission = vec3(0.9) * smoothstep(0.90, 0.93, dot(n, normalize(vec3(-0.42, 0.62, 0.66))));
  }
}
/** No flames, but a soft window in the flat glass in front, which shows that there is glass. */
vec3 glow(vec3 ro, vec3 rd, float far) {
  float t = (HALF.y - ro.z) / rd.z;
  if (rd.z > -0.5 || t < 0.0 || t > far + 0.01) return vec3(0);
  vec2 at = ro.xy + rd.xy * t;
  if (abs(at.x) > HALF.x || at.y > EAVES || at.y < FLOOR) return vec3(0);
  float x = at.x + at.y * 0.55;
  float shine = smoothstep(0.62, 0.63, x) * smoothstep(0.80, 0.79, x) + 0.8 * smoothstep(0.83, 0.84, x) * smoothstep(0.88, 0.87, x);
  return vec3(0.065, 0.068, 0.07) * shine * smoothstep(0.2, 0.8, at.y);
}
