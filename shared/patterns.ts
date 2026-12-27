// Random cover patterns. One design wraps around the whole book: back, spine and front are three windows onto the same
// drawing, so the pattern runs on across both edges of the spine, however thick it is.
//
// A pattern is a style, a colorway and a variant. Its id, for example "terrazzo-apricot-3", is all the app saves: the
// same id always gives the same drawing. New styles and colorways can be added at any time, but existing ids, and the
// code behind them, must stay as they are. The original is design/cover-patterns/patterns.js.
//
// No page code in here, as the backend draws the random pattern and the frontend shows it. The colors belong to the
// patterns, so they are here and not in colors.css.

type Colors = [string, string, string, string, string]

export interface Colorway {
  id: string
  name: string
  colors: Colors
}

interface Style {
  id: string
  name: string
  draw: (t: Toolbox) => string
}

export interface Pattern {
  id: string
  /** For users, for example "Apricot terrazzo". */
  name: string
  style: Style
  colorway: Colorway
  /** From 0 on. */
  variant: number
  /** The colors of the labels with the title: the ground, and what can be read best on it. */
  label: string
  ink: string
}

export type CoverPart = 'front' | 'spine' | 'back'

/** Measures of a cover in drawing units. The spine is as wide as the book is thick. */
export const coverHeight = 240
export const coverWidth = 160

/** Every style comes in 6 variants: 3 sizes, each in 2 arrangements. */
const variants = 6
const sizes = [1, 0.72, 1.4]

/* id, name, ground color, four colors on it */
export const colorways: Colorway[] = ([
  ['apricot', 'Apricot', '#FFE3C7', '#E4572E', '#17405C', '#F3A712', '#6F9A78'],
  ['harbor', 'Harbor', '#12344D', '#F2E8CF', '#F26B4E', '#6FB7C8', '#F4B942'],
  ['forest', 'Forest', '#173B2F', '#E9DCC0', '#D98E32', '#7FB08A', '#C8553D'],
  ['plum', 'Plum', '#3A1F3D', '#F6D8D2', '#E0607E', '#B69CFF', '#F2B34C'],
  ['mint', 'Mint', '#D3EFE2', '#0F5C55', '#F0715A', '#3FA796', '#F2B632'],
  ['cherry', 'Cherry', '#FBE9E7', '#B3122E', '#3C1420', '#EE7C8B', '#5C8D6B'],
  ['mustard', 'Mustard', '#E8AE2C', '#3B2417', '#FFF3D6', '#B8431F', '#1F5B5E'],
  ['lilac', 'Lilac', '#E5DBFA', '#5B3BB0', '#241A45', '#F08A6E', '#8F74E0'],
  ['midnight', 'Midnight', '#10132B', '#F5E6B8', '#7C8CF0', '#E86A92', '#4FC1B0'],
  ['terracotta', 'Terracotta', '#AD4526', '#FFEBD6', '#3E160F', '#F4AE62', '#143F40'],
  ['sage', 'Sage', '#C5D3BB', '#33503C', '#F7F2E3', '#A8573A', '#6D8E67'],
  ['bubblegum', 'Bubblegum', '#FFC2D6', '#C2185B', '#FFF6EC', '#5338A0', '#F77F3E'],
  ['ocean', 'Ocean', '#0B5B73', '#DDF3EE', '#F8C45C', '#5CC2C4', '#F07F66'],
  ['cocoa', 'Cocoa', '#3E2720', '#F3DFC6', '#C77B4A', '#E8B7A0', '#8BA888'],
  ['lemonade', 'Lemonade', '#FFF2A8', '#E2527A', '#2D6A8E', '#F5A524', '#55A07A'],
  ['ink', 'Ink', '#F4F1EA', '#16181D', '#6B7280', '#C9372C', '#A9AEB8'],
  ['charcoal', 'Charcoal', '#24262B', '#F1EDE4', '#9AA1AD', '#F26B3A', '#5E6673'],
  ['peacock', 'Peacock', '#0D4A4F', '#F4D58D', '#35B0AB', '#E9F5EC', '#E27D60'],
  ['rosewood', 'Rosewood', '#6E2236', '#FBE3D9', '#E99A8B', '#F2C078', '#2B0F1A'],
  ['sky', 'Sky', '#BFE1F6', '#1B4F8F', '#FFFFFF', '#F2644B', '#5A9FD4'],
  ['olive', 'Olive', '#5B6236', '#F5EDCB', '#DFA23A', '#2A2E17', '#B6C27C'],
  ['coral', 'Coral', '#FF7F66', '#FFF1E3', '#5A1C3C', '#FFC857', '#1E6E77'],
  ['lagoon', 'Lagoon', '#8FD9CF', '#0B3C49', '#FDF7E8', '#E9546B', '#1E8C8A'],
  ['blueberry', 'Blueberry', '#2B2D78', '#F7EEDC', '#8E9BFF', '#F78FB3', '#FFC94D'],
  ['sand', 'Sand', '#EAD9B8', '#7C4A2D', '#2F4B4F', '#D9803F', '#A79267'],
  ['raspberry', 'Raspberry', '#C22557', '#FFE4E9', '#3D0C28', '#FF9F80', '#FFD166'],
  ['meadow', 'Meadow', '#EEF4D0', '#3E7A3B', '#E0566F', '#F0A81E', '#5568B8'],
  ['violet', 'Violet', '#5A35B5', '#F3EBFF', '#FFB84D', '#FF7FA5', '#B69CFF'],
  ['espresso', 'Espresso', '#F0E1D0', '#4B2A1E', '#B96D42', '#8A9A83', '#D9A77F'],
  ['pine', 'Pine', '#DCE8E0', '#1C4A43', '#8C2F39', '#6AA38F', '#D9A441'],
  ['sunset', 'Sunset', '#4A1F55', '#FFD9A0', '#FF8552', '#E84A7F', '#A66BD4'],
  ['denim', 'Denim', '#2F5379', '#F6EFE2', '#F0B65A', '#9FC3E2', '#D9624A'],
  ['pistachio', 'Pistachio', '#BCD68A', '#54337A', '#FFFBEA', '#E8694A', '#4E8B4A'],
  ['copper', 'Copper', '#1E3B3A', '#F0C9A4', '#D9793F', '#83B8A8', '#F6EBDD'],
  ['peony', 'Peony', '#F3C0CD', '#8C2155', '#2E5E4E', '#E9748F', '#FFF8F2'],
  ['ember', 'Ember', '#1C1514', '#F9D9A8', '#F2542D', '#F5A300', '#9C3B26'],
] as [string, string, ...Colors][]).map(([id, name, ...colors]) => ({ id, name, colors }))

/* ---------- Tools for drawing ---------- */
const r1 = (v: number) => Math.round(v * 10) / 10
const tau = Math.PI * 2
type Point = [x: number, y: number]

/** An always equal "random" number from 0 to 1 for a place in the pattern. */
function hash(seed: number, i: number, j: number, k = 0): number {
  let h = seed ^ Math.imul(i | 0, 374761393) ^ Math.imul(j | 0, 668265263) ^ Math.imul(k | 0, 2147483647 ^ 0x5bd1e995)
  h = Math.imul(h ^ (h >>> 13), 1274126177); h = Math.imul(h ^ (h >>> 16), 2246822519); h ^= h >>> 13
  return (h >>> 0) / 4294967296
}
function seedOf(text: string): number { let h = 2166136261; for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h | 0; }
const mod = (a: number, n: number) => ((a % n) + n) % n
function light(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => { const v = parseInt(hex.slice(i, i + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }) as [number, number, number]
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
export function contrast(a: string, b: string): number { const [x, y] = [light(a), light(b)].sort((p, q) => q - p) as [number, number]; return (x + 0.05) / (y + 0.05); }
function hue(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number], top = Math.max(r, g, b), d = top - Math.min(r, g, b) || 1
  return mod(60 * (top === r ? (g - b) / d : top === g ? 2 + (b - r) / d : 4 + (r - g) / d), 360)
}
function mix(a: string, b: string, t: number): string { return '#' + [1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, '0')).join(''); }

const circle = (x: number, y: number, r: number, f: string) => `<circle cx="${r1(x)}" cy="${r1(y)}" r="${r1(r)}" fill="${f}"/>`
const ring = (x: number, y: number, r: number, s: string, w: number) => `<circle cx="${r1(x)}" cy="${r1(y)}" r="${r1(r)}" fill="none" stroke="${s}" stroke-width="${r1(w)}"/>`
const rect = (x: number, y: number, w: number, h: number, f: string) => `<path d="M${r1(x)} ${r1(y)}h${r1(w)}v${r1(h)}h${r1(-w)}z" fill="${f}"/>`
const path = (d: string, f: string) => `<path d="${d}" fill="${f}"/>`
const line = (d: string, s: string, w: number, cap = 'round') => `<path d="${d}" fill="none" stroke="${s}" stroke-width="${r1(w)}" stroke-linecap="${cap}" stroke-linejoin="round"/>`
const poly = (points: Point[]) => 'M' + points.map(([x, y]) => `${r1(x)} ${r1(y)}`).join('L') + 'z'
/* A small drawing around 0 0, put somewhere and turned */
const put = (x: number, y: number, angle: number, scale: number, inner: string) => `<g transform="translate(${r1(x)} ${r1(y)}) rotate(${Math.round(angle)}) scale(${Math.round(scale * 100) / 100})">${inner}</g>`
/* A leaf from 0 0 upwards */
const leaf = (l: number, w: number) => `M0 0C${r1(w)} ${r1(-l * 0.3)} ${r1(w * 0.8)} ${r1(-l * 0.75)} 0 ${r1(-l)}C${r1(-w * 0.8)} ${r1(-l * 0.75)} ${r1(-w)} ${r1(-l * 0.3)} 0 0z`

/*
 * What a style gets to draw with:
 *   c        the five colors, c[0] is the ground
 *   dark, pale   the darkest and the lightest of them
 *   k, m     the size of the pattern and its arrangement (0 or 1)
 *   x0, x1   the visible part, front the middle of the front cover
 *   at(i, j, n)      the fixed random number of a place
 *   ink(i, j, n)     a color for a place, never the ground
 *   cells(w, h, pad, draw)   draw(i, j, x, y) for every visible place of a grid
 *   toss(step, draw)         the same for loose motifs, moved a little out of line
 */
type Draw = (i: number, j: number, x: number, y: number) => string
type Toolbox = ReturnType<typeof toolbox>

function toolbox(style: Style, colorway: Colorway, variant: number, x0: number, x1: number, spine: number) {
  const seed = seedOf(`${style.id}-${variant}`), c = colorway.colors, order = [...c].sort((a, b) => light(a) - light(b)) as Colors
  const t = {
    c, dark: order[0], pale: order[4], k: sizes[variant % 3]!, m: variant < 3 ? 0 : 1, x0, x1, front: spine / 2 + coverWidth / 2,
    at: (i: number, j: number, n = 0) => hash(seed, i, j, n),
    ink: (i: number, j: number, n = 0) => c[1 + Math.floor(hash(seed, i, j, n + 77) * 4)]!,
    cells(w: number, h: number, pad: number, draw: Draw): string {
      let out = ''
      for (let j = Math.floor(-pad / h); j * h < coverHeight + pad; j++) for (let i = Math.floor((x0 - pad) / w) - 1; i * w < x1 + pad; i++) out += draw(i, j, i * w, j * h)
      return out
    },
    toss(step: number, draw: Draw, loose = 0.12): string {
      return t.cells(step, step * 0.88, step, (i, j, x, y) => draw(i, j, x + (mod(j, 2) ? step / 2 : 0) + (t.at(i, j, 1) - 0.5) * step * loose * 2, y + (t.at(i, j, 2) - 0.5) * step * loose * 2))
    },
    /* A line across the visible part: y for every x */
    across(step: number, f: (x: number) => number): string { let d = ''; for (let x = Math.floor(x0 / step) * step - step; x <= x1 + step; x += step) d += `${d ? 'L' : 'M'}${r1(x)} ${r1(f(x))}`; return d; },
    fillBelow(step: number, f: (x: number) => number): string { return t.across(step, f) + `L${r1(x1 + step * 2)} ${coverHeight + 9}L${r1(x0 - step * 2)} ${coverHeight + 9}z`; },
  }
  return t
}

/** A corner of a loop, and which way it is open. */
type Corner = [x: number, y: number, way: number]

/* ---------- The styles ---------- */
const styleList: [id: string, name: string, draw: Style['draw']][] = [
  ['terrazzo', 'Terrazzo', (t) => {
    const chip = (i: number, j: number, x: number, y: number, size: number) => { const n = 5 + Math.floor(t.at(i, j, 4) * 3), a = t.at(i, j, 5) * tau; return path(poly(Array.from({ length: n }, (_, p) => { const r = size * (0.62 + t.at(i, j, 10 + p) * 0.5); return [x + Math.cos(a + p * tau / n) * r, y + Math.sin(a + p * tau / n) * r * 0.8]; })), t.ink(i, j)); }
    let out = t.toss(24 * t.k, (i, j, x, y) => chip(i, j, x, y, (t.m ? 4 + t.at(i, j, 3) ** 2 * 11 : 5.5 + t.at(i, j, 3) * 4.5) * t.k), 0.28)
    if (t.m) out += t.toss(11 * t.k, (i, j, x, y) => t.at(i, j, 6) > 0.55 ? circle(x, y, (0.7 + t.at(i, j, 7)) * t.k, t.ink(i, j, 3)) : '', 0.4)
    return out
  }],
  ['ripples', 'Ripples', (t) => {
    const r = 22 * t.k
    return t.cells(r * 2, r / 2, r * 2, (i, j, x, y) => {
      const cx = x + (mod(j, 2) ? r : 0), s = t.m ? Math.floor(t.at(i, j) * 4) : mod(j, 4), a = t.c[1 + s]!, b = t.c[1 + mod(s + 1, 4)]!
      return circle(cx, y, r, t.c[0]) + circle(cx, y, r * 0.88, a) + circle(cx, y, r * 0.66, t.c[0]) + circle(cx, y, r * 0.52, t.m ? a : b) + circle(cx, y, r * 0.28, t.c[0])
    })
  }],
  ['stripes', 'Stripes', (t) => {
    const bands: [number, number, string][] = [], total = 74 * t.k; let at = 0
    for (let i = 0; at < total - 5 * t.k; i++) { const w = (i % 2 ? 2 + t.at(i, 0) * 4 : 4 + t.at(i, 0) * 13) * t.k; bands.push([at, w, t.c[1 + (Math.floor(i * 1.5) % 4)]!]); at += w + (2.5 + t.at(i, 1) * 6) * t.k; }
    const lean = t.m ? coverHeight * 0.7 : 0; let out = ''
    for (let i = Math.floor((t.x0 - lean) / at) - 1; i * at < t.x1 + at; i++) for (const [x, w, f] of bands) { const p = i * at + x; if (p + w + lean > t.x0 && p < t.x1) out += path(poly([[p + lean, 0], [p + w + lean, 0], [p + w, coverHeight], [p, coverHeight]]), f); }
    return out
  }],
  ['plaid', 'Plaid', (t) => {
    const s = 58 * t.k, sets: [number, number, number][] = t.m ? [[0, 15, 1], [20, 4, 2], [27, 1.5, 3], [40, 1.5, 4]] : [[0, 24, 1], [9, 6, 3], [34, 5, 2], [44, 5, 2], [55, 1.4, 4]]
    let out = ''
    for (const [p, w, f] of sets) {
      for (let y = p * t.k; y < coverHeight; y += s) out += `<path d="M${r1(t.x0)} ${r1(y)}H${r1(t.x1)}V${r1(y + w * t.k)}H${r1(t.x0)}z" fill="${t.c[f]}" opacity=".6"/>`
      for (let i = Math.floor(t.x0 / s) - 1; i * s < t.x1; i++) out += `<path d="M${r1(i * s + p * t.k)} 0h${r1(w * t.k)}V${coverHeight}h${r1(-w * t.k)}z" fill="${t.c[f]}" opacity=".6"/>`
    }
    return out
  }],
  ['herringbone', 'Herringbone', (t) => {
    const w = 17 * t.k, h = 9 * t.k
    return t.cells(w, h, w * 2, (i, j, x, y) => {
      const up = mod(i, 2) ? w * 0.75 : 0, down = w * 0.75 - up, s = t.m ? Math.floor(t.at(i, j) * 5) : mod(j, 5)
      return s ? path(poly([[x + 0.6, y + up], [x + w - 0.6, y + down], [x + w - 0.6, y + down + h - 1.4], [x + 0.6, y + up + h - 1.4]]), t.c[s]!) : ''
    })
  }],
  ['dots', 'Dots', (t) => {
    const s = 15 * t.k
    if (t.m) return t.cells(s * 2, s, s * 2, (i, j, x, y) => { const cx = x + (mod(j, 2) ? s : 0), a = t.ink(i, j), b = t.ink(i, j, 5), r = s * (0.45 + t.at(i, j, 3) * 0.4); return circle(cx, y, r, a) + (t.at(i, j, 4) > 0.45 ? circle(cx, y, r * 0.5, b === a ? t.c[0] : b) : ''); })
    return t.cells(s, s * 0.87, s, (i, j, x, y) => { const f = Math.min(1, Math.max(0, y / coverHeight)), r = s * (0.1 + 0.46 * f); return circle(x + (mod(j, 2) ? s / 2 : 0), y, r, t.c[mod(i + Math.floor(j / 2), 5) ? 1 : 2 + mod(i, 3)]!); })
  }],
  ['confetti', 'Confetti', (t) => t.toss((t.m ? 17 : 15) * t.k, (i, j, x, y) => {
    const a = t.at(i, j, 3) * tau, l = (t.m ? 2.5 + t.at(i, j, 4) * 3 : 4.5) * t.k, dx = Math.cos(a) * l, dy = Math.sin(a) * l, f = t.ink(i, j)
    if (t.m && t.at(i, j, 5) > 0.6) return t.at(i, j, 6) > 0.5 ? circle(x, y, 3.2 * t.k, f) : ring(x, y, 3.2 * t.k, f, 1.8 * t.k)
    return line(`M${r1(x - dx)} ${r1(y - dy)}L${r1(x + dx)} ${r1(y + dy)}`, f, (t.m ? 3.6 : 3) * t.k)
  }, 0.25)],
  ['loops', 'Loops', (t) => {
    const s = 34 * t.k, q = s / 2
    return t.cells(s, s, s, (i, j, x, y) => {
      const flip = t.at(i, j) > 0.5, f = t.m ? t.c[1] : t.ink(Math.floor(i / 2), Math.floor(j / 2)), corners: Corner[] = flip ? [[x, y, 0], [x + s, y + s, 2]] : [[x + s, y, 1], [x, y + s, 3]]
      const arc = ([a, b, n]: Corner, r: number) => { const [p, o] = ([[[r, 0], [0, r]], [[0, r], [-r, 0]], [[-r, 0], [0, -r]], [[0, -r], [r, 0]]] as [Point, Point][])[n]!; return `M${r1(a + p[0])} ${r1(b + p[1])}A${r1(r)} ${r1(r)} 0 0 1 ${r1(a + o[0])} ${r1(b + o[1])}`; }
      return corners.map((p) => t.m ? [0.62, 1, 1.38].map((r, n) => line(arc(p, q * r), t.c[[2, 1, 3][n]!]!, 3.4 * t.k, 'butt')).join('') : line(arc(p, q), f, 11 * t.k, 'butt') + line(arc(p, q), t.c[0], 2.4 * t.k, 'butt')).join('')
    })
  }],
  ['blocks', 'Building blocks', (t) => {
    const s = 40 * t.k
    return t.cells(s, s, s, (i, j, x, y) => {
      const g = Math.floor(t.at(i, j) * 5), f = t.c[(g + 1 + Math.floor(t.at(i, j, 1) * 4)) % 5]!, e = t.c[(g + 1 + Math.floor(t.at(i, j, 2) * 4)) % 5]!, turn = Math.floor(t.at(i, j, 3) * 4) * 90, h = s / 2, kind = Math.floor(t.at(i, j, 4) * (t.m ? 7 : 4))
      const shape = [
        () => path(`M${-h} ${-h}H${h}A${s} ${s} 0 0 1 ${-h} ${h}z`, f),
        () => path(`M${-h} ${-h}A${h} ${h} 0 0 0 ${h} ${-h}z`, f) + path(`M${-h} 0A${h} ${h} 0 0 0 ${h} 0z`, e),
        () => circle(0, 0, h, f) + circle(0, 0, h * 0.45, e),
        () => path(`M${-h} ${-h}H${h}L${-h} ${h}z`, f),
        () => [-0.75, -0.25, 0.25, 0.75].map((p) => rect(-h, p * h - h * 0.13, s, h * 0.26, f)).join(''),
        () => ([[-1, -1], [1, -1], [-1, 1], [1, 1]] as Point[]).map(([a, b]) => circle(a * h * 0.5, b * h * 0.5, h * 0.3, f)).join(''),
        () => path(`M${-h} ${h}A${h} ${h} 0 0 1 0 0A${h} ${h} 0 0 1 ${-h} ${-h}z`, f) + path(`M${h} ${h}A${h} ${h} 0 0 1 0 0A${h} ${h} 0 0 1 ${h} ${-h}z`, e),
      ][kind]!()
      return rect(x - 0.2, y - 0.2, s + 0.4, s + 0.4, t.c[g]!) + `<g transform="translate(${r1(x + h)} ${r1(y + h)}) rotate(${turn})">${shape}</g>`
    })
  }],
  ['mountains', 'Mountains', (t) => {
    const n = 5, sun = t.k * 24, near = (f: string) => { const d = Math.abs(hue(f) - hue(t.c[0])); return Math.min(d, 360 - d); }
    // the ridges fade from the ground into the color that is closest to it, so nothing turns muddy
    const front = t.c.slice(1).filter((f) => contrast(f, t.c[0]) > 2.4).sort((a, b) => near(a) - near(b))[0]!, rest = t.c.slice(1).filter((f) => f !== front && f !== t.pale), glow = rest[0]!, belt = rest[1] || t.pale
    const tones = [0.72, 0.5, 0.28, 0.12, 0].map((p) => mix(front, t.c[0], p))
    let out = circle(t.front + (t.at(1, 1) - 0.5) * 50, 66, sun, glow) + (t.m ? ring(t.front + (t.at(1, 1) - 0.5) * 50, 66, sun + 7, glow, 2) : '')
    for (let l = 0; l < n; l++) {
      const base = 98 + l * 31, w = (46 - l * 3) * t.k + 8
      const peak = (i: number) => t.at(i, l, 9) * 38 * (0.6 + t.k * 0.4)
      const y = t.m ? (x: number) => { const p = Math.floor(x / w), f = x / w - p, up = mod(p, 2); return base + 8 - (up ? 1 - f : f) * (14 + peak(Math.floor((p + 1) / 2)) * 1.1); }
        : (x: number) => base - 15 * Math.sin(x / (31 * t.k) + l * 2.1 + t.at(l, 3) * 6) - 9 * Math.sin(x / (13.7 * t.k) + l * 4.3) 
      out += path(t.fillBelow(t.m ? w : 5, y), l === 2 ? mix(belt, t.c[0], 0.1) : tones[l]!)
    }
    return out
  }],
  ['nightsky', 'Night sky', (t) => {
    const star = (x: number, y: number, r: number, f: string) => path(`M${r1(x)} ${r1(y - r)}Q${r1(x)} ${r1(y)} ${r1(x + r)} ${r1(y)}Q${r1(x)} ${r1(y)} ${r1(x)} ${r1(y + r)}Q${r1(x)} ${r1(y)} ${r1(x - r)} ${r1(y)}Q${r1(x)} ${r1(y)} ${r1(x)} ${r1(y - r)}z`, f)
    const sky = t.dark, glow = [...t.c].filter((c) => c !== sky).sort((a, b) => contrast(b, sky) - contrast(a, sky)) as Colors
    let out = rect(t.x0, 0, t.x1 - t.x0, coverHeight, sky)
    if (t.m) {
      const s = 46 * t.k, spot = (i: number, j: number): Point => [(i + 0.15 + t.at(i, j, 1) * 0.7) * s, (j + 0.15 + t.at(i, j, 2) * 0.7) * s]
      out += t.cells(s, s, s * 2, (i, j) => { const a = spot(i, j); let d = ''; if (t.at(i, j, 3) > 0.3) d += line(`M${a.map(r1).join(' ')}L${spot(i + 1, j).map(r1).join(' ')}`, glow[2], 0.9); if (t.at(i, j, 4) > 0.55) d += line(`M${a.map(r1).join(' ')}L${spot(i, j + 1).map(r1).join(' ')}`, glow[2], 0.9); return d; })
      out += t.cells(s, s, s * 2, (i, j) => { const [x, y] = spot(i, j); return t.at(i, j, 5) > 0.7 ? star(x, y, 9 * Math.sqrt(t.k), glow[0]) : circle(x, y, 2 + t.at(i, j, 6) * 1.6, glow[0]); })
    } else {
      out += t.toss(27 * t.k, (i, j, x, y) => { const p = t.at(i, j, 3); return p > 0.8 ? star(x, y, 9 * t.k, glow[1]) : p > 0.45 ? star(x, y, 5 * t.k, glow[0]) : circle(x, y, 1.3 * t.k, glow[p > 0.2 ? 0 : 2]); }, 0.3)
      const moon = (x: number, y: number, r: number) => circle(x, y, r + 5, sky) + circle(x, y, r, glow[0]) + circle(x + r * 0.42, y - r * 0.16, r * 0.84, sky)
      out += moon(t.front + 34, 46, 21) + moon(t.front - 2 * t.front - 30, 190, 15)
    }
    return out + t.toss(12, (i, j, x, y) => t.at(i, j, 8) > 0.6 ? circle(x, y, 0.6, glow[1]) : '', 0.4)
  }],
  ['sprigs', 'Sprigs', (t) => t.toss((t.m ? 40 : 46) * t.k, (i, j, x, y) => {
    const f = t.ink(i, j), g = t.ink(i, j, 9), a = t.at(i, j, 3) * 360
    if (t.m) return put(x, y, a, t.k, `<path d="${leaf(36, 15)}" transform="translate(0 18)" fill="${f}"/>` + line('M0 20V-10' + [10, 3, -4].map((p) => `M0 ${p}l6 -6M0 ${p}l-6 -6`).join(''), t.c[0], 1.3))
    const pairs = [14, 5, -4, -12].map((p, n) => `<path d="${leaf(13 - n * 1.6, 5)}" transform="translate(0 ${p}) rotate(58)"/><path d="${leaf(13 - n * 1.6, 5)}" transform="translate(0 ${p - 3}) rotate(-58)"/>`).join('')
    return put(x, y, a, t.k, `<g fill="${f}">${pairs}<path d="${leaf(11, 4.5)}" transform="translate(0 -15)"/></g>` + line('M0 23Q2 4 0 -16', f, 1.5) + (t.at(i, j, 6) > 0.6 && g !== f ? circle(13, 17, 2.4, g) + circle(-12, 20, 1.9, g) : ''))
  })],
  ['daisies', 'Daisies', (t) => {
    const flower = (n: number, l: number, w: number, f: string, mid: string, core: number) => Array.from({ length: n }, (_, p) => `<ellipse cy="${-l * 0.62}" rx="${w}" ry="${l * 0.46}" transform="rotate(${r1(p * 360 / n)})" fill="${f}"/>`).join('') + circle(0, 0, core, mid)
    const heads = t.c[0] === t.pale ? [t.c[1], t.c[2], t.c[3]] : [t.pale, t.pale, t.c[2] === t.pale ? t.c[3] : t.c[2]]
    let out = t.m ? '' : t.toss(38 * t.k, (i, j, x, y) => put(x + 19 * t.k, y + 6 * t.k, t.at(i, j, 7) * 360, t.k, `<path d="${leaf(12, 4.4)}" fill="${t.c[4]}"/><path d="${leaf(10, 4)}" transform="rotate(70)" fill="${t.c[4]}"/>`))
    out += t.toss((t.m ? 27 : 38) * t.k, (i, j, x, y) => {
      const f = heads[Math.floor(t.at(i, j, 4) * 3)]!, mid = [t.c[3], t.c[1], t.c[2]].find((c) => c !== f && contrast(c, f) > 1.4) || t.c[0]
      return put(x, y, t.at(i, j, 3) * 60, t.k * (t.m ? 0.7 + t.at(i, j, 5) * 0.35 : 0.85 + t.at(i, j, 5) * 0.3), t.m ? flower(5, 13, 5.6, f, mid, 3.8) : flower(11, 16, 2.9, f, mid, 4.8))
    }, 0.16)
    return out
  }],
  ['meadow', 'Wild meadow', (t) => {
    const s = 15 * t.k; let out = ''; const ground = mix(t.c[4], t.c[0], 0.35)
    out += path(t.fillBelow(6, (x) => 222 - 6 * Math.sin(x / 29) - 4 * Math.sin(x / 11)), ground)
    for (let layer = 0; layer < 2; layer++) for (let i = Math.floor((t.x0 - 40) / s); i * s < t.x1 + 40; i++) {
      const x = (i + layer / 2) * s + (t.at(i, layer, 1) - 0.5) * s * 0.6, top = (t.m ? 40 : 70) + t.at(i, layer, 2) * (t.m ? 150 : 110) + layer * 18, sway = (t.at(i, layer, 3) - 0.5) * 26, green = layer ? t.c[4] : mix(t.c[4], t.c[0], 0.3)
      const f = [t.c[1], t.c[2], t.c[3]][Math.floor(t.at(i, layer, 4) * 3)]!, kind = Math.floor(t.at(i, layer, 5) * 4), z = Math.sqrt(t.k), tx = x + sway
      out += line(`M${r1(x)} 244Q${r1(x)} ${r1((top + 244) / 2)} ${r1(tx)} ${r1(top)}`, green, 1.6 * z) + `<path d="${leaf(30 * z, 5 * z)}" transform="translate(${r1(x + sway * 0.1)} 214) rotate(${t.at(i, layer, 6) > 0.5 ? 24 : -24})" fill="${green}"/>`
      out += put(tx, top, sway, z, [
        () => [-56, -28, 0, 28, 56].map((a) => `<path d="${leaf(13, 4)}" transform="rotate(${a})" fill="${f}"/>`).join('') + circle(0, 0, 3, green),
        () => Array.from({ length: 7 }, (_, n) => circle(n % 2 ? 2.6 : -2.6, n * 4.6 - 8, 2.9, f)).join(''),
        () => Array.from({ length: 8 }, (_, n) => `<ellipse cy="-6.4" rx="2.8" ry="5" transform="rotate(${n * 45})" fill="${f}"/>`).join('') + circle(0, 0, 3.2, f === t.c[3] ? t.c[1] : t.c[3]),
        () => [-60, -30, 0, 30, 60].map((a) => { const u = a / 57.3; return line(`M0 6L${r1(Math.sin(u) * 13)} ${r1(6 - Math.cos(u) * 14)}`, green, 1) + circle(Math.sin(u) * 13, 6 - Math.cos(u) * 14, 2.7, f); }).join(''),
      ][kind]!())
    }
    return out
  }],
  ['arches', 'Arches', (t) => {
    const w = 40 * t.k, h = 34 * t.k
    return t.cells(w, h, w * 2, (i, j, x, y) => {
      const cx = x + (mod(j, 2) ? w / 2 : 0), turn = t.m && mod(i + j, 2), s = t.m ? 0 : Math.floor(t.at(i, j) * 4)
      const arch = (p: number, f: string) => { const r = w * 0.46 * p, b = h * 0.44; return path(`M${r1(-r)} ${r1(b)}V${r1(b - h * 0.42)}A${r1(r)} ${r1(r)} 0 0 1 ${r1(r)} ${r1(b - h * 0.42)}V${r1(b)}z`, f); }
      return `<g transform="translate(${r1(cx)} ${r1(y)})${turn ? ' rotate(180)' : ''}">${arch(1, t.c[1 + s]!)}${arch(0.76, t.c[1 + (s + 1) % 4]!)}${arch(0.52, t.c[1 + (s + 2) % 4]!)}${arch(0.27, t.c[0])}</g>`
    })
  }],
  ['zigzag', 'Zigzag', (t) => {
    let y = -46 * t.k, out = ''; const w = 17 * t.k, amp = 15 * t.k
    for (let n = 0; y < coverHeight + amp * 2; n++) {
      const high = (n % 3 === 1 ? 4 : 11 + t.at(n, 0) * 7) * t.k, top = y, f = (x: number) => { const u = x / w; return top + (t.m ? Math.sin(u * Math.PI / 1.6) * amp * 0.7 : Math.abs(mod(u, 2) - 1) * amp); }
      if (n % 4 !== 3) { const up = t.across(t.m ? 4 : w, f), down = up.slice(1).split('L').map((p) => p.split(' ').map(Number)).reverse().map(([a, b]) => `L${a} ${r1(b! + high)}`).join(''); out += path(up + down + 'z', t.c[1 + (n + Math.floor(n / 4)) % 4]!); }
      y += high + (n % 4 === 3 ? 0 : 2.4 * t.k)
    }
    return out
  }],
  ['argyle', 'Argyle', (t) => {
    const w = 38 * t.k, h = 56 * t.k, gem = (x: number, y: number, p: number, f: string) => path(poly([[x, y - h / 2 * p], [x + w / 2 * p, y], [x, y + h / 2 * p], [x - w / 2 * p, y]]), f)
    if (t.m) return t.cells(w, h / 2, h, (i, j, x, y) => { const cx = x + (mod(j, 2) ? w / 2 : 0), s = Math.floor(t.at(i, j) * 5); return (s ? gem(cx, y, 1, t.c[s]!) : '') + gem(cx, y, 0.4, t.c[(s + 2) % 5]!); })
    return t.cells(w, h, h, (i, j, x, y) => gem(x, y, 1, t.c[1 + mod(i + j, 2)]!) + gem(x + w / 2, y + h / 2, 1, mod(i, 2) ? t.c[0] : t.c[4]))
      + t.cells(w, h, h * 1.5, (i, j, x, y) => `<path d="M${r1(x - w / 2)} ${r1(y - h / 2)}l${r1(w)} ${r1(h)}m0 ${r1(-h)}l${r1(-w)} ${r1(h)}" stroke="${t.c[3]}" stroke-width="${r1(1.4 * t.k)}" stroke-dasharray="${r1(5 * t.k)} ${r1(3 * t.k)}" fill="none"/>`)
  }],
  ['agate', 'Agate', (t) => {
    const gap = 9 * t.k; let out = ''
    for (let n = 0, y = -50; y < coverHeight + 50; n++, y += gap * (0.55 + t.at(n, 0) * 0.9)) {
      const top = y, bend = (x: number) => top + 21 * Math.sin(x / 47 + top / 61) + 11 * Math.sin(x / 21 - top / 37 + 2) + 4 * Math.sin(x / 9.3 + top / 19)
      out += t.m ? line(t.across(5, bend), t.c[1 + (n * 3 + Math.floor(n / 3)) % 4]!, (1.4 + t.at(n, 1) * 3) * Math.sqrt(t.k)) : path(t.fillBelow(5, bend), n % 5 === 4 ? t.c[0] : mix(t.c[1 + Math.floor(n / 5) % 4]!, t.c[0], (n % 5) * 0.2))
    }
    return out
  }],
  ['brush', 'Brush strokes', (t) => {
    if (t.m) return t.cells(12 * t.k, 25 * t.k, 30, (i, j, x, y) => { const u = x + (t.at(i, j, 1) - 0.5) * 5 * t.k, v = y + (mod(i, 2) ? 12 * t.k : 0) + (t.at(i, j, 2) - 0.5) * 6 * t.k, l = (15 + t.at(i, j, 3) * 7) * t.k, b = (t.at(i, j, 4) - 0.5) * 7; return line(`M${r1(u)} ${r1(v)}q${r1(b)} ${r1(l / 2)} ${r1(b * 0.4)} ${r1(l)}`, t.ink(i, j), (6 + t.at(i, j, 5) * 3) * t.k); })
    return t.cells(92 * t.k, 21 * t.k, 100, (i, j, x, y) => {
      const u = x + mod(j * 0.37, 1) * 92 * t.k + t.at(i, j, 1) * 14, l = (56 + t.at(i, j, 2) * 26) * t.k, f = t.ink(i, j); let d = ''
      for (let n = 0; n < 6; n++) { const yy = y + (n * 2.7 - 6) * t.k; d += `M${r1(u + t.at(i, j, 20 + n) * 9 * t.k)} ${r1(yy)}q${r1(l / 2)} ${r1((t.at(i, j, 3) - 0.5) * 8)} ${r1(l - t.at(i, j, 30 + n) * 15 * t.k)} 0`; }
      return line(d, f, 2.9 * t.k)
    })
  }],
  ['party', 'Party shapes', (t) => t.toss((t.m ? 32 : 37) * t.k, (i, j, x, y) => {
    const f = t.ink(i, j), g = t.ink(i, j, 4), kind = t.m ? [0, 3, 0, 5][Math.floor(t.at(i, j, 4) * 4)]! : Math.floor(t.at(i, j, 4) * 6)
    return put(x, y, t.at(i, j, 3) * 360, t.k, [
      () => line('M-15 0q3.75 -10 7.5 0t7.5 0t7.5 0t7.5 0', f, 4),
      () => path('M0 -10L10 8H-10z', f),
      () => line('M0 -9L9 7H-9z', f, 3.2),
      () => path('M-11 4A11 11 0 0 1 11 4z', f) + (g !== f ? line('M-11 8H11', g, 2.4) : ''),
      () => ([[-6, -6], [0, -6], [6, -6], [-6, 0], [0, 0], [6, 0], [-6, 6], [0, 6], [6, 6]] as Point[]).map(([a, b]) => circle(a, b, 1.7, f)).join(''),
      () => line('M0 -8V8M-8 0H8', f, 4.4),
    ][kind]!())
  }, 0.14)],
  ['tiles', 'Painted tiles', (t) => {
    const s = 48 * t.k, h = 24
    return t.cells(s, s, s, (i, j, x, y) => {
      const second = t.m && mod(i + j, 2), q = [0, 90, 180, 270], [a, b, d] = second ? [t.c[2], t.c[1], t.c[4]] : [t.c[1], t.c[2], t.c[3]]
      const motif = second
        ? circle(0, 0, 17, a) + circle(0, 0, 12.5, t.c[0]) + q.map((r) => `<g transform="rotate(${r})"><path d="${leaf(12, 5)}" fill="${b}"/><path d="M-24 -24H-9A15 15 0 0 1 -24 -9z" fill="${d}"/></g>`).join('')
        : q.map((r) => `<g transform="rotate(${r})"><path d="${leaf(21, 7.5)}" fill="${a}"/><path d="${leaf(11, 3)}" transform="translate(0 -4)" fill="${t.c[0]}"/><path d="${leaf(20, 5)}" transform="rotate(45)" fill="${b}"/><path d="M-24 -24H-12A12 12 0 0 1 -24 -12z" fill="${d}"/><path d="M-24 -24H-18.500A5.500 5.500 0 0 1 -24 -18.500z" fill="${t.c[0]}"/></g>`).join('') + circle(0, 0, 4, d)
      return `<g transform="translate(${r1(x + s / 2)} ${r1(y + s / 2)}) scale(${r1(t.k * 10) / 10})">${second ? rect(-h, -h, 48, 48, t.c[0]) : ''}${motif}<path d="M-24 -24H24V24H-24z" fill="none" stroke="${t.c[4]}" stroke-width=".8"/></g>`
    })
  }],
  ['fans', 'Fans', (t) => {
    if (t.m) {
      const n = Math.round(30 / t.k) * 2, cx = t.front, cy = 176; let out = ''
      for (let i = 0; i < n; i++) if (i % 2) { const a = i * tau / n, b = (i + 1) * tau / n; out += path(poly([[cx, cy], [cx + Math.cos(a) * 640, cy + Math.sin(a) * 640], [cx + Math.cos(b) * 640, cy + Math.sin(b) * 640]]), t.c[1 + ((i - 1) / 2) % 2]!); }
      return out + circle(cx, cy, 40, t.c[0]) + circle(cx, cy, 34, t.c[3]) + circle(cx, cy, 24, t.c[0]) + circle(cx, cy, 18, t.c[4])
    }
    const r = 27 * t.k
    return t.cells(r * 2, r * 0.9, r * 2, (i, j, x, y) => {
      const cx = x + (mod(j, 2) ? r : 0), f = t.c[1 + mod(j, 3)]!; let rays = ''
      for (let a = -80; a <= 80; a += 20) rays += `M${r1(cx + Math.sin(a / 57.3) * r * 0.3)} ${r1(y + r - Math.cos(a / 57.3) * r * 0.3)}L${r1(cx + Math.sin(a / 57.3) * r * 0.84)} ${r1(y + r - Math.cos(a / 57.3) * r * 0.84)}`
      return circle(cx, y + r, r, t.c[0]) + circle(cx, y + r, r * 0.94, f) + line(rays, t.c[0], 2 * t.k) + circle(cx, y + r, r * 0.24, t.c[4])
    })
  }],
  ['cubes', 'Cubes', (t) => {
    const s = 20 * t.k, w = s * 0.866
    return t.cells(w * 2, s * 1.5, s * 3, (i, j, x, y) => {
      const cx = x + (mod(j, 2) ? w : 0), f = t.m ? t.ink(i, j) : t.c[1 + mod(j, 2)]!, g = t.m ? f : t.c[3 + mod(j, 2)]!
      const top = poly([[cx, y - s], [cx + w, y - s / 2], [cx, y], [cx - w, y - s / 2]]), left = poly([[cx - w, y - s / 2], [cx, y], [cx, y + s], [cx - w, y + s / 2]]), right = poly([[cx + w, y - s / 2], [cx, y], [cx, y + s], [cx + w, y + s / 2]])
      return path(top, t.m ? mix(f, '#FFFFFF', 0.45) : t.c[0]) + path(left, f) + path(right, t.m ? mix(f, '#000000', 0.38) : g)
    })
  }],
  ['knit', 'Knitted', (t) => {
    const k = 0.75 + t.k * 0.35, w = 9 * k, h = 7.6 * k, d: Record<string, string> = {}
    const maps = t.m ? ['0000000000', '0011001100', '0111111110', '0111111110', '0011111100', '0001111000', '0000110000', '0000000000', '2020202020', '0202020202', '0000000000', '3333333333']
      : ['1000000001', '1100000011', '0110000110', '0011001100', '0001111000', '0000110000', '0000000000', '2222222222', '0303030303', '3030303030', '2222222222', '0000000000']
    t.cells(w, h, h * 2, (i, j, x, y) => { const f = t.c[Number(maps[mod(j, 12)]![mod(i, 10)])]!; d[f] = (d[f] || '') + `M${r1(x + w * 0.5)} ${r1(y + h)}l${r1(-w * 0.44)} ${r1(-h * 0.62)}v${r1(-h * 0.72)}l${r1(w * 0.44)} ${r1(h * 0.62)}l${r1(w * 0.44)} ${r1(-h * 0.62)}v${r1(h * 0.72)}z`; return ''; })
    return rect(t.x0, 0, t.x1 - t.x0, coverHeight, mix(t.c[0], '#000000', 0.32)) + Object.entries(d).map(([f, p]) => path(p, f)).join('')
  }],
  ['cutouts', 'Paper cutouts', (t) => {
    const s = 60 * t.k; let out = ''
    if (t.m) out += t.cells(s, s * 1.2, s, (i, j, x, y) => rect(x, y, s + 0.3, s * 1.2 + 0.3, t.c[mod(i + j * 2, 5)]!))
    return out + t.cells(s, s * 1.2, s, (i, j, x, y) => {
      const f = t.m ? t.c[mod(i + j * 2 + 1 + Math.floor(t.at(i, j) * 4), 5)]! : t.ink(i, j), n = 3 + Math.floor(t.at(i, j, 1) * 2); let d = 'M0 27Q3 0 0 -25'
      for (let p = 0; p < n; p++) { const v = 18 - p * (38 / n), l = 17 - p * 2.6; d += `M0 ${r1(v)}Q${r1(l * 0.7)} ${r1(v)} ${r1(l)} ${r1(v - 11)}M0 ${r1(v - 5)}Q${r1(-l * 0.7)} ${r1(v - 5)} ${r1(-l)} ${r1(v - 16)}`; }
      return put(x + s / 2, y + s * 0.6 + (!t.m && mod(i, 2) ? s * 0.55 : 0), (t.at(i, j, 2) - 0.5) * (t.m ? 30 : 100), t.k * 0.98, line(d, f, n > 3 ? 5.6 : 8))
    })
  }],
  ['citrus', 'Citrus', (t) => {
    const slice = (r: number, f: string, inner: string, half: boolean) => { const n = half ? 5 : 9, span = half ? 180 : 360; return (half ? path(`M${-r} 0A${r} ${r} 0 0 1 ${r} 0z`, f) + path(`M${r1(-r * 0.86)} 0A${r1(r * 0.86)} ${r1(r * 0.86)} 0 0 1 ${r1(r * 0.86)} 0z`, inner) : circle(0, 0, r, f) + circle(0, 0, r * 0.86, inner))
      + Array.from({ length: n }, (_, p) => { const a = ((p + 0.12) * span / n - (half ? 180 : 0)) / 57.3, b = ((p + 0.88) * span / n - (half ? 180 : 0)) / 57.3, m = (a + b) / 2, q = r * 0.77, o = r * 0.12; return path(`M${r1(Math.cos(m) * o)} ${r1(Math.sin(m) * o)}L${r1(Math.cos(a) * q)} ${r1(Math.sin(a) * q)}A${r1(q)} ${r1(q)} 0 0 1 ${r1(Math.cos(b) * q)} ${r1(Math.sin(b) * q)}z`, f); }).join(''); }
    const fruits = [t.c[1], t.c[2], t.c[3], t.c[4]].filter((c) => c !== t.pale), inner = t.pale
    return t.toss(45 * t.k, (i, j, x, y) => {
      const f = fruits[Math.floor(t.at(i, j, 4) * fruits.length)]!, g = t.c[4] === t.c[0] ? t.c[1] : t.c[4]
      const leaves = put(x + 23 * t.k, y + 7 * t.k, t.at(i, j, 5) * 360, t.k, `<path d="${leaf(15, 6)}" fill="${g}"/><path d="${leaf(12, 5)}" transform="rotate(82)" fill="${g}"/>`)
      return leaves + put(x, y, t.at(i, j, 3) * 360, t.k, t.m && t.at(i, j, 6) > 0.45 ? `<g transform="translate(0 7)">${slice(18, f, inner, true)}</g>` : slice(16.5, f, inner, false))
    }, 0.08)
  }],
  ['mushrooms', 'Mushrooms', (t) => t.toss((t.m ? 42 : 40) * t.k, (i, j, x, y) => {
    const caps = [t.c[1], t.c[2], t.c[3], t.c[4]].filter((c) => c !== t.pale), f = caps[Math.floor(t.at(i, j, 4) * caps.length)]!, stem = t.c[0] === t.pale ? mix(t.pale, t.dark, 0.2) : t.pale, spot = t.pale
    const one = `<path d="M-4.500 -1C-3 7 -6 13 -5 16Q0 19 5 16C6 13 3 7 4.500 -1z" fill="${stem}"/>` + path('M-15 1C-15 -12 -7 -17 0 -17S15 -12 15 1Q0 5 -15 1z', f) + circle(-6, -6, 2.7, spot) + circle(3, -11, 2.2, spot) + circle(8, -3.5, 2.5, spot) + circle(0.5, -2, 1.5, spot)
    const tall = `<path d="M-2.500 -4C-1 6 -4 13 -3 18Q0 20 3 18C3 13 1 6 2.500 -4z" fill="${stem}"/>` + path('M-9 0C-8 -11 -3 -20 0 -20S8 -11 9 0Q0 4 -9 0z', f) + line('M-3 0Q-2 -8 0 -14M3 0Q2 -8 0 -14', spot, 0.9)
    return put(x, y, (t.at(i, j, 3) - 0.5) * (t.m ? 300 : 34), t.k * (0.85 + t.at(i, j, 5) * 0.25), t.at(i, j, 6) > 0.62 ? tall : one)
  }, 0.1)],
  ['fish', 'School of fish', (t) => {
    const w = 44 * t.k, h = 21 * t.k
    return t.cells(w, h, w * 2, (i, j, x, y) => {
      const f = t.ink(i, j), g = t.ink(i, j, 3), way = t.m && mod(j, 2) ? -1 : 1, u = x + mod(j * 0.41, 1) * w, wave = Math.sin(u / 40 + j) * 4 * t.k, stripe = g === f ? t.c[0] : g
      return `<g transform="translate(${r1(u)} ${r1(y + wave)}) scale(${r1(way * t.k * 10) / 10} ${r1(t.k * 10) / 10})">${path('M17 0C10 -9.500 -4 -8 -10 -1.500L-18 -7.500Q-15 0 -18 7.500L-10 1.500C-4 8 10 9.500 17 0z', f)}${t.at(i, j, 5) > 0.4 ? line('M-3 -4.500Q0 0 -3 4.500M2 -6Q5 0 2 6', stripe, 1.9) : line('M6 -5Q3 0 6 5', stripe, 1.6)}${circle(11.5, -1.6, 1.5, t.c[0])}</g>`
    })
  }],
]
const styles: Style[] = styleList.map(([id, name, draw]) => ({ id, name, draw }))

/* ---------- What the app uses ---------- */
/** How many patterns there are. */
export const patternCount = styles.length * colorways.length * variants

/** The id at a place in the list, which only helps with counting. */
function idAt(n: number): string {
  const variant = n % variants, rest = (n - variant) / variants, colorway = colorways[rest % colorways.length], style = styles[Math.floor(rest / colorways.length)]
  return `${style!.id}-${colorway!.id}-${variant + 1}`
}

/** The pattern with an id like "terrazzo-apricot-3", or nothing if there is none. */
export function patternById(id: string): Pattern | undefined {
  const [s, c, v] = id.split('-'), style = styles.find((x) => x.id === s), colorway = colorways.find((x) => x.id === c), variant = Number(v) - 1
  return style && colorway && variant >= 0 && variant < variants && Number.isInteger(variant) ? describe(style, colorway, variant) : undefined
}

function describe(style: Style, colorway: Colorway, variant: number): Pattern {
  const [ground, ...others] = colorway.colors, ink = others.sort((a, b) => contrast(b, ground) - contrast(a, ground))[0]!
  return { id: `${style.id}-${colorway.id}-${variant + 1}`, name: `${colorway.name} ${style.name.toLowerCase()}`, style, colorway, variant, label: ground, ink }
}

/** A random pattern that the user does not have yet, or nothing if they have all of them. */
export function unbox(owned: Iterable<string>, random: () => number): Pattern | undefined {
  const known = new Set(owned)
  const left = Array.from({ length: patternCount }, (_, n) => idAt(n)).filter((id) => !known.has(id))
  return left.length ? patternById(left[Math.floor(random() * left.length)]!) : undefined
}

/**
 * One part of the drawing as an SVG text. `spine` is how thick the book is in drawing units, so its thickness divided
 * by its height, multiplied by coverHeight. With another `width`, the front and the back show more or less of the
 * drawing at their outer edge, for books that are wider or narrower than the usual 2 to 3.
 */
export function coverSvg(pattern: Pattern, part: CoverPart, spine: number, width = coverWidth): string {
  const half = spine / 2
  const [x0, x1] = part === 'front' ? [half, half + width] : part === 'back' ? [-half - width, -half] : [-half, half]
  const { style, colorway, variant } = pattern
  const ground = rect(x0, 0, x1 - x0, coverHeight, colorway.colors[0])
  const drawing = style.draw(toolbox(style, colorway, variant, x0, x1, spine))
  const viewBox = `${r1(x0)} 0 ${r1(x1 - x0)} ${coverHeight}`
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" preserveAspectRatio="none">${ground}${drawing}</svg>`
}
