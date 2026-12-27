// Covers that users make themselves. The front, the spine and the back each have a base color and up to 5 shapes on it.
// Most shapes are the motifs of the random patterns, so both kinds of covers look like one family.
//
// The app saves a cover as a small object and never as a picture. The title, the author and the summary are not part of
// it, as they belong to the book. New shapes and fonts can be added at any time, but the ids of the existing ones, and how
// they look, must stay as they are. The original is design/cover-maker/parts.js, which has the first 40 shapes.
//
// No page code in here, as the backend checks the designs with it. What needs a browser, such as measuring a text, is in
// frontend/src/designs. The colors belong to the covers, so they are here and not in colors.css.
import { colorways, contrast, coverHeight, coverWidth, type CoverPart } from './patterns.ts'

/** A shape on a part of a cover. */
export interface PlacedShape {
  /** Which shape it is, such as "daisy". */
  id: string
  /** Its two colors, like #12344D. Some shapes only use the first one. */
  a: string
  b: string
  /** Its middle in drawing units. On the spine, x belongs to one that is `plainSpine` wide, see `spineShift`. */
  x: number
  y: number
  /** Its size, where 1 is normal. */
  s: number
  /** Its angle in degrees. */
  r: number
}

export interface DesignPart {
  base: string
  /** The last one is on top. */
  items: PlacedShape[]
}

export interface Design extends Record<CoverPart, DesignPart> {
  /** The font of all texts, such as "eb-garamond". */
  font: string
  /** The title and the author on the front: the middle, the upper edge and the size. */
  label: { x: number; y: number; s: number }
}

export const maxShapes = 5
/** From left to right, when a cover lies flat. */
export const coverParts: CoverPart[] = ['back', 'spine', 'front']

/** How thick a book is for which the places on the spine are saved, in drawing units. */
export const plainSpine = 40
/** What is added to x on the spine of a book, so that everything stays around its middle, however thick it is. */
export const spineShift = (spine: number): number => (spine - plainSpine) / 2

const white = '#FFFFFF'
export const emptyDesign = (): Design => ({
  front: { base: white, items: [] },
  spine: { base: white, items: [] },
  back: { base: white, items: [] },
  font: 'figtree',
  label: { x: 80, y: 30, s: 1 },
})

/** Ready colors, all of them from the random patterns. Any other color works too. */
export const coverColors = ([
  ['White', '#FFFFFF'], ['Paper', '#F4F1EA'], ['Cream', '#F5E6B8'], ['Apricot', '#FFE3C7'], ['Yellow', '#FFD166'], ['Mustard', '#F3A712'],
  ['Orange', '#F26B3A'], ['Red', '#E4572E'], ['Cherry', '#B3122E'], ['Rose', '#E0607E'], ['Pink', '#FFC2D6'], ['Lilac', '#B69CFF'],
  ['Violet', '#5B3BB0'], ['Blueberry', '#2B2D78'], ['Harbor blue', '#12344D'], ['Blue', '#1B4F8F'], ['Light blue', '#6FB7C8'], ['Sky', '#BFE1F6'],
  ['Mint', '#3FA796'], ['Teal', '#0F5C55'], ['Pistachio', '#BCD68A'], ['Forest', '#33503C'], ['Cocoa', '#3E2720'], ['Black', '#16181D'],
] as const).map(([name, color]) => ({ name, color }))

/* ---------- The shapes ---------- */
export interface Shape {
  id: string
  name: string
  /** Draws it around 0 0 with its two colors, and the base color of the part for gaps in it. */
  draw: (a: string, b: string, base: string) => string
}

const r1 = (v: number) => Math.round(v * 10) / 10
const many = (n: number, f: (i: number) => string) => Array.from({ length: n }, (_, i) => f(i)).join('')
const circle = (x: number, y: number, r: number, f: string) => `<circle cx="${r1(x)}" cy="${r1(y)}" r="${r1(r)}" fill="${f}"/>`
const ring = (r: number, s: string, w: number) => `<circle r="${r}" fill="none" stroke="${s}" stroke-width="${w}"/>`
const path = (d: string, f: string) => `<path d="${d}" fill="${f}"/>`
const line = (d: string, s: string, w: number, cap = 'round') => `<path d="${d}" fill="none" stroke="${s}" stroke-width="${w}" stroke-linecap="${cap}" stroke-linejoin="round"/>`
const turned = (a: number, inner: string) => `<g transform="rotate(${r1(a)})">${inner}</g>`
const leaf = (l: number, w: number) => `M0 0C${r1(w)} ${r1(-l * 0.3)} ${r1(w * 0.8)} ${r1(-l * 0.75)} 0 ${r1(-l)}C${r1(-w * 0.8)} ${r1(-l * 0.75)} ${r1(-w)} ${r1(-l * 0.3)} 0 0z`
const leafAt = (x: number, y: number, a: number, l: number, w: number, f: string) => `<path d="${leaf(l, w)}" transform="translate(${x} ${y}) rotate(${a})" fill="${f}"/>`
const petals = (n: number, l: number, w: number, f: string) => many(n, (p) => `<ellipse cy="${r1(-l * 0.62)}" rx="${w}" ry="${r1(l * 0.46)}" transform="rotate(${r1(p * 360 / n)})" fill="${f}"/>`)
const star = (r: number, x = 0, y = 0) => `M${x} ${y - r}Q${x} ${y} ${x + r} ${y}Q${x} ${y} ${x} ${y + r}Q${x} ${y} ${x - r} ${y}Q${x} ${y} ${x} ${y - r}z`
const slice = (half: boolean, a: string, b: string) => {
  const r = 18, n = half ? 5 : 9, span = half ? 180 : 360, from = half ? 180 : 0
  return (half ? path(`M${-r} 0A${r} ${r} 0 0 1 ${r} 0z`, a) + path('M-15.500 0A15.500 15.500 0 0 1 15.500 0z', b) : circle(0, 0, r, a) + circle(0, 0, 15.5, b))
    + many(n, (p) => { const u = ((p + 0.12) * span / n - from) / 57.3, v = ((p + 0.88) * span / n - from) / 57.3, m = (u + v) / 2, q = 13.9; return path(`M${r1(Math.cos(m) * 2.2)} ${r1(Math.sin(m) * 2.2)}L${r1(Math.cos(u) * q)} ${r1(Math.sin(u) * q)}A${q} ${q} 0 0 1 ${r1(Math.cos(v) * q)} ${r1(Math.sin(v) * q)}z`, a); })
}

/* id, name, draw(a, b, base): the two colors of the shape and the base color of the part, for gaps */
const shapeList: [string, string, Shape['draw']][] = [
  ['love', 'Heart', (a) => path('M0 20C-8 13 -22 4.500 -22 -8A11.300 11.300 0 0 1 0 -11.500A11.300 11.300 0 0 1 22 -8C22 4.500 8 13 0 20z', a)],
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
  ['butterfly', 'Butterfly', (a, b) => many(2, (n) => `<g transform="scale(${n ? -1 : 1} 1)">${path('M1 -3C5 -17 16 -24 23 -20C28 -15 22 1 1 2z', a) + path('M1 0C12 0 20 5 18 13C15 21 5 18 1 5z', a) + circle(16.5, -12.5, 3.2, b) + circle(11.5, 9.5, 2.3, b) + line('M0 -9Q2 -17 7 -20', b, 1.5)}</g>`) + path('M0 -11C3.200 -11 3 -4 2.200 3L0 16L-2.200 3C-3 -4 -3.200 -11 0 -11z', b)],
  ['cat', 'Cat', (a, b, g) => path('M-19 -21C-18 -23 -16 -23 -14.500 -21.500L-6.500 -14.500Q0 -16 6.500 -14.500L14.500 -21.500C16 -23 18 -23 19 -21C21 -14 21 -7 20.500 0C20 12 11 18 0 18S-20 12 -20.500 0C-21 -7 -21 -14 -19 -21z', a) + path('M-16.500 -17.500L-10.500 -12Q-14 -10 -16.300 -7z', b) + path('M16.500 -17.500L10.500 -12Q14 -10 16.300 -7z', b) + circle(-8.5, -1, 2.6, g) + circle(8.5, -1, 2.6, g) + path('M-3.200 5H3.200L0 8.800z', b) + line('M0 8Q-1 12 -5 11.500M0 8Q1 12 5 11.500', g, 1.5)],
  ['moon', 'Moon', (a, b) => path('M7 -20A20.500 20.500 0 1 0 19 9A17 17 0 0 1 7 -20z', a) + path(star(6, 14, -9), b)],
  ['star', 'Star', (a) => path(star(22), a)],
  ['stars', 'Three stars', (a, b) => path(star(15, -5, 3), a) + path(star(8, 13, -12), b) + path(star(6, 13, 14), a)],
  ['sun', 'Sun', (a, b) => many(12, (n) => turned(n * 30, path('M-2.800 -15L0 -23L2.800 -15z', b))) + circle(0, 0, 13, a)],
  ['cloud', 'Cloud', (a, b) => path('M3 1A6 6 0 0 1 5 -11A9.500 9.500 0 0 1 22 -10A5.700 5.700 0 0 1 22 1z', b) + path('M-16 16A9 9 0 0 1 -17.500 -1.900A12.500 12.500 0 0 1 6.500 -5A10.600 10.600 0 0 1 14 16z', a)],
  ['bolt', 'Lightning', (a) => path('M6 -26L-15 4H-2.500L-7 26L15 -6H2z', a)],
  ['mountains', 'Mountains', (a, b, g) => path('M-30 16L-12 -14L6 16z', b) + path('M-10 16L10 -20L30 16z', a) + path('M10 -20L16.100 -9L12.500 -11.500L10 -8L7 -11.500L3.900 -9z', g)],
  ['wave', 'Waves', (a, b) => ([[-9, a], [0, b], [9, a]] as const).map(([y, f]) => line(`M-26 ${y}q6.500 -9 13 0t13 0t13 0t13 0`, f, 4)).join('')],
  ['book', 'Open book', (a, b, g) => path('M-27 -11H27V17H4Q0 21 -4 17H-27z', b) + path('M0 -11C-6 -17 -17 -17.500 -24 -15V12C-17 9.500 -6 10 0 16C6 10 17 9.500 24 12V-15C17 -17.500 6 -17 0 -11z', a) + line('M0 -10V14.500', g, 1.6) + line([-9, -3, 3].map((y) => `M-19 ${y}Q-11 ${y - 1.5} -5 ${y + 2}M19 ${y}Q11 ${y - 1.5} 5 ${y + 2}`).join(''), b, 1.6)],
  ['feather', 'Feather', (a, b, g) => path('M-7 15C-15 4 -9 -17 11 -27C16 -13 13 5 -2 15z', a) + path('M-13 0L-3.500 3L-12.300 3.500zM13.300 -8L3 -6L12.300 -4.500zM9.500 3L-1 5.500L7.300 6.200z', g) + line('M-10 27Q-6 6 7 -18', b, 1.8)],
  ['key', 'Key', (a, b) => path('M0 -27A10.500 10.500 0 0 1 0 -6A10.500 10.500 0 0 1 0 -27zM0 -21.500A5 5 0 0 0 0 -11.500A5 5 0 0 0 0 -21.500z', a) + path('M-2.500 -7H2.500V10H11V15H7.500V18H11V23H2.500V26H-2.500z', a) + path('M-5.500 -5.500H5.500V-1.500H-5.500z', b)],
  ['crown', 'Crown', (a, b) => path('M-21 -10L-10.500 1L0 -16L10.500 1L21 -10L17.500 18H-17.500z', a) + circle(-21, -11, 3.4, b) + circle(0, -17.5, 3.8, b) + circle(21, -11, 3.4, b) + path('M-17.300 9.500H17.300L16.800 13.500H-16.800z', b)],
  ['cup', 'Cup', (a, b) => line('M12 -2H15A5.500 5.500 0 0 1 15 9H10', a, 3.2) + path('M-17 -6H13V4C13 13 7 17 -2 17S-17 13 -17 4z', a) + path('M-21 19H17Q15 23 11 23H-15Q-19 23 -21 19z', b) + line('M-8 -11Q-11 -15 -8 -18.500T-8 -26M3 -11Q0 -15 3 -18.500T3 -26', b, 2.4)],
  ['rainbow', 'Arch', (a, b, g) => ([[21, a], [15.5, g], [13.5, b], [8, g], [6, a]] as const).map(([r, f]) => path(`M${-r} 19V-1A${r} ${r} 0 0 1 ${r} -1V19z`, f)).join('')],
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
]
export const shapes: Shape[] = shapeList.map(([id, name, draw]) => ({ id, name, draw }))
const shapesById = new Map(shapes.map((shape) => [shape.id, shape]))
export const shapeById = (id: string): Shape | undefined => shapesById.get(id)

/** Whether a shape uses its second color. */
export const hasSecondColor = (shape: Shape): boolean => shape.draw('#A', '#B', '#C').includes('#B')

/** The drawing of a shape, without its place, size and angle. */
export const shapeSvg = ({ id, a, b }: PlacedShape, base: string): string => shapeById(id)?.draw(a, b, base) ?? ''
export const placeOf = ({ x, y, s, r }: PlacedShape): string =>
  `translate(${r1(x)} ${r1(y)}) rotate(${r1(r)}) scale(${Math.round(s * 1000) / 1000})`

/**
 * A part of a cover as an SVG text, without the title and the summary. `spine` is how thick the book is in drawing units.
 * `shape` is the width of the front divided by its height. If it is not the usual 2 to 3, there is more of the cover at
 * both sides, or above and below, so that nothing is cut off.
 */
export function designSvg(design: Design, part: CoverPart, spine: number, shape = coverWidth / coverHeight): string {
  const { base, items } = design[part]
  const isSpine = part === 'spine'
  const width = isSpine ? spine : Math.max(coverWidth, shape * coverHeight)
  const height = isSpine ? coverHeight : Math.max(coverHeight, coverWidth / shape)
  const [x, y] = isSpine ? [0, 0] : [(coverWidth - width) / 2, (coverHeight - height) / 2]
  const box = [x, y, width, height].map(r1)
  const shift = isSpine ? spineShift(spine) : 0
  const drawn = items.map((item) => `<g transform="${placeOf({ ...item, x: item.x + shift })}">${shapeSvg(item, base)}</g>`)
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box.join(' ')}" preserveAspectRatio="none"><rect x="${box[0]}" y="${box[1]}" width="${box[2]}" height="${box[3]}" fill="${base}"/>${drawn.join('')}</svg>`
}

/** Two colors that go with a base color, from the most similar random pattern. Each `turn` gives others. */
export function fittingColors(base: string, turn = 0): { a: string; b: string } {
  const parts = (color: string) => [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16))
  const wanted = parts(base)
  const distance = (color: string) => parts(color).reduce((sum, value, i) => sum + (value - wanted[i]!) ** 2, 0)
  const closest = [...colorways].sort((x, y) => distance(x.colors[0]) - distance(y.colors[0]))[0]!
  const fitting = closest.colors.slice(1).filter((color) => contrast(color, base) > 1.35)
  const first = turn % fitting.length
  const a = fitting[first]!
  return { a, b: fitting.find((color, i) => i !== first && contrast(color, a) > 1.5) ?? base }
}

/* ---------- The texts ---------- */
/** The labels have the base color of their part. The letters are white or black, whichever is easier to read. */
export const inkFor = (base: string): string =>
  contrast(base, white) >= contrast(base, '#1B1720') ? white : '#1B1720'

export interface CoverFont {
  /** Also the name of its package, @fontsource/<id>. */
  id: string
  name: string
  /** The weight of the title, and the one of all other texts. */
  bold: number
  plain: number
  /** They even out the size and the height of a line between the fonts. */
  size: number
  line: number
  /** For CSS. */
  family: string
}

/** All of them are free and have the German letters. */
export const coverFonts: CoverFont[] = ([
  ['figtree', 'Figtree', 800, 600, 1, 1.08], ['playfair-display', 'Playfair Display', 800, 600, 1, 1.12], ['eb-garamond', 'EB Garamond', 700, 500, 1.12, 1.02], ['abril-fatface', 'Abril Fatface', 400, 400, 1, 1.12],
  ['cinzel', 'Cinzel', 700, 600, 0.9, 1.16], ['josefin-sans', 'Josefin Sans', 700, 600, 1.06, 1.04], ['bebas-neue', 'Bebas Neue', 400, 400, 1.22, 1], ['righteous', 'Righteous', 400, 400, 0.98, 1.12],
  ['fredoka', 'Fredoka', 700, 500, 1.02, 1.06], ['special-elite', 'Special Elite', 400, 400, 0.94, 1.14], ['caveat', 'Caveat', 700, 600, 1.32, 0.92], ['pacifico', 'Pacifico', 400, 400, 0.9, 1.42],
  ['bangers', 'Bangers', 400, 400, 1.14, 1.02], ['grenze-gotisch', 'Grenze Gotisch', 700, 500, 1.24, 0.98],
] as const).map(([id, name, bold, plain, size, line]) => ({
  id, name, bold, plain, size, line,
  // Figtree is the font of the app, which has it in all weights at once.
  family: `${id === 'figtree' ? '' : `'${name}', `}'Figtree Variable', system-ui, sans-serif`,
}))
export const fontById = (id: string): CoverFont | undefined => coverFonts.find((font) => font.id === id)

/* ---------- The check ---------- */
type Unchecked<Fields> = { [Field in keyof Fields]?: unknown }

/** The smallest and the largest value of everything that is a number. */
export const limits = {
  x: [0, coverWidth],
  /** The thickest and lowest book there is has a spine of 100 units. It was 122 once, and saved covers may use that. */
  spineX: [-42, 82],
  y: [0, coverHeight],
  size: [0.25, 5],
  angle: [-180, 180],
  labelSize: [0.5, 1.35],
} as const satisfies Record<string, readonly [number, number]>

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
const isColor = (value: unknown): value is string => typeof value === 'string' && /^#[0-9A-Fa-f]{6}$/.test(value)
const isWithin = (value: unknown, [min, max]: readonly [number, number]): value is number =>
  typeof value === 'number' && value >= min && value <= max
const rounded = (value: number) => Math.round(value * 1000) / 1000

function readShape(value: unknown, part: CoverPart): PlacedShape | undefined {
  if (!isObject(value)) return
  const { id, a, b, x, y, s, r }: Unchecked<PlacedShape> = value
  if (typeof id !== 'string' || !shapesById.has(id) || !isColor(a) || !isColor(b)) return
  if (!isWithin(x, part === 'spine' ? limits.spineX : limits.x) || !isWithin(y, limits.y)) return
  if (!isWithin(s, limits.size) || !isWithin(r, limits.angle)) return
  return { id, a, b, x: rounded(x), y: rounded(y), s: rounded(s), r: rounded(r) }
}

function readPart(value: unknown, part: CoverPart): DesignPart | undefined {
  if (!isObject(value)) return
  const { base, items }: Unchecked<DesignPart> = value
  if (!isColor(base) || !Array.isArray(items) || items.length > maxShapes) return
  const read = items.map((item) => readShape(item, part))
  return read.every((item) => item !== undefined) ? { base, items: read } : undefined
}

/**
 * Checks a design, whatever a browser sends. It ends up as a drawing in the browsers of other users, so the answer is
 * always a new object with nothing in it but what was checked here. Returns nothing if anything is wrong.
 */
export function readDesign(value: unknown): Design | undefined {
  if (!isObject(value)) return
  const [front, spine, back] = (['front', 'spine', 'back'] as const).map((part) => readPart(value[part], part))
  const { font, label } = value
  if (!front || !spine || !back || typeof font !== 'string' || !fontById(font) || !isObject(label)) return
  const { x, y, s } = label
  if (!isWithin(x, limits.x) || !isWithin(y, limits.y) || !isWithin(s, limits.labelSize)) return
  return { front, spine, back, font, label: { x: rounded(x), y: rounded(y), s: rounded(s) } }
}
