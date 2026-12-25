/* PREVIEW ONLY. The patterns themselves are in patterns.js, the rounded spine is in spine.js. */
/* global roundSpine, roundPages */
import { STYLES, COLORWAYS, COUNT, VARIANTS, HEIGHT, WIDTH, patternAt, patternById, coverUrl, unbox } from './patterns.js';

const $ = (id) => document.getElementById(id);
const el = (tag, cls = '', text = '') => { const n = document.createElement(tag); if (cls) n.className = cls; n.textContent = text; return n; };
const still = matchMedia('(prefers-reduced-motion: reduce)');
const TITLES = [['The Quiet Harbor', 'Ada Lindqvist'], ['Moss', 'Jon Marek'], ['The Tin Compass', 'Pia Sommer'], ['Winter Letters', 'Ruth Calloway'], ['Seven Bridges', 'Emil Hartwig'], ['Low Tide', 'Clara Osei'], ['Salt and Copper', 'Viktor Lang'], ['Glass Weather', 'Karl Winterfeld']];
const SHELF = [['Moss', 26, 118], ['The Tin Compass', 46, 140], ['Winter Letters', 38, 151], ['Seven Bridges', 32, 132], ['Low Tide', 28, 124], ['North of Here', 42, 146], ['Salt and Copper', 30, 136], ['An Hour in May', 30, 130], ['Night Ferry', 30, 134], ['Borrowed Coats', 36, 143], ['The Lantern Year', 41, 148], ['Dust and Honey', 28, 127], ['Half a Mountain', 56, 150], ['The Blue Ledger', 33, 139], ['Figs in October', 36, 144], ['Marble', 24, 120], ['Open Water', 45, 147], ['The Map Room', 32, 133], ['Milk Teeth', 26, 125], ['The Night Baker', 48, 151], ['A Short Winter', 28, 136], ['Paper Boats', 24, 121]];
const SIZES = { Thin: 0.17, Medium: 0.27, Thick: 0.4 };
const KEY = 'shelved-covers-preview';

let pattern = patternById('mushrooms-forest-3'), size = 'Medium', title = 0, angle = [-9, 38], owned = [];
try { owned = JSON.parse(localStorage.getItem(KEY)) || []; } catch { /* no storage: this visit only */ }

const css = (node, p) => { node.style.setProperty('--label', p.label); node.style.setProperty('--ink', p.ink); };
const url = (p, part, spine) => `url("${coverUrl(p, { part, spine })}")`;

function buttons(box, items, make, pick) {
  $(box).replaceChildren(...items.map((it) => { const b = make(it); b.type = 'button'; b.dataset.key = it.id ?? it; b.onclick = () => pick(it); return b; }));
}
const press = (box, key) => { for (const b of $(box).children) b.setAttribute('aria-pressed', b.dataset.key === String(key)); };

function pose() { $('book').style.transform = `rotateX(${angle[0]}deg) rotateY(${angle[1]}deg)`; }

function show() {
  const spine = SIZES[size] * HEIGHT, [name, author] = TITLES[title], book = $('book');
  const front = el('div', 'face front'), side = el('div', 'band rounded'), rear = el('div', 'face rear'), label = el('div', 'label');
  const thick = SIZES[size] * book.offsetHeight, [right, top, bottom] = ['r', 't', 'b'].map((c) => { const n = el('div', 'pages ' + c); n.append(el('i')); return n; });
  for (const [n, part] of [[front, 'front'], [rear, 'back']]) n.style.backgroundImage = url(pattern, part, spine);
  side.style.setProperty('--art', url(pattern, 'spine', spine));
  label.append(el('b', '', name), el('small', '', author)); front.append(label); side.append(el('span', '', name));
  css(book, pattern); book.style.setProperty('--d', thick + 'px'); book.style.setProperty('--c', pattern.label); book.style.setProperty('--lap', '1.5px');
  for (const n of [top, bottom]) { n.style.clipPath = roundPages(thick, 0); n.firstChild.style.clipPath = roundPages(thick - 8, 0); }
  book.replaceChildren(front, roundSpine(side, thick), rear, right, top, bottom); pose();

  const img = el('img'), full = WIDTH * 2 + spine, a = WIDTH / full * 100, b = (WIDTH + spine) / full * 100;
  img.src = coverUrl(pattern, { part: 'wrap', spine }); img.alt = `${pattern.name}, back, spine and front in one picture`; img.width = Math.round(full * 3); img.height = HEIGHT * 3; img.style.height = 'auto';
  const lines = [a, b].map((x) => { const i = el('i'); i.style.left = `calc(${x}% - 1px)`; return i; });
  $('wrap').replaceChildren(img, ...lines); [...$('names').children].forEach((n, i) => { n.style.width = [a, b - a, 100 - b][i] + '%'; });

  $('name').textContent = pattern.name;
  $('count').textContent = `${owned.length.toLocaleString('en-US')} of ${COUNT.toLocaleString('en-US')} covers unboxed`;
  press('colorways', pattern.colorway.id); press('variants', pattern.variant + 1); press('sizes', size); press('styles', pattern.style.id);
}
const go = (style, colorway, variant) => { pattern = patternById(`${style}-${colorway}-${variant}`); show(); };

buttons('colorways', COLORWAYS, (c) => { const b = el('button'), i = el('i'); b.setAttribute('aria-label', c.name); b.title = c.name; ['a', 'b', 'c'].forEach((k, n) => i.style.setProperty('--' + k, c.colors[n])); b.append(i); return b; }, (c) => go(pattern.style.id, c.id, pattern.variant + 1));
buttons('variants', Array.from({ length: VARIANTS }, (_, i) => i + 1), (v) => el('button', '', v), (v) => go(pattern.style.id, pattern.colorway.id, v));
buttons('sizes', Object.keys(SIZES), (s) => el('button', '', s), (s) => { size = s; show(); });
buttons('styles', STYLES, (s) => {
  const n = STYLES.indexOf(s), p = patternById(`${s.id}-${COLORWAYS[(n * 11 + 3) % COLORWAYS.length].id}-${n % 2 ? 4 : 1}`), b = el('button'), i = el('i');
  i.style.backgroundImage = url(p, 'front', 40); b.append(i, s.name); b.dataset.pattern = p.id; return b;
}, (s) => { const p = patternById([...$('styles').children].find((b) => b.dataset.key === s.id).dataset.pattern); pattern = p; show(); $('turn').scrollIntoView({ block: 'center', behavior: still.matches ? 'auto' : 'smooth' }); });

$('shelf').replaceChildren(...SHELF.map(([name, w, h], n) => {
  const p = patternAt((n * 216 * 5 + n * 47 + 60) % COUNT), b = el('button', 'b rounded'), k = 1.3; b.type = 'button';
  Object.assign(b.style, { width: w * k + 'px', height: h * k + 'px' }); css(b, p);
  b.style.setProperty('--d', w * k + 'px'); b.style.setProperty('--art', url(p, 'spine', w / h * HEIGHT));
  b.append(el('span', '', name)); b.setAttribute('aria-label', `${name}, ${p.name}`); b.title = p.name;
  b.onclick = () => { pattern = p; show(); $('turn').scrollIntoView({ block: 'center', behavior: still.matches ? 'auto' : 'smooth' }); };
  return b;
}));

$('unbox').onclick = () => {
  const p = unbox(owned); if (!p) return;
  owned.push(p.id); try { localStorage.setItem(KEY, JSON.stringify(owned)); } catch { /* as above */ }
  pattern = p; title = (title + 1) % TITLES.length; angle = [-9, 38]; show();
  if (!still.matches) $('book').animate([{ transform: 'rotateX(-9deg) rotateY(-322deg) scale(.7)' }, { transform: 'rotateX(-9deg) rotateY(38deg)' }], { duration: 900, easing: 'cubic-bezier(.2,.8,.3,1)' });
};

/* Turning the book */
let from = null;
$('turn').onpointerdown = (e) => { from = [e.clientX, e.clientY, ...angle]; $('turn').setPointerCapture(e.pointerId); };
$('turn').onpointermove = (e) => { if (!from) return; angle = [Math.max(-80, Math.min(80, from[2] - (e.clientY - from[1]) * 0.4)), from[3] + (e.clientX - from[0]) * 0.5]; pose(); };
$('turn').onpointerup = $('turn').onpointercancel = () => { from = null; };
$('turn').onkeydown = (e) => { const d = { ArrowLeft: [0, -15], ArrowRight: [0, 15], ArrowUp: [10, 0], ArrowDown: [-10, 0] }[e.key]; if (!d) return; e.preventDefault(); angle = [Math.max(-80, Math.min(80, angle[0] + d[0])), angle[1] + d[1]]; pose(); };

let wide = innerWidth; addEventListener('resize', () => { if (innerWidth !== wide) { wide = innerWidth; show(); } });
show();
