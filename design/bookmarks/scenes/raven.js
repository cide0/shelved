// A raven: black feathers with a blue and violet sheen, and a large moonstone in silver, for the number of the page.
import { Sheet, blend, blur, clamp, color, cover, dice, distance, fbm, field, mix, noise, range, step, stroke, times } from '../kit.js'
import { bead, feather, inOval } from '../parts.js'

const silver = color('#cfd6e4'), black = color('#0b0c16')
const head = 'M2.500 33Q5 27 12 23.500Q15 13 26 8Q38 3.500 47 13Q55 23 55.500 40Q56.500 58 55 76V90H7V76Q8 62 14 52Q17 46 16 40Q10 38.500 2.500 33Z'
const body = 'M7 74Q4 120 6 170Q8 215 22 246L30 258L38 246Q52 215 54 170Q56 120 55 74Z'
const beak = 'M1.500 34.500Q4 28 11 24.200Q16 21.500 21 21.500Q24.500 27 22.500 33.500Q21 36 17 36.500Q9 37 5.500 35Q3 34 1.500 34.500Z'
const lower = 'M5 35.500Q11 38 18.500 36.500Q22 36 22 38Q20 41 15.500 40.800Q9 40 5 35.500Z'

/** The sheen: blue on one side, violet and a bit of green on the other. */
const sheen = (x, y, t) => {
  const at = fbm(x / 16 + 3, y / 22)
  return blend(blend(color('#4a62c0'), color('#7a62c8'), step(0.3, 0.7, at)), color('#1f8a94'), 0.6 * step(0.6, 0.85, fbm(x / 13 + 20, y / 19)) * t)
}
export default function draw() {
  const sheet = new Sheet(cover((c) => { for (const d of [head, body, beak, lower]) c.fill(new Path2D(d)) }), 3)
  sheet.lay(field(1), { color: black, rough: 0.5 })
  const round = blur(sheet.edge.map((d) => 6 * Math.sqrt(1 - (1 - clamp(d / 20)) ** 2)), 1.5)
  for (let i = 0; i < round.length; i++) sheet.height[i] = 1.5 + round[i]
  const say = dice(23)
  sheet.watch()
  const plume = (x, y, turn, long, wide, more = {}) => {
    const i = clamp(Math.round(y * 10), 0, 2599) * 600 + clamp(Math.round(x * 10), 0, 599), k = say(0.6, 1.35)
    const tone = sheen(x, y, 1)
    feather(sheet, { x, y, turn, long, wide, at: 1.5 + round[i] * 0.55, seed: say(1, 90), shaft: undefined, rough: 0.36, metal: 0.62, look: (t, s) => blend(times(black, 1.6), times(tone, k), clamp(0.05 + 0.37 * step(0.2, 0.95, t) + 0.18 * s * s)), ...more })
  }
  // The tail, and the long feathers of the wings that lie over it
  for (const [x, turn, long] of [[24, 7, 84], [36, -7, 84], [27, 3, 90], [33, -3, 90], [30, 0, 95]]) plume(x, 163, turn, long, 13, { barbs: 1.7 })
  for (let k = 0; k < 7; k++) for (const side of [-1, 1]) plume(30 + side * (17.5 - k * 1.6), 136 - k * 6 + 10, side * -1 * (1 + k * 0.7), 84 - k * 5, 11.5, { barbs: 1.7 })
  for (let y = 156, row = 0; y > 56; y -= 6.2, row++) {
    const [left, right] = [mix(18, 11.5, step(56, 104, y)), mix(50, 49.5, step(56, 104, y))], count = row % 2 ? 5 : 6
    for (let k = 0; k < count; k++) {
      const x = mix(left, right, (k + (row % 2) / 2) / 5) + say(-0.6, 0.6)
      plume(x, y + say(-1, 1), -(x - 30) * 0.3 + say(-4, 4), 23 - row * 0.45, 10.5 - row * 0.12)
    }
  }
  const inner = sheet.edge
  // The feathers of the neck and the head get smaller, and follow it
  for (let y = 60, row = 0; y > 4; y -= 2.7 - row * 0.03, row++) {
    const size = mix(15, 5.5, clamp(row / 17))
    for (let x = 14 + (row % 2) * 2.2; x < 57; x += 3.6 - clamp(row / 14) * 1.1) {
      const cx = x + say(-0.6, 0.6)
      if (inner[Math.round(y * 10) * 600 + Math.round(clamp(cx, 0, 59.9) * 10)] < (y > 50 ? -9 : 0.4)) continue
      const turn = y > 40 ? mix(-22, 0, step(38, 62, y)) * clamp((48 - cx) / 30) : -clamp((cx - 14) / 14) * 0 - 62 + 62 * step(16, 48, cx) - 22 * step(26, 6, y)
      plume(cx, y, turn + say(-5, 5), size * say(0.85, 1.15), size * 0.5, { lift: 0.7, barbs: 4, tip: 0.6 })
    }
  }
  // The beak: horn, smooth and dark
  const horn = (path, high, tone, wide) => { const d = distance(cover(path)); sheet.lay(cover(path), (x, y, i) => ({ height: 3 + high * Math.sqrt(clamp(1 - (1 - clamp(d[i] / wide)) ** 2)) + 0.25 * fbm(x / 1.2, y * 1.3), color: blend(times(color('#2b2f42'), tone), color('#5b6078'), 0.4 * fbm(x / 3, y / 0.9)), metal: 0, rough: 0.24 })) }
  horn(lower, 3.4, 0.8, 3)
  horn(beak, 6.2, 1, 7)
  sheet.lay(stroke('M5 35Q12 37.500 21 36.200', 0.5), { raise: -1.4, color: [0.003, 0.003, 0.005] })
  // Bristles over the nostrils
  for (const k of range(26)) feather(sheet, { x: 23.500 - say(0, 3.5), y: 23 + say(0, 9), turn: 74 + say(-13, 9), long: say(6, 10), wide: 1.2, at: 6 + say(0, 1.2), lift: 0.4, seed: k, split: 0, look: () => times(color('#23264a'), say(0.6, 1.4)) })
  eye(sheet, 27, 23.5)
  pendant(sheet)
  sheet.cut(cover((c) => { for (const d of [beak, lower]) c.fill(new Path2D(d)) }))
  return sheet.maps()
}
function eye(sheet, x, y) {
  sheet.stamp({ x, y, reach: 5 }, (u, v) => {
    const r = Math.hypot(u, v * 1.06)
    if (r > 3.9) return
    if (r > 2.7) return { cover: (3.9 - r) * 6, height: 7.4 + 0.8 * Math.sqrt(clamp(1 - ((r - 3.2) / 0.7) ** 2)), color: color('#3a3d55'), metal: 0, rough: 0.4 }
    const iris = r > 1.45
    return { height: 7.3 + 1.7 * Math.sqrt(1 - (r / 2.8) ** 2), color: iris ? times(color('#6b4a2e'), 0.7 + 0.6 * noise(Math.atan2(v, u) * 7, 1)) : [0.002, 0.002, 0.004], metal: 0, rough: 0.05 }
  })
}
function pendant(sheet) {
  const [x, y, wide, high] = [30, 93, 20.5, 15]
  sheet.stamp({ x, y: y - high - 1.6, reach: 3 }, (u, v) => { const d = 0.6 - Math.abs(Math.hypot(u, v) - 1.8); return d > 0 ? { cover: d * 10, height: 13, color: silver, metal: 1, rough: 0.2 } : undefined })
  sheet.stamp({ x, y, reach: wide + 1 }, (u, v) => {
    const d = inOval(u, v, wide, high), angle = Math.atan2(v / high, u / wide)
    if (d < 0) return
    // A twisted wire of silver, and a smooth one around the stone
    if (d < 1.7) return { cover: d * 8, height: 10.6 + 1.5 * bead(d, 1.7) + 0.35 * Math.abs(Math.sin(angle * 46 + d * 1.6)), color: silver, metal: 1, rough: 0.2 }
    if (d < 2.6) return { height: 11.6 + 0.7 * bead(d - 1.7, 0.9), color: silver, metal: 1, rough: 0.16 }
    const light = clamp(1.05 - Math.hypot(u + 4, (v - 3) * 1.5) / 22), cloud = fbm(u / 7 + 2, v / 5)
    return { height: 11 + 2.4 * Math.sqrt(clamp(d / 11)), color: blend(blend(color('#7f97d8'), color('#b7a4e6'), step(0.4, 0.75, cloud)), color('#f2f6ff'), clamp(light * 0.75 + 0.1 * cloud)), metal: 0, rough: 0.07, shine: 0.12 + 0.18 * light }
  })
  // The chain hangs in two halves, from the ring to the neck
  for (const [ex, ey, count] of [[13.500, 57, 26], [54.500, 55.5, 34]]) for (const i of range(count)) {
    const at = (t) => [mix(x + Math.sign(ex - x) * 1.6, ex, t), mix(y - high - 2.6, ey, t) + 2.6 * Math.sin(Math.PI * t)]
    const [cx, cy] = at(i / (count - 1)), [x2, y2] = at((i + 0.5) / (count - 1))
    sheet.stamp({ x: cx, y: cy, turn: (Math.atan2(y2 - cy, x2 - cx) * 180) / Math.PI, reach: 1.4 }, (u, v) => {
      const flat = i % 2, r = flat ? Math.hypot(u / 1.2, v / 0.35) : Math.hypot(u / 1.05, v / 0.75)
      const d = flat ? 1 - r : 0.36 - Math.abs(r - 0.68)
      return d > 0 ? { cover: d * 8, height: 11.5 + 0.7 * Math.sqrt(clamp(d * 2.6)), color: silver, metal: 1, rough: 0.2 } : undefined
    })
  }
}
