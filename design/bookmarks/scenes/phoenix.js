// A firebird of gold and enamel. Its feathers burn from dark red to gold, its long tail flows down in waves, and it has a sun
// of gold on its breast, for the number of the page.
import { Sheet, blend, clamp, color, cover, curve, dice, distance, fbm, field, mix, ramp, range, step, times } from '../kit.js'
import { bead, feather } from '../parts.js'

const gold = color('#f0b84e'), fire = ramp(0, '#5a0612', 0.3, '#a80f16', 0.55, '#dd3a10', 0.78, '#f28a1c', 1, '#ffd25a')
const beak = 'M2.500 40Q3 31.500 8 28.500Q12.500 26.300 16 27.500Q18.500 32 16 36Q12 35.800 8.500 36.600Q5 37.600 2.500 40Z'
const lower = 'M7.500 37.800Q11 36 16 36Q17 39 13.500 39.500Q10 39.800 7.500 37.800Z'
/** From the head down the neck to the breast: place and half of the width. */
const NECK = [[14, 31, 5], [18, 30, 9], [24, 31.5, 11], [31, 38, 10.5], [35.500, 48, 9.5], [36, 58, 11], [33, 71, 14.5], [30, 88, 18], [30, 108, 19], [30, 126, 15]]

export default function draw() {
  const sheet = new Sheet(field(0), 3)
  sheet.lay(field(1), { color: color('#3c050d'), rough: 0.4 })
  sheet.watch()
  const say = dice(77)
  /** A long feather that swings, with gold along its edges and shaft, and barbs like flames. */
  const plume = (points, wide, at, [from, to], round = 0.75) => {
    const seed = say(1, 90)
    sheet.ribbon(points, wide * 0.5 + 0.5, (t, side, way) => {
      const half = wide * 0.5 * Math.min(1, 0.3 + t * 2.4) * (t > round ? Math.sqrt(1 - ((t - round) / (1 - round)) ** 2) : 1)
      const s = side / half, far = Math.abs(side)
      if (Math.abs(s) > 1) return
      const barb = Math.abs(Math.sin((way - far * 1.5) * 1.5)), wire = Math.max(clamp((0.62 - (half - far)) * 6), clamp((0.36 - far) * 6))
      return {
        cover: (half - far) * 8, height: at + 1.4 * t + 1.5 * (1 - s * s) + 0.22 * barb + 0.45 * wire,
        color: blend(times(fire(clamp(mix(from, to, t) + 0.06 * Math.sin(seed) + 0.16 * (0.5 - Math.abs(s)))), 0.8 + 0.25 * barb), gold, wire), metal: wire, rough: mix(0.14, 0.2, wire), shine: 0.04 * (1 - wire),
      }
    })
  }
  // The tail
  const tail = [
    [[[20, 118], [9, 150], [7, 180], [15, 206], [11, 228]], 12], [[[40, 118], [51, 150], [53, 180], [45, 206], [49, 228]], 12],
    [[[24, 112], [21, 150], [27, 184], [19, 216], [22, 246]], 13], [[[36, 112], [39, 150], [33, 184], [41, 216], [38, 246]], 13],
    [[[30, 108], [27, 150], [33, 192], [28, 226], [30, 257.5]], 14],
  ]
  for (const [i, [points, wide]] of tail.entries()) {
    plume(points, wide, 2.2 + i * 0.5, [0.1, 0.86], 0.9)
    const all = curve(points), at = all[all.length - 45], next = all[all.length - 40]
    eye(sheet, ...at, (Math.atan2(at[0] - next[0], next[1] - at[1]) * 180) / Math.PI, wide / 14, 5.8 + i * 0.5)
  }
  for (const side of [-1, 1]) for (const k of range(5)) plume([[30 + side * (17 - k * 2.4), 88 - k * 2], [30 + side * (24.5 - k * 3.4), 118], [30 + side * (24 - k * 4.4), 146 - k * 3], [30 + side * (15 - k * 2.6), 178 - k * 9]], 10, 4.4 + k * 0.35, [0.05, 0.82], 0.7)
  // The feathers of the breast, the neck and the head follow its bend
  const spine = curve(NECK, 3), total = spine.length - 1
  let row = 0
  for (let k = total; k > 0; row++) {
    const [x, y, ...rest] = spine[Math.round(k)], place = k / total, [bx, by] = spine[Math.max(0, Math.round(k) - 3)]
    const angle = Math.atan2(x - bx, y - by), wide = widthAt(place), size = mix(7, 17, step(0.08, 0.62, place)), count = Math.max(1, Math.round((wide * 2) / (size * 0.44)))
    for (let c = 0; c <= count; c++) {
      const off = ((c + (row % 2) / 2) / count - 0.5) * 2
      if (Math.abs(off) > 1.02) continue
      const reach = off * (wide - size * 0.16)
      feather(sheet, { x: x + Math.cos(angle) * reach, y: y - Math.sin(angle) * reach, turn: (-angle * 180) / Math.PI - off * 14, long: size, wide: size * 0.6, at: 4.5 + 4 * Math.sqrt(clamp(1 - off * off)), lift: 0.8, tip: 0.6, seed: say(1, 90), rough: 0.18, shaft: gold, barbs: 1.7, split: 0,
        look: (t, s) => (Math.abs(s) > 1 - 0.9 / (size * 0.3) ? gold : fire(clamp(mix(mix(0.5, 0.02, place), mix(1.04, 0.62, place), t ** 1.3)))) })
    }
    k -= size * 0.95
  }
  sun(sheet, 30, 100)
  // The crest: five thin plumes that end in drops of fire
  for (const [end, bend, mid] of [[[57.500, 25], [47, 21], [36, 21]], [[24, 3], [23, 10], [23.500, 17]], [[54, 11], [43, 12], [33, 18]], [[35, 1.8], [30, 8], [26, 15]], [[46, 3.8], [37, 8], [29, 16]]]) {
    sheet.ribbon([[25, 24], mid, bend, end], 6, (t, side) => {
      const drop = t > 0.62 ? 4.3 * Math.sin(Math.PI * ((t - 0.62) / 0.38) ** 1.3) : 0, half = Math.max(0.9 * (1 - t) + 0.5, drop), far = Math.abs(side)
      if (far > half) return
      const wire = drop > 1.3 ? clamp((0.62 - (half - far)) * 6) : 1
      return { cover: (half - far) * 8, height: 7 + 2 * Math.sqrt(1 - (far / half) ** 2), color: blend(fire(clamp(1.1 - far * 0.2 - 0.6 * step(0.66, 0.95, t))), gold, wire), metal: wire, rough: mix(0.08, 0.2, wire), shine: 0.08 * (1 - wire) }
    })
  }
  const horn = (path, high, wide) => {
    const shape = cover(path), d = distance(shape)
    for (let i = 0; i < shape.length; i++) sheet.stamped[i] = Math.max(sheet.stamped[i], shape[i])
    sheet.lay(shape, (x, y, i) => ({ height: 3.5 + high * Math.sqrt(clamp(1 - (1 - clamp(d[i] / wide)) ** 2)), color: blend(gold, color('#ffe09a'), fbm(x / 4, y / 2)), metal: 1, rough: 0.2 }))
  }
  horn(lower, 3.4, 3); horn(beak, 6.4, 6)
  sheet.stamp({ x: 23.500, y: 30, reach: 5 }, (u, v) => {
    const r = Math.hypot(u * 0.86, v)
    if (r > 3.5) return
    if (r > 2.3) return { cover: (3.5 - r) * 8, height: 9.8 + 0.9 * Math.sqrt(clamp(1 - ((r - 2.9) / 0.62) ** 2)), color: gold, metal: 1, rough: 0.18 }
    return { height: 9.4 + 1.6 * Math.sqrt(1 - (r / 2.4) ** 2), color: r > 1.45 ? color('#b8560c') : [0.01, 0.002, 0.002], metal: 0, rough: 0.05, shine: 0 }
  })
  sheet.cut()
  return sheet.maps()
}
/** The points of the neck are not equally far apart, but the curve has the more steps the longer it is. */
const LONG = NECK.map((_, i) => NECK.slice(1, i + 1).reduce((sum, [x, y], k) => sum + Math.hypot(x - NECK[k][0], y - NECK[k][1]), 0))
function widthAt(place) {
  const way = place * LONG.at(-1), k = clamp(LONG.findIndex((long) => long >= way), 1, NECK.length - 1)
  return mix(NECK[k - 1][2], NECK[k][2], clamp((way - LONG[k - 1]) / (LONG[k] - LONG[k - 1])))
}
function sun(sheet, x, y) {
  const r = 17.6, count = 24
  sheet.stamp({ x, y, reach: 26 }, (u, v) => {
    const far = Math.hypot(u, v), turn = (Math.atan2(u, -v) / (Math.PI * 2)) * count
    if (far < r) return { cover: (r - far) * 8, height: 11.4 + 1.3 * bead(r - far, 2.6) + (far > 14 && far < 15 ? 0.35 * Math.abs(Math.sin(turn * Math.PI * 1.5)) : 0), color: far < 14 ? color('#f6cc74') : gold, metal: 1, rough: far < 14 ? 0.42 : 0.2 }
    // Long and short flames, which bend a bit
    const up = (far - r) / 7, bent = turn + 0.22 * Math.sin(up * 4), k = Math.round(bent), long = Math.abs(k) % 2 ? 0.72 : 1
    const half = 2.3 * clamp(1 - up / long) ** 0.7 * (0.75 + 0.25 * long), side = Math.abs(bent - k) * ((Math.PI * 2 * far) / count)
    if (up > long || side > half) return
    const wire = clamp((0.6 - (half - side)) * 6)
    return { cover: (half - side) * 8, height: 10.2 + 1.1 * Math.sqrt(1 - (side / half) ** 2), color: blend(fire(clamp(1 - 0.75 * up)), gold, wire), metal: wire, rough: mix(0.1, 0.2, wire), shine: 0.06 * (1 - wire) }
  })
}
/** Like on the tail of a peacock, but made of enamel. */
function eye(sheet, x, y, turn, size, at) {
  sheet.stamp({ x, y, turn, reach: 9 }, (u, v) => {
    const r = Math.hypot(u / 5, (v - 0.5) / 6.8) / size
    if (r > 1) return
    const wire = Math.max(...[0.94, 0.7, 0.4].map((far) => clamp((0.085 - Math.abs(r - far)) * 30)))
    const tone = r > 0.7 ? color('#f7a62a') : r > 0.4 ? color('#0c6a72') : color('#10205e')
    return { cover: (1 - r) * 30, height: at + 0.7 * wire + 0.8 * (1 - r * r), color: blend(tone, gold, wire), metal: wire, rough: mix(0.08, 0.2, wire), shine: 0.05 }
  })
}
