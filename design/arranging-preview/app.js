const make = (tag, cls = '', text) => { const n = document.createElement(tag); n.className = cls; if (text != null) n.textContent = text; return n; };
const svg = (d, z = 22) => `<svg width="${z}" height="${z}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const ICON = {
  plus: '<path d="M12 5v14M5 12h14"/>', close: '<path d="M6 6l12 12M18 6L6 18"/>', find: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>',
  turn: '<path d="M4.5 9.5A8 8 0 0 1 19 9M19.500 4.500V9H15M19.500 14.500A8 8 0 0 1 5 15M4.500 19.500V15H9"/>',
  lay: '<rect x="3" y="13" width="18" height="6" rx="1"/><path d="M7 13v6"/>', stand: '<rect x="9" y="3" width="6" height="18" rx="1"/><path d="M9 7h6"/>',
};
$('#add').innerHTML = svg(ICON.plus, 26); $('.search span').innerHTML = svg(ICON.find, 20); $('.knob').innerHTML = svg(ICON.turn, 24);
const box = $('.view'), shelf = $('.shelf'), layer = $('.books'), landing = $('.landing'), tip = $('.tip'), knob = $('.knob'), stem = $('.stem'), lay = $('.lay'), input = $('#search');

/* ---------- The wood ---------- */
{
  const plank = (x, y, cls = '') => { const p = make('div', 'oak plank ' + cls); p.style.backgroundPosition = `${x}px ${y}px`; return p; };
  const boards = make('div', 'boards'), frame = make('div', 'frame');
  for (const [x, y] of [[-60, -20], [-420, -140], [-350, -260]]) {
    const bay = make('div', 'bay'), under = make('u', 'oak'); under.style.backgroundPosition = `${x - 20}px ${y - 80}px`;
    bay.append(make('i', 'oakv'), make('i', 'oakv'), under); boards.append(bay, plank(x, y));
  }
  frame.append(make('div', 'oakv post'), boards, make('div', 'oakv post'));
  $('.wood').append(plank(-130, -330, 'lid'), frame, make('div', 'floor'));
}

/* ---------- Books ---------- */
let books = [], added = 0;
function newBook(title, pages, h, c, more = {}) {
  const w = thickness(pages);
  const b = { title, author: AUTHORS[(title.length * 3 + w) % AUTHORS.length], pages, w, h, color: COLORS[c], ink: DARK.includes(COLORS[c]) ? '#FFFFFF' : '#2A2530', dark: DARK.includes(COLORS[c]), lent: more.lent, got: more.got,
    shelf: ME, owned: !more.got, read: (w + title.length) % 3, stars: 0, comment: '', quotes: [], notes: [], isbn: `978-3-00-0001${10 + books.length}-${w % 10}`, excerpt: false, ...structuredClone(DETAILS[title] || {}) };
  const n = b.el = make('button', 'bk rounded' + (b.lent ? ' lent' : '') + (b.got ? ' got' : '')); n.type = 'button'; n.book = b; n.append(make('span', '', title)); n.setAttribute('aria-label', `${title} by ${b.author}`);
  for (const [k, v] of Object.entries({ '--w': w + 'px', '--h': h + 'px', '--c': b.color, '--t': b.ink })) n.style.setProperty(k, v);
  return b;
}
/* Draws a book at a pose. The shadow always falls down, however the book is turned. */
function put(el, p) {
  const r = p.a * Math.PI / 180, s = Math.sin(r), c = Math.cos(r);
  for (const [k, v] of Object.entries({ '--x': p.x + 'px', '--y': p.y + 'px', '--a': p.a + 'deg', '--sx': 3 * s + 'px', '--sy': 3 * c + 'px', '--lx': 16 * s + 'px', '--ly': 16 * c + 'px' })) el.style.setProperty(k, v);
}
/* Moves a book on the screen. When its angle changes, it tips over its lowest corner like a real book. */
function show(b, p, quick) {
  const now = b.shown; if (now && Math.abs(now.x - p.x) + Math.abs(now.y - p.y) + Math.abs(now.a - p.a) < .01) return;
  const from = b.seen || p; b.shown = p; b.tip = null;
  if (quick || calm.matches || Math.abs(from.a - p.a) < 1) { b.el.classList.remove('tips'); b.seen = p; return put(b.el, p); }
  const mid = corners(b, { x: 0, y: 0, a: (from.a + p.a) / 2 }), k = mid.indexOf(lowest(mid)), c0 = corners(b, from)[k], c1 = corners(b, p)[k], t0 = performance.now(), ms = 160 + 3.2 * Math.min(90, Math.abs(from.a - p.a)), me = b.tip = {};
  b.el.classList.add('tips');
  const step = (time) => {
    if (b.tip !== me) return; const t = clamp((time - t0) / ms, 0, 1), e = t * t, ang = from.a + (p.a - from.a) * e, c = corners(b, { x: 0, y: 0, a: ang })[k];
    b.seen = t < 1 ? { x: c0[0] + (c1[0] - c0[0]) * e - c[0], y: c0[1] + (c1[1] - c0[1]) * e - c[1], a: ang } : p; put(b.el, b.seen);
    if (t < 1) requestAnimationFrame(step); else { b.el.classList.remove('tips'); if (b === picked) controls(); }
  };
  requestAnimationFrame(step);
}
function fillShelf() {
  books = []; added = 0;
  START.forEach((row, bay) => {
    let last = null; const [, floor] = SHELF.bays[bay];
    for (const [title, pages, h, c, o = {}] of row) {
      const b = newBook(title, pages, h, c, o); let p = inside(b, { x: o.x ?? SHELF.left, y: floor, a: o.a || 0 }, bay);
      const same = books.filter((q) => bayAt(q.pose.y) === bay), polys = same.map((q) => corners(q, q.pose));
      if (o.x == null && last) { p = { ...p, x: SHELF.left + 500 }; const d = Math.max(...polys.map((q) => reach(q, corners(b, p)))); p.x += d + GAP; }
      else if (o.x != null) { p = inside(b, { ...p, y: 0 }, bay); p.y += below(b, p, bay, polys); }
      b.pose = p; books.push(b); last = b;
    }
  });
  for (const [o, p] of settle(null, { pushed: new Map() }, books).pushed) o.pose = p;
  layer.replaceChildren(...books.map((b) => b.el)); books.forEach((b) => show(b, b.pose, true));
}

/* ---------- Zoom and pan ---------- */
let flight = null, near0 = null;
const v = { s: 1, x: 0, y: 0 }, MAX = 2, PAD = 16;
const fit = () => Math.min((box.clientWidth - 2 * PAD) / shelf.offsetWidth, (box.clientHeight - PAD) / shelf.offsetHeight);
const seen = { x: 0, y: 0 };
/* Keeps the shelf in view. While a book is picked up close, the shelf may stay a little outside, so the book stays under the finger. */
function hold(pos, size, room, last) {
  let lo = room - size - PAD, hi = PAD; if (lo > hi) lo = hi = (room - size) / 2;
  if (near0) { if (flight) return pos; lo = Math.min(lo, last); hi = Math.max(hi, last); }
  return clamp(pos, lo, hi);
}
function draw() {
  seen.x = v.x = hold(v.x, shelf.offsetWidth * v.s, box.clientWidth, seen.x); seen.y = v.y = hold(v.y, shelf.offsetHeight * v.s, box.clientHeight, seen.y);
  shelf.style.transform = `translate(${v.x}px,${v.y}px) scale(${v.s})`; shelf.style.setProperty('--s', v.s); controls();
}
function zoom(s, cx, cy) { s = clamp(s, fit(), Math.max(MAX, fit())); const k = s / v.s; v.x = cx - (cx - v.x) * k; v.y = cy - (cy - v.y) * k; v.s = s; draw(); }
function fly(to) {                              // to = () => view, so it can follow a finger
  const from = { ...v }, t0 = performance.now(), ms = calm.matches ? 1 : 260, me = flight = {};
  const step = (now) => { if (flight !== me) return; const t = clamp((now - t0) / ms, 0, 1), e = 1 - (1 - t) ** 3; to(e, from); draw(); if (held) follow(); if (t < 1) requestAnimationFrame(step); else flight = null; };
  requestAnimationFrame(step);
}
const whole = () => { flight = null; near0 = null; v.s = fit(); v.x = v.y = 0; draw(); };
/* On a phone the shelf comes closer while a book is moved, and goes back afterwards */
function closer(p) {
  if (v.s >= .7 || !matchMedia('(hover: none) and (pointer: coarse)').matches) return; near0 ||= { ...v }; const s1 = .8;
  fly((e, f) => { const s = f.s + (s1 - f.s) * e, k = s / f.s; v.s = s; v.x = p.x - (p.x - f.x) * k; v.y = p.y - (p.y - f.y) * k; });
}
function backOut() { if (!near0) return; const to = near0; fly((e, f) => { for (const k of ['s', 'x', 'y']) v[k] = f[k] + (to[k] - f[k]) * e; if (e === 1) near0 = null; }); }

/* ---------- Highlight with title and author ---------- */
let lit = null;
const bayFoot = (b) => box.getBoundingClientRect().top + v.y + (SHELF.bays[bayAt(b.pose.y)][1] + 7) * v.s;
function light(b) {
  if (lit === b) return; unlight(); lit = b; b.el.classList.add('lit');
  $('b', tip).textContent = b.title; $('small', tip).textContent = b.author; $('.loan', tip).textContent = b.lent ? 'Lent to ' + b.lent : b.got ? 'Borrowed from ' + b.got : '';
  tip.hidden = false; const r = b.el.getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight;
  tip.style.left = clamp(r.left + r.width / 2 - w / 2, 8, innerWidth - w - 8) + 'px'; tip.style.top = Math.min(bayFoot(b) + 8, innerHeight - h - 8) + 'px';
}
function unlight() { lit?.el.classList.remove('lit'); lit = null; tip.hidden = true; }

/* ---------- Picked book: tilt and lay down ---------- */
let picked = null, held = null;
function pick(b) { if (picked === b) return; picked?.el.classList.remove('on'); picked = b; b?.el.classList.add('on'); unlight(); controls(); }
function letGo() { if (!picked) return; pick(null); backOut(); }
const flat = (b) => Math.abs(Math.abs(b.pose.a) - 90) < 45;
function controls() {
  const show = picked && !(held && !held.turn); knob.hidden = stem.hidden = !show; lay.hidden = !show || !!held; if (!show) return;
  const b = picked, o = box.getBoundingClientRect(), p = b.pose, r = p.a * Math.PI / 180, x = o.left + v.x + p.x * v.s, y = o.top + v.y + p.y * v.s;
  const top = b.h / 2 * v.s, dx = Math.sin(r), dy = -Math.cos(r); let far = top + 46;
  // Stay on the screen: if there is no room at the top end of the book, use the other end
  const ok = (d) => { const X = x + dx * d, Y = y + dy * d; return X > 28 && X < innerWidth - 28 && Y > 28 && Y < innerHeight - 28; };
  if (!held) knob.end = ok(far) ? 1 : ok(-far) ? -1 : 1;
  const e = knob.end; far *= e; const kx = x + dx * far, ky = y + dy * far, sx = x + dx * top * e, sy = y + dy * top * e;
  knob.style.transform = `translate(${kx}px,${ky}px)`; stem.style.width = Math.hypot(kx - sx, ky - sy) + 'px'; stem.style.transform = `translate(${sx}px,${sy}px) rotate(${Math.atan2(ky - sy, kx - sx)}rad)`;
  const f = flat(b); if (lay.dataset.f !== String(f)) { lay.dataset.f = f; lay.innerHTML = svg(f ? ICON.stand : ICON.lay) + (f ? 'Stand up' : 'Lay down'); }
  const w = lay.offsetWidth, q = bounds(corners(b, p)); let ly = Math.max(bayFoot(b), o.top + v.y + q.b * v.s) + 12;
  if (ky > y + 20) ly = Math.max(ly, ky + 34);                                  // knob below the book
  if (ly + 56 > innerHeight) ly = o.top + v.y + q.t * v.s - 60;                 // no room below: above the book
  lay.style.left = clamp(x - w / 2, 12, innerWidth - w - 12) + 'px'; lay.style.top = clamp(ly, o.top + 4, innerHeight - 60) + 'px';
}

/* Shows how the shelf would look, without changing it yet */
function preview(res, except) { for (const b of books) if (b !== except) show(b, res?.pushed.get(b) || b.pose); }
function commit(b, res, quick) { b.pose = res.pose; for (const [o, p] of res.pushed) o.pose = p; books.forEach((o) => show(o, o.pose, quick && o === b)); }

/* ---------- Moving ---------- */
function grab(b, e, touch) {
  pick(b); held = { b, id: e.pointerId, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, moved: false, res: null }; const p = toShelf(held); held.dx = b.pose.x - p.x; held.dy = b.pose.y - p.y;
  b.el.classList.add('held'); box.classList.add('drag'); for (const k of ['w', 'h']) landing.style.setProperty('--' + k, b[k] + 'px');
  controls(); follow(); if (touch) closer(inBox(e)); edge();
}
const inBox = (e) => { const r = box.getBoundingClientRect(); return { x: (e.clientX ?? e.x) - r.left, y: (e.clientY ?? e.y) - r.top }; };
const toShelf = (e) => { const p = inBox(e); return { x: (p.x - v.x) / v.s, y: (p.y - v.y) / v.s }; };
function follow() {
  if (!held || held.turn) return; held.moved ||= Math.hypot(held.x - held.x0, held.y - held.y0) > 4;
  landing.hidden = !held.moved; if (!held.moved) return;
  const { b } = held, q = toShelf(held), p = { x: q.x + held.dx, y: q.y + held.dy, a: b.pose.a };
  b.seen = b.shown = p; put(b.el, p);
  if (Math.hypot(p.x - b.pose.x, p.y - b.pose.y) < 14) held.res = { pose: b.pose, pushed: new Map() };            // back where it was: nothing changes
  else held.res = settle(b, place(b, p, books) || closest(b, p, books, 6) || { pose: b.pose, pushed: new Map() }, books);
  put(landing, held.res.pose); preview(held.res, b);
}
/* Near the edge of the screen the view moves along */
function edge() {
  const h = held; let last = performance.now();
  const step = (now) => {
    if (held !== h) return; const dt = Math.min(40, now - last), p = inBox(h), Z = 48; last = now;
    if (!h.moved) return requestAnimationFrame(step);
    const f = (pos, size) => pos < Z ? (Z - pos) / Z : pos > size - Z ? -(pos - size + Z) / Z : 0, k = .55 * dt;
    const x = v.x, y = v.y; if (!flight) { v.x += clamp(f(p.x, box.clientWidth), -1, 1) * k; v.y += clamp(f(p.y, box.clientHeight), -1, 1) * k; draw(); if (Math.abs(v.x - x) + Math.abs(v.y - y) > .01) follow(); }
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
function drop(cancel) {
  if (!held) return; const { b, res, turn } = held; cancel ||= !turn && !res; held = null; b.el.classList.remove('held', 'turn'); box.classList.remove('drag'); landing.hidden = true;
  if (!turn && !cancel) commit(b, res); else if (turn && cancel) { for (const [o, p] of turn.homes) o.pose = p; preview(null); } else if (turn) commit(b, settle(b, { pose: b.pose, pushed: new Map() }, books)); else preview(null);
  controls();
}

/* ---------- Tilting ---------- */
const norm = (a) => { a = ((a + 180) % 360 + 360) % 360 - 180; return a === -180 ? 180 : a; };
/* Turns a book where it is, so that it rests on the same height again */
function turned(b, home, a) {
  const p = { ...home, a }, foot = bounds(corners(b, home)).b, q = bounds(corners(b, p));
  return place(b, inside(b, { ...p, y: p.y + foot - q.b }, bayAt(home.y)), books);
}
knob.addEventListener('pointerdown', (e) => {
  if (!picked || e.button || held) return; e.preventDefault(); flight = null; knob.setPointerCapture(e.pointerId); const b = picked, o = box.getBoundingClientRect();
  const c = { x: o.left + v.x + b.pose.x * v.s, y: o.top + v.y + b.pose.y * v.s }, ang = (q) => Math.atan2(q.clientY - c.y, q.clientX - c.x) * 180 / Math.PI;
  held = { b, id: e.pointerId, turn: { ang, from: ang(e), a: b.pose.a, home: { pose: b.pose, pushed: new Map() }, homes: new Map(books.map((q) => [q, q.pose])) } }; b.tip = null;
  b.el.classList.add('held', 'turn'); controls();
});
knob.addEventListener('pointermove', (e) => {
  const t = held?.turn; if (!t || e.pointerId !== held.id) return; const { b } = held;
  let a = norm(t.a + t.ang(e) - t.from); for (const s of [0, 90, -90, 180, -180]) if (Math.abs(a - s) < 4) a = s;
  for (const [o, p] of t.homes) o.pose = p;                                      // always start from how it was
  const res = turned(b, t.home.pose, a); if (!res) { if (t.last) commit(b, t.last, true); return; }
  t.last = settle(b, res, books, b); commit(b, t.last, true); controls();   // it falls only after letting go
});
for (const k of ['pointerup', 'pointercancel']) knob.addEventListener(k, (e) => { if (held?.turn && e.pointerId === held.id) drop(k === 'pointercancel'); });
function tiltTo(b, a) { const res = turned(b, b.pose, norm(a)); if (!res) return note('Not enough room here'); commit(b, settle(b, res, books)); controls(); }
knob.addEventListener('keydown', (e) => { const d = { ArrowLeft: -5, ArrowRight: 5 }[e.key]; if (d && picked) { e.preventDefault(); tiltTo(picked, picked.pose.a + d); } });
lay.onclick = () => tiltTo(picked, flat(picked) ? 0 : 90);

/* ---------- Mouse and fingers on the shelf ---------- */
const pts = new Map(); let press = null;
/* The book under the pointer. Fingers also hit a thin book next to them. */
function hit(e) {
  const n = document.elementFromPoint(e.clientX, e.clientY)?.closest?.('.bk'); if (n) return n.book; if (e.pointerType !== 'touch') return null;
  const p = toShelf(e), d = 12 / v.s; let best = null, gap = d;
  for (const b of books) { const q = bounds(corners(b, b.pose)), g = Math.hypot(Math.max(q.l - p.x, 0, p.x - q.r), Math.max(q.t - p.y, 0, p.y - q.b)); if (g < gap) { gap = g; best = b; } }
  return best;
}
box.addEventListener('pointerdown', (e) => {
  if (e.button) return; if (held && e.isPrimary) drop(true); if (held) return; if (e.isPrimary) { pts.clear(); clearTimeout(press?.timer); press = null; }     // a first finger or the mouse: forget anything left over, so it is never taken for a pinch
  flight = null; pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (pts.size > 1) { clearTimeout(press?.timer); press = null; return; }
  const b = hit(e), touch = e.pointerType === 'touch'; if (b && !touch) e.preventDefault();
  press = { b, touch, id: e.pointerId, x: e.clientX, y: e.clientY, far: false, last: e };
  if (b) press.timer = setTimeout(() => { if (press) { const p = press; press = null; grab(p.b, p.last, touch); } }, touch ? 330 : 420);
  if (document.activeElement === input) input.blur();
});
addEventListener('pointermove', (e) => {
  if (held && !held.turn && e.pointerId === held.id) { held.x = e.clientX; held.y = e.clientY; follow(); return; }
  const old = pts.get(e.pointerId);
  if (!old) { if (e.pointerType === 'mouse' && !held) hover(e); return; }
  const p = { x: e.clientX, y: e.clientY };
  if (press && e.pointerId === press.id) {
    press.last = e;
    if (!press.far && Math.hypot(p.x - press.x, p.y - press.y) < (press.touch ? 9 : 4)) return;
    if (!press.far) {
      press.far = true; clearTimeout(press.timer);
      if (press.b && (!press.touch || press.b === picked)) { const q = press; press = null; pts.delete(e.pointerId); grab(q.b, { pointerId: e.pointerId, clientX: q.x, clientY: q.y }, q.touch); held.x = p.x; held.y = p.y; follow(); return; }
      unlight(); box.classList.add('pan');
    }
  }
  if (held) return;
  const other = e.pointerType === 'touch' && [...pts].find(([id]) => id !== e.pointerId);
  if (other) { const o = other[1], d0 = Math.hypot(old.x - o.x, old.y - o.y), d1 = Math.hypot(p.x - o.x, p.y - o.y), m = inBox({ x: (p.x + o.x) / 2, y: (p.y + o.y) / 2 }); near0 = null; unlight(); v.x += (p.x - old.x) / 2; v.y += (p.y - old.y) / 2; if (d0) zoom(v.s * d1 / d0, m.x, m.y); }
  else { v.x += p.x - old.x; v.y += p.y - old.y; draw(); }
  pts.set(e.pointerId, p);
});
addEventListener('pointerup', (e) => {
  pts.delete(e.pointerId); box.classList.remove('pan'); if (held && !held.turn && e.pointerId === held.id) return drop();
  if (!press || e.pointerId !== press.id) return; const q = press; press = null; clearTimeout(q.timer); if (q.far) return;
  if (!q.b) { unlight(); letGo(); return; }
  if (picked) { const same = picked === q.b; letGo(); if (q.touch) { if (!same) light(q.b); return; } }
  if (q.touch && lit !== q.b) light(q.b); else book.take(q.b);                         // phone: first tap highlights, second opens
});
addEventListener('pointerdown', (e) => { if (picked && !e.target.closest('.view,.knob,.lay')) letGo(); });
addEventListener('pointercancel', (e) => { pts.delete(e.pointerId); if (press) clearTimeout(press.timer); press = null; if (held && !held.turn && held.id === e.pointerId) drop(true); });
box.addEventListener('contextmenu', (e) => e.preventDefault());
box.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });
box.addEventListener('dragstart', (e) => e.preventDefault());
function hover(e) { const b = e.target.closest?.('.bk')?.book; if (b && b !== picked) light(b); else if (!b && lit) unlight(); }
box.addEventListener('wheel', (e) => { e.preventDefault(); if (held || press) return; flight = null; near0 = null; unlight(); const p = inBox(e); zoom(v.s * Math.exp(-e.deltaY * .0015), p.x, p.y); }, { passive: false });

/* ---------- Keyboard ---------- */
layer.addEventListener('focusin', (e) => { const b = e.target.book; if (b && e.target.matches(':focus-visible') && b !== picked) light(b); });
layer.addEventListener('focusout', () => unlight());
layer.addEventListener('click', (e) => { if (!e.detail && e.target.closest('.bk')) book.take(e.target.closest('.bk').book); });
layer.addEventListener('keydown', (e) => {
  const b = e.target.book, way = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (!b || !way) return; e.preventDefault(); pick(b);
  for (let k = 1; k < 90; k++) {
    const bay = bayAt(b.pose.y) + way[1]; if (!SHELF.bays[bay]) return;
    const res = way[0] ? place(b, { ...b.pose, x: b.pose.x + way[0] * 12 * k }, books) : closest(b, { ...b.pose, y: SHELF.bays[bay][1] - b.h / 2 }, books);
    if (res && (way[1] || (res.pose.x - b.pose.x) * way[0] > 1)) { commit(b, settle(b, res, books)); return controls(); }
  }
});
addEventListener('keydown', (e) => { if (e.key !== 'Escape' || !stage.hidden || dlg.open) return; if (held) drop(true); else if (input.value) { input.value = ''; find(); } else { unlight(); letGo(); } });

/* ---------- Search, add, open ---------- */
let noteTimer;
function note(text, stay) { const n = $('.note'); n.textContent = text; n.hidden = false; clearTimeout(noteTimer); if (!stay) noteTimer = setTimeout(() => { n.hidden = true; }, 2600); }
function find() {
  const w = input.value.trim().toLowerCase(); letGo(); unlight(); let hits = 0;
  for (const b of books) { const h = w && (b.title + ' ' + b.author).toLowerCase().includes(w); hits += h ? 1 : 0; b.el.classList.toggle('miss', !!w && !h); }
  if (w && !hits) note('No matching books', true); else $('.note').hidden = true;
}
input.addEventListener('input', find);
const LIMIT = 50;   // books a user can have at the start, borrowed ones included. Books requested before the shelf was full may still go beyond it.
$('#add').onclick = () => {
  if (input.value) { input.value = ''; find(); } letGo(); unlight();
  if (books.length >= LIMIT) return note('Your shelf is full.');
  const [title, pages] = NEW[added % NEW.length], b = newBook(title, pages, randomHeight(), added % 6), y = SHELF.bays[0][0], res = closest(b, { x: SHELF.left, y, a: 0 }, books) || makeRoom(b, books);
  if (!res) return note('Your shelf is full.');
  added++; books.push(b); layer.append(b.el); commit(b, settle(b, res, books)); if (v.s > fit() * 1.05) { v.x = box.clientWidth / 2 - b.pose.x * v.s; v.y = box.clientHeight / 2 - b.pose.y * v.s; draw(); } light(b);
};
$('.logo').onclick = () => { letGo(); whole(); };
$('#again').onclick = () => { drop(true); pick(null); unlight(); input.value = ''; $('.note').hidden = true; fillShelf(); whole(); };

document.querySelectorAll('.stage [data-icon]').forEach((b) => b.append(icon(b.dataset.icon)));
fillShelf();
new ResizeObserver(() => { unlight(); whole(); }).observe(box);
