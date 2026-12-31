// A house in a toadstool, carved from wood and painted: a fly agaric with a lit window, a door and moss at its foot.
// The number of the page is that of the house, on a slice of wood above the door.
import { Sheet, blend, blur, clamp, color, cover, dice, distance, fbm, field, mix, noise, range, step, times } from '../kit.js'
import { bead, inOval } from '../parts.js'

const cap = 'M2 42Q1 27 10 15Q19 3 30 3Q42 3 50 15Q59 27 58 42Q57.500 47 52 48Q42 45.500 30 45.500Q18 45.500 8 48Q2.500 47 2 42Z'
const under = 'M6 45.500Q18 41 30 41Q42 41 54 45.500Q50 54 41 56.500Q30 58.500 19 56.500Q10 54 6 45.500Z'
const stem = 'M20 50Q30 46 40 50Q41 90 43.500 130Q47.500 168 50 212Q56 232 55 246Q53 257 30 257.500Q7 257 5 246Q4 232 10 212Q12.500 168 16.500 130Q19 90 20 50Z'
const skirt = 'M16 73Q23 66 30 66Q37 66 44 73Q48 80 46.500 84Q43 81 40.500 85Q37.500 81.500 34.500 86Q31.500 82 28.500 86Q25.500 82 22.500 85.500Q20 81 17 84.500Q12.500 80 16 73Z'
const wood = color('#6b4426'), lightWood = color('#a87545'), ivory = color('#efe2c4'), brown = color('#8d6c46')

export default function draw() {
  const sheet = new Sheet(cover((c) => { for (const d of [cap, under, stem, skirt]) c.fill(new Path2D(d)) }), 2)
  sheet.lay(field(1), { color: ivory, rough: 0.5 })
  sheet.watch()
  const say = dice(31)
  const on = (shape, look) => { for (let i = 0; i < shape.length; i++) sheet.stamped[i] = Math.max(sheet.stamped[i], shape[i]); sheet.lay(shape, look) }
  // The stem: long fibers, darker and rough towards the ground
  const foot = cover(stem), d = distance(foot)
  const middle = (y) => (y < 130 ? 12 : mix(13, 23, step(130, 235, y)))
  on(foot, (x, y, i) => {
    const fiber = fbm((x - 30) * (12 / middle(y)) * 1.1 + 50, y / 13), fine = fbm(x * 2.4, y / 5), dirt = step(150, 262, y + 26 * fbm(x / 5, y / 9))
    const rings = step(168, 235, y) * Math.abs(Math.sin(y * 0.55 + 1.5 * Math.sin(x * 0.3) + 2 * fbm(x / 6, y / 8)))
    return { height: 1.5 + dome(d[i], middle(y)) * mix(8, 10.5, step(130, 235, y)) + 1.1 * fiber + 0.4 * fine + 0.8 * rings, color: times(blend(ivory, brown, clamp(0.75 * dirt + 0.55 * step(0.45, 0.8, fiber) + 0.25 * rings)), 0.82 + 0.25 * fine), metal: 0, rough: 0.5 }
  })
  // Thin gills under the cap
  const gills = cover(under), g = distance(gills)
  on(gills, (x, y, i) => {
    const a = Math.atan2(x - 30, 74 - y), line = Math.abs(Math.sin(a * 34))
    return { height: 7 + 2.5 * step(56, 46, y) + 0.9 * line - 1.5 * clamp(1 - g[i] / 1.2), color: times(blend(brown, ivory, 0.35 + 0.6 * line), 0.8), metal: 0, rough: 0.5 }
  })
  // The skirt around the stem
  const ring = cover(skirt), r = distance(ring)
  on(ring, (x, y, i) => {
    const fold = Math.sin((x - 30) * 1.35 * (1 - (y - 66) * 0.012)) * 0.5 + 0.5
    return { height: 11.2 + 2.6 * step(66, 84, y) * Math.sqrt(clamp(1 - ((x - 30) / 20) ** 2)) + 1 * fold * step(68, 80, y) - 0.7 * clamp(1 - r[i] / 0.8), color: times(blend(ivory, brown, 0.35 * (1 - fold) + 0.35 * step(80, 87, y)), 0.95), metal: 0, rough: 0.45 }
  })
  // The cap: red skin over the wood, darker at the rim, with the warts that are left of its veil
  const top = cover(cap), e = distance(top)
  const soft = blur(e.map((v) => 15 * Math.sqrt(1 - (1 - clamp(v / 22)) ** 2)), 1.2)
  on(top, (x, y, i) => {
    const streak = fbm(Math.atan2(x - 30, 52 - y) * 22, Math.hypot(x - 30, y - 52) / 12), spots = fbm(x / 7, y / 7)
    return { height: 8 + soft[i] + 0.35 * streak, color: blend(blend(color('#c3180c'), color('#e2491a'), clamp(1.5 * spots - 0.45)), color('#6e0a08'), clamp(0.8 * step(7, 0, e[i]) * (0.5 + streak * 0.6) + 0.35 * step(0.55, 0.8, streak))), metal: 0, rough: 0.2 + 0.14 * streak }
  })
  for (const [x, y, size] of [[27, 13, 4.3], [39, 17.5, 3.6], [16, 21, 3.8], [31, 27, 5], [45.5, 29, 4.4], [19, 34, 4.4], [8.500, 33, 3], [38.500, 38.5, 3.6], [28, 40, 2.7], [52.500, 39, 2.6], [11.500, 42, 2.3], [35, 7.5, 2.5], [21, 7.5, 2.1], [49, 20.5, 2.2], [24, 21.5, 1.7], [38, 31, 1.6], [47, 42.5, 1.7]]) {
    const flat = clamp(1 - ((x - 30) / 34) ** 2), seed = say(1, 90)
    sheet.stamp({ x, y, reach: size * 1.3 }, (u, v) => {
      const a = Math.atan2(v, u), r = Math.hypot(u / mix(0.62, 1, flat), v / 0.88) / size / (0.8 + 0.42 * noise(a * 1.4 + seed, 1))
      if (r > 1) return
      const crumb = fbm(u * 1.5 + seed, v * 1.5)
      return { cover: (1 - r) * 7, raise: 1.5 * Math.sqrt(1 - r * r) + 1.1 * (crumb - 0.4), color: times(blend(color('#f6ecd6'), color('#c9a877'), clamp(1.3 * (0.75 - crumb) - 0.15 + 0.4 * step(0.75, 1, r))), 1), metal: 0, rough: 0.55 }
    })
  }
  window(sheet, 30, 128, 7.2)
  sign(sheet, 30, 166)
  door(sheet, 30, 212)
  moss(sheet, say)
  sheet.cut()
  // Without steps where its round parts are steep
  sheet.height = blur(sheet.height, 0.2)
  return sheet.maps()
}
const dome = (d, wide) => Math.sqrt(1 - (1 - clamp(d / wide)) ** 2)
/** A round window with a cross. Behind it, a lamp is on. */
function window(sheet, x, y, r) {
  sheet.stamp({ x, y, reach: r + 3 }, (u, v) => {
    const far = Math.hypot(u, v), grain = fbm(Math.atan2(v, u) * 3, far * 2.5)
    if (far > r + 2.2) return
    if (far > r || Math.min(Math.abs(u), Math.abs(v)) < 0.62) {
      const s = far > r ? (far - r - 1.1) / 1.15 : Math.min(Math.abs(u), Math.abs(v)) / 0.64
      return { cover: (r + 2.2 - far) * 8, height: (far > r ? 13.2 : 11.6) + 1.2 * Math.sqrt(clamp(1 - s * s)), color: times(blend(wood, lightWood, grain), 0.95), metal: 0, rough: 0.42 }
    }
    return { height: 10 + 0.25 * fbm(u, v), color: blend(color('#ffd98a'), color('#e8892c'), clamp(far / r - 0.1 + 0.5 * (fbm(u / 3, v / 3) - 0.5))), metal: 0, rough: 0.08, shine: 0.75 }
  })
}
/** A slice of a branch with its bark, which hangs on a nail. */
function sign(sheet, x, y) {
  const [wide, high] = [19.5, 12.5]
  for (const side of [-1, 1]) sheet.ribbon([[x, y - 21], [x + side * 5.5, y - 14.5], [x + side * 10.5, y - 8.5]], 1, (t, d, way) => (Math.abs(d) < 0.62 ? { cover: (0.62 - Math.abs(d)) * 9, height: 15.4 + 0.6 * Math.sqrt(1 - (d / 0.64) ** 2) + 0.25 * Math.abs(Math.sin(way * 3 + d * 2)), color: times(color('#b08a58'), 0.6 + 0.5 * Math.abs(Math.sin(way * 3 + d * 2))), metal: 0, rough: 0.6 } : undefined))
  sheet.stamp({ x, y: y - 21, reach: 2 }, (u, v) => { const r = Math.hypot(u, v) / 1.5; return r < 1 ? { cover: (1 - r) * 8, height: 16.2 + 1.2 * Math.sqrt(1 - r * r), color: color('#4a4a52'), metal: 1, rough: 0.35 } : undefined })
  sheet.stamp({ x, y, reach: wide + 2 }, (u, v) => {
    const a = Math.atan2(v / high, u / wide), d = inOval(u, v, wide, high) + 0.9 * (noise(a * 2.2 + 9, 1) - 0.5) - 0.3
    if (d < 0) return
    if (d < 2) return { cover: d * 6, height: 14 + 2.4 * bead(d, 2.6) + 0.9 * fbm(a * 14, d * 1.5), color: times(blend(color('#4a2f1c'), color('#8a6440'), fbm(a * 16, d * 2)), 0.7 + 0.5 * fbm(a * 30, d)), metal: 0, rough: 0.65 }
    // The rings of its years, around a middle that is not quite in the middle
    const ring = Math.abs(Math.sin(2.1 * Math.hypot((u + 2.5) / 1.5, v - 0.8) + 1.6 * fbm(u / 6, v / 5))), late = step(9.5, 11, high - d + 1)
    return { height: 15.4 + 0.12 * ring, color: times(blend(color('#eccf9e'), color('#cf9f62'), clamp(0.3 * (1 - ring) + 0.35 * late + 0.25 * (fbm(u / 8, v / 8) - 0.4))), 1), metal: 0, rough: 0.4 }
  })
}
function door(sheet, x, y) {
  const at = 14.5, shape = (wide, top) => (u, v) => Math.min(wide - Math.abs(u), 21 - v, v > top + wide ? 99 : wide - Math.hypot(u, v - top - wide))
  const outer = shape(11.5, -22), inner = shape(8.7, -19)
  sheet.stamp({ x, y, reach: 27 }, (u, v) => {
    const o = outer(u, v), d = inner(u, v)
    if (o < 0 || v > 21) return
    if (d < 0) {
      // The frame is of small stones
      const a = v < -10 ? Math.atan2(u, -10 - v) * 10 : u > 0 ? 16 + v + 10 : -16 - v - 10, stone = (a / 4.4) % 1, gap = Math.min(Math.abs(stone), 1 - Math.abs(stone))
      const id = Math.floor(a / 4.4)
      return { cover: o * 6, height: at + 1.6 * step(0, 0.16, gap) * Math.sqrt(clamp(1 - ((o - 1.4) / 1.6) ** 2)) + 0.5 * fbm(u, v), color: times(blend(color('#8b8378'), color('#b7a88f'), noise(id * 3.3, 2)), gap < 0.05 ? 0.4 : 0.8 + 0.3 * fbm(u * 1.4, v * 1.4)), metal: 0, rough: 0.6 }
    }
    const board = ((u + 8.7) / 3.48) % 1, gap = Math.min(board, 1 - board), id = Math.floor((u + 8.7) / 3.48), grain = fbm(u * 3 + id * 9, v / 5)
    const band = Math.min(Math.abs(v + 8), Math.abs(v - 11)) < 1 && u < 5.5
    if (band) return { height: at + 0.9, color: color('#3c3a40'), metal: 1, rough: 0.4 }
    return { height: at - 0.6 + 0.8 * step(0, 0.12, gap) + 0.4 * grain, color: times(blend(color('#4c7a5c'), color('#2f5a48'), grain), (gap < 0.05 ? 0.3 : 1) * (0.75 + 0.5 * step(0.35, 0.6, grain))), metal: 0, rough: 0.45 }
  })
  sheet.stamp({ x: x + 5.6, y: y + 2.5, reach: 2 }, (u, v) => { const r = Math.hypot(u, v) / 1.35; return r < 1 ? { cover: (1 - r) * 8, height: at + 0.8 + 1.7 * Math.sqrt(1 - r * r), color: color('#e6b45c'), metal: 1, rough: 0.2 } : undefined })
}
function moss(sheet, say) {
  sheet.lay(sheet.outline.map((c, i) => c * step(246, 250, i / 6000)), { color: color('#4a6b28') })
  // Small tufts, those in front last
  const tufts = range(620).map(() => { const x = say(4, 56), low = 232 + 17 * (1 - Math.abs((x - 30) / 26) ** 1.5) * (Math.abs(x - 30) < 11.5 ? 1 : 0.35); return [x, say(low, 256)] }).sort((a, b) => a[1] - b[1])
  for (const [x, y] of tufts) {
    const i = Math.round(y * 10) * 600 + Math.round(x * 10), size = say(1.3, 2.6), tone = say()
    if (sheet.outline[i] < 0.5) continue
    sheet.stamp({ x, y, reach: size * 1.2 }, (u, v) => {
      const a = Math.atan2(v, u), leaf = Math.abs(Math.sin(a * 5 + tone * 9)), r = Math.hypot(u, v) / size / (0.7 + 0.4 * leaf)
      return r < 1 ? { cover: (1 - r) * 5, height: 10 + 3.5 * step(228, 256, y) + 1.6 * Math.sqrt(1 - r * r), color: times(blend(color('#3f6424'), color('#a3b548'), clamp(tone * 0.7 + 0.35 * (1 - r))), 0.55 + 0.5 * leaf), metal: 0, rough: 0.6 } : undefined
    })
  }
  for (const [x, y, size] of [[12, 236, 1], [17, 241, 0.7], [47.500, 238, 0.9]]) {
    sheet.ribbon([[x, y], [x + 0.6, y + 5 * size], [x, y + 11 * size]], 2, (t, d) => { const h = 1.3 * size * (0.8 + 0.4 * t); return Math.abs(d) < h ? { cover: (h - Math.abs(d)) * 7, height: 14 + 1.2 * Math.sqrt(1 - (d / h) ** 2), color: ivory, metal: 0, rough: 0.5 } : undefined })
    sheet.stamp({ x, y, reach: 6 }, (u, v) => {
      const r = Math.hypot(u / 4.6, (v - 1) / (v < 1 ? 4.6 : 1.3)) / size
      return r < 1 ? { cover: (1 - r) * 8, height: 15 + 2.6 * Math.sqrt(1 - r * r), color: blend(color('#c46a1f'), color('#e9a24c'), clamp(1 - r + 0.4 * (fbm(u, v) - 0.5))), metal: 0, rough: 0.28 } : undefined
    })
  }
}
