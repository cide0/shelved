// Opening a book. Taken over from the approved "Opening a book" preview.
// New here: a book is pulled out in the angle it has on the shelf and goes back to exactly the same place.
const $ = (s, el = document) => el.querySelector(s);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
const ICONS = {
  books: '<path d="M3 20h18M5 20V5h4v15M9 20V8h4v12M14 8.5l3.8-1 3 12"/>', swap: '<path d="M4 8h14l-4-4M20 16H6l4 4"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4.500 4-6 8-6s7 1.500 8 6"/>', plus: '<path d="M12 5v14M5 12h14"/>', close: '<path d="M6 6l12 12M18 6L6 18"/>',
  prev: '<path d="M15 5l-7 7 7 7"/>', next: '<path d="M9 5l7 7-7 7"/>', check: '<path d="M5 12.500l4.500 4.500L19 7.500"/>', lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 018 0v3"/>',
  edit: '<path d="M4 20l1-4L16.500 4.500l3 3L8 19z"/>', trash: '<path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/>',
  heart: '<path d="M12 20S4 15 4 9.300A4.300 4.300 0 0112 7a4.300 4.300 0 018 2.300C20 15 12 20 12 20z"/>', star: '<path d="M12 3.500l2.600 5.400 5.900.8-4.300 4.100 1 5.900L12 16.900l-5.200 2.800 1-5.900L3.500 9.700l5.900-.8z"/>',
};
const icon = (name, size = 22, fill = false) => { const s = el('span'); s.innerHTML = `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="${fill ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]}</svg>`; return s.firstChild; };
const button = (cls, act, label, ic, size, fill) => { const b = el('button', cls); b.type = 'button'; b.dataset.act = act; b.setAttribute('aria-label', label); b.append(icon(ic, size, fill)); return b; };
const face = (name) => { const f = el('span', 'face', name[0]); f.setAttribute('aria-hidden', 'true'); return f; };
const ease = (t) => t < .5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2;
const run = (ms, draw) => new Promise((done) => {
  if (calm.matches) { draw(1); return done(); }
  const start = performance.now();
  const step = (now) => { const t = clamp((now - start) / ms, 0, 1); draw(t); t < 1 ? requestAnimationFrame(step) : done(); };
  requestAnimationFrame(step);
});
const isPhone = () => innerWidth < 760 || innerHeight < 500;
const ME = 'elias';
/* The spine looks exactly like on the shelf, only bigger */
function spineFace(b) { const s = el('div', 'label rounded' + (b.got ? ' got' : '')); s.append(el('span', '', b.title)); s.style.setProperty('--c', b.color); s.style.setProperty('--t', b.ink); return s; }
/* Middle, height and angle of a book on the screen */
function onScreen(b) { const o = $('.view').getBoundingClientRect(); return { x: o.left + v.x + b.pose.x * v.s, y: o.top + v.y + b.pose.y * v.s, height: b.h * v.s, a: b.pose.a }; }

/* ---------- Covers ---------- */
function coverArt(b) {
  const a = el('div', 'art'), n = b.title.length % 4, ink = b.dark ? '#fff' : '#3A2A73';
  a.style.setProperty('--c', b.color); a.style.setProperty('--t', b.dark ? '#fff' : '#1E1A26');
  const shapes = [
    [0, 1, 2, 3, 4].map((i) => `<path d="M-10 ${190 + i * 26} Q35 ${165 + i * 26} 75 ${190 + i * 26} T160 ${190 + i * 26} V320 H-10Z" fill="${ink}" opacity="${.1 + i * .06}"/>`).join('') + `<circle cx="106" cy="166" r="20" fill="${ink}" opacity=".3"/>`,
    [0, 1, 2, 3, 4, 5].map((i) => `<circle cx="75" cy="178" r="${66 - i * 11}" fill="none" stroke="${ink}" stroke-width="4" opacity="${.18 + i * .1}"/>`).join(''),
    [0, 1, 2, 3, 4, 5, 6].map((i) => `<path d="M${10 + i * 19} ${272 - (i * 37) % 120} V300" stroke="${ink}" stroke-width="10" opacity="${.16 + (i % 3) * .14}"/>`).join(''),
    `<path d="M0 262L48 150L92 236L118 186L150 250V320H0Z" fill="${ink}" opacity=".22"/><path d="M0 290L60 216L150 296V320H0Z" fill="${ink}" opacity=".32"/>`,
  ][n];
  a.innerHTML = `<svg viewBox="0 0 150 ${Math.round(150 * book.ph / book.pw)}" preserveAspectRatio="xMidYMax slice" aria-hidden="true"><svg viewBox="0 70 150 235" preserveAspectRatio="xMidYMax slice">${shapes}</svg></svg>`;
  a.append(el('b', '', b.title), el('small', '', b.author));
  return a;
}

/* ---------- Pages ---------- */
function pageFrame(extra = '') { return el('div', 'page ' + extra); }
function firstPage(b) {
  const p = pageFrame(), f = el('div', 'first'); p.append(f);
  f.append(el('h2', '', b.title), el('div', 'by', b.author));
  if (b.stars) { const s = el('div', 'stars'); s.setAttribute('role', 'img'); s.setAttribute('aria-label', `${b.stars} of 5 stars`); for (let i = 1; i < 6; i++) s.append(icon('star', 26, i <= b.stars)); f.append(s); }
  if (b.comment) f.append(el('p', 'say', b.comment));
  const m = el('div', 'marks');
  if (b.read) { const r = el('span', 'mark'); r.append(icon('check', 18), 'Read' + (b.read > 1 ? ` ${b.read} times` : '')); m.append(r); }
  if (!b.owned) m.append(el('span', 'mark not', 'Not owned'));
  if (m.children.length) f.append(m);
  f.append(el('div', 'isbn', 'ISBN ' + b.isbn));
  return p;
}
function itemEl(b, it, kind) {
  const d = el('div', 'item'), m = el('div', 'meta'), mine = kind === 'note' || it.by === ME, i = b[kind + 's'].indexOf(it);
  d.append(el('p', '', kind === 'quote' ? `“${it.text}”` : it.text), m);
  const act = (cls, a, label, ic, size, fill) => { const x = button(cls, a, label, ic, size, fill); x.dataset.kind = kind; x.dataset.i = i; return x; };
  if (kind === 'quote') { const who = el('span'); who.append(el('b', '', it.by), ` · page ${it.page}`); m.append(face(it.by), who); } else m.append(el('span', '', `Page ${it.page}`));
  m.append(el('span', 'sp'));
  if (b.shelf === ME && mine) m.append(act('ib', 'edit', `Edit this ${kind}`, 'edit', 18));
  if (b.shelf === ME) m.append(act('ib', 'del', `Delete this ${kind}`, 'trash', 18));
  if (kind === 'quote') {
    const on = it.likes.includes(ME), h = act('ib like' + (on ? ' on' : ''), mine ? 'own' : 'like', mine ? 'Likes on your quote' : on ? 'Take back your like' : 'Like this quote', 'heart', 21, on);
    if (mine) { h.disabled = true; h.style.cursor = 'default'; } else h.setAttribute('aria-pressed', on);
    const n = el('button', 'num', it.likes.length); n.type = 'button'; n.dataset.act = 'who'; n.dataset.i = i; n.setAttribute('aria-label', `${it.likes.length} likes, show who`); m.append(h, n);
  }
  return d;
}
/* Fills pages with as many entries as fit */
function makePages(b) {
  const pages = [{ node: firstPage(b) }], bench = $('.bench'), mineShelf = b.shelf === ME;
  const section = (kind, title) => {
    const start = () => { const p = pageFrame(); bench.replaceChildren(p); const o = { node: p, items: [] }; pages.push(o); return o; };
    let cur = start(); cur.node.append(el('h2', '', title));
    if (kind === 'note') { const h = el('div', 'hint'); h.append(icon('lock', 16), 'Only you can see your notes.'); cur.node.append(h); }
    const put = (n, it) => {
      cur.node.append(n); const p = cur.node, room = p.clientHeight - parseFloat(getComputedStyle(p).paddingBottom);
      if (n.offsetTop + n.offsetHeight > room && p.children.length > (cur === first ? base + 1 : 1)) { n.remove(); cur = start(); cur.node.append(n); }
      if (it) cur.items.push(it);
    };
    const first = cur, base = cur.node.children.length, list = [...b[kind + 's']].sort((x, y) => x.page - y.page);
    if (!list.length) put(el('p', 'none', kind === 'quote' ? 'No quotes yet.' : 'No notes yet.'));
    list.forEach((it) => put(itemEl(b, it, kind), it));
    if (mineShelf) { const a = el('button', 'add'); a.type = 'button'; a.dataset.act = 'add'; a.dataset.kind = kind; const s = el('span'); s.append(icon('plus')); a.append(s, `Add a ${kind}`); put(a); }
  };
  section('quote', 'Favorite quotes');
  if (mineShelf) section('note', 'My notes');
  bench.replaceChildren();
  return pages;
}

/* ---------- Free rotation (quaternions: [x, y, z, w]) ---------- */
const Q = {
  turn(x, y, z, deg) { const n = Math.hypot(x, y, z) || 1, s = Math.sin(deg * Math.PI / 360); return [x / n * s, y / n * s, z / n * s, Math.cos(deg * Math.PI / 360)]; },
  mul([a, b, c, d], [e, f, g, h]) { const q = [d * e + a * h + b * g - c * f, d * f - a * g + b * h + c * e, d * g + a * f - b * e + c * h, d * h - a * e - b * f - c * g], n = Math.hypot(...q); return q.map((v) => v / n); },
  mix(a, b, t) {
    let dot = a.reduce((s, v, i) => s + v * b[i], 0); if (dot < 0) { b = b.map((v) => -v); dot = -dot; }
    const o = Math.acos(Math.min(1, dot)); if (o < 1e-4) return b;
    return a.map((v, i) => (v * Math.sin((1 - t) * o) + b[i] * Math.sin(t * o)) / Math.sin(o));
  },
  angle(a, b) { return 2 * Math.acos(Math.min(1, Math.abs(a.reduce((s, v, i) => s + v * b[i], 0)))) * 180 / Math.PI; },
  css([x, y, z, w]) { const s = Math.hypot(x, y, z); return s < 1e-6 ? 'rotate3d(0,1,0,0deg)' : `rotate3d(${x / s},${y / s},${z / s},${2 * Math.atan2(s, w)}rad)`; },
};

/* ---------- The back of the book ---------- */
function backCover(b) {
  const f = el('div', 'back'); f.style.setProperty('--t', b.dark ? '#fff' : '#1E1A26');
  if (!b.summary) return f;                     // no summary: the back stays empty
  const p = el('p', '', b.summary), g = el('a', 'google', 'Google Books');
  g.href = 'https://books.google.com/'; g.target = '_blank'; g.rel = 'noopener'; g.draggable = false; f.append(p, g); return f;
}
function fitSummary() {                          // smaller letters for long texts, then an ellipsis
  const p = $('.back p'); if (!p) return; let size = clamp(book.pw * .042, 15, 20);
  const set = () => { p.style.fontSize = size + 'px'; }; set();
  while (p.scrollHeight > p.clientHeight + 1 && size > 14) { size -= .5; set(); }
  const words = p.textContent.split(' '); while (p.scrollHeight > p.clientHeight + 1 && words.length > 1) { words.pop(); p.textContent = words.join(' ').replace(/[.,;:]$/, '') + ' …'; }
}

/* ---------- The book ---------- */
const book = {
  state: 'shelf', busy: false, pos: 0, pw: 0, ph: 0,

  layout() {
    const w = innerWidth, h = innerHeight, low = h < 500; this.single = isPhone(); let pw, ph, cy = h / 2;
    if (low) { ph = h - 28; pw = Math.min(w - 190, 480); }
    else if (this.single) { pw = Math.min(w - 32, 460); ph = Math.min(h - 168, pw * 1.62); cy = 68 + (h - 68 - 84) / 2; }
    else { pw = Math.min((w - 200) / 2, 500); ph = Math.min(h - 120, pw * 1.46); pw = Math.min(pw, ph * .74); }
    this.pw = pw = Math.round(pw); this.ph = ph = Math.round(ph); this.cx = w / 2; this.cy = cy;
    const st = $('.stage').style, set = { '--pw': pw, '--ph': ph, '--cx': w / 2, '--cy': cy, '--pad': this.single ? 26 : 38, '--span': this.single ? pw / 2 : pw };
    for (const k in set) { st.setProperty(k, set[k] + 'px'); $('.bench').style.setProperty(k, set[k] + 'px'); }
    $('.tools').classList.toggle('low', this.single && !low);
    $('.spread').classList.toggle('single', this.single);
  },
  last() { return this.single ? this.pages.length - 1 : Math.floor(this.pages.length / 2); },
  leaf(i, left) {
    const p = this.pages[i]; let n;
    if (p) n = p.node.cloneNode(true); else n = pageFrame(i < 0 ? 'end' : '');
    n.classList.toggle('l', !!left);
    const zone = (dir) => {
      const z = button('turnzone ' + dir, dir, dir === 'prev' ? 'Previous page' : 'Next page', dir, 18); z.tabIndex = -1; n.append(z);
    };
    if (i > 0 && (left || this.single)) zone('prev');
    if (i >= 0 && !left && this.pos_(i) < this.last()) zone('next');
    return n;
  },
  pos_(i) { return this.single ? i : Math.ceil(i / 2); },
  right(s) { return this.leaf(this.single ? s : 2 * s, false); },
  left(s) { return this.single ? pageFrame('l') : this.leaf(2 * s - 1, true); },
  set(side, node) { $(`.half.${side}`).replaceChildren(node); },
  shade(l, r) { $('.half.left').style.setProperty('--sh', l); $('.half.right').style.setProperty('--sh', r); },
  settle() {
    $('.flip').replaceChildren(); this.shade(0, 0);
    this.set('right', this.right(this.pos)); if (!this.single) this.set('left', this.left(this.pos));
    $('.tools .p').disabled = false; $('.tools .n').disabled = this.pos >= this.last();
  },

  /* A sheet cut into strips, so it bends while it turns */
  sheet(front, back, hard) {
    const n = hard ? 1 : 9, sw = this.pw / n, segs = []; let parent = $('.flip'); parent.replaceChildren(); parent.classList.toggle('hard', !!hard);
    for (let k = 0; k < n; k++) {
      const s = el('div', 'seg'); s.style.width = sw + 'px';
      const mk = (cls, node, x) => { const f = el('div', 'side ' + cls), c = k === n - 1 ? node : node.cloneNode(true); f.style.width = sw + (hard ? 0 : 1.6) + 'px'; if (!hard) c.style.left = -x + 'px'; f.append(c, el('s')); s.append(f); return f; };
      const a = mk('a', front, k * sw), b = mk('b', back, this.pw - (k + 1) * sw - .8);
      parent.append(s); parent = s; segs.push({ s, a, b });
    }
    const lead = hard ? 0 : .32;
    return (p) => {
      let before = 0; const darks = [];
      segs.forEach(({ s, a, b }, k) => {
        const own = n > 1 ? 1 - k / (n - 1) : 0, ang = -180 * clamp(p * (1 + lead) - lead * own, 0, 1);
        s.style.transform = `translateX(${k ? sw : 0}px) rotateY(${ang - before}deg)`; before = ang;
        const dark = Math.sin(-ang * Math.PI / 180), fade = this.single ? clamp((1 - p) / .3, 0, 1) : 1;
        a.style.opacity = b.style.opacity = fade; darks.push(dark);
      });
      // Shade runs smoothly from strip to strip
      if (n > 1) segs.forEach(({ a, b }, k) => {
        const l = (darks[k] + (darks[k - 1] ?? darks[k])) / 2, r = (darks[k] + (darks[k + 1] ?? darks[k])) / 2, c = (v) => `rgba(30,18,8,${v.toFixed(3)})`;
        a.lastChild.style.background = `linear-gradient(90deg,${c(l * .3)},${c(r * .3)})`; b.lastChild.style.background = `linear-gradient(90deg,${c(r * .18)},${c(l * .18)})`;
      });
      const lift = Math.sin(Math.PI * p) * .5; this.shade(p > .45 ? lift : 0, p < .75 ? lift : 0);
    };
  },
  prepare(dir) {
    const s = this.pos;
    const draw = dir > 0 ? this.sheet(this.right(s), this.left(s + 1)) : this.sheet(this.right(s - 1), this.left(s));
    draw(dir > 0 ? 0 : 1);
    if (dir > 0) this.set('right', this.right(s + 1)); else if (!this.single) this.set('left', this.left(s - 1));
    return draw;
  },
  can(dir) { return dir > 0 ? this.pos < this.last() : this.pos > 0; },
  async finish(draw, dir, from, to) {
    await run(Math.max(180, 780 * Math.abs(to - from)), (t) => draw(from + (to - from) * (from === 0 || from === 1 ? ease(t) : 1 - (1 - t) ** 2)));
    if (to === (dir > 0 ? 1 : 0)) this.pos += dir;
    this.settle(); this.busy = false;
  },
  async turn(dir) {
    if (this.busy || this.state !== 'open') return;
    if (!this.can(dir)) { if (dir < 0) this.shut(); return; }
    this.busy = true; pageSound(); await this.finish(this.prepare(dir), dir, dir > 0 ? 0 : 1, dir > 0 ? 1 : 0);
  },

  /* From the shelf to the cover */
  buildBox() {
    const b = this.book, box = $('.box'), k = this.ph / b.h; this.d = b.w * k; this.deep = this.d * ROUND;
    for (const n of [box, $('.under')]) { n.style.setProperty('--d', this.d + 'px'); n.style.setProperty('--deep', this.deep + 'px'); n.style.setProperty('--k', k); n.style.setProperty('--c', b.color); }
    box.replaceChildren(coverArt(b), roundSpine(spineFace(b), this.d), backCover(b), ...['in front', 'in rear', 'edge right', 'edge top', 'edge bottom'].map((c) => el('div', c)));
    for (const e of box.querySelectorAll('.edge')) e.append(el('i'));
    for (const e of box.querySelectorAll('.top,.bottom')) { e.style.clipPath = roundPages(this.d, 0); e.firstChild.style.clipPath = roundPages(this.d - 8, 0); }
    $('.under>div').replaceChildren(roundSpine(spineFace(b), this.d)); $('.spread').style.setProperty('--c', b.color);
    this.END = innerHeight < 500 ? .74 : .86; this.LIFT = innerHeight < 500 ? -36 : -28; fitSummary();
    $('.stage').style.setProperty('--foot', this.cy + this.LIFT + this.ph * this.END / 2 + 26 + 'px');
    box.setAttribute('aria-label', `Open ${b.title}`);
  },
  /* t: 0 = on the shelf, 1 = cover in the middle. The book is pulled out in the angle it has on the shelf, and only then turns straight. */
  pose(t, r) {
    const rise = clamp(t / .3, 0, 1), fly = ease(clamp((t - .22) / .78, 0, 1)), a = 90 - (90 - this.REST) * fly, out = r.height * .1 * ease(rise), tilt = r.a * Math.PI / 180;
    const size = r.height / this.ph, grow = 1 + .1 * ease(rise) * (1 - fly), mix = (p, q) => p + (q - p) * fly;
    const x = mix(r.x + Math.sin(tilt) * out - this.cx, 0), y = mix(r.y - Math.cos(tilt) * out - this.cy, this.LIFT);
    this.draw(x, y, mix(size * grow, this.END), this.depth(a), Q.mul(Q.turn(0, 0, 1, r.a * (1 - fly)), Q.turn(0, 1, 0, a)));
    $('.dim').style.opacity = fly; const sp = $('.box .whole'); sp.parentNode.classList.toggle('flat', rise < 1);      // pulled straight out, it still looks as on the shelf
    sp.style.setProperty('--dome', 1 - rise); sp.style.filter = `brightness(${1 + this.glow * (1 - rise)})`;
    $('.box').classList.toggle('faded', rise < 1); if (this.book.lent) sp.style.opacity = .34 + .66 * rise;      // a lent book is faded on the shelf
  },
  REST: 28,
  /* One size for width and height, so the book never distorts */
  draw(x, y, size, z, q) {
    this.q = q; $('.stage').style.perspectiveOrigin = `${this.cx + x}px ${this.cy + y}px`;   // seen straight on, wherever it is
    $('.box').style.setProperty('--lap', 1.5 / size + 'px');
    $('.box').style.transform = `translate3d(${x}px,${y}px,0) scale3d(${size},${size},${size}) translateZ(${z}px) ${Q.css(q)}`;
  },
  depth(a) { const rad = a * Math.PI / 180; return -(Math.sin(rad) * (this.pw / 2 + this.deep) + Math.cos(rad) * this.d / 2); },
  place(x, y, size, a) { this.draw(x, y, size, this.depth(a), Q.turn(0, 1, 0, a)); },
  rest() { this.place(0, this.LIFT, this.END, this.REST); },
  /* Dragging turns the closed book in any direction, and it keeps spinning for a moment */
  spin(dx, dy) { const k = this.single ? .55 : .42; this.draw(0, this.LIFT, this.END, this.depth(this.REST), Q.mul(Q.turn(-dy, dx, 0, Math.hypot(dx, dy) * k), this.q)); },
  coast(vx, vy) {
    if (calm.matches) return; let last = performance.now(); const id = this.coasting = {};
    const step = (now) => { if (this.coasting !== id) return; const dt = Math.min(40, now - last); last = now; this.spin(vx * dt, vy * dt); const f = Math.exp(-dt / 420); vx *= f; vy *= f; if (Math.hypot(vx, vy) > .02) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  },
  /* Turns the shortest way back to a given angle */
  async straighten(a, size, y) {
    this.coasting = null; const from = this.q, to = Q.turn(0, 1, 0, a), z0 = this.depth(this.REST), z1 = this.depth(a), ang = Q.angle(from, to);
    await run(240 + ang * 2.2, (t) => { const e = ease(t); this.draw(0, this.LIFT + (y - this.LIFT) * e, this.END + (size - this.END) * e, z0 + (z1 - z0) * e, Q.mix(from, to, e)); });
  },
  async take(b) {
    if (this.busy || this.state !== 'shelf') return;
    this.busy = true; this.state = 'cover'; this.book = b; this.spine = b.el; const spine = b.el; this.pos = 0;
    this.layout(); this.buildBox(); const r = onScreen(b); this.glow = lit === b ? .16 : 0; spine.style.transition = 'none'; unlight();
    $('.stage').hidden = false; $('.spread').hidden = true; $('.box').hidden = false; this.tools('fly'); $('.app').inert = true;
    this.pose(0, r); spine.style.visibility = 'hidden';   // only this one leaves, all other books stay exactly as they are
    await run(1150, (t) => this.pose(t, r));
    this.tools('cover'); $('.box').focus({ preventScroll: true }); this.busy = false;
  },
  tools(mode) {
    $('.tools .x').hidden = mode === 'fly'; $('.tools .p').hidden = $('.tools .n').hidden = mode !== 'open';
    const c = $('.below'), b = this.book; c.hidden = mode !== 'cover'; if (c.hidden) return;
    const row = el('div', 'row2'), add = (act, text, cls = '') => { const x = el('button', 'pill ' + cls, text); x.type = 'button'; x.dataset.act = act; row.append(x); };
    if (b.shelf !== ME && b.owned) add('request', b.asked ? 'Take back request' : 'Request to borrow', b.asked ? '' : 'accent');
    if (b.excerpt) add('excerpt', 'Read excerpt');
    c.replaceChildren(row, el('p', '', matchMedia('(hover:hover)').matches ? 'Drag to turn the book, click to open it' : 'Swipe to turn the book, tap to open it'));
  },
  /* While the book opens, the spine disappears under the cover. On phones, where only one page is shown, it folds under the page. */
  tuck(p, x) {
    const u = $('.under'); u.hidden = p === 1; u.style.transform = `translateX(${x}px)`;
    u.firstChild.style.transform = this.single ? `rotateY(${-90 * clamp((p - .15) / .5, 0, 1)}deg)` : '';
  },
  async open() {
    if (this.busy || this.state !== 'cover') return;
    this.busy = true; this.tools('fly'); this.pages = makePages(this.book); this.pos = 0;
    await this.straighten(0, 1, 0);
    const sp = $('.spread'), shift = this.single ? 0 : this.pw / 2; this.settle();
    const draw = this.sheet(coverArt(this.book), this.single ? pageFrame('end l') : this.left(0), true); draw(0); $('.half.left').style.visibility = 'hidden';
    const move = (p) => { sp.style.transform = `translateX(${shift * p}px)`; this.tuck(p, shift * p); draw(p); };
    move(0); sp.hidden = false; $('.box').hidden = true;
    await run(900, (t) => move(ease(t)));
    $('.half.left').style.visibility = ''; this.settle(); this.state = 'open'; this.tools('open'); this.busy = false; $('.tools .n').focus({ preventScroll: true });
  },
  async shut() {   // back to the closed cover
    if (this.busy || this.state !== 'open') return;
    this.busy = true; this.tools('fly'); const sp = $('.spread'), shift = this.single ? 0 : this.pw / 2;
    const draw = this.sheet(coverArt(this.book), this.single ? pageFrame('end l') : this.left(this.pos), true); draw(1); $('.half.left').style.visibility = 'hidden';
    await run(700, (t) => { const p = 1 - ease(t); sp.style.transform = `translateX(${shift * p}px)`; this.tuck(p, shift * p); draw(p); });
    this.buildBox(); this.place(0, 0, 1, 0); $('.box').hidden = false; sp.hidden = $('.under').hidden = true; $('.flip').replaceChildren(); $('.half.left').style.visibility = '';
    await run(260, (t) => this.place(0, this.LIFT * ease(t), 1 + (this.END - 1) * ease(t), this.REST * ease(t)));
    this.state = 'cover'; this.tools('cover'); this.busy = false; $('.box').focus({ preventScroll: true });
  },
  async leave() {   // back to its place on the shelf
    if (this.busy) return;
    if (this.state === 'open') await this.shut();
    if (this.state !== 'cover') return;
    this.busy = true; this.tools('fly'); if (Q.angle(this.q, Q.turn(0, 1, 0, this.REST)) > 1) await this.straighten(this.REST, this.END, this.LIFT);
    this.coasting = null; this.glow = 0; const r = onScreen(this.book);
    await run(900, (t) => this.pose(1 - t, r));
    this.spine.style.visibility = ''; this.spine.style.transition = ''; $('.stage').hidden = true; $('.app').inert = false; this.state = 'shelf'; this.busy = false;
    this.spine.focus({ preventScroll: true }); unlight();
  },
  /* After a change: build the pages again and go to the entry */
  async refresh(it) {
    this.pages = makePages(this.book); const i = it ? this.pages.findIndex((p) => p.items?.includes(it)) : -1;
    const goal = clamp(i < 0 ? this.pos : this.pos_(i), 0, this.last());
    if (goal === this.pos) return this.settle();
    if (Math.abs(goal - this.pos) > 1) this.pos = goal + (goal > this.pos ? -1 : 1);
    this.settle(); await this.turn(Math.sign(goal - this.pos));
  },
};

/* ---------- Clicks, keys, swipes ---------- */
const stage = $('.stage'); let drag, swiped = false;
stage.addEventListener('click', (e) => {
  if (swiped) { swiped = false; return; }
  const a = e.target.closest('[data-act]'), act = a?.dataset.act;
  if (e.target.closest('.google')) return;
  if (e.target.closest('.box')) return book.open();
  if (!a) { if (e.target === $('.dim') || e.target === stage) book.leave(); return; }
  const list = book.book[(a.dataset.kind || 'quote') + 's'], it = list?.[a.dataset.i];
  if (act === 'close') book.leave();
  if (act === 'next') book.turn(1);
  if (act === 'prev') book.turn(-1);
  if (book.busy) return;
  if (act === 'request') { book.book.asked = !book.book.asked; return book.tools('cover'); }
  if (act === 'excerpt') return open('Excerpt', el('div', 'viewer', 'In the app, Google’s viewer with the preview pages appears here.'), acts(pill('', 'Close', () => dlg.close())));
  if (act === 'like') { const i = it.likes.indexOf(ME); i < 0 ? it.likes.push(ME) : it.likes.splice(i, 1); book.refresh(); }
  if (act === 'who') who(it);
  if (act === 'add') write(a.dataset.kind);
  if (act === 'edit') write(a.dataset.kind, it);
  if (act === 'del') remove(a.dataset.kind, it);
});
let grip;
stage.addEventListener('pointerdown', (e) => {
  if (!e.isPrimary || e.button || book.state !== 'cover' || book.busy || e.target.closest('.tools')) return;
  swiped = false; book.coasting = null; grip = { x: e.clientX, y: e.clientY, far: 0, limit: e.pointerType === 'mouse' ? 5 : 10, trail: [] };
});
stage.addEventListener('pointermove', (e) => {
  if (!grip || !e.isPrimary) return; const dx = e.clientX - grip.x, dy = e.clientY - grip.y;
  if (!swiped) { if (Math.hypot(dx, dy) < grip.limit) return; swiped = true; try { stage.setPointerCapture(e.pointerId); } catch {} stage.classList.add('grab'); }
  grip.x = e.clientX; grip.y = e.clientY; book.spin(dx, dy);
  grip.trail.push([e.timeStamp, dx, dy]); while (grip.trail.length && e.timeStamp - grip.trail[0][0] > 90) grip.trail.shift();
});
for (const t of ['pointerup', 'pointercancel']) stage.addEventListener(t, (e) => {
  if (!grip || !e.isPrimary) return; const tr = grip.trail.filter((x) => e.timeStamp - x[0] < 90); grip = null; stage.classList.remove('grab');
  if (tr.length > 1 && t === 'pointerup') { const ms = Math.max(16, e.timeStamp - tr[0][0]); book.coast(tr.reduce((s, x) => s + x[1], 0) / ms, tr.reduce((s, x) => s + x[2], 0) / ms); }
});
stage.addEventListener('pointerdown', (e) => { if (book.state === 'open') swiped = false; if (e.pointerType !== 'mouse' && e.isPrimary && book.state === 'open' && !book.busy) drag = { x: e.clientX, y: e.clientY, t: e.timeStamp }; });
stage.addEventListener('pointermove', (e) => {
  if (!drag || !e.isPrimary) return; const dx = e.clientX - drag.x;
  if (!drag.draw) {
    if (Math.abs(dx) < 10 || Math.abs(dx) < Math.abs(e.clientY - drag.y)) return;
    drag.dir = dx < 0 ? 1 : -1; swiped = true;
    if (!book.can(drag.dir)) { const back = drag.dir < 0; drag = null; if (back) book.shut(); return; }
    book.busy = true; drag.draw = book.prepare(drag.dir); drag.x = e.clientX; try { stage.setPointerCapture(e.pointerId); } catch {}
  }
  const go = clamp((e.clientX - drag.x) * -drag.dir / (book.pw * .95), 0, .98); drag.go = go; drag.draw(drag.dir > 0 ? go : 1 - go);
});
const endDrag = (e) => {
  if (!drag || !e.isPrimary) return; const d = drag; drag = null; if (!d.draw) return;
  const go = d.go || 0, yes = e.type === 'pointerup' && (go > .35 || (go > .05 && go * book.pw / (e.timeStamp - d.t) > .3)); if (yes) pageSound();
  const p = d.dir > 0 ? go : 1 - go; book.finish(d.draw, d.dir, clamp(p, .001, .999), yes === (d.dir > 0) ? 1 : 0);
};
stage.addEventListener('pointerup', endDrag); stage.addEventListener('pointercancel', endDrag);
addEventListener('keydown', (e) => {
  if (stage.hidden || dlg.open) return;
  if ((e.key === 'Enter' || e.key === ' ') && e.target === $('.box')) { e.preventDefault(); return book.open(); }
  const arrow = { ArrowLeft: [-40, 0], ArrowRight: [40, 0], ArrowUp: [0, -40], ArrowDown: [0, 40] }[e.key];
  if (book.state === 'cover' && arrow && !book.busy) { e.preventDefault(); book.coasting = null; return book.spin(...arrow); }
  if (e.key === 'Escape') book.leave(); if (e.key === 'ArrowRight') book.turn(1); if (e.key === 'ArrowLeft') book.turn(-1);
});
let size = innerWidth;
addEventListener('resize', async () => {
  if (stage.hidden || (dlg.open && innerWidth === size)) return; size = innerWidth;
  if (book.busy) return; const page = book.single ? book.pos : 2 * book.pos; book.layout(); book.buildBox();
  if (book.state === 'cover') { book.coasting = null; book.tools('cover'); return book.rest(); }
  book.pages = makePages(book.book); book.pos = clamp(book.pos_(page), 0, book.last()); $('.spread').style.transform = `translateX(${book.single ? 0 : book.pw / 2}px)`; book.settle();
});

/* ---------- Small windows ---------- */
const dlg = $('dialog');
dlg.addEventListener('click', (e) => { if (e.target === dlg && !$('textarea', dlg)) dlg.close(); });
const pill = (cls, text, fn) => { const b = el('button', 'pill ' + cls, text); b.type = 'button'; b.onclick = fn; return b; };
function open(title, ...nodes) { const h = el('h2', '', title); h.id = 'dt'; dlg.replaceChildren(h, ...nodes); dlg.showModal(); }
function acts(...b) { const a = el('div', 'acts'); a.append(...b); return a; }
function who(it) {
  const ul = el('ul'); for (const n of it.likes) { const li = el('li', 'who'); li.append(face(n), n); ul.append(li); }
  open(it.likes.length ? 'Liked by' : 'No likes yet', ul, acts(pill('', 'Close', () => dlg.close())));
}
function remove(kind, it) {
  open(`Delete this ${kind}?`, el('p', 'lead', 'This cannot be undone.'), acts(pill('', 'Cancel', () => dlg.close()), pill('danger', 'Delete', () => { const l = book.book[kind + 's']; l.splice(l.indexOf(it), 1); dlg.close(); book.refresh(); })));
}
function write(kind, it) {
  const t = el('textarea'), p = el('input', 'short'), err = el('div', 'err'), lt = el('label', '', kind === 'quote' ? 'Quote' : 'Note'), lp = el('label', '', 'Page in the book');
  t.id = 'text'; t.maxLength = 500; p.id = 'page'; p.inputMode = 'numeric'; p.maxLength = 5; lt.htmlFor = 'text'; lp.htmlFor = 'page'; err.setAttribute('role', 'alert');
  if (it) { t.value = it.text; p.value = it.page; }
  const save = () => {
    const text = t.value.trim(), page = Number(p.value);
    if (!text) { err.textContent = `Write the ${kind} first.`; return t.focus(); }
    if (!Number.isInteger(page) || page < 1) { err.textContent = 'Enter the page number, for example 42.'; return p.focus(); }
    if (it) Object.assign(it, { text, page }); else { it = kind === 'quote' ? { by: ME, page, text, likes: [] } : { page, text }; book.book[kind + 's'].push(it); }
    dlg.close(); book.refresh(it);
  };
  t.oninput = p.oninput = () => { err.textContent = ''; };
  p.onkeydown = (e) => { if (e.key === 'Enter') save(); };
  open(`${it ? 'Edit' : 'Add a'} ${kind}`, lt, t, lp, p, err, acts(pill('', 'Cancel', () => dlg.close()), pill('accent', 'Save', save))); t.focus();
}

