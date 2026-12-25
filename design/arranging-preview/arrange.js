// The rules for placing books. No page code in here, only numbers.
// A pose is the middle of a book and its angle: { x, y, a }. Angle 0 stands upright, 90 and -90 lie flat. At 90 the title, which runs from bottom to top, reads from left to right.
const SHELF = { width: 1100, left: 44, right: 1056, bays: [[28, 191], [222, 385], [416, 579]] };   // [ceiling, board] per compartment
const GAP = 2;          // space between two books side by side
const SNAP = 18;        // a book held this much too low on a stack is still put on top of it
const NUDGE = 26;       // a book slides this far by itself to fit into a free place before it pushes others aside
const EPS = .5;

/* Size of a book. The page count sets the thickness. With at most 56 pixels, 50 of the thickest books still fit side by side. */
const UNKNOWN_PAGES = 200, THIN = 20, THICK = 56, LOW = 110, HIGH = 152;
const thickness = (pages) => Math.round(Math.min(THICK, Math.max(THIN, 16 + .07 * (pages || UNKNOWN_PAGES))));
/* Random, chosen once when a book is added and then saved with it */
const randomHeight = () => LOW + Math.floor(Math.random() * (HIGH - LOW + 1));

const corners = (b, p) => {
  const r = p.a * Math.PI / 180, c = Math.cos(r), s = Math.sin(r), w = b.w / 2, h = b.h / 2;
  return [[-w, -h], [w, -h], [w, h], [-w, h]].map(([x, y]) => [p.x + x * c - y * s, p.y + x * s + y * c]);
};
const bounds = ([a, b, c, d]) => ({ l: Math.min(a[0], b[0], c[0], d[0]), r: Math.max(a[0], b[0], c[0], d[0]), t: Math.min(a[1], b[1], c[1], d[1]), b: Math.max(a[1], b[1], c[1], d[1]) });
const moved = (poly, dx, dy = 0) => poly.map(([x, y]) => [x + dx, y + dy]);
/* The part of a book on one line across it. axis 0 = a horizontal line at y = t, axis 1 = a vertical line at x = t */
function slice(poly, axis, t) {
  let lo = Infinity, hi = -Infinity; const o = 1 - axis;
  poly.forEach((p, i) => {
    const q = poly[(i + 1) % 4], a = p[o], b = q[o];
    if (t < Math.min(a, b) - 1e-6 || t > Math.max(a, b) + 1e-6) return;
    const at = Math.abs(b - a) < 1e-6 ? [p[axis], q[axis]] : [p[axis] + (q[axis] - p[axis]) * (t - a) / (b - a)];
    for (const v of at) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
  });
  return [lo, hi];
}
/* How far B has to move right (axis 0) or down (axis 1) to be just past A. Negative = the space between them. */
function reach(A, B, axis = 0) {
  const o = 1 - axis, a = A.map((p) => p[o]), b = B.map((p) => p[o]);
  const from = Math.max(Math.min(...a), Math.min(...b)), to = Math.min(Math.max(...a), Math.max(...b));
  if (to - from <= EPS) return -Infinity;
  const inside = (v) => v > from && v < to;
  return Math.max(...[from + 1e-4, to - 1e-4, ...a.filter(inside), ...b.filter(inside)].map((t) => slice(A, axis, t)[1] - slice(B, axis, t)[0]));
}
const apart = (A, B, gap) => { const p = bounds(A), q = bounds(B); return p.r + gap <= q.l || q.r + gap <= p.l || p.b <= q.t || q.b <= p.t; };
const near = (A, B, gap) => !apart(A, B, gap) && reach(A, B) > EPS - gap && reach(B, A) > EPS - gap;

const bayAt = (y) => SHELF.bays.reduce((best, [t, b], i) => Math.abs(y - (t + b) / 2) < Math.abs(y - (SHELF.bays[best][0] + SHELF.bays[best][1]) / 2) ? i : best, 0);

function inside(b, p, bay) {
  const [top, floor] = SHELF.bays[bay], q = bounds(corners(b, p));
  return { ...p, x: Math.min(SHELF.right - (q.r - p.x), Math.max(SHELF.left + (p.x - q.l), p.x)), y: Math.min(floor - (q.b - p.y), Math.max(top + (p.y - q.t), p.y)) };
}
/* Space below a book down to the board or the next book */
function below(b, p, bay, polys) {
  const me = corners(b, p); let d = SHELF.bays[bay][1] - bounds(me).b;
  for (const o of polys) { const g = -reach(me, o, 1); if (g > -EPS && g < d) d = g; }
  return Math.max(0, d);
}

/* ---------- Tilted books ---------- */
const lying = (a) => Math.abs(Math.abs(a) - 90) < .01;
const straight = (a) => Math.abs(a - 90 * Math.round(a / 90)) < .01;
const lowest = (poly) => poly.reduce((m, q) => q[1] > m[1] ? q : m);
const list = (books, except, bay) => books.filter((o) => o !== except && bayAt(o.pose.y) === bay).map((o) => ({ book: o, pose: o.pose, w: o.w, h: o.h, poly: corners(o, o.pose) }));
/* The board and all flat tops that the lowest corner of a tilted book could stand on, highest first */
function footing(c, bay, others, tolerance) {
  const tops = others.filter((o) => straight(o.pose.a)).map((o) => bounds(o.poly)).filter((q) => q.l <= c[0] && q.r >= c[0] && q.t >= c[1] - tolerance).map((q) => q.t);
  return [...tops.sort((a, b) => a - b), SHELF.bays[bay][1]];
}
/* A tilted book always stands on something, it never floats */
function placeTilted(book, p, bay, others, mayPush) {
  const c = lowest(corners(book, p)), levels = footing(c, bay, others, SNAP), free = (q) => { const me = corners(book, q); return !others.some((o) => near(me, o.poly, GAP)); };
  for (const level of levels) for (let d = 0; d <= NUDGE; d++) for (const x of d ? [-d, d] : [0]) {
    const q = { ...p, x: p.x + x, y: p.y + level - c[1] }, fit = inside(book, q, bay);
    if (Math.abs(fit.x - q.x) + Math.abs(fit.y - q.y) > .1 || !free(q)) continue;
    if (Math.abs(footing([c[0] + x, level], bay, others, .5)[0] - level) < .6) return { pose: q, pushed: new Map() };
  }
  return mayPush ? push(book, inside(book, { ...p, y: p.y + levels.at(-1) - c[1] }, bay), bay, others) : null;
}
/* Lets a tilted book fall to its side until it leans against a book or the side of the shelf, or lies flat */
function fall(book, p, bay, others) {
  const start = corners(book, p), foot = lowest(start), to = p.a > 0 ? 90 : -90, space = (me, o) => Math.max(-reach(me, o.poly), -reach(o.poly, me));
  const k = start.indexOf(foot), at = (a) => { const c = corners(book, { x: 0, y: 0, a })[k]; return { x: foot[0] - c[0], y: foot[1] - c[1], a }; };
  const spaces = others.map((o) => space(start, o));
  const stopped = (a) => { const me = corners(book, at(a)), q = bounds(me); return q.l < SHELF.left - .2 || q.r > SHELF.right + .2 || others.some((o, i) => { if (apart(me, o.poly, 1)) return false; const n = space(me, o); return n < 1 && n < spaces[i] - .001; }); };
  let free = p.a; const way = Math.sign(to - p.a); if (!way) return p;
  while (free !== to) {
    const next = Math.abs(to - free) < 1.5 ? to : free + 1.5 * way;
    if (stopped(next)) { let bad = next; for (let i = 0; i < 9; i++) { const mid = (free + bad) / 2; if (stopped(mid)) bad = mid; else free = mid; } return Math.abs(free - p.a) < .05 ? p : at(free); }
    free = next;
  }
  const q = inside(book, at(to), bay); return { ...q, y: q.y + below(book, q, bay, others.map((o) => o.poly)) };
}
/* ---------- Lying books that stick out ---------- */
/* Where a book touches what is below it: the x positions of all contact points */
function contacts(me, bay, polys, tolerance = 1.5) {
  const floor = SHELF.bays[bay][1], xs = me.filter((c) => c[1] > floor - tolerance).map((c) => c[0]), a = bounds(me);
  for (const o of polys) {
    const b = bounds(o), from = Math.max(a.l, b.l), to = Math.min(a.r, b.r); if (to - from <= EPS || b.t > a.b + tolerance || b.b < a.t) continue;
    for (const x of [from + 1e-4, to - 1e-4, ...[...me, ...o].map((c) => c[0]).filter((v) => v > from && v < to)]) if (Math.abs(slice(o, 1, x)[0] - slice(me, 1, x)[1]) < tolerance) xs.push(x);
  }
  return xs;
}
/* A book stays where it is while its middle is above its support, or between two supports */
const balanced = (p, xs) => xs.length > 0 && Math.min(...xs) <= p.x + 1 && Math.max(...xs) >= p.x - 1;
const clash = (A, B) => !apart(A, B, 0) && Math.min(reach(A, B), reach(B, A), reach(A, B, 1), reach(B, A, 1)) > .3;
/* More than half of a lying book hangs over: it tips over the edge until its end lies on the board or on another book */
function tipOver(book, p, bay, others) {
  const [top, floor] = SHELF.bays[bay], first = corners(book, p), polys = others.map((o) => o.poly).filter((o) => bounds(o).b > bounds(first).t + 2);
  const fits = (q) => { const me = corners(book, q), b = bounds(me); return b.l > SHELF.left - .2 && b.r < SHELF.right + .2 && b.t > top - .2 && b.b < floor + .2 && !polys.some((o) => clash(me, o)); };
  const stable = (q) => balanced(q, contacts(corners(book, q), bay, polys));
  const xs = contacts(first, bay, polys); if (!xs.length) return null;
  const way = Math.max(...xs) < p.x ? 1 : -1, ex = way > 0 ? Math.max(...xs) : Math.min(...xs), ey = bounds(first).b;
  let q = p;
  for (let n = 0; n < 8 && Math.abs(q.a - p.a) < 65; n++) {
    const me = corners(book, q), at = contacts(me, bay, polys); if (!at.length) break; if (balanced(q, at)) return q;
    const dir = Math.max(...at) < q.x ? 1 : -1, x = dir > 0 ? Math.max(...at) : Math.min(...at), y = slice(me, 1, x)[1], from = q;
    const turn = (d) => { const r = d * dir * Math.PI / 180, c = Math.cos(r), i = Math.sin(r), dx = from.x - x, dy = from.y - y; return { x: x + dx * c - dy * i, y: y + dx * i + dy * c, a: from.a + d * dir }; };
    let ok = 0, bad = 0; while (!bad && ok < 65) if (fits(turn(ok + 1.5))) ok += 1.5; else bad = ok + 1.5;
    if (bad) for (let i = 0; i < 9; i++) { const mid = (ok + bad) / 2; if (fits(turn(mid))) ok = mid; else bad = mid; }
    if (ok < .02) break; q = turn(ok);
  }
  // It cannot simply tip there: it slides over the edge, with its end on the board
  const drop = floor - ey, out = Math.abs(p.x + way * book.h / 2 - ex), steps = []; for (let d = book.h; d >= book.h / 2 + 2; d -= 3) steps.push(d);
  for (const d of steps.sort((a, b) => Math.abs(a - out) - Math.abs(b - out))) {
    if (drop / d > .97) continue; const t = Math.asin(drop / d), m = d - book.h / 2, r = t * way;      // m = from the edge to the middle of the lower side
    const z = { x: ex + way * m * Math.cos(t) + Math.sin(r) * book.w / 2, y: ey + m * Math.sin(t) - Math.cos(t) * book.w / 2, a: p.a + r * 180 / Math.PI }; if (fits(z) && stable(z)) return z;
  }
  return null;
}
/* The whole shelf after a change: every book that has lost its support falls until it stands, leans or lies again.
   A lying book tips over when more than half of it hangs over. No book floats.
   held = a book that is still in the user's hand and must not fall yet. */
function settle(book, res, books, held) {
  const all = books.map((o) => ({ o, w: o.w, h: o.h, pose: o === book ? res.pose : res.pushed.get(o) || o.pose }));
  if (book && !books.includes(book)) all.push({ o: book, w: book.w, h: book.h, pose: res.pose });
  const use = (r) => { if (r) for (const [o, q] of r.pushed) o.pose = q; return r?.pose; };
  for (let round = 0; round < 20; round++) {
    let changed = false;
    for (const s of [...all].sort((a, b) => b.pose.y - a.pose.y)) {       // lowest books first
      if (s.o === held) continue;
      if (straight(s.pose.a)) {
        const bay = bayAt(s.pose.y), d = below(s, s.pose, bay, list(all, s, bay).map((o) => o.poly));
        if (d > .5) { s.pose = { ...s.pose, y: s.pose.y + d }; changed = true; }
        const others = list(all, s, bay), polys = others.map((o) => o.poly);
        if (!balanced(s.pose, contacts(corners(s, s.pose), bay, polys))) {
          const xs = contacts(corners(s, s.pose), bay, polys), way = Math.max(...xs) < s.pose.x ? 1 : -1, steady = (r) => r && balanced(r.pose, contacts(corners(s, r.pose), bayAt(r.pose.y), list(all, s, bayAt(r.pose.y)).map((o) => r.pushed.get(o.book) ? corners(o, r.pushed.get(o.book)) : o.poly))) ? r : null;
          const beside = () => { const x = (way > 0 ? Math.max(...xs) : Math.min(...xs)) + way * (s.h / 2 + GAP); return steady(place(s, { ...s.pose, x, y: SHELF.bays[bay][1] - s.w / 2 }, all)); };
          // A standing book that hangs over too far drops down beside the books below it, or moves fully onto them
          const stand = (dx) => steady(place(s, { ...s.pose, x: (way > 0 ? Math.max(...xs) : Math.min(...xs)) + way * dx }, all));
          const p = !lying(s.pose.a) ? use(stand(s.w / 2 + GAP + 1) || stand(-2) || steady(closest(s, s.pose, all, 12)) || closest(s, s.pose, all, 12)) : tipOver(s, s.pose, bay, others) || use(beside() || steady(closest(s, s.pose, all, 12)) || closest(s, { ...s.pose, a: 0 }, all, 12));
          if (p) {
            s.pose = p; changed = true;
            for (const o of all) if (o !== s && o.o !== held && bayAt(o.pose.y) === bayAt(p.y) && clash(corners(o, o.pose), corners(s, p))) o.pose = use(place(o, o.pose, all) || closest(o, o.pose, all, 12)) || o.pose;    // what lay on it
          }
        }
      }
      if (straight(s.pose.a)) continue;
      const bay = bayAt(s.pose.y), others = list(all, s, bay), c = lowest(corners(s, s.pose)), level = footing(c, bay, others, 1.5)[0]; let p = s.pose;
      if (balanced(p, contacts(corners(s, p), bay, others.map((o) => o.poly), 1))) continue;
      if (Math.abs(level - c[1]) > .5) {
        p = { ...p, y: p.y + level - c[1] };
        if (others.some((o) => near(corners(s, p), o.poly, 1))) { p = use(placeTilted(s, s.pose, bay, others, true) || closest(s, { ...s.pose, a: 0 }, all)) || s.pose; }
      }
      if (!straight(p.a)) p = fall(s, p, bay, list(all, s, bay));
      const flat = p.a > 0 ? 90 : -90;                       // almost flat: make a little room, so it really lies flat
      if (!straight(p.a) && Math.abs(flat - p.a) < 25) p = use(place(s, { ...p, a: flat }, all)) || p;
      if (Math.abs(p.a - s.pose.a) + Math.abs(p.x - s.pose.x) + Math.abs(p.y - s.pose.y) > .05) { s.pose = p; changed = true; }
    }
    if (!changed) break;
  }
  const pushed = new Map(); let pose = null;
  for (const s of all) if (s.o === book) pose = s.pose; else if (s.pose !== s.o.pose) pushed.set(s.o, s.pose);
  return { pose, pushed };
}

/* Pushes the other books aside. Returns the new places of the pushed books, or null if there is no room. */
function push(b, start, bay, others) {
  let p = start; const sides = new Map();
  /* On which side of s the book o stands: 1 = right, -1 = left, 0 = they are not at the same height */
  const sideOf = (s, o) => { let m = sides.get(s); if (!m) sides.set(s, m = new Map()); let v = m.get(o); if (v == null) { const a = reach(s.poly, o.poly); m.set(o, v = a === -Infinity ? 0 : Math.sign(reach(o.poly, s.poly) - a)); } return v; };
  for (let round = 0; round < 10; round++) {
    const src = corners(b, p), shift = new Map(), queue = [null]; let left = 0, right = 0, ok = true;
    const at = (o) => moved(o.poly, shift.get(o) || 0);
    const give = (o, dx) => { const old = shift.get(o) || 0; if (old * dx < 0) { ok = false; return; } if (Math.abs(dx) > Math.abs(old) + .01) { shift.set(o, dx); queue.push(o); } };
    for (let n = 0; queue.length && ok; n++) {
      if (n > 400) return null;
      const s = queue.shift(), A = s ? at(s) : src, q = bounds(A);
      for (const o of others) {
        if (o === s) continue; const dir = s ? Math.sign(shift.get(s)) : o.pose.x < p.x ? -1 : 1, side = s && sideOf(s, o);
        // Books keep their order: a pushed book takes along every book on its way, also one it would jump over
        if (side) {
          if (side !== dir) continue; const B = at(o); if (dir > 0 ? q.r + GAP <= Math.min(...B.map((c) => c[0])) : q.l - GAP >= Math.max(...B.map((c) => c[0]))) continue;
          const need = (dir > 0 ? reach(A, B) : reach(B, A)) + GAP; if (need > EPS) give(o, (shift.get(o) || 0) + dir * need);
        } else if (near(A, at(o), GAP)) {
          give(o, (shift.get(o) || 0) + dir * ((dir > 0 ? reach(A, at(o)) : reach(at(o), A)) + GAP));
        } else if (s && Math.abs(reach(o.poly, s.poly, 1)) < 1.5) give(o, Math.sign(shift.get(s)) * Math.max(Math.abs(shift.get(s)), Math.abs(shift.get(o) || 0)));   // lies on top of it
      }
    }
    if (!ok) return null;
    for (const o of shift.keys()) { const q = bounds(at(o)); left = Math.max(left, SHELF.left - q.l); right = Math.max(right, q.r - SHELF.right); }
    if (left < .1 && right < .1 && [...shift.keys()].some((o) => near(at(o), src, .5) || others.some((q) => q !== o && near(at(o), at(q), .5) && !near(o.poly, q.poly, .5)))) return null;
    if (left < .1 && right < .1) return { pose: p, pushed: new Map([...shift].map(([o, dx]) => [o.book, { ...o.pose, x: o.pose.x + dx }])) };
    if (left > .1 && right > .1) return null;
    const next = inside(b, { ...p, x: p.x + left - right }, bay); if (Math.abs(next.x - p.x) < .1) return null; p = next;
  }
  return null;
}

/* Where a book ends up when it is let go at pose p. books = all books, each with w, h and pose. */
function place(book, p, books, { mayPush = true } = {}) {
  const bay = bayAt(p.y), others = list(books, book, bay), polys = others.map((o) => o.poly);
  const free = (q) => { const me = corners(book, q); return !polys.some((o) => near(me, o, GAP)); };
  const drop = (q) => ({ ...q, y: q.y + below(book, q, bay, polys) });      // nothing floats: a book always falls all the way
  p = inside(book, p, bay); const flat = lying(p.a);
  if (!straight(p.a)) return placeTilted(book, p, bay, others, mayPush);
  if (!free(p)) {                                            // a little too low on a stack: put it on top. A lying book goes on top of the whole pile.
    let q = p;
    for (let n = 0; n < 6 && !free(q); n++) {
      const me = corners(book, q), up = Math.max(0, ...polys.filter((o) => near(me, o, 0)).map((o) => reach(o, me, 1))); if (!up) break; q = { ...q, y: q.y - up };
    }
    if (p.y - q.y <= (flat ? 110 : SNAP) && Math.abs(inside(book, q, bay).y - q.y) < .1 && free(q)) p = q;
  }
  p = drop(p);
  if (free(p)) {
    const me = corners(book, p), l = Math.max(-Infinity, ...polys.map((o) => reach(o, me))), r = Math.max(-Infinity, ...polys.map((o) => reach(me, o)));   // close to a neighbor: right next to it
    for (const dx of [-l > GAP && -l < 10 ? l + GAP : 0, -r > GAP && -r < 10 ? -r - GAP : 0]) if (dx) { const q = drop({ ...p, x: p.x + dx }); if (free(q)) return { pose: q, pushed: new Map() }; }
    return { pose: p, pushed: new Map() };
  }
  for (let d = 1; d <= NUDGE; d++) for (const s of [-d, d]) {
    const q = drop({ ...p, x: p.x + s }); if (Math.abs(inside(book, q, bay).x - q.x) < .1 && free(q)) return { pose: q, pushed: new Map() };
  }
  return mayPush ? push(book, p, bay, others) : null;
}

/* Closest place where a book fits. First without moving other books, then by pushing them aside. */
function closest(book, p, books, tries = 60) {
  const spots = [];
  SHELF.bays.forEach(([, floor], bay) => { for (let x = SHELF.left; x <= SHELF.right; x += 8) { const q = inside(book, { x, y: floor, a: p.a }, bay); spots.push([Math.hypot(q.x - p.x, q.y - p.y), q]); } });
  spots.sort((a, b) => a[0] - b[0]);
  const polys = SHELF.bays.map((_, bay) => books.filter((o) => o !== book && bayAt(o.pose.y) === bay).map((o) => corners(o, o.pose)));
  for (const [, q] of spots) { const me = corners(book, q); if (!polys[bayAt(q.y)].some((o) => near(me, o, GAP))) return place(book, q, books); }
  // No place is wide enough. Moving books together can only help where enough width is left in total.
  for (const [, q] of spots.filter((_, i) => i % 6 === 0).slice(0, tries)) { const r = place(book, q, books); if (r) return r; }
  return null;
}
/* Last resort for a new book when no place is wide enough: on one board, tilted books stand up straight.
   If that is not enough, lying books stand up too. The order from left to right stays the same. */
function makeRoom(book, books) {
  for (const all of [false, true]) {
    let best = null;
    SHELF.bays.forEach(([, floor], bay) => {
      const units = [];                                       // books that move together, for example a pile
      for (const o of list(books, book, bay).sort((a, b) => a.pose.x - b.pose.x || b.pose.y - a.pose.y)) {
        const up = !straight(o.pose.a) || (all && lying(o.pose.a)), q = bounds(o.poly);
        if (up) units.push({ l: o.pose.x - o.w / 2, r: o.pose.x + o.w / 2, books: [[o, { x: o.pose.x, y: floor - o.h / 2, a: 0 }]] });
        else units.push({ l: q.l, r: q.r, rigid: true, books: [[o, o.pose]] });
      }
      const rows = units.filter((u) => u.rigid).sort((a, b) => a.l - b.l).reduce((out, u) => { const p = out.at(-1); if (p && u.l < p.r - EPS) { p.r = Math.max(p.r, u.r); p.books.push(...u.books); } else out.push(u); return out; }, []);
      const row = [...rows, ...units.filter((u) => !u.rigid)].sort((a, b) => a.l + a.r - b.l - b.r); row.push({ l: SHELF.right - book.w, r: SHELF.right, books: [[book, { x: SHELF.right - book.w / 2, y: floor - book.h / 2, a: 0 }]] });
      const spare = SHELF.right - SHELF.left - row.reduce((n, u) => n + u.r - u.l + GAP, -GAP); if (spare < 0 || (best && spare <= best.spare)) return;
      let x = SHELF.left; for (const u of row) { u.to = Math.max(u.l, x); x = u.to + u.r - u.l + GAP; }
      x = SHELF.right; for (const u of [...row].reverse()) { u.to = Math.min(u.to, x - (u.r - u.l)); x = u.to - GAP; }
      const places = row.flatMap((u) => u.books.map(([o, p]) => [o.book || o, { ...p, x: p.x + u.to - u.l }]));
      best = { spare, pose: places.pop()[1], pushed: new Map(places) };
    });
    if (best) return best;
  }
  return null;
}
if (typeof module !== 'undefined') module.exports = { thickness, randomHeight, SHELF, GAP, corners, bounds, near, reach, place, closest, makeRoom, inside, bayAt, below, settle, contacts, balanced, straight, lying, lowest, footing };
