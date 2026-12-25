/* The page where users design a cover. The shapes and the saved format are in parts.js, the animation in making.js. */
import { SHAPES, COLORS, PARTS, PART_NAMES, MAX_ITEMS, PRICE, HEIGHT, partWidth, shapeById, hasSecond, shapeSvg, itemTransform, textSvg, textLayout, fittingColors, FONTS, LABEL, fontById, fitLabel, loadFont } from './parts.js';

const $ = (id) => document.getElementById(id);
const el = (tag, cls = '', html = '') => { const n = document.createElement(tag); if (cls) n.className = cls; n.innerHTML = html; if (tag === 'button') n.type = 'button'; return n; };
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const copy = (v) => JSON.parse(JSON.stringify(v));

/* PREVIEW ONLY: a made-up book, balance and first design */
const BOOK = { title: 'The Quiet Harbor', author: 'Ada Lindqvist', summary: 'When the last ferry stops running, harbor master Ida Brandt finds forty years of unsent letters in a locked boathouse. Each one is addressed to someone who still lives in town. She begins to deliver them, one door at a time.' }, THICK = 40, KEY = 'shelved-cover-maker';
const item = (id, a, b, x, y, s, r = 0) => ({ id, a, b, x, y, s, r });
const SAMPLE = {
  back: { base: '#F26B3A', items: [item('sun', '#F5E6B8', '#F5E6B8', 80, 152, 1.3), item('wave', '#12344D', '#F5E6B8', 80, 208, 3)] },
  spine: { base: '#F5E6B8', items: [item('fish', '#F26B3A', '#12344D', 20, 30, 0.72, -90)] },
  front: { base: '#12344D', items: [item('stripes', '#6FB7C8', '#F5E6B8', 80, 226, 1.4), item('fish', '#F26B3A', '#F5E6B8', 52, 152, 1.5, -8), item('fish', '#F5E6B8', '#F26B3A', 112, 186, 1.2, -8), item('ripple', '#6FB7C8', '#F5E6B8', 132, 146, 0.62), item('ripple', '#6FB7C8', '#6FB7C8', 24, 194, 0.4)] },
  font: 'figtree', label: { ...LABEL },
};
const EMPTY = { back: { base: '#FFFFFF', items: [] }, spine: { base: '#FFFFFF', items: [] }, front: { base: '#FFFFFF', items: [] }, font: 'figtree', label: { ...LABEL } };

let cover = copy(SAMPLE), coins = 12500, part = 'front', sel = -1, past = [], open = '';
try { const d = JSON.parse(localStorage.getItem(KEY)); if (d && PARTS.every((p) => d[p]?.items.every((i) => shapeById(i.id)))) cover = { font: 'figtree', label: { ...LABEL }, ...d }; } catch { /* no storage: this visit only */ }

// sel: the number of the picked shape, 'label' for the title on the front, -1 for nothing
const design = () => cover[part], picked = () => design().items[sel];
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(cover)); } catch { /* as above */ } };
/** Remember the cover as it was, for the undo button. Call it before a change. */
const remember = (was = copy(cover)) => { past.push(was); if (past.length > 60) past.shift(); };

/* How far each shape reaches, measured once */
const ruler = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); ruler.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden'; document.body.append(ruler);
const reach = Object.fromEntries(SHAPES.map((s) => {
  ruler.innerHTML = `<g>${s.draw('#000', '#000', '#000')}</g>`; const b = ruler.firstChild.getBBox(), edge = Math.max(0, ...[...ruler.querySelectorAll('[stroke-width]')].map((n) => +n.getAttribute('stroke-width'))) / 2 + 1;
  return [s.id, [b.x - edge, b.y - edge, b.width + edge * 2, b.height + edge * 2]];
}));
ruler.remove();
export { reach, SAMPLE }; // for tests of the animation

/* ---------- The flat cover ---------- */
const flat = $('flat'), GAP = 14, phone = matchMedia('(max-width:860px)');
const left = { back: 0, spine: 160 + GAP, front: 160 + THICK + GAP * 2 }, ALL = 320 + THICK + GAP * 2;
let view = null, gliding = 0;
function wanted() {
  const box = flat.getBoundingClientRect(), ratio = box.width / Math.max(1, box.height), pad = 16;
  let [x, w] = phone.matches ? [left[part], partWidth(part, THICK)] : [0, ALL], h = HEIGHT + pad * 2; w += pad * 2; x -= pad;
  if (w / h < ratio) { x -= (h * ratio - w) / 2; w = h * ratio; } else h = w / ratio;
  return [x, HEIGHT / 2 - h / 2, w, h];
}
function glide() {
  cancelAnimationFrame(gliding); const from = view, to = wanted(), t0 = performance.now();
  if (!from || !phone.matches || matchMedia('(prefers-reduced-motion:reduce)').matches) { view = to; return draw(); }
  const step = (now) => { const p = clamp((now - t0) / 320, 0, 1), e = 1 - (1 - p) ** 3; view = to.map((v, i) => from[i] + (v - from[i]) * e); draw(); if (p < 1) gliding = requestAnimationFrame(step); };
  gliding = requestAnimationFrame(step);
}
/* The spine looks round, like on the shelf: curved ends and shading as in arranging-preview/spine.css */
const SHADE = `<linearGradient id="round">${[[0, '#000', 0.52], [9, '#000', 0.2], [15, '#000', 0], [15, '#FFF', 0], [22, '#FFF', 0.1], [36, '#FFF', 0.3], [50, '#FFF', 0.1], [62, '#FFF', 0], [62, '#000', 0], [66, '#000', 0.06], [88, '#000', 0.3], [100, '#000', 0.58]].map(([o, c, a]) => `<stop offset="${o}%" stop-color="${c}" stop-opacity="${a}"/>`).join('')}</linearGradient>`;
const ROUND_ENDS = `M0 ${THICK * 0.11}A${THICK / 2} ${THICK * 0.11} 0 0 1 ${THICK} ${THICK * 0.11}V${HEIGHT - THICK * 0.05}A${THICK / 2} ${THICK * 0.05} 0 0 1 0 ${HEIGHT - THICK * 0.05}Z`;
function draw() {
  flat.setAttribute('viewBox', view.map((v) => Math.round(v * 100) / 100).join(' '));
  const px = view[2] / Math.max(1, flat.getBoundingClientRect().width); let out = SHADE;
  for (const p of PARTS) {
    const w = partWidth(p, THICK), d = cover[p];
    out += `<g class="part" data-part="${p}" transform="translate(${left[p]} 0)"${phone.matches && p !== part ? ' opacity=".35"' : ''}><clipPath id="clip-${p}">${p === 'spine' ? `<path d="${ROUND_ENDS}"/>` : `<rect width="${w}" height="${HEIGHT}" rx="3"/>`}</clipPath>`
      + (p === part ? `<rect x="${-5 * px}" y="${-5 * px}" width="${w + 10 * px}" height="${HEIGHT + 10 * px}" rx="${3 + 5 * px}" fill="none" stroke="var(--color-accent)" stroke-width="${3 * px}"/>` : '')
      + `<g clip-path="url(#clip-${p})"><rect width="${w}" height="${HEIGHT}" fill="${d.base}"/>${d.items.map((i, n) => { const [x, y, a, b] = reach[i.id]; return `<g class="item" data-item="${n}" transform="${itemTransform(i)}"><rect x="${x}" y="${y}" width="${a}" height="${b}" fill="transparent"/>${shapeSvg(i, d.base)}</g>`; }).join('')}<g ${p === 'front' ? 'class="item label"' : 'pointer-events="none"'}>${textSvg(p, cover, BOOK, THICK)}</g>${p === 'spine' ? `<rect width="${w}" height="${HEIGHT}" fill="url(#round)" pointer-events="none"/>` : ''}</g></g>`;
  }
  const i = picked(), title = sel === 'label';
  if (i || title) {
    const [x, y, w, h] = title ? textLayout('front', cover, BOOK, THICK).box : reach[i.id].map((v) => v * i.s), k = 14 * px, knob = (cx, cy, cls, icon) => `<g class="${cls}" transform="translate(${cx} ${cy}) scale(${px})"><circle r="23" fill="transparent"/><circle r="14" fill="#FFF"/><path d="${icon}" fill="none" stroke="#1E0F45" stroke-width="2.400" stroke-linecap="round" stroke-linejoin="round"/></g>`;
    out += `<g transform="translate(${left[part] + (title ? 0 : i.x)} ${title ? 0 : i.y}) rotate(${title ? 0 : i.r})"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${4 * px}" fill="none" stroke="#1E0F45" stroke-width="${4 * px}" pointer-events="none"/><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${4 * px}" fill="none" stroke="#FFF" stroke-width="${2 * px}" pointer-events="none"/>`
      + (title ? '' : knob(x - k * 0.5, y - k * 0.5, 'kill', 'M-4 -4L4 4M4 -4L-4 4')) + knob(x + w + k * 0.5, y + h + k * 0.5, 'handle', 'M-5 -5L5 5M5 0V5H0M-5 0V-5H0') + '</g>';
  }
  flat.innerHTML = out;
}
const at = (e) => { const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(flat.getScreenCTM().inverse()); return [p.x - left[part], p.y]; };

let drag = null;
flat.onpointerdown = (e) => {
  if (e.button || drag) return; const kill = e.target.closest('.kill'), handle = e.target.closest('.handle'), it = e.target.closest('.item'), p = e.target.closest('.part');
  if (kill) return void setTimeout(removeItem);
  if (!handle) {
    const was = part; if (p) part = p.dataset.part; const n = !it ? -1 : it.dataset.item ? +it.dataset.item : 'label';
    if (part !== was || n !== sel) { sel = n; if (part !== was) glide(); render(); }
    if (n === -1) return;
  }
  const [x, y] = at(e); flat.setPointerCapture(e.pointerId);
  drag = { id: e.pointerId, was: copy(cover), moved: false, i: { ...(sel === 'label' ? cover.label : picked()) }, x, y, spin: !!handle };
};
flat.onpointermove = (e) => {
  if (!drag || e.pointerId !== drag.id) return; const title = sel === 'label', i = picked(), [x, y] = at(e), o = drag.i; if (!i && !title) return;
  if (!drag.moved && Math.hypot(x - drag.x, y - drag.y) * flat.getScreenCTM().a < 4) return; drag.moved = true;
  if (title) {
    if (drag.spin) { const mid = o.y + tall(o.s) / 2; resizeLabel(o.s * Math.hypot(x - o.x, y - mid) / Math.max(1, Math.hypot(drag.x - o.x, drag.y - mid)), o); } else { const to = o.x + x - drag.x; moveLabel(Math.abs(to - 80) < 3 ? 80 : to, o.y + y - drag.y); }
  } else if (drag.spin) {
    const a0 = Math.atan2(drag.y - o.y, drag.x - o.x), a1 = Math.atan2(y - o.y, x - o.x);
    i.s = sized(o.s * Math.hypot(x - o.x, y - o.y) / Math.max(1, Math.hypot(drag.x - o.x, drag.y - o.y))); i.r = angle(o.r + (a1 - a0) * 57.2958);
    for (const q of [-180, -90, 0, 90, 180]) if (Math.abs(i.r - q) < 4) i.r = q === -180 ? 180 : q;
  } else place(i, o.x + x - drag.x, o.y + y - drag.y);
  draw(); sliders();
};
flat.onpointerup = flat.onpointercancel = (e) => { if (!drag || e.pointerId !== drag.id) return; if (drag.moved) { remember(drag.was); save(); buttons(); } drag = null; };
/* The title on the front */
const labelBox = () => textLayout('front', cover, BOOK, THICK).box, tall = (s) => labelBox()[3] / cover.label.s * s;
const setLabel = (label) => { const l = fitLabel(label, cover, BOOK); cover.label = { x: Math.round(l.x * 10) / 10, y: Math.round(l.y * 10) / 10, s: Math.round(l.s * 1000) / 1000 }; };
const moveLabel = (x, y) => setLabel({ ...cover.label, x, y });
/** Around its middle. from: the label as it was when the drag began */
const resizeLabel = (s, from = { ...cover.label }) => { const one = tall(1); s = clamp(s, 0.5, Math.min(156 / 116, 236 / one)); setLabel({ x: from.x, y: from.y + (from.s - s) * one / 2, s }); };
const angle = (a) => { a = Math.round(a) % 360; return a > 180 ? a - 360 : a <= -180 ? a + 360 : a; };
const sized = (s) => clamp(Math.round(s * 100) / 100, 0.25, 5);
const place = (i, x, y) => { i.x = clamp(Math.round(x * 10) / 10, 0, partWidth(part, THICK)); i.y = clamp(Math.round(y * 10) / 10, 0, HEIGHT); };
flat.onkeydown = (e) => {
  const i = picked(), title = sel === 'label'; if (!i && !title) return; const step = e.shiftKey ? 10 : 2, d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
  if (d) { e.preventDefault(); if (!e.repeat) remember(); if (title) moveLabel(cover.label.x + d[0], cover.label.y + d[1]); else place(i, i.x + d[0], i.y + d[1]); draw(); save(); buttons(); } else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); removeItem(); } else if (e.key === 'Escape') pick(-1);
};

/* ---------- Changes ---------- */
function pick(n) { sel = n; open = ''; render(); }
function addItem(id) {
  if (design().items.length >= MAX_ITEMS) return; remember(); const n = design().items.length, w = partWidth(part, THICK), [, , a, b] = reach[id];
  const s = sized(part === 'spine' ? Math.min(1, 34 / Math.min(a, 60)) : Math.min(1.7, 150 / a, 90 / b)), { a: c1, b: c2 } = fittingColors(design().base, n);
  // the free places first, so a new shape never hides behind the title
  design().items.push({ id, a: c1, b: c2, x: part === 'spine' || a > 100 ? w / 2 : [80, 46, 114, 80, 80][n], y: part === 'spine' ? [30, 62, 90, 120, 150][n] : part === 'back' ? [120, 60, 60, 190, 40][n] : [170, 208, 208, 140, 190][n], s, r: 0 });
  sel = n; open = ''; save(); render(); if (phone.matches) scrollTo({ top: 0, behavior: 'smooth' });
}
function removeItem() { if (!picked()) return; remember(); design().items.splice(sel, 1); save(); pick(-1); }
function toFront() { remember(); const [i] = design().items.splice(sel, 1); design().items.push(i); sel = design().items.length - 1; save(); render(); }
$('undo').onclick = () => { if (!past.length) return; cover = past.pop(); sel = -1; save(); render(); };
$('empty').onclick = () => { remember(); cover = copy(EMPTY); save(); pick(-1); };

/* ---------- Colors ---------- */
function toHsv(hex) { const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255), top = Math.max(r, g, b), d = top - Math.min(r, g, b); return [d ? 60 * (((top === r ? (g - b) / d : top === g ? 2 + (b - r) / d : 4 + (r - g) / d) % 6 + 6) % 6) : 0, top ? d / top : 0, top]; }
function toHex(h, s, v) { return '#' + [5, 3, 1].map((n) => { const k = (n + h / 60) % 6; return Math.round((v - v * s * Math.max(0, Math.min(k, 4 - k, 1))) * 255).toString(16).padStart(2, '0'); }).join('').toUpperCase(); }
function colorPicker(key, title, now, set) {
  const row = el('div', 'colors'), out = [el('h2', '', title), row], free = !COLORS.some((c) => c.hex === now); let started = false;
  const live = (hex) => { if (!started) { remember(); started = true; } set(hex); draw(); save(); buttons(); };
  for (const c of COLORS) { const b = el('button', '', `<i style="--c:${c.hex}"></i>`); b.setAttribute('aria-label', c.name); b.title = c.name; b.setAttribute('aria-pressed', c.hex === now); b.onclick = () => { open = ''; if (c.hex !== now) { remember(); set(c.hex); save(); } render(); }; row.append(b); }
  const any = el('button', 'any', '<i></i>'); any.setAttribute('aria-label', 'Any other color'); any.title = 'Any other color'; any.setAttribute('aria-expanded', open === key); any.setAttribute('aria-pressed', free); any.onclick = () => { open = open === key ? '' : key; render(); }; row.append(any);
  if (open === key) {
    let [h, s, v] = toHsv(now); const field = el('div', 'field', '<i></i>'), hue = el('input', 'hue'); Object.assign(hue, { type: 'range', min: 0, max: 359, value: Math.round(h) }); hue.setAttribute('aria-label', 'Hue');
    field.tabIndex = 0; field.setAttribute('role', 'application'); field.setAttribute('aria-label', 'Shade. Arrow keys change it.');
    const show = () => { field.style.setProperty('--h', `hsl(${h} 100% 50%)`); Object.assign(field.firstChild.style, { left: s * 100 + '%', top: (1 - v) * 100 + '%' }); field.firstChild.style.setProperty('--c', toHex(h, s, v)); };
    const move = (e) => { const b = field.getBoundingClientRect(); s = clamp((e.clientX - b.left) / b.width, 0, 1); v = 1 - clamp((e.clientY - b.top) / b.height, 0, 1); show(); live(toHex(h, s, v)); };
    field.onpointerdown = (e) => { field.setPointerCapture(e.pointerId); move(e); }; field.onpointermove = (e) => { if (field.hasPointerCapture(e.pointerId)) move(e); };
    field.onkeydown = (e) => { const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key]; if (!d) return; e.preventDefault(); s = clamp(s + d[0] * 0.04, 0, 1); v = clamp(v + d[1] * 0.04, 0, 1); show(); live(toHex(h, s, v)); };
    hue.oninput = () => { h = +hue.value; if (s < 0.05) s = 0.7; if (v < 0.05) v = 0.8; show(); live(toHex(h, s, v)); }; show(); out.push(field, hue);
  }
  return out;
}

/* ---------- Font ---------- */
function fontPicker(always = false) {
  const now = fontById(cover.font), out = [], wide = always || open === 'font';
  if (always) out.push(el('h2', '', 'Font')); else { const row = el('div', 'row', '<h2>Font</h2>'), b = el('button', 'pill choice', `<span></span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9.500l6 6 6-6"/></svg>`); b.firstChild.textContent = now.name; b.firstChild.style.fontFamily = now.family; b.setAttribute('aria-expanded', wide); b.setAttribute('aria-label', `Font: ${now.name}`); b.onclick = () => { open = wide ? '' : 'font'; render(); }; row.append(b); out.push(row); }
  if (!wide) return out;
  const grid = el('div', 'fonts');
  for (const f of FONTS) { const b = el('button', '', f.name); b.style.fontFamily = f.family; b.style.fontSize = `${Math.round(18 * f.k)}px`; b.style.fontWeight = f.bold; b.setAttribute('aria-pressed', f === now); b.onclick = () => useFont(f.id); grid.append(b); }
  out.push(grid); return out;
}
async function useFont(id) {
  if (id === cover.font) return; const at = $('panel').scrollTop; remember(); cover.font = id; await loadFont(id, `${BOOK.title} ${BOOK.author} ${BOOK.summary}`); setLabel(cover.label); save(); render(); $('panel').scrollTop = at; $('panel').querySelector('.fonts [aria-pressed=true]')?.focus({ preventScroll: true });
}

/* ---------- The panel ---------- */
let sliders = () => {};
function slider(name, min, max, step, get, set) {
  const row = el('label', 'slide', `<span>${name}</span>`), input = el('input'); Object.assign(input, { type: 'range', min, max, step, value: get() }); row.append(input); let was = null;
  input.oninput = () => { was ||= copy(cover); set(+input.value); draw(); }; input.onchange = () => { if (was) remember(was); was = null; save(); buttons(); };
  return [row, () => { input.value = get(); }];
}
function panel() {
  const i = picked(), box = $('panel'), d = design(); sliders = () => {};
  if (sel === 'label') {
    const top = el('div', 'row', '<h2>Title</h2>'), done = el('button', 'pill', 'Done'), [size, show] = slider('Size', 0.5, 1.35, 0.01, () => cover.label.s, (v) => resizeLabel(v)); done.onclick = () => pick(-1); top.append(done); top.style.marginTop = 0; sliders = show;
    return box.replaceChildren(top, size, ...fontPicker(true));
  }
  if (!i) {
    const row = el('div', 'row', `<h2>Shapes</h2><small>${d.items.length} of ${MAX_ITEMS} on the ${PART_NAMES[part].toLowerCase()}</small>`), grid = el('div', 'shapes'); grid.style.setProperty('--base', d.base);
    SHAPES.forEach((s) => { const [x, y, w, h] = reach[s.id], { a, b } = fittingColors(d.base, 0), wide = w > 100, m = wide ? 44 : Math.max(w, h), n = el('button', '', `<svg viewBox="${x + w / 2 - m / 2} ${y + h / 2 - m / 2} ${m} ${m}" aria-hidden="true">${s.draw(a, b, d.base)}</svg>`); n.setAttribute('aria-label', `Add ${s.name.toLowerCase()}`); n.title = s.name; n.disabled = d.items.length >= MAX_ITEMS; n.onclick = () => addItem(s.id); grid.append(n); });
    return box.replaceChildren(...colorPicker('base', 'Base color', d.base, (c) => { design().base = c; }), ...fontPicker(), row, grid);
  }
  const shape = shapeById(i.id), top = el('div', 'row', `<h2>${shape.name}</h2>`), done = el('button', 'pill', 'Done'), two = hasSecond(shape); done.onclick = () => pick(-1); top.append(done); top.style.marginTop = 0;
  const [size, showSize] = slider('Size', 0.25, 5, 0.05, () => i.s, (v) => { i.s = v; }), [turn, showTurn] = slider('Turn', -179, 180, 1, () => i.r, (v) => { i.r = v; });
  sliders = () => { showSize(); showTurn(); };
  const acts = el('div', 'acts'), up = el('button', 'pill', 'To the front'), kill = el('button', 'pill', 'Remove'); up.onclick = toFront; up.disabled = sel === d.items.length - 1; kill.onclick = removeItem; acts.append(up, kill);
  box.replaceChildren(top, size, turn, ...colorPicker('a', two ? 'First color' : 'Color', i.a, (c) => { i.a = c; }), ...(two ? colorPicker('b', 'Second color', i.b, (c) => { i.b = c; }) : []), acts);
}
function buttons() { $('undo').disabled = !past.length; }
function render() {
  $('tabs').replaceChildren(...PARTS.map((p) => { const b = el('button', '', `${PART_NAMES[p]}<small>${cover[p].items.length}/${MAX_ITEMS}</small>`); b.setAttribute('aria-pressed', p === part); b.onclick = () => { if (p === part) return; part = p; sel = -1; open = ''; glide(); render(); }; return b; }));
  $('coins').innerHTML = `<i class="coin"></i>${coins.toLocaleString('en-US')}`; $('coins').setAttribute('aria-label', `You have ${coins.toLocaleString('en-US')} coins`);
  const make = $('make'), poor = coins < PRICE; make.innerHTML = `Make this cover <s><i class="coin"></i>${PRICE.toLocaleString('en-US')}</s>`; make.disabled = poor; make.title = poor ? 'Not enough coins' : '';
  buttons(); panel(); draw();
}
new ResizeObserver(() => { view = wanted(); draw(); }).observe(flat);

/* ---------- Making it ---------- */
$('make').onclick = async () => {
  if (coins < PRICE) return; const host = $('making'); host.hidden = false; $('make').disabled = true;
  try {
    const { makeBook } = await import('./making.js'); coins -= PRICE; sel = -1; render();
    await makeBook(host, copy(cover), BOOK, { thick: THICK, reach });
  } catch (error) { console.error(error); }
  host.hidden = true; host.replaceChildren(); render(); $('make').focus();
};

view = wanted(); render(); loadFont(cover.font, `${BOOK.title} ${BOOK.author} ${BOOK.summary}`).then(draw);
