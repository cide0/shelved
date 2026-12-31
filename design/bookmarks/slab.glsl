#ifndef GRAIN
// Fine unevenness. Metal is never quite flat, so that the light runs over it.
#define GRAIN(p) (fbm(p * 60.0) * 0.0006 + noise(p * vec3(9.0, 5.0, 9.0) + 3.0) * 0.022 * texture(uRelief, place(p)).b)
#endif
vec2 scene(vec3 p) { return vec2(slab(p) * 0.55, 0.0); }
float detail(vec3 p) { return slab(p) - GRAIN(p); }
void surface(vec3 p, vec3 n, inout Surface s) {
  vec4 a = texture(uRelief, place(p)), c = texture(uPaint, place(p));
  s = Surface(c.rgb, a.a, a.b, c.rgb * c.a);
}
vec3 glow(vec3 ro, vec3 rd, float far) { return vec3(0); }
