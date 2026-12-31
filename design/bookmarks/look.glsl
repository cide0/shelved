// Turns the maps of kit.js into something solid. The bookmark lies in x and y (100 of its units are 1 here), its front looks at us.
#define STRIPS 1.2
uniform sampler2D uRelief; // distance to the outline, height, metal, roughness
uniform sampler2D uPaint;  // color, and how much it shines by itself
const float BACK = 0.012;
vec2 place(vec3 p) { return vec2(p.x / 0.6 + 0.5, 1.0 - p.y / 2.6); }
float slab(vec3 p) {
  vec4 a = texture(uRelief, place(p));
  const float r = 0.006;
  vec2 w = vec2(-a.r * 0.01, max(p.z - a.g * 0.01, -p.z - BACK)) + r;
  return min(max(w.x, w.y), 0.0) + length(max(w, 0.0)) - r;
}
