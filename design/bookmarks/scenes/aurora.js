// Clear ice over the night sky of the north. Its top has broken into crystals, and snow lies at its foot.
// Below them, a cut crystal sits in the silver frame, for the number of the page.
import { Sheet, blend, clamp, color, cover, dice, distance, fbm, field, noise, range, step, times } from '../kit.js'
import { bead } from '../parts.js'

const silver = color('#d5deea')
const body = 'M8 58L30 50L52 58V240L43 257H17L8 240Z'
/** The crystals: the middle of the foot, the tip, half of the width. */
const CRYSTALS = [[[13, 64], [5, 31], 5], [[47, 64], [56, 27], 5.5], [[20, 66], [15, 14], 7], [[41, 66], [45, 12], 7], [[30, 72], [30, 1.500], 9.5]]

export default function draw() {
  const sheet = new Sheet(body, 3)
  const { edge } = sheet, say = dice(53)
  sheet.lay(field(1), (x, y) => sky(x, y))
  // Stars, and hills with trees at the bottom
  sheet.lay(cover((c) => { for (const _ of range(170)) { c.globalAlpha = say(0.35, 1); c.beginPath(); c.arc(say(8, 52), say(62, 205), 0.12 + 0.42 * say() ** 4, 0, 7); c.fill() } }), { color: color('#eaf4ff'), shine: 0.9 })
  const back = (x) => 206 - 15 * Math.max(0, 1 - Math.abs(x - 22) / 15) - 21 * Math.max(0, 1 - Math.abs(x - 41) / 19) + 5 * fbm(x / 2.6, 1)
  sheet.lay(cover((c) => { c.beginPath(); c.moveTo(0, 260); for (let x = 0; x <= 60; x += 0.2) c.lineTo(x, back(x)); c.lineTo(60, 260); c.fill() }), (x, y) => {
    const lit = step(0.4, 0.6, fbm(x / 1.6 + y / 3, y / 5 - x / 6) + 0.16 * step(9, 0, y - back(x)))
    return { color: blend(color('#1b3a58'), color('#a9d6e2'), lit * step(224, 200, y)), shine: 0.12 }
  })
  const snow = (x) => 226 + 4 * Math.sin(x / 9 + 1) + 2 * fbm(x / 7, 4)
  const trees = range(34).map(() => [say(7, 53), say(-2, 12), say(8, 17)]).sort((a, b) => a[1] - b[1])
  sheet.lay(cover((c) => { c.beginPath(); c.moveTo(0, 260); for (let x = 0; x <= 60; x += 0.3) c.lineTo(x, snow(x)); c.lineTo(60, 260); c.fill() }), (x, y) => ({ raise: 0.9 * step(0, 3, y - snow(x)), color: blend(color('#cfe6f0'), color('#7da8c8'), clamp((y - snow(x)) / 34 + 0.4 * (fbm(x / 5, y / 3) - 0.5))), rough: 0.4, shine: 0.05 }))
  for (const [x, down, high] of trees) {
    const y = snow(x) + down + 2
    sheet.stamp({ x, y: y - high / 2, reach: high * 0.6 }, (u, v) => {
      const t = (v + high / 2) / high, tier = (t * 6) % 1, h = high * 0.24 * t * (0.55 + 0.55 * tier) * (0.9 + 0.25 * noise(v * 3 + x, u > 0 ? 1 : 3))
      if (t < 0 || t > 1 || Math.abs(u) > h) return
      const white = step(0.42, 0.2, tier) * step(0.3, 0.6, noise(u * 2 + x, v * 2))
      return { cover: (h - Math.abs(u)) * 8, raise: 0.35, color: blend(times(color('#12343a'), 0.6 + 0.6 * noise(u * 3, v * 3)), color('#d6ecf4'), white * 0.8), rough: 0.5, shine: 0.02 }
    })
  }
  // Polished like glass, with small bubbles in it and a frame of silver
  for (let i = 0; i < edge.length; i++) if (edge[i] > 0) {
    sheet.rough[i] = Math.min(sheet.rough[i], 0.1)
    if (edge[i] < 2.2) sheet.set(i, clamp((2.2 - edge[i]) * 8), { height: 3.2 + 1.1 * Math.sqrt(clamp(1 - ((edge[i] - 1.05) / 1.2) ** 2)), color: silver, metal: 1, rough: 0.22, shine: 0 })
  }
  gem(sheet)
  sheet.watch()
  CRYSTALS.forEach((one, k) => crystal(sheet, ...one, 3 + k * 1.3, k * 17 + 5))
  // Splinters at their foot
  for (const k of range(17)) {
    const x = 6.5 + (k * 47) / 16, lean = (x - 30) / 30
    crystal(sheet, [x, 71 + 3 * Math.cos(lean * 1.6) + say(-1, 1)], [x + lean * 7 + say(-2, 2), 71 - say(6, 13)], say(1.7, 3), 6 + say(0, 3), k * 7 + 90)
  }
  sheet.cut(sheet.outline)
  return sheet.maps()
}
/** Its edges are cut, and its flat front is frosted. */
function gem(sheet) {
  const shape = cover((c) => { c.globalAlpha = 1; c.fill(new Path2D('M7.500 103L15.500 88H44.500L52.500 103L44.500 118H15.500Z')) }), d = distance(shape)
  sheet.lay(shape, (x, y, i) => {
    if (d[i] < 1.7) return { height: 3.3 + 1.3 * bead(d[i], 1.7), color: silver, metal: 1, rough: 0.2, shine: 0 }
    const cut = clamp((d[i] - 1.7) / 3.2), deep = fbm(x / 9 + 4, y / 6), ridge = cut < 1 ? clamp(1 - (1 - cut) / 0.12) : 0
    // Each side of the cut has a light of its own
    const side = Math.floor(((Math.atan2(y - 103, (x - 30) * 0.55) + Math.PI) / (Math.PI * 2)) * 6 + 0.5) % 6
    const ice = cut < 1 ? blend(color('#4f9fd0'), color('#d9f5fc'), [0.35, 0.85, 1, 0.6, 0.25, 0.15][side] + 0.4 * (deep - 0.5)) : blend(color('#b9e2ef'), color('#f1fcff'), clamp(1.3 * deep - 0.05))
    return { height: 3.4 + 2.2 * cut, color: blend(ice, color('#ffffff'), 0.7 * ridge), metal: 0, rough: cut < 1 ? 0.07 : 0.4, shine: 0.14 }
  })
}
/** Curtains of light, bright at their lower edge. */
function sky(x, y) {
  let c = blend(blend(color('#0a1638'), color('#0b2a4c'), step(60, 210, y)), color('#1a1040'), 0.6 * step(110, 60, y))
  let shine = 0.35
  for (const [y0, swing, phase, long, low, high, power] of [
    [116, 13, 0.4, 62, '#38f0a4', '#7a4be8', 0.95], [150, 11, 2.2, 66, '#4df7c0', '#3f7cf0', 0.8], [188, 9, 4.1, 70, '#7dffb0', '#c04be0', 1],
  ]) {
    const foot = y0 + swing * Math.sin(x / 9.5 + phase) + 4 * Math.sin(x / 4.1 + phase * 3), up = (foot - y) / long
    if (up < -0.08 || up > 1) continue
    const ray = 0.45 + 0.75 * noise(x * 0.9 + 3 * Math.sin(x / 9.5 + phase), phase * 5) * (0.75 + 0.5 * noise(x * 3.1, phase))
    const strong = power * ray * step(-0.07, 0.03, up) * (1 - up) ** 1.5
    const light = blend(color(low), color(high), step(0.12, 0.75, up))
    c = [0, 1, 2].map((i) => c[i] + light[i] * strong)
    shine += 0.5 * strong
  }
  return { color: c.map((v) => Math.min(1, v)), shine: Math.min(0.9, shine), metal: 0, rough: 0.08, height: 3 }
}
/** A six-sided crystal that ends in a point: each face is flat, and what is behind it looks broken. */
function crystal(sheet, [x0, y0], [x1, y1], wide, at, seed) {
  const long = Math.hypot(x1 - x0, y1 - y0), turn = (Math.atan2(x1 - x0, y0 - y1) * 180) / Math.PI
  sheet.stamp({ x: x0, y: y0, turn, reach: long + 1 }, (u, v) => {
    const t = -v, cut = long - wide * 1.15
    if (t < 0) return
    const lean = 0.18 * wide, a = u + lean * 0.2
    // Three faces along it, and three at the tip
    const faces = [[0, 0, wide * 0.82, 0], [-0.95, 0, wide * 0.95, 1], [0.95, 0, wide * 0.95, 2], [-1.05, -0.52, wide * 0.95 + cut * 0.52, 3], [1.05, -0.52, wide * 0.95 + cut * 0.52, 4], [0.12, -0.72, wide * 0.8 + cut * 0.72, 5]]
    let high = 1e9, face = 0, second = 1e9
    for (const [fx, fy, from, id] of faces) { const h = from + (fx < 0 ? -fx * a : -fx * a) + fy * t; if (h < high) { second = high; high = h; face = id } else second = Math.min(second, h) }
    if (high < 0) return
    const ridge = clamp(1 - (second - high) / 0.35), deep = fbm(u / 3.2 + seed + face * 13, t / 9 + face * 7), crack = clamp(1 - Math.abs(noise(u / 2.6 + t / 5 + face * 5, t / 7 + seed) - 0.5) * 30)
    const blue = blend(blend(color('#2f6fae'), color('#bfeaf7'), clamp([0.55, 0.85, 0.2, 0.95, 0.35, 0.7][face] + 0.9 * (deep - 0.5))), color('#7d6be0'), 0.45 * step(0.45, 0.75, fbm(u / 5 + seed, t / 12 + face)))
    return { cover: high * 4, height: at + high * 0.85, color: blend(blue, color('#f2fcff'), clamp(0.8 * ridge + 0.22 * crack + 0.5 * step(long * 0.5, 0, t) * (deep > 0.45 ? 1 : 0.6))), metal: 0, rough: 0.06, shine: 0.16 }
  })
}
