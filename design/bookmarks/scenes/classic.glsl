// Leather: small round bumps with creases between them, and it doesn't lie quite flat
float leather(vec3 p) {
  p.xy = turn(0.6) * p.xy;
  float a = abs(noise(p * 78.0) * 2.0 - 1.0);
  p.xy = turn(1.1) * p.xy;
  float b = abs(noise(p * 130.0 + 9.0) * 2.0 - 1.0);
  return smoothstep(0.0, 0.6, a) * 0.0010 + smoothstep(0.0, 0.6, b) * 0.0006;
}
#define GRAIN(p) (leather(p) * (1.0 - 0.9 * texture(uRelief, place(p)).b) + noise(p * 7.0) * 0.007)
