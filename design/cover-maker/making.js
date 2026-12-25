/*
 * The book making animation, about 8 seconds: a hardcover is made like in a bindery.
 *   1 the three boards are cut   2 the base colors are rolled on   3 the shapes and the text are stamped
 *   4 cloth joins the boards     5 the pages are glued in, the spine bends round and the cover closes
 *
 * Everything on screen depends only on the time t: draw(t) shows any moment,
 * so the animation can be skipped, replayed and tested.
 * Measures: 1 unit is 100 drawing units of parts.js, so a cover is 1.6 x 2.4.
 */
import * as THREE from './three.module.min.js';
import { HEIGHT, partWidth, contrast, itemSvg, drawText, textLayout, loadFont } from './parts.js';
import { play, wake } from './making-sound.js';

const W = 1.6, H = 2.4, B = 0.05; // board width, height and thickness
const JOINT = 0.09, APART = 0.3; // gap between the boards: in the cloth, and while they are painted
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const part = (t, a, b) => clamp((t - a) / (b - a));
const mix = (a, b, p) => a + (b - a) * p;
const smooth = (p) => p * p * (3 - 2 * p);
const outer = (p) => 1 - (1 - p) ** 3;
const inner = (p) => p ** 3;
/* The rounded spine, the same arc as in arranging-preview/spine.js: how far a spine of thickness d bulges out, x from its middle */
const ROUND = 0.24;
const bulge = (x, d) => { const deep = d * ROUND, r = (d * d / 4 + deep * deep) / (2 * deep); return Math.sqrt(Math.max(0, r * r - x * x)) - (r - deep); };
const hill = (p) => Math.sin(clamp(p) * Math.PI);

const picture = (svg) => new Promise((done, fail) => { const i = new Image(); i.onload = () => done(i); i.onerror = fail; i.src = `data:image/svg+xml,${encodeURIComponent(svg)}`; });
function canvas(w, h, paint) { const c = document.createElement('canvas'); c.width = w; c.height = h; paint(c.getContext('2d'), w, h); return c; }
function grain(ctx, w, h, base, tone, n) { ctx.fillStyle = base; ctx.fillRect(0, 0, w, h); for (let i = 0; i < n; i++) { ctx.fillStyle = `rgba(${tone},${Math.random() * 0.2})`; ctx.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 5, 1 + Math.random() * 1.5); } }

/**
 * Plays the animation in host, for a cover in the format of parts.js.
 * Resolves when the user clicks "Done". reach: how far each shape reaches, [x, y, width, height].
 */
export async function makeBook(host, cover, book, { thick = 40, reach, start = 0, still = false } = {}) {
  wake();
  const D = thick / 100, calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const parts = ['back', 'spine', 'front'], wide = { back: W, spine: D, front: W };

  /* ---------- Times ---------- */
  const rounds = Math.max(...parts.map((p) => cover[p].items.length)), BEAT = 0.3, CUT = 0.28, ROLL = 0.85;
  const T = { cut1: 0.3, cut2: 0.68, spread: 0.98, roll: 1.25, stamps: 2.3 };
  T.label = T.stamps + rounds * BEAT; T.join = T.label + 0.55; T.flip = T.join + 0.5; T.glue = T.flip + 0.65; T.lower = T.glue + 0.45; T.close = T.lower + 0.35; T.show = T.close + 0.7; T.end = T.show + 1.5;
  const STEPS = [[0, 'Cutting the boards'], [T.roll - 0.1, 'Rolling on the colors'], [T.stamps - 0.1, 'Stamping your design'], [T.join, 'Joining the cover'], [T.glue - 0.15, 'Gluing in the pages'], [T.show, '']];

  /* ---------- Pictures ---------- */
  await loadFont(cover.font, `${book.title} ${book.author} ${book.summary || ''}`);
  const Q = 4.8, shapes = {};
  await Promise.all(parts.map(async (p) => {
    const w = partWidth(p, thick);
    shapes[p] = await Promise.all(cover[p].items.map((i) => picture(`<svg xmlns="http://www.w3.org/2000/svg" width="${w * Q}" height="${HEIGHT * Q}" viewBox="0 0 ${w} ${HEIGHT}">${itemSvg(i, cover[p].base)}</svg>`)));
  }));

  /* ---------- Room ---------- */
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: still }); renderer.setPixelRatio(Math.min(2, devicePixelRatio)); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(32, 1, 0.1, 60); scene.background = new THREE.Color(getComputedStyle(host).backgroundColor); // the background of the app
  const sky = new THREE.HemisphereLight('#FFFFFF', '#9A8C7E', 1.8), sun = new THREE.DirectionalLight('#FFF6EA', 1.9); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.radius = 5; sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.012;
  Object.assign(sun.shadow.camera, { left: -4.6, right: 4.6, top: 4.6, bottom: -4.6, near: 1, far: 18 }); const lamp = new THREE.DirectionalLight('#FFFFFF', 0); scene.add(sky, sun, sun.target, lamp, lamp.target);
  const trash = [renderer];
  const matt = (color, more = {}) => { const m = new THREE.MeshStandardMaterial({ color, roughness: 0.82, metalness: 0, ...more }); trash.push(m); return m; };
  const textured = (c, more) => { const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8; trash.push(map); return matt('#FFFFFF', { map, ...more }); };
  const mesh = (geometry, material, shadow = true) => { trash.push(geometry); const m = new THREE.Mesh(geometry, material); m.castShadow = m.receiveShadow = shadow; return m; };
  const box = (x, y, z, material) => mesh(new THREE.BoxGeometry(x, y, z), material);
  const rod = (a, b, r, material) => { const p = new THREE.Vector3(...a), q = new THREE.Vector3(...b), m = mesh(new THREE.CylinderGeometry(r, r, p.distanceTo(q), 16), material); m.position.copy(p).lerp(q, 0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), q.sub(p).normalize()); return m; };
  const group = (...things) => { const g = new THREE.Group(); g.add(...things); return g; };
  /* A flat picture lying flat, its top away from the viewer */
  const flat = (w, h, material, n = 1) => { const m = mesh(new THREE.PlaneGeometry(w, h, n), material); m.rotation.x = -Math.PI / 2; m.castShadow = false; return m; };

  const steel = matt('#C9CED6', { metalness: 0.55, roughness: 0.32 }), grip = matt('#5B3BB0', { roughness: 0.45 }), beech = matt('#C99860', { roughness: 0.6 }), cream = matt('#F7F0DF');

  /* ---------- The boards of the cover ---------- */
  const cardFace = canvas(512, 768, (c, w, h) => grain(c, w, h, '#B6A58B', '70,50,30', 5000));
  const boards = {}, cloth = new THREE.Color(cover.spine.base).multiplyScalar(0.72), clothSkin = matt(cloth, { side: THREE.DoubleSide, roughness: 0.95 });
  const bends = []; // everything that bends with the spine: mesh, axis and direction of the outside, scale
  for (const p of parts) {
    const n = p === 'spine' ? 24 : 1, w = wide[p], face = canvas(Math.round(partWidth(p, thick) * Q), HEIGHT * Q, () => {}), skin = textured(face, { roughness: 0.68 });
    const side = matt('#A8977C'), body = mesh(new THREE.BoxGeometry(w, B, H, n), side); body.receiveShadow = false;
    const front = mesh(new THREE.PlaneGeometry(w, H, n), skin); front.castShadow = false; front.position.y = -B / 2 - 0.0015;
    front.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 0, -1), new THREE.Vector3(0, -1, 0)));
    const lining = flat(w, H, textured(cardFace), n); lining.position.y = B / 2 + 0.0015;
    const paper = flat(w - (p === 'spine' ? 0 : 0.07), H - 0.12, p === 'spine' ? clothSkin : cream, n); paper.position.y = B / 2 + 0.004;
    // the wet color behind the roller, seen until the picture itself has it
    const wet = mesh(new THREE.PlaneGeometry(1, H), matt(cover[p].base, { roughness: 0.35 })); wet.castShadow = false; wet.quaternion.copy(front.quaternion); wet.position.y = -B / 2 - 0.004;
    const glue = flat(1, H - 0.2, matt('#FFFFFF', { transparent: true, opacity: 0.72, roughness: 0.12 }), n); glue.position.y = B / 2 + 0.008;
    boards[p] = Object.assign(group(body, front, lining, paper, wet, glue), { userData: { w, face, skin, side, wet, paper, glue, stage: -2 } });
    if (p === 'spine') bends.push([body, 'Y', -1, 1], [front, 'Z', 1, 1], [lining, 'Z', -1, 1], [paper, 'Z', -1, 1], [glue, 'Z', -1, D - 0.06]);
  }
  for (const b of bends) b.push(b[0].geometry.attributes.position.clone());
  const shaded = bends.slice(0, 2).map(([m]) => { m.material.vertexColors = true; const g = m.geometry; g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(1), 3)); return g.attributes; }); // darker towards the edges, like the spines on the shelf
  /* 0: the spine is a flat board, 1: it is round. The picture on it is stretched so that it looks unchanged from straight ahead. */
  let bent = 0;
  function bend(k) {
    if (k === bent) return; bent = k;
    for (const [m, axis, way, scale, rest] of bends) { const v = m.geometry.attributes.position; for (let i = 0; i < v.count; i++) v[`set${axis}`](i, rest[`get${axis}`](i) + way * k * bulge(rest.getX(i) * scale, D)); v.needsUpdate = true; m.geometry.computeVertexNormals(); }
    for (const { position, color } of shaded) { for (let i = 0; i < color.count; i++) { const c = 1 - k * 0.6 * Math.abs(position.getX(i) * 2 / D) ** 2.4; color.setXYZ(i, c, c, c); } color.needsUpdate = true; }
  }
  /** stage -1: bare board, 0: base color, 1 to 5: that many shapes, 9: with the text */
  function paint(p, stage) {
    const u = boards[p].userData; if (u.stage === stage) return; u.stage = stage; const c = u.face.getContext('2d'), w = u.face.width, h = u.face.height;
    c.setTransform(1, 0, 0, 1, 0, 0);
    if (stage < 0) c.drawImage(cardFace, 0, 0, w, h); else { c.fillStyle = cover[p].base; c.fillRect(0, 0, w, h); shapes[p].slice(0, stage).forEach((i) => c.drawImage(i, 0, 0, w, h)); if (stage === 9) { c.scale(Q, Q); drawText(c, p, cover, book, thick); } }
    u.skin.map.needsUpdate = true; u.side.color.set(stage < 0 ? '#A8977C' : cover[p].base);
  }
  const hinge2 = group(boards.front), hinge1 = group(boards.spine, hinge2), joints = [0, 1].map(() => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(12), 3)); g.setIndex([0, 1, 2, 2, 1, 3]); return Object.assign(mesh(g, clothSkin), { frustumCulled: false }); });
  const opened = group(boards.back, hinge1, ...joints), turner = group(opened);
  boards.back.position.set(W / 2, B / 2, 0); hinge1.position.x = -B;
  /* gap between the boards, how far the spine (a) and the front (b) are folded up, 0 to 1 */
  function fold(gap, a, b) {
    const near = mix(gap - B, 0, a), far = mix(gap, B, b);
    hinge1.rotation.z = -a * Math.PI / 2; hinge2.rotation.z = -b * Math.PI / 2; boards.spine.position.set(-near - D / 2, B / 2, 0); hinge2.position.x = -near - D; boards.front.position.set(-far - W / 2, B / 2, 0);
    opened.position.x = gap + D / 2; opened.updateMatrix(); hinge1.updateMatrix(); hinge2.updateMatrix();
    const s = [new THREE.Vector3(0, B / 2, 0), new THREE.Vector3(-near, B / 2, 0).applyMatrix4(hinge1.matrix)], f = [new THREE.Vector3(-near - D, B / 2, 0).applyMatrix4(hinge1.matrix), new THREE.Vector3(-far, B / 2, 0).applyMatrix4(hinge2.matrix).applyMatrix4(hinge1.matrix)];
    [s, f].forEach(([p, q], i) => { const v = joints[i].geometry.attributes.position, z = H / 2 - 0.004; [[p, z], [p, -z], [q, z], [q, -z]].forEach(([k, d], n) => v.setXYZ(n, k.x, k.y, d)); v.needsUpdate = true; joints[i].geometry.computeVertexNormals(); });
  }
  const strip = flat(D + JOINT * 2 + 0.7, H - 0.02, clothSkin); scene.add(strip);

  /* ---------- Tools ---------- */
  const ruler = box(0.2, 0.025, 3, steel), knife = (() => {
    const blade = new THREE.Shape([[0, 0], [0.1, 0.26], [0.1, 0.5], [-0.04, 0.5], [-0.04, 0.08]].map((p) => new THREE.Vector2(...p))), b = mesh(new THREE.ExtrudeGeometry(blade, { depth: 0.014, bevelEnabled: false }), steel); b.rotation.y = -Math.PI / 2; b.position.x = 0.007;
    const handle = mesh(new THREE.CapsuleGeometry(0.085, 0.85, 8, 20), grip); handle.position.set(0, 0.92, 0.03); handle.scale.x = 0.7; const collar = box(0.09, 0.12, 0.17, steel); collar.position.set(0, 0.48, 0.03);
    const g = group(b, handle, collar); g.rotation.x = 0.62; return group(g);
  })();
  const slits = [0, 1].map(() => { const m = flat(0.018, 1, matt('#3E3222')); scene.add(m); return m; });
  const R = 0.17, rubber = matt('#B6A58B', { roughness: 0.35 }), drum = mesh(new THREE.CylinderGeometry(R, R, H + 0.22, 40), rubber), marks = [0, 1, 2].map((i) => { const m = box(0.012, H + 0.225, 0.02, matt('#000000', { transparent: true, opacity: 0.14 })); m.position.set(Math.cos(i * 2.09) * R, 0, Math.sin(i * 2.09) * R); m.castShadow = false; return m; });
  const wheel = group(drum, ...marks), axle = group(wheel), z = H / 2 + 0.2; axle.rotation.x = Math.PI / 2;
  const roller = group(axle, rod([0, 0, -z], [0, 0, z], 0.03, steel), rod([0, 0, z], [-0.42, 0.42, z], 0.028, steel), rod([0, 0, -z], [-0.42, 0.42, -z], 0.028, steel), rod([-0.42, 0.42, -z], [-0.42, 0.42, z], 0.028, steel), rod([-0.42, 0.42, 0], [-0.7, 0.7, 0], 0.04, steel), rod([-0.7, 0.7, 0], [-1.3, 1.3, 0], 0.085, grip));
  scene.add(ruler, knife, roller);
  /* One stamp for each shape, and one for each text */
  const stamps = [];
  const stamp = (p, n, x, y, w, h, r, color) => {
    const w1 = clamp(w, 0.16, 1.9), h1 = clamp(h, 0.16, 1.9), tall = clamp(Math.min(w1, h1) * 0.45, 0.14, 0.3), foot = box(w1, 0.035, h1, matt(color, { roughness: 0.4 })), block = box(w1 + 0.03, tall, h1 + 0.03, beech), k = clamp(Math.min(w1, h1) * 0.24, 0.05, 0.13);
    foot.position.y = 0.018; block.position.y = 0.035 + tall / 2; const neck = mesh(new THREE.CylinderGeometry(k * 0.55, k * 0.8, 0.26, 20), beech), knob = mesh(new THREE.SphereGeometry(k, 24, 16), grip); neck.position.y = 0.035 + tall + 0.12; knob.position.y = 0.035 + tall + 0.26 + k * 0.5;
    const g = group(foot, block, neck, knob); g.rotation.y = -r / 57.2958; g.visible = false; scene.add(g);
    const late = { back: 0, spine: 0.07, front: 0.14 }[p]; stamps.push({ g, p, n, x: x / 100 - wide[p] / 2, z: y / 100 - H / 2, at: (n === 9 ? T.label + 0.05 : T.stamps + (n - 1) * BEAT) + late });
  };
  for (const p of parts) {
    cover[p].items.forEach((i, n) => {
      const [x, y, w, h] = reach[i.id].map((v) => v * i.s), a = i.r / 57.2958, mx = x + w / 2, my = y + h / 2;
      stamp(p, n + 1, i.x + mx * Math.cos(a) - my * Math.sin(a), i.y + mx * Math.sin(a) + my * Math.cos(a), w / 100, h / 100, i.r, contrast(i.a, cover[p].base) > 1.1 ? i.a : i.b);
    });
    const t = textLayout(p, cover, book, thick); if (t) { const [x, y, w, h] = t.box; stamp(p, 9, x + w / 2, y + h / 2, w / 100, h / 100, 0, '#1B1720'); }
  }
  const HIT = 0.15;

  /* ---------- The pages ---------- */
  const PW = W - 0.05, PH = H - 0.1, inside = D - B * 2;
  const edge = canvas(8, 128, (c, w, h) => { for (let y = 0; y < h; y++) { c.fillStyle = y % 5 < 3 ? '#F7F0DF' : '#D9CBAA'; c.fillRect(0, y, w, 1); } }), side = textured(edge);
  const pages = mesh(new THREE.BoxGeometry(PW, inside, PH, 1, 24, 1), [side, side, cream, cream, side, side]);
  { const v = pages.geometry.attributes.position; for (let i = 0; i < v.count; i++) if (v.getX(i) < 0) v.setX(i, v.getX(i) - bulge(v.getY(i), D) + 0.012); pages.geometry.computeVertexNormals(); } // their back is round like the spine

  /* ---------- Brush and sparks ---------- */
  const brush = (() => { const hair = box(0.34, 0.26, 0.09, matt('#EADFC8')), band = box(0.36, 0.12, 0.11, steel), hold = mesh(new THREE.CapsuleGeometry(0.06, 0.75, 8, 16), beech); hair.position.y = 0.13; band.position.y = 0.31; hold.position.y = 0.78; const g = group(hair, band, hold); g.rotation.set(0.35, 0, -0.35); return group(g); })(); scene.add(brush);
  const N = 90, dust = new THREE.InstancedMesh(new THREE.CircleGeometry(0.03, 5), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), N), seeds = Array.from({ length: N }, () => Array.from({ length: 6 }, Math.random)); trash.push(dust.geometry, dust.material); dust.frustumCulled = false; scene.add(dust);
  seeds.forEach((s, i) => dust.setColorAt(i, new THREE.Color(['#FFD75E', '#FFF3C4', '#B69CFF', cover.front.base, '#FFFFFF'][i % 5])));

  /* The finished book turns around its middle */
  const middle = new THREE.Vector3(0, D / 2, 0), whole = new THREE.Group(), held = group(turner, pages); whole.position.copy(middle); held.position.copy(middle).negate(); whole.add(held); scene.add(whole);
  /* where the back board has to lie so that the closed book is in the middle */
  const caseX = -(W - B) / 2 - (JOINT + D / 2);

  /* ---------- Camera ---------- */
  // time, what it looks at, width and height that must fit, height angle, side angle
  const SHOTS = [
    [0, [0, 0, -0.1], 4.5, 3.4, 60, 0], [T.roll, [0, 0, 0], 4.8, 3.4, 56, 0], [T.stamps, [0, 0.05, 0], 4.5, 3.2, 54, 0], [T.join, [0, 0.05, 0], 4.5, 3.2, 52, 0], [T.flip + 0.25, [0, 1.3, 0], 5.1, 5.9, 42, 0],
    [T.glue + 0.1, [-0.95, 0.2, 0], 4.6, 3.6, 44, 0], [T.lower, [-0.9, 0.3, 0], 4.6, 3.6, 42, 0], [T.close + 0.55, [0, 0.5, 0], 3.6, 3.2, 32, -10], [T.show + 1, [0, 2, 0], 2.7, 3.7, 4, 0],
  ];
  const eye = new THREE.Vector3(), look = new THREE.Vector3();
  function aim(t, shake) {
    let i = SHOTS.findLastIndex((s) => s[0] <= t); const a = SHOTS[i], b = SHOTS[Math.min(i + 1, SHOTS.length - 1)], p = a === b ? 1 : smooth(part(t, a[0], b[0])), v = (n) => mix(a[n], b[n], p);
    look.set(...a[1]).lerp(new THREE.Vector3(...b[1]), p); const half = Math.tan(camera.fov / 114.5916), far = Math.max(v(3) / (2 * half), v(2) / (2 * half * camera.aspect)) + 0.6, up = (camera.aspect < 0.8 && v(4) > 25 ? Math.min(74, v(4) + 14) : v(4)) / 57.2958, side = v(5) / 57.2958;
    eye.set(Math.sin(side) * Math.cos(up), Math.sin(up), Math.cos(side) * Math.cos(up)).multiplyScalar(far).add(look); camera.position.copy(eye); camera.lookAt(look); camera.position.y += shake; 
    sun.target.position.copy(look); sun.position.set(look.x - 2.6, look.y + 7, look.z + 2.4);
  }

  /* ---------- One moment ---------- */
  const spin = { x: 0, y: 0 }, dummy = new THREE.Object3D();
  function draw(t) {
    let shake = 0; const knock = (at, size) => { if (t > at && t < at + 0.25) shake += Math.sin((t - at) * 70) * size * (1 - (t - at) / 0.25); };
    /* the cover: gaps, flip, place */
    const gap = t < T.join ? mix(0, APART, outer(part(t, T.spread, T.spread + 0.28))) : mix(APART, JOINT, smooth(part(t, T.join + 0.2, T.join + 0.46))), flip = smooth(part(t, T.flip, T.flip + 0.62));
    const closeA = smooth(part(t, T.close, T.close + 0.38)), fall = part(t, T.close + 0.12, T.close + 0.62), closeB = inner(fall) * 0.35 + smooth(fall) * 0.65;
    fold(gap, closeA, closeB); bend(closeA);
    const travel = smooth(part(t, T.flip + 0.35, T.glue + 0.1)); turner.rotation.z = Math.PI * (1 - flip); turner.position.set(mix(0, caseX, travel), B * (1 - flip) + hill(flip) * 1.75 + hill(part(t, T.join + 0.03, T.join + 0.3)) * 0.1, 0);
    const joined = t >= T.join + 0.46; joints.forEach((j) => { j.visible = joined; });
    const slip = outer(part(t, T.join - 0.08, T.join + 0.24)); strip.visible = t > T.join - 0.08 && t < T.flip + 0.04; strip.position.set(0, 0.004, mix(9, 0, slip));
    /* cutting */
    const cuts = [-D / 2, D / 2], k1 = part(t, T.cut1, T.cut1 + CUT), k2 = part(t, T.cut2, T.cut2 + CUT), second = t > T.cut1 + CUT + 0.01, k = second ? k2 : k1, cutting = t < T.spread + 0.3;
    slits.forEach((s, i) => { const p = i ? k2 : k1; s.visible = p > 0 && t < T.spread; s.scale.y = Math.max(0.001, p * (H + 0.004)); s.position.set(cuts[i], B + 0.004, -H / 2 + p * H / 2); });
    knife.visible = ruler.visible = cutting; const away = inner(part(t, T.spread - 0.02, T.spread + 0.28)), come = 1 - outer(part(t, 0, 0.28)), hop = second ? smooth(part(t, T.cut1 + CUT + 0.01, T.cut2)) : 0, x = mix(cuts[0], cuts[1], hop);
    ruler.position.set(x - 0.13, B + 0.0125 + hill(hop) * 0.15 + (away + come) * 1.6, -(away + come) * 5); knife.position.set(x + (away + come) * 4.5, B - 0.02 + hill(hop) * 0.5 + (away + come) * 2, second && k2 === 0 ? mix(H / 2, -H / 2, hop) : -H / 2 + k * H); knife.rotation.z = -(away + come) * 0.5;
    /* rolling */
    const span = W * 2 + D + APART * 2, r = part(t, T.roll + 0.05, T.roll + 0.05 + ROLL), rx = mix(-span / 2 - 0.15, span / 2 + 0.15, r * r * (3 - 2 * r) * 0.5 + r * 0.5), on = t > T.roll - 0.25 && t < T.roll + ROLL + 0.3, inn = 1 - outer(part(t, T.roll - 0.25, T.roll + 0.05)), out = inner(part(t, T.roll + 0.05 + ROLL, T.roll + ROLL + 0.3));
    roller.visible = on; roller.position.set(rx - inn * 3 + out * 3.4, B + R + 0.004 + (inn + out) * 1.5, 0); wheel.rotation.y = -(rx + span) / R;
    const lefts = { back: -span / 2, spine: -D / 2, front: D / 2 + APART }, over = rx < -D / 2 - APART / 2 ? 'back' : rx < D / 2 + APART / 2 ? 'spine' : 'front'; rubber.color.set(cover[over].base);
    for (const p of parts) {
      const u = boards[p].userData, done = clamp((rx - lefts[p]) / u.w), rolled = t > T.roll && done > 0, full = rolled && done >= 1;
      u.wet.visible = rolled && !full; if (u.wet.visible) { u.wet.scale.x = done * u.w; u.wet.position.x = u.w / 2 - done * u.w / 2; }
      let stage = full ? 0 : -1; for (const s of stamps) if (s.p === p && t >= s.at + HIT) stage = Math.max(stage, s.n); if (t > T.label + 0.5) stage = 9; paint(p, stage);
      u.paper.visible = t >= T.flip;
    }
    /* stamping */
    for (const s of stamps) {
      const q = t - s.at, up = 0.22; s.g.visible = q > 0 && q < HIT + up; if (!s.g.visible) continue;
      const y = q < HIT ? 1 - (q / HIT) ** 2 : q < HIT + 0.05 ? 0 : outer((q - HIT - 0.05) / (up - 0.05)) * 0.9; s.g.position.set(lefts[s.p] + wide[s.p] / 2 + s.x, B + 0.006 + y * 1.7, s.z + y * 0.5); const size = Math.min(1, 0.3 + q / 0.07, (HIT + up - q) / 0.07); s.g.scale.set(size, size * (q > HIT - 0.01 && q < HIT + 0.06 ? 0.88 : 1), size);
      knock(s.at + HIT, 0.012);
    }
    /* the pages come in from the right and drop onto the back board */
    const inside1 = outer(part(t, T.glue + 0.08, T.lower)), drop = inner(part(t, T.lower, T.lower + 0.22)), landed = part(t, T.lower + 0.22, T.lower + 0.36), squash = 1 - hill(landed) * 0.1;
    pages.visible = t > T.glue + 0.08; pages.scale.y = squash; pages.position.set(caseX + JOINT + D / 2 + PW / 2 + 0.004 + (1 - inside1) * 6.5, B + inside / 2 * squash + (1 - drop) * 1.25, 0); pages.rotation.z = (1 - inside1) * -0.5;
    /* glue */
    const g = part(t, T.glue, T.glue + 0.38), backX = caseX + JOINT + D / 2, from = backX + W - 0.1, to = backX - JOINT - D + 0.05, gx = mix(from, to, smooth(g)); brush.visible = t > T.glue - 0.25 && t < T.lower + 0.12;
    const near = 1 - outer(part(t, T.glue - 0.25, T.glue)), gone = inner(part(t, T.glue + 0.38, T.lower + 0.12)), off = near + gone; brush.position.set(gx + near * 0.8 - gone * 4, B + 0.01 + off * 1.6, Math.sin(g * 15) * 0.85 + near * 5 + gone * 1.6); brush.rotation.x = Math.cos(g * 15) * 0.3;
    for (const [p, l, w] of [['back', backX + 0.06, W - 0.16], ['spine', backX - JOINT - D + 0.03, D - 0.06]]) { const u = boards[p].userData.glue, wet = clamp((l + w - gx) / w); u.visible = g > 0 && wet > 0; u.scale.x = Math.max(0.001, wet * w); u.position.x = l + w - wet * w / 2 - (p === 'back' ? backX + W / 2 : backX - JOINT - D / 2); } boards.front.userData.glue.visible = false;
    knock(T.lower + 0.22, 0.012); knock(T.close + 0.62, 0.025); knock(T.spread, 0.006);
    /* the finished book */
    const u = part(t, T.show, T.show + 1.15), e = u < 1 ? 1 - (1 - u) ** 3 : 1; whole.position.set(0, mix(D / 2, 2.05, e), mix(0, 0.2, e));
    whole.rotation.set(0, 0, 0); if (e > 0) whole.quaternion.setFromEuler(new THREE.Euler(0.04 + spin.x, e * Math.PI * 2 + 0.5 * e + spin.y, 0, 'XYZ')).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), e * Math.PI / 2));
    if (u >= 1) whole.position.y += Math.sin((t - T.show - 1.15) * 1.6) * 0.03;
    const front = smooth(part(t, T.show, T.show + 0.8)); lamp.intensity = front * 1.5; lamp.position.set(-2, 3.4, 7); lamp.target.position.set(0, 2, 0);
    /* sparks around the finished book */
    const glow = part(t, T.show + 0.4, T.show + 1.75); dust.visible = glow > 0 && glow < 1;
    if (dust.visible) { seeds.forEach(([a, b, c, d, f, g], i) => { const way = a * 6.283, far = 0.5 + outer(glow) * (0.8 + b * 1.5); dummy.position.set(Math.cos(way) * far, 2.05 + Math.sin(way) * far - glow * glow * 0.8, -0.6 + c * 1.6); dummy.rotation.set(d * 9 + glow * 7, f * 9 + glow * 9, g * 6); dummy.scale.setScalar((1 - glow) * (0.5 + g) * 1.4); dummy.updateMatrix(); dust.setMatrixAt(i, dummy.matrix); }); dust.instanceMatrix.needsUpdate = true; }
    aim(Math.min(t, T.end), calm ? 0 : shake); renderer.render(scene, camera);
  }

  /* ---------- Sounds, at their time ---------- */
  const cues = [[T.cut1, 'cut'], [T.cut2, 'cut'], [T.spread, 'part'], [T.roll, 'roll'], ...stamps.map((s) => [s.at + HIT - 0.01, 'stamp']), [T.join, 'slide'], [T.join + 0.3, 'part'], [T.flip, 'slide'], [T.flip + 0.6, 'part'], [T.glue, 'glue'], [T.lower + 0.2, 'part'], [T.close, 'slide'], [T.close + 0.61, 'thud'], [T.show + 0.25, 'done']].sort((a, b) => a[0] - b[0]);

  /* ---------- Page around it ---------- */
  const caption = document.createElement('p'), skip = document.createElement('button'), overlay = document.createElement('div'), ends = document.createElement('div'); overlay.className = 'over'; caption.className = 'step'; caption.setAttribute('role', 'status'); ends.className = 'ends';
  const button = (cls, text) => Object.assign(document.createElement('button'), { type: 'button', className: cls, textContent: text }); Object.assign(skip, { type: 'button', className: 'pill', textContent: 'Skip' });
  const again = button('pill', 'Watch again'), done = button('buy', 'Done'); ends.append(again, done); overlay.append(caption, skip, ends);
  renderer.domElement.setAttribute('role', 'img'); renderer.domElement.setAttribute('aria-label', `The book ${book.title} is being made`); host.replaceChildren(renderer.domElement, overlay);
  const fit = () => { const { width, height } = host.getBoundingClientRect(); if (!width) return; renderer.setSize(width, height, false); camera.aspect = width / height; camera.setViewOffset(width, height, 0, height * 0.085, width, height); draw(t); };
  let t = calm ? T.end : start, last = 0, frame = 0, cue = 0, ready = null;
  const text = () => { const s = STEPS.findLast((x) => x[0] <= t)[1]; if (caption.textContent !== s) caption.textContent = s; const over = t >= T.show + 1; if (ready !== over) { ready = over; host.classList.toggle('done', over); skip.hidden = over; ends.hidden = !over; if (over) done.focus({ preventScroll: true }); } };
  const seek = (to) => { t = to; cue = cues.findIndex((c) => c[0] >= t); if (cue < 0) cue = cues.length; text(); draw(t); };
  const watch = new ResizeObserver(fit); watch.observe(host); fit(); seek(t);
  if (still) return { seek, T, renderer, scene, spin };
  const tick = (now) => { const dt = Math.min(0.05, (now - (last || now)) / 1000); last = now; t += dt; while (cue < cues.length && cues[cue][0] <= t) play(cues[cue++][1]); if (!grab && ready) { spin.x *= 1 - dt * 1.5; } text(); draw(t); frame = requestAnimationFrame(tick); };
  let grab = null; const c = renderer.domElement;
  c.onpointerdown = (e) => { if (!ready) return; grab = [e.clientX, e.clientY, spin.x, spin.y]; c.setPointerCapture(e.pointerId); };
  c.onpointermove = (e) => { if (grab) { spin.y = grab[3] + (e.clientX - grab[0]) * 0.01; spin.x = clamp(grab[2] + (e.clientY - grab[1]) * 0.008, -1.2, 1.2); } };
  c.onpointerup = c.onpointercancel = () => { grab = null; };
  skip.onclick = () => { seek(T.show); }; again.onclick = () => { spin.x = spin.y = 0; seek(0); };
  frame = requestAnimationFrame(tick);
  await new Promise((resolve) => { done.onclick = resolve; });
  cancelAnimationFrame(frame); watch.disconnect(); host.classList.remove('done'); trash.forEach((x) => x.dispose()); return null;
}
