// The path tracer. A scene brings scene(), detail(), surface() and glow(), see README.md.
uniform vec2 uSize;        // of the picture in pixels
uniform vec2 uOrigin;      // of the rendered part in the whole picture
uniform int uPass;
uniform float uPixel;      // units per pixel
uniform vec3 uTarget;
uniform float uElevation;  // radians
uniform vec2 uSlant;       // if it is not 0: how far everything runs to the left and up on its way to the back
uniform vec3 uBoxMin, uBoxMax; // nothing of the object is outside
uniform float uPhase;      // 0 to 1, for moving things
uniform vec3 uKey;         // direction to the key light
uniform float uKeyPower, uDome;
uniform sampler3D uNoise64, uNoise8;
layout(location = 0) out vec4 outColor;
layout(location = 1) out vec4 outVeil; // light with nothing solid behind it: flames and reflections in glass

const float PI = 3.14159265;

uint state;
float rnd() {
  state = state * 747796405u + 2891336453u;
  uint w = ((state >> ((state >> 28u) + 4u)) ^ state) * 277803737u;
  return float((w >> 22u) ^ w) / 4294967296.0;
}

// ---- Helpers for scenes ----
float hash(float n) { return fract(sin(n * 127.1 + 3.7) * 43758.5453); }
vec3 smoothCell(vec3 p) { vec3 i = floor(p), f = p - i; return i + f * f * (3.0 - 2.0 * f) + 0.5; }
/** Soft noise from 0 to 1, about one bump per unit. */
float noise(vec3 p) { return texture(uNoise64, smoothCell(p) / 64.0).r; }
/** The same, but it repeats every 8 units, for loops. */
float noise8(vec3 p) { return texture(uNoise8, smoothCell(p) / 8.0).r; }
float fbm(vec3 p) {
  return noise(p) * 0.5 + noise(p * 2.03 + 11.3) * 0.25 + noise(p * 4.1 + 5.7) * 0.13 + noise(p * 8.3 + 2.1) * 0.07 + 0.025;
}
float roundBox(vec3 p, vec3 b, float r) {
  vec3 q = abs(p) - b + r;
  return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0) - r;
}
float capsule(vec3 p, vec3 a, vec3 b, float r) {
  vec3 pa = p - a, ba = b - a;
  return length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0)) - r;
}
float smin(float a, float b, float k) { float h = max(k - abs(a - b), 0.0) / k; return min(a, b) - h * h * k * 0.25; }
float smax(float a, float b, float k) { return -smin(-a, -b, k); }
mat2 turn(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
vec2 closer(vec2 a, vec2 b) { return a.x < b.x ? a : b; }

struct Surface {
  vec3 color;
  float roughness;
  float metal;
  vec3 emission;
};

//SCENE

// ---- Tracing ----
vec3 normalAt(vec3 p, float e) {
  vec2 k = vec2(1, -1);
  return normalize(k.xyy * detail(p + k.xyy * e) + k.yyx * detail(p + k.yyx * e) + k.yxy * detail(p + k.yxy * e) + k.xxx * detail(p + k.xxx * e));
}

/** The distance to the object, or -1. */
float march(vec3 ro, vec3 rd, float far) {
  vec3 a = (uBoxMin - ro) / rd, b = (uBoxMax - ro) / rd;
  vec3 lo = min(a, b), hi = max(a, b);
  float t = max(0.0, max(lo.x, max(lo.y, lo.z))), end = min(far, min(hi.x, min(hi.y, hi.z)));
  for (int i = 0; i < 180 && t < end; i++) {
    float d = scene(ro + rd * t).x;
    if (d < 0.0006) return t;
    t += d;
  }
  return -1.0;
}

#ifdef GLASS
#ifndef MIRROR
#define MIRROR 1.8 // two faces
#endif
/** The distance to the glass, or -1. */
float marchGlass(vec3 ro, vec3 rd, float far) {
  vec3 a = (uBoxMin - ro) / rd, b = (uBoxMax - ro) / rd;
  vec3 lo = min(a, b), hi = max(a, b);
  float t = max(0.0, max(lo.x, max(lo.y, lo.z))), end = min(far, min(hi.x, min(hi.y, hi.z)));
  for (int i = 0; i < 140 && t < end; i++) {
    float d = abs(glass(ro + rd * t));
    if (d < 0.0006) return t;
    t += d;
  }
  return -1.0;
}
vec3 glassNormal(vec3 p) {
  const float e = 0.0015;
  vec2 k = vec2(1, -1);
  return normalize(k.xyy * glass(p + k.xyy * e) + k.yyx * glass(p + k.yyx * e) + k.yxy * glass(p + k.yxy * e) + k.xxx * glass(p + k.xxx * e));
}
#endif

const float KEY_COS = 0.93; // about 21 degrees: a big soft box
vec3 environment(vec3 d, bool withKey) {
  float up = d.y * 0.5 + 0.5;
  vec3 c = uDome * mix(vec3(0.55, 0.53, 0.52), vec3(1.0, 1.0, 1.02), smoothstep(0.3, 0.95, up));
  if (withKey) c += uKeyPower * vec3(1.0, 0.97, 0.92) * smoothstep(KEY_COS - 0.02, KEY_COS + 0.02, dot(d, uKey));
#ifdef STRIPS
  // Two upright soft lights at the sides, which draw long highlights on upright glass and metal
  if (withKey) {
    float around = atan(d.x, d.z), high = smoothstep(-0.5, -0.3, d.y) * smoothstep(0.75, 0.6, d.y);
    c += high * (STRIPS * smoothstep(0.17, 0.11, abs(around + 1.25)) + 0.3 * STRIPS * smoothstep(0.12, 0.06, abs(around - 1.75)));
  }
#endif
  return c;
}

mat3 basis(vec3 n) {
  vec3 u = normalize(cross(abs(n.y) < 0.99 ? vec3(0, 1, 0) : vec3(1, 0, 0), n));
  return mat3(u, cross(n, u), n);
}

vec3 trace(vec3 ro, vec3 rd, out float alpha, out vec3 veil) {
  vec3 light = vec3(0), through = vec3(1);
  bool sharp = true;
  bool straight = true; // nothing but glass so far
  bool mirrored = false; // a reflection in glass that has nothing solid behind it
  bool filled = false; // went through liquid
  alpha = 1.0;
  veil = vec3(0);
#ifdef GLASS
  const int BOUNCES = 11;
#else
  const int BOUNCES = 6;
#endif
  for (int bounce = 0; bounce < BOUNCES; bounce++) {
    float t = march(ro, rd, 1e4);
    // The board it stands on: only the light knows it, the camera doesn't.
    float ground = !straight && rd.y < 0.0 ? -ro.y / rd.y : -1.0;
    bool onGround = ground > 0.0 && (t < 0.0 || ground < t);
    if (onGround) t = ground;
#ifdef GLASS
    if (sharp) {
      float g = marchGlass(ro, rd, t < 0.0 ? 1e4 : t);
      if (g >= 0.0) {
        light += through * glow(ro, rd, g);
        vec3 p = ro + rd * g, n = glassNormal(p);
        bool inside = dot(n, rd) > 0.0;
        if (inside) n = -n;
        float nv = clamp(dot(n, -rd), 0.0, 1.0), mirror = 0.04 + 0.96 * pow(1.0 - nv, 5.0);
#ifdef LIQUID
        // A bottle full of liquid bends the light
        filled = true;
        if (inside) through *= exp(-LIQUID_DARK * g);
        vec3 bent = refract(rd, n, inside ? LIQUID : 1.0 / LIQUID);
        if (dot(bent, bent) < 0.5) mirror = 1.0;
        if (rnd() < mirror) { ro = p + n * 0.003; rd = reflect(rd, n); if (!inside) straight = false; }
        else { ro = p - n * 0.003; rd = bent; }
#else
        // Thin glass reflects with both faces, and is darker where you look along it
        mirror = min(1.0, mirror * MIRROR);
        if (rnd() < mirror) {
          if (straight && march(p, rd, 1e4) < 0.0) mirrored = true;
          straight = false;
          ro = p + n * 0.003; rd = reflect(rd, n);
        } else {
          if (rnd() < 0.6 * pow(1.0 - nv, 3.0)) { light += through * vec3(0.2, 0.21, 0.2); break; }
          ro = p - n * 0.003;
        }
#endif
        continue;
      }
    }
#endif
    if (sharp) light += through * glow(ro, rd, t < 0.0 ? 1e4 : t);
#ifdef LIQUID
    if (glass(ro) < 0.0 && t > 0.0) through *= exp(-LIQUID_DARK * t);
#endif
    if (t < 0.0) {
      if (straight && filled) light += through * vec3(0.16, 0.11, 0.07); // the shelf behind it
      else if (straight) alpha = 0.0;
      else light += through * environment(rd, sharp);
      break;
    }
    straight = false;
    vec3 p = ro + rd * t;
    Surface s;
    vec3 n;
    if (onGround) {
      n = vec3(0, 1, 0);
      s = Surface(vec3(0.42, 0.34, 0.27), 0.7, 0.0, vec3(0));
    } else {
      n = normalAt(p, 0.0012);
      s = Surface(vec3(0.5), 0.6, 0.0, vec3(0));
      surface(p, n, s);
      if (dot(n, rd) > 0.0) n = normalize(n - 1.02 * dot(n, rd) * rd);
    }
    light += through * s.emission;
    vec3 v = -rd;
    float nv = max(dot(n, v), 1e-3), a = max(s.roughness * s.roughness, 0.002);
    vec3 f0 = mix(vec3(0.04), s.color, s.metal);
    vec3 f = f0 + (max(vec3(1.0 - s.roughness), f0) - f0) * pow(1.0 - nv, 5.0);
    vec3 body = s.color * (1.0 - s.metal) * (1.0 - f);
    float wf = dot(f, vec3(0.33)), wb = dot(body, vec3(0.33));
    float chance = clamp(wf / (wf + wb + 1e-4), 0.08, 0.95);
    mat3 m = basis(n);
    ro = p + n * 0.0025;
    if (rnd() < chance) {
      // GGX, only the visible normals
      vec3 ve = v * m;
      vec3 vh = normalize(vec3(a * ve.xy, max(ve.z, 1e-3)));
      vec3 t1 = vh.z < 0.9999 ? normalize(cross(vec3(0, 0, 1), vh)) : vec3(1, 0, 0), t2 = cross(vh, t1);
      float r = sqrt(rnd()), ph = 2.0 * PI * rnd(), x = r * cos(ph), y = r * sin(ph), q = 0.5 * (1.0 + vh.z);
      y = (1.0 - q) * sqrt(1.0 - x * x) + q * y;
      vec3 h = x * t1 + y * t2 + sqrt(max(0.0, 1.0 - x * x - y * y)) * vh;
      h = normalize(vec3(a * h.xy, max(1e-4, h.z)));
      vec3 l = reflect(-ve, h);
      if (l.z <= 0.0) break;
      through *= f * (2.0 * l.z / (l.z + sqrt(a * a + (1.0 - a * a) * l.z * l.z))) / chance;
      rd = m * l;
      sharp = true;
    } else {
      through *= body / (1.0 - chance);
      // The key light
      float c = mix(KEY_COS, 1.0, rnd()), sn = sqrt(1.0 - c * c), ph = 2.0 * PI * rnd();
      vec3 l = basis(uKey) * vec3(cos(ph) * sn, sin(ph) * sn, c);
      float nl = dot(n, l);
      if (nl > 0.0 && march(ro, l, 1e4) < 0.0) light += through * nl * uKeyPower * vec3(1.0, 0.97, 0.92) * 2.0 * (1.0 - KEY_COS);
#ifdef LAMPS
      // One of the lamps in the scene
      int which = min(int(rnd() * float(LAMPS)), LAMPS - 1);
      vec4 place;
      vec3 power;
      lamp(which, place, power);
      vec3 in3 = normalize(vec3(rnd(), rnd(), rnd()) * 2.0 - 1.0 + 1e-4) * place.w * pow(rnd(), 0.33);
      vec3 to = place.xyz + in3 - ro;
      float far = length(to);
      l = to / far;
      nl = dot(n, l);
      if (nl > 0.0 && march(ro, l, far) < 0.0) light += through * nl * power * float(LAMPS) / max(far * far, 0.01);
#endif
      float u1 = rnd(), u2 = 2.0 * PI * rnd(), r = sqrt(u1);
      rd = m * vec3(r * cos(u2), r * sin(u2), sqrt(1.0 - u1));
      sharp = false;
    }
    if (bounce > 2) {
      float keep = clamp(max(through.x, max(through.y, through.z)), 0.05, 1.0);
      if (rnd() > keep) break;
      through /= keep;
    }
  }
  light = min(light, vec3(14.0));
  if (mirrored || alpha == 0.0) { veil = light; light = vec3(0); alpha = 0.0; }
  return light;
}

void main() {
  ivec2 at = ivec2(gl_FragCoord.xy);
  state = uint(at.x) * 1973u + uint(at.y) * 9277u + uint(uPass) * 26699u + 1u;
  rnd(); state ^= uint(uPass) * 7919u; rnd();
  // A soft pixel filter for clean edges
  vec2 jitter = vec2(rnd() + rnd(), rnd() + rnd()) - 1.0;
  vec2 xy = (gl_FragCoord.xy + uOrigin + jitter - uSize * 0.5) * uPixel;
  float c = cos(uElevation), s = sin(uElevation);
  vec3 forward = vec3(0, -s, -c), upward = vec3(0, c, -s);
  const float FAR = 9.0; // a long lens
  vec3 ro = uTarget - forward * FAR, rd = normalize(uTarget + vec3(1, 0, 0) * xy.x + upward * xy.y - ro);
  if (uSlant != vec2(0)) {
    // Like the shelf: the front is seen without any distortion, and all lines to the back are parallel
    rd = normalize(vec3(uSlant.x, -uSlant.y, -1));
    ro = vec3(uTarget.xy + xy, 0) - rd * FAR;
  }
  float alpha;
  vec3 veil, color = trace(ro, rd, alpha, veil);
  if (any(isnan(color)) || any(isinf(color))) color = vec3(0);
  if (any(isnan(veil)) || any(isinf(veil))) veil = vec3(0);
  outVeil = vec4(veil, 0);
  outColor = vec4(color * alpha, alpha);
}
