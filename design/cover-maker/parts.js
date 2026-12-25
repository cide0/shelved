/*
 * Covers that users make themselves.
 *
 * A cover has three parts: back, spine and front. Each part has a base color
 * and up to 5 shapes on it. The shapes are the motifs of the random patterns
 * in patterns.js, so both kinds of covers look like one family.
 *
 * The app saves a cover as a small object, no picture:
 *   { front: { base: '#12344D', items: [{ id: 'daisy', a: '#F5E6B8', b: '#F26B4E', x: 80, y: 180, s: 1.6, r: 20 }] }, spine: ..., back: ...,
 *     font: 'figtree', label: { x: 80, y: 30, s: 1 } }
 *   a and b are the two colors of the shape, x and y its middle in drawing
 *   units, s its size and r its angle in degrees. font is the font of all text,
 *   label the place and size of the title on the front.
 * A shape id or font id, and how it looks, must never change once covers are saved with it.
 *
 * No page code in here.
 */
import { COLORWAYS, contrast, HEIGHT, WIDTH } from './patterns.js';
export { HEIGHT, WIDTH, contrast };

export const MAX_ITEMS = 5;
export const PRICE = 2500;
export const PARTS = ['back', 'spine', 'front'];
export const PART_NAMES = { back: 'Back', spine: 'Spine', front: 'Front' };

/** Ready colors, all of them from the random patterns. Any other color works too. */
export const COLORS = [
  ['White', '#FFFFFF'], ['Paper', '#F4F1EA'], ['Cream', '#F5E6B8'], ['Apricot', '#FFE3C7'], ['Yellow', '#FFD166'], ['Mustard', '#F3A712'],
  ['Orange', '#F26B3A'], ['Red', '#E4572E'], ['Cherry', '#B3122E'], ['Rose', '#E0607E'], ['Pink', '#FFC2D6'], ['Lilac', '#B69CFF'],
  ['Violet', '#5B3BB0'], ['Blueberry', '#2B2D78'], ['Harbor blue', '#12344D'], ['Blue', '#1B4F8F'], ['Light blue', '#6FB7C8'], ['Sky', '#BFE1F6'],
  ['Mint', '#3FA796'], ['Teal', '#0F5C55'], ['Pistachio', '#BCD68A'], ['Forest', '#33503C'], ['Cocoa', '#3E2720'], ['Black', '#16181D'],
].map(([name, hex]) => ({ name, hex }));

/** How wide a part is. thick: the thickness of the book in drawing units. */
export const partWidth = (part, thick = 40) => (part === 'spine' ? thick : WIDTH);

/* ---------- The shapes ---------- */
const r1 = (v) => Math.round(v * 10) / 10;
const TAU = Math.PI * 2;
const many = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('');
const circle = (x, y, r, f) => `<circle cx="${r1(x)}" cy="${r1(y)}" r="${r1(r)}" fill="${f}"/>`;
const ring = (r, s, w) => `<circle r="${r}" fill="none" stroke="${s}" stroke-width="${w}"/>`;
const path = (d, f) => `<path d="${d}" fill="${f}"/>`;
const line = (d, s, w, cap = 'round') => `<path d="${d}" fill="none" stroke="${s}" stroke-width="${w}" stroke-linecap="${cap}" stroke-linejoin="round"/>`;
const turned = (a, inner) => `<g transform="rotate(${r1(a)})">${inner}</g>`;
const leaf = (l, w) => `M0 0C${r1(w)} ${r1(-l * 0.3)} ${r1(w * 0.8)} ${r1(-l * 0.75)} 0 ${r1(-l)}C${r1(-w * 0.8)} ${r1(-l * 0.75)} ${r1(-w)} ${r1(-l * 0.3)} 0 0z`;
const leafAt = (x, y, a, l, w, f) => `<path d="${leaf(l, w)}" transform="translate(${x} ${y}) rotate(${a})" fill="${f}"/>`;
const petals = (n, l, w, f) => many(n, (p) => `<ellipse cy="${r1(-l * 0.62)}" rx="${w}" ry="${r1(l * 0.46)}" transform="rotate(${r1(p * 360 / n)})" fill="${f}"/>`);
const star = (r, x = 0, y = 0) => `M${x} ${y - r}Q${x} ${y} ${x + r} ${y}Q${x} ${y} ${x} ${y + r}Q${x} ${y} ${x - r} ${y}Q${x} ${y} ${x} ${y - r}z`;
const slice = (half, a, b) => {
  const r = 18, n = half ? 5 : 9, span = half ? 180 : 360, from = half ? 180 : 0;
  return (half ? path(`M${-r} 0A${r} ${r} 0 0 1 ${r} 0z`, a) + path('M-15.500 0A15.500 15.500 0 0 1 15.500 0z', b) : circle(0, 0, r, a) + circle(0, 0, 15.5, b))
    + many(n, (p) => { const u = ((p + 0.12) * span / n - from) / 57.3, v = ((p + 0.88) * span / n - from) / 57.3, m = (u + v) / 2, q = 13.9; return path(`M${r1(Math.cos(m) * 2.2)} ${r1(Math.sin(m) * 2.2)}L${r1(Math.cos(u) * q)} ${r1(Math.sin(u) * q)}A${q} ${q} 0 0 1 ${r1(Math.cos(v) * q)} ${r1(Math.sin(v) * q)}z`, a); });
};

/* id, name, draw(a, b, base): the two colors of the shape and the base color of the part, for gaps */
export const SHAPES = [
  ['daisy', 'Daisy', (a, b) => petals(11, 20, 3.6, a) + circle(0, 0, 6, b)],
  ['blossom', 'Blossom', (a, b) => petals(5, 20, 8.6, a) + circle(0, 0, 5.8, b)],
  ['tulip', 'Tulip', (a, b) => line('M0 24Q3 8 0 -4', b, 2) + leafAt(1, 18, 32, 18, 4, b) + leafAt(1, 18, -30, 15, 4, b) + many(5, (n) => leafAt(0, -2, n * 28 - 56, 20, 6, a))],
  ['umbel', 'Umbel', (a, b) => line('M0 26V4', b, 1.8) + many(5, (n) => { const u = (n - 2) * 30 / 57.3; return line(`M0 5L${r1(Math.sin(u) * 19)} ${r1(5 - Math.cos(u) * 20)}`, b, 1.4) + circle(Math.sin(u) * 19, 5 - Math.cos(u) * 20, 4.2, a); })],
  ['lavender', 'Lavender', (a, b) => line('M0 26V-20', b, 1.8) + many(9, (n) => circle(n % 2 ? 3.8 : -3.8, n * 4 - 22, 3.9, a)) + circle(0, -25, 3, a)],
  ['sprig', 'Sprig', (a, b) => [14, 5, -4, -12].map((y, n) => leafAt(0, y, 58, 15 - n * 1.6, 5.4, a) + leafAt(0, y - 3, -58, 15 - n * 1.6, 5.4, a)).join('') + leafAt(0, -15, 0, 12, 4.8, a) + line('M0 24Q2 4 0 -16', a, 1.6) + circle(14, 19, 2.7, b) + circle(-13, 22, 2.2, b)],
  ['leaf', 'Leaf', (a, b) => leafAt(0, 20, 0, 42, 17, a) + line('M0 24V-12' + [11, 3, -5].map((p) => `M0 ${p}l6.500 -6.500M0 ${p}l-6.500 -6.500`).join(''), b, 1.5)],
  ['fern', 'Paper fern', (a) => { let d = 'M0 27Q3 0 0 -25'; for (let p = 0; p < 4; p++) { const v = 18 - p * 9.5, l = 17 - p * 2.6; d += `M0 ${r1(v)}Q${r1(l * 0.7)} ${r1(v)} ${r1(l)} ${r1(v - 11)}M0 ${r1(v - 5)}Q${r1(-l * 0.7)} ${r1(v - 5)} ${r1(-l)} ${r1(v - 16)}`; } return line(d, a, 5.6); }],
  ['mushroom', 'Mushroom', (a, b) => path('M-5 -1C-3 8 -7 15 -6 19Q0 23 6 19C7 15 3 8 5 -1z', b) + path('M-18 1C-18 -15 -8 -21 0 -21S18 -15 18 1Q0 6 -18 1z', a) + circle(-7, -7, 3.2, b) + circle(3.5, -13.5, 2.6, b) + circle(9.5, -4, 3, b) + circle(0.5, -2.4, 1.8, b)],
  ['mushroom-tall', 'Tall mushroom', (a, b) => path('M-3 -4C-1 8 -5 16 -4 23Q0 26 4 23C4 16 1 8 3 -4z', b) + path('M-11 0C-10 -14 -4 -25 0 -25S10 -14 11 0Q0 5 -11 0z', a) + line('M-4 0Q-3 -10 0 -17M4 0Q3 -10 0 -17', b, 1.1)],
  ['orange', 'Orange slice', (a, b) => slice(false, a, b)],
  ['orange-half', 'Half a slice', (a, b) => `<g transform="translate(0 8)">${slice(true, a, b)}</g>`],
  ['fish', 'Fish', (a, b, g) => path('M22 0C13 -12 -5 -10.500 -13 -2L-23 -10Q-19.500 0 -23 10L-13 2C-5 10.500 13 12 22 0z', a) + line('M-4 -6Q0 0 -4 6M2.500 -8Q6.500 0 2.500 8', b, 2.4) + circle(15, -2.2, 1.9, g)],
  ['moon', 'Moon', (a, b) => path('M7 -20A20.500 20.500 0 1 0 19 9A17 17 0 0 1 7 -20z', a) + path(star(6, 14, -9), b)],
  ['star', 'Star', (a) => path(star(22), a)],
  ['stars', 'Three stars', (a, b) => path(star(15, -5, 3), a) + path(star(8, 13, -12), b) + path(star(6, 13, 14), a)],
  ['sun', 'Sun', (a, b) => many(12, (n) => turned(n * 30, path('M-2.800 -15L0 -23L2.800 -15z', b))) + circle(0, 0, 13, a)],
  ['mountains', 'Mountains', (a, b, g) => path('M-30 16L-12 -14L6 16z', b) + path('M-10 16L10 -20L30 16z', a) + path('M10 -20L16.100 -9L12.500 -11.500L10 -8L7 -11.500L3.900 -9z', g)],
  ['wave', 'Waves', (a, b) => [[-9, a], [0, b], [9, a]].map(([y, f]) => line(`M-26 ${y}q6.500 -9 13 0t13 0t13 0t13 0`, f, 4)).join('')],
  ['rainbow', 'Arch', (a, b, g) => [[21, a], [15.5, g], [13.5, b], [8, g], [6, a]].map(([r, f]) => path(`M${-r} 19V-1A${r} ${r} 0 0 1 ${r} -1V19z`, f)).join('')],
  ['ripple', 'Rings', (a, b) => ring(19, a, 4) + ring(10.5, b, 4) + circle(0, 0, 4, a)],
  ['dot', 'Dot', (a) => circle(0, 0, 18, a)],
  ['dots', 'Dots', (a) => [-12, 0, 12].map((x) => [-12, 0, 12].map((y) => circle(x, y, 3.6, a)).join('')).join('')],
  ['half', 'Half circle', (a) => path('M-22 11A22 22 0 0 1 22 11z', a)],
  ['quarters', 'Half circles', (a, b) => path('M-20 -20A20 20 0 0 0 20 -20z', a) + path('M-20 0A20 20 0 0 0 20 0z', b)],
  ['petal', 'Petals', (a, b) => path('M-20 20A20 20 0 0 1 0 0A20 20 0 0 1 -20 -20z', a) + path('M20 20A20 20 0 0 1 0 0A20 20 0 0 1 20 -20z', b)],
  ['square', 'Square', (a) => path('M-18 -18H18V18H-18z', a)],
  ['stripe', 'Stripe', (a) => path('M-80 -5H80V5H-80z', a)],
  ['stripes', 'Stripes', (a, b) => path('M-80 -10H80V-3H-80z', a) + path('M-80 1H80V3.500H-80z', b) + path('M-80 7H80V10H-80z', a)],
  ['triangle', 'Triangle', (a) => path('M0 -19L21 17H-21z', a)],
  ['triangle-line', 'Open triangle', (a) => line('M0 -17L19 15H-19z', a, 5)],
  ['gem', 'Diamond', (a, b) => path('M0 -27L18 0L0 27L-18 0z', a) + path('M0 -11L7.500 0L0 11L-7.500 0z', b)],
  ['cube', 'Cube', (a, b, g) => path('M0 -22L19 -11L0 0L-19 -11z', b) + path('M-19 -11L0 0V22L-19 11z', a) + path('M19 -11L0 0V22L19 11z', a) + path('M19 -11L0 0V22L19 11z', 'rgba(0,0,0,.38)')],
  ['shell', 'Fan', (a, b) => { let d = ''; for (let u = -75; u <= 75; u += 25) d += `M${r1(Math.sin(u / 57.3) * 9)} ${r1(13 - Math.cos(u / 57.3) * 9)}L${r1(Math.sin(u / 57.3) * 22)} ${r1(13 - Math.cos(u / 57.3) * 22)}`; return path('M-26 13A26 26 0 0 1 26 13z', a) + line(d, b, 2.4); }],
  ['tile', 'Painted tile', (a, b, g) => many(4, (q) => turned(q * 90, `<path d="${leaf(22, 8)}" fill="${a}"/><path d="${leaf(11, 3)}" transform="translate(0 -5)" fill="${g}"/><path d="${leaf(21, 5.4)}" transform="rotate(45)" fill="${b}"/>`)) + circle(0, 0, 4, b)],
  ['heart', 'Knitted heart', (a) => { const map = ['0110110', '1111111', '1111111', '0111110', '0011100', '0001000'], w = 7, h = 6.4; return path(map.map((row, j) => [...row].map((c, i) => (+c ? `M${r1((i - 3) * w)} ${r1((j - 2) * h)}l-3.200 -4.200v-4.800l3.200 4.200l3.200 -4.200v4.800z` : '')).join('')).join(''), a); }],
  ['squiggle', 'Squiggle', (a) => line('M-24 0q6 -15 12 0t12 0t12 0t12 0', a, 6)],
  ['bowl', 'Bowl', (a, b) => path('M-19 1A19 19 0 0 0 19 1z', a) + line('M-19 -6H19', b, 4)],
  ['plus', 'Plus', (a) => line('M0 -16V16M-16 0H16', a, 8)],
  ['brush', 'Brush stroke', (a) => line(many(6, (n) => `M${[-30, -26, -32, -28, -31, -25][n]} ${n * 3.3 - 8}q30 ${[4, 4, 3, 4, 3, 4][n]} ${[58, 55, 63, 52, 60, 48][n]} 0`), a, 3.6)],
].map(([id, name, draw]) => ({ id, name, draw }));
const byId = new Map(SHAPES.map((s) => [s.id, s]));
export const shapeById = (id) => byId.get(id);

/* Shapes with only one color: their second color is never asked for */
export const hasSecond = (shape) => shape.draw('#A', '#B', '#C').includes('#B');

/** The drawing of one shape around 0 0, without its place, size and angle. */
export const shapeSvg = (item, base) => byId.get(item.id).draw(item.a, item.b, base);
export const itemTransform = (item) => `translate(${r1(item.x)} ${r1(item.y)}) rotate(${r1(item.r)}) scale(${Math.round(item.s * 1000) / 1000})`;
export const itemSvg = (item, base) => `<g transform="${itemTransform(item)}">${shapeSvg(item, base)}</g>`;

/** Two colors that go with a base color: from the pattern colorway with the closest ground. turn: 0, 1, 2 ... for others. */
export function fittingColors(base, turn = 0) {
  const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)), p = rgb(base);
  const far = (h) => rgb(h).reduce((sum, v, i) => sum + (v - p[i]) ** 2, 0);
  const way = [...COLORWAYS].sort((x, y) => far(x.colors[0]) - far(y.colors[0]))[0].colors.slice(1).filter((c) => contrast(c, base) > 1.35);
  const a = way[turn % way.length], b = way.find((c, i) => i !== turn % way.length && contrast(c, a) > 1.5) || base;
  return { a, b };
}

/* ---------- The fonts ---------- */
/*
 * One font for all text on a cover: title, author, spine and summary.
 *   bold, plain   the weights for the title and for the rest
 *   k, row        evens out the size and the line height between the fonts
 * All of them are free, also have the German letters, and are on npm as @fontsource/<id>.
 */
export const FONTS = [
  ['figtree', 'Figtree', 800, 600, 1, 1.08], ['playfair-display', 'Playfair Display', 800, 600, 1, 1.12], ['eb-garamond', 'EB Garamond', 700, 500, 1.12, 1.02], ['abril-fatface', 'Abril Fatface', 400, 400, 1, 1.12],
  ['cinzel', 'Cinzel', 700, 600, 0.9, 1.16], ['josefin-sans', 'Josefin Sans', 700, 600, 1.06, 1.04], ['bebas-neue', 'Bebas Neue', 400, 400, 1.22, 1], ['righteous', 'Righteous', 400, 400, 0.98, 1.12],
  ['fredoka', 'Fredoka', 700, 500, 1.02, 1.06], ['special-elite', 'Special Elite', 400, 400, 0.94, 1.14], ['caveat', 'Caveat', 700, 600, 1.32, 0.92], ['pacifico', 'Pacifico', 400, 400, 0.9, 1.42],
  ['bangers', 'Bangers', 400, 400, 1.14, 1.02], ['grenze-gotisch', 'Grenze Gotisch', 700, 500, 1.24, 0.98],
].map(([id, name, bold, plain, k, row]) => ({ id, name, bold, plain, k, row, family: `'${name}', Figtree, system-ui, sans-serif` }));
export const fontById = (id) => FONTS.find((f) => f.id === id) || FONTS[0];
/** Resolves when the font can be drawn and measured. */
export async function loadFont(id, text = 'Aa') {
  const f = fontById(id); try { await Promise.all([f.bold, f.plain].map((w) => document.fonts.load(`${w} 20px '${f.name}'`, text))); } catch { /* the next font in the family is used */ }
}

/* ---------- The text on the cover ---------- */
/** The label of a new cover. x: its middle, y: its top edge, s: its size. */
export const LABEL = { x: 80, y: 30, s: 1 };
/** The labels have the base color, the letters are light or dark, whichever is easier to read. */
export const inkFor = (base) => (contrast(base, '#FFFFFF') >= contrast(base, '#1B1720') ? '#FFFFFF' : '#1B1720');

let pen;
function widthOf(text, size, weight, font) { pen ||= document.createElement('canvas').getContext('2d'); pen.font = `${weight} ${size * 10}px ${font.family}`; return pen.measureText(text).width / 10; }
function wrap(text, size, weight, font, max) {
  const lines = [];
  for (const word of text.split(/\s+/)) { const last = lines.at(-1); if (last !== undefined && widthOf(`${last} ${word}`, size, weight, font) <= max) lines[lines.length - 1] = `${last} ${word}`; else lines.push(word); }
  return lines;
}
/** The label on the front with its middle at 0 and its top at 0. */
function labelLines(font, book) {
  let size = 15 * font.k; const max = 92, author = 8.2 * font.k, lines = []; while (size > 6 && wrap(book.title, size, font.bold, font, max).some((l) => widthOf(l, size, font.bold, font) > max)) size -= 0.5;
  let y = 15; for (const text of wrap(book.title, size, font.bold, font, max)) { y += size * font.row; lines.push({ text, size, weight: font.bold, y: y - size * font.row * 0.2 }); }
  y += 5; for (const text of wrap(book.author, author, font.plain, font, max)) { y += author * font.row * 1.18; lines.push({ text, size: author, weight: font.plain, y: y - author * font.row * 0.26 }); }
  return { lines, h: y + 15 };
}
/** A place and size for the label at which all of it is on the cover, for any title. */
export function fitLabel(label, cover, book) {
  const { h } = labelLines(fontById(cover.font), book), s = Math.max(0.5, Math.min(label.s, (WIDTH - 4) / 116, (HEIGHT - 4) / h));
  return { x: Math.min(WIDTH - 2 - 58 * s, Math.max(2 + 58 * s, label.x)), y: Math.min(HEIGHT - 2 - h * s, Math.max(2, label.y)), s };
}
/** Where the text of a part goes, for an SVG and for a canvas. Null when there is none. */
export function textLayout(part, cover, book, thick = 40) {
  const font = fontById(cover.font);
  if (part === 'spine') {
    let size = Math.min(18, thick * 0.5) * font.k; const w = widthOf(book.title, size, font.bold, font); if (w > HEIGHT * 0.8) size *= HEIGHT * 0.8 / w;
    const long = widthOf(book.title, size, font.bold, font) + 14, wide = Math.min(thick, size + 8);
    return { font, box: [thick / 2 - wide / 2, HEIGHT * 0.93 - long, wide, long], turn: [thick / 2, HEIGHT * 0.93 - 7], lines: [{ text: book.title, size, weight: font.bold }] };
  }
  if (part === 'back') {
    if (!book.summary) return null; let size = 7.6 * font.k, lines; const row = () => size * font.row * 1.3, most = () => Math.floor(126 / row());
    while ((lines = wrap(book.summary, size, font.plain, font, 108)).length > most() && size > 5.6 * font.k) size -= 0.2;
    if (lines.length > most()) { lines = lines.slice(0, most()); lines[lines.length - 1] = lines.at(-1).replace(/[\s.,;:!?]*\S*$/, '') + '…'; }
    return { font, box: [18, 18, 124, lines.length * row() + 15], left: 26, lines: lines.map((text, i) => ({ text, size, weight: font.plain, y: 25.5 + (i + 0.76) * row() })) };
  }
  const { x, y, s } = fitLabel(cover.label, cover, book), { lines, h } = labelLines(font, book);
  return { font, box: [x - 58 * s, y, 116 * s, h * s], frame: [x - 54.5 * s, y + 3.5 * s, 109 * s, (h - 7) * s], stroke: 1.2 * s, middle: x, lines: lines.map((l) => ({ ...l, size: l.size * s, y: y + l.y * s })) };
}
const safe = (s) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
export function textSvg(part, cover, book, thick = 40) {
  const t = textLayout(part, cover, book, thick), base = cover[part].base, ink = inkFor(base); if (!t) return '';
  const [x, y, w, h] = t.box.map(r1), text = (l, at) => `<text ${at} style="font:${l.weight} ${Math.round(l.size * 100) / 100}px ${t.font.family.replaceAll('"', '')}" fill="${ink}">${safe(l.text)}</text>`;
  const box = `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="3" fill="${base}"/>`;
  if (t.turn) return box + text(t.lines[0], `transform="translate(${t.turn.map(r1).join(' ')}) rotate(-90)" y="${r1(t.lines[0].size * 0.35)}"`);
  if (t.left) return box + t.lines.map((l) => text(l, `x="${t.left}" y="${r1(l.y)}"`)).join('');
  const [a, b, c, d] = t.frame.map(r1);
  return box + `<rect x="${a}" y="${b}" width="${c}" height="${d}" rx="2" fill="none" stroke="${ink}" stroke-width="${r1(t.stroke)}"/>` + t.lines.map((l) => text(l, `x="${r1(t.middle)}" y="${r1(l.y)}" text-anchor="middle"`)).join('');
}
export function drawText(ctx, part, cover, book, thick = 40) {
  const t = textLayout(part, cover, book, thick), base = cover[part].base; if (!t) return;
  const write = (l, x, y) => { ctx.font = `${l.weight} ${l.size}px ${t.font.family}`; ctx.fillText(l.text, x, y); };
  ctx.save(); ctx.fillStyle = base; ctx.beginPath(); ctx.roundRect(...t.box, 3); ctx.fill(); ctx.fillStyle = ctx.strokeStyle = inkFor(base);
  if (t.turn) { ctx.translate(...t.turn); ctx.rotate(-Math.PI / 2); write(t.lines[0], 0, t.lines[0].size * 0.35); } else if (t.left) t.lines.forEach((l) => write(l, t.left, l.y)); else {
    ctx.lineWidth = t.stroke; ctx.beginPath(); ctx.roundRect(...t.frame, 2); ctx.stroke(); ctx.textAlign = 'center'; t.lines.forEach((l) => write(l, t.middle, l.y));
  }
  ctx.restore();
}

/** A finished part as an SVG text, for the shelf and the open book. Put it into the page itself: as an img it can't use the fonts. */
export function partSvg(part, cover, book, thick = 40) {
  const w = partWidth(part, thick), { base, items } = cover[part];
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${HEIGHT}"><rect width="${w}" height="${HEIGHT}" fill="${base}"/>${items.map((i) => itemSvg(i, base)).join('')}${textSvg(part, cover, book, thick)}</svg>`;
}
