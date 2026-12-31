// Dark lacquer with rings of gold on it, and two koi in relief that swim through it. The upper one swims out of the picture.
// Between them is a large leaf of a water lily, for the number of the page.
import { Sheet, blend, clamp, color, cover, curve, dice, fbm, field, mix, range, step, stroke, times } from '../kit.js'
import { inOval, scales } from '../parts.js'

const gold = color('#e8b75a'), white = color('#f6eee0'), red = color('#dc3c0c'), ink = color('#14131a')
const board = 'M6 38Q6 15 30 15Q54 15 54 38V240Q54 257 37 257H23Q6 257 6 240Z'

export default function draw() {
  const sheet = new Sheet(board, 2.6)
  sheet.watch()
  const edge = sheet.edge
  const say = dice(19)
  // Lacquer, with gold dust that gets denser towards the bottom
  sheet.lay(field(1), (x, y) => ({ color: blend(color('#0b4a52'), color('#04181f'), clamp(0.15 + 0.6 * fbm(x / 18, y / 26) + 0.3 * step(90, 250, y))), rough: 0.1 }))
  const drops = [[14, 60, 5], [45, 200, 5], [14, 232, 5]]
  sheet.lay(cover((c) => {
    c.save(); c.clip(new Path2D(board))
    for (const [x, y, rings] of drops) for (const k of range(rings)) { c.lineWidth = 0.6 - k * 0.055; c.beginPath(); c.ellipse(x, y, 3 + k * 4.6, 2.5 + k * 3.9, 0, 0, 7); c.stroke() }
    // The leaf lies still, with rings around it
    for (const k of range(4)) { c.lineWidth = 0.55 - k * 0.07; c.beginPath(); c.ellipse(LEAF.x, LEAF.y, LEAF.wide + 2.6 + k * 3.2, LEAF.high + 2.6 + k * 3.2, 0, 0, 7); c.stroke() }
    c.restore()
  }), { color: gold, metal: 1, rough: 0.26, raise: 0.22 })
  sheet.lay(cover((c) => { for (const _ of range(1500)) { const y = 258 - 90 * say() ** 2.2; c.globalAlpha = say(0.3, 1); c.beginPath(); c.arc(say(6, 54), y, say(0.08, 0.28), 0, 7); c.fill() } }), { color: gold, metal: 1, rough: 0.3 })
  pad(sheet, 14, 178, 6, 40); pad(sheet, 44, 246, 6.5, 120)
  leaf(sheet)
  for (let i = 0; i < edge.length; i++) if (edge[i] > 0 && edge[i] < 1.5) sheet.set(i, clamp((1.5 - edge[i]) * 8), { height: 2.8 + 0.8 * Math.sqrt(clamp(1 - ((edge[i] - 0.7) / 0.85) ** 2)), color: gold, metal: 1, rough: 0.22 })

  koi(sheet, [[25, 3.500], [28, 20], [36, 42], [35, 64], [25, 84], [22, 100]], 11.5, 3.4, (t, s, n) => {
    const patch = Math.max(step(0.1, 0.04, Math.abs(t - 0.1) - 0.03 + 0.07 * Math.abs(s)), step(0.12, 0.07, Math.abs(t - 0.4 - 0.1 * s) + 0.05 * n), step(0.09, 0.05, Math.abs(t - 0.7 + 0.12 * s) + 0.06 * n))
    return blend(white, red, patch)
  })
  koi(sheet, [[30, 243], [27, 228], [23, 213], [27, 198], [35, 185], [37, 174]], 8.6, 3, (t, s, n) => {
    const orange = step(0.12, 0.07, Math.abs(t - 0.2) + 0.1 * n) , more = step(0.1, 0.06, Math.abs(t - 0.62 - 0.1 * s) + 0.05 * n), black = Math.max(step(0.09, 0.05, Math.abs(t - 0.42 + 0.16 * s) + 0.06 * n), step(0.05, 0.02, Math.abs(t - 0.84) + 0.03 * n))
    return blend(blend(white, color('#ee7a14'), Math.max(orange, more)), ink, black)
  })
  sheet.cut(sheet.outline)
  return sheet.maps()
}

/** Seen from above. The first point is its mouth, and the last one is where the tail starts. */
function koi(sheet, points, wide, at, pattern) {
  const all = curve(points), end = all.length - 1
  const place = (t) => { const k = Math.round(t * end), [x, y] = all[k], [ax, ay] = all[Math.max(0, k - 6)], [bx, by] = all[Math.min(end, k + 6)]; return { x, y, turn: (Math.atan2(bx - ax, by - ay) * -180) / Math.PI } }
  const half = (t) => wide * (t < 0.24 ? Math.sqrt(1 - (1 - t / 0.24) ** 2.2) * (0.9 + 0.1 * step(0.05, 0.24, t)) : mix(1, 0.24, step(0.24, 1.04, t) ** 0.9))
  const fin = (t, side, out, long, spread, high) => {
    const p = place(t), a = (p.turn * Math.PI) / 180, off = side * half(t) * 0.72
    fan(sheet, p.x + Math.cos(a) * off, p.y + Math.sin(a) * off, p.turn - side * out, long, spread, high, pattern(0.55, 0.9, 1))
  }
  for (const side of [-1, 1]) { fin(0.26, side, 52, wide * 1.5, 62, at + 1); fin(0.56, side, 34, wide * 0.95, 46, at + 0.8) }
  sheet.ribbon(points, wide + 1, (t, side, way) => {
    const h = half(t), s = side / h
    if (Math.abs(s) > 1) return
    const isHead = 0.215 - 0.05 * s * s, bend = Math.asin(clamp(s, -1, 1)) / 1.57
    const scale = scales(way, bend * wide * 1.35, wide * 0.21, wide * 0.27), on = step(isHead, isHead + 0.02, t) * (1 - step(0.93, 1, t))
    const round = Math.sqrt(1 - s * s * 0.97)
    // The gills, and the ridge between the eyes
    const gill = clamp(1 - Math.abs(t - isHead) / 0.008)
    const tone = pattern(t, s, fbm(way / 3.2 + wide, side / 3.2) * 2 - 1)
    return {
      cover: (h - Math.abs(side)) * 8,
      height: at + round * wide * 0.52 * Math.min(1, h / wide + 0.25) + on * (0.42 * scale.high + 0.12 * step(0, 0.3, scale.edge)) - 0.55 * gill + 0.2 * step(0.35, 0.1, Math.abs(s)) * (1 - on),
      color: times(tone, (1 - 0.45 * on * (1 - step(0, 0.32, scale.edge))) * (1 - 0.35 * gill) * (0.88 + 0.12 * round)), metal: 0, rough: 0.16,
    }
  })
  const tail = place(0.95)
  fan(sheet, tail.x, tail.y, tail.turn + 17, wide * 2.15, 30, at + 1.3)
  fan(sheet, tail.x, tail.y, tail.turn - 17, wide * 2.15, 30, at + 1.6)
  // The fin on its back
  sheet.ribbon(all.slice(Math.round(end * 0.36), Math.round(end * 0.72)).filter((_, i) => i % 12 === 0), 2, (t, side, way) => {
    const h = wide * 0.13 * Math.sin(Math.PI * t ** 0.6)
    if (Math.abs(side) > h) return
    return { cover: (h - Math.abs(side)) * 8, height: at + wide * 0.52 + 1.5 * Math.sin(Math.PI * t ** 0.6) * (1 - Math.abs(side) / h) + 0.18 * Math.abs(Math.sin(way * 3)), color: times(blend(white, red, 0.12), 0.8 + 0.2 * Math.abs(Math.sin(way * 3))), metal: 0, rough: 0.22 }
  })
  for (const side of [-1, 1]) {
    const p = place(0.095), a = (p.turn * Math.PI) / 180, off = side * half(0.095) * 0.8, r = wide * 0.13
    sheet.stamp({ x: p.x + Math.cos(a) * off, y: p.y + Math.sin(a) * off, reach: r + 0.6 }, (u, v) => {
      const far = Math.hypot(u, v)
      if (far > r) return
      return { cover: (r - far) * 9, height: at + wide * 0.3 + 1.3 * Math.sqrt(1 - (far / r) ** 2), color: far > r * 0.62 ? gold : [0.003, 0.003, 0.005], metal: far > r * 0.62 ? 1 : 0, rough: 0.06 }
    })
    // Barbels at the mouth
    const m = place(0.02)
    sheet.ribbon([[m.x + Math.cos(a) * side * wide * 0.26, m.y + Math.sin(a) * side * wide * 0.26], [m.x + Math.cos(a) * side * wide * 0.5, m.y + Math.sin(a) * side * wide * 0.5 - Math.cos(a) * wide * 0.05], [m.x + Math.cos(a) * side * wide * 0.62, m.y + Math.sin(a) * side * wide * 0.62 + Math.cos(a) * wide * 0.14]], 1, (t, d) => (Math.abs(d) < 0.42 * (1.2 - t) ? { height: at + 1.4, color: white, metal: 0, rough: 0.2 } : undefined))
  }
}
/** A fin with rays, thin enough that a bit of what is below shines through. */
function fan(sheet, x, y, turn, long, spread, at, tone = white) {
  sheet.stamp({ x, y, turn, reach: long + 1 }, (u, v) => {
    const r = Math.hypot(u, v), angle = (Math.atan2(u, v) * 180) / Math.PI, a = angle / (spread / 2)
    if (Math.abs(a) > 1 || r < 0.4) return
    const end = long * (1 - 0.32 * a * a) * (1 + 0.035 * Math.sin(a * 17)), t = r / end
    if (t > 1) return
    const ray = Math.abs(Math.sin(a * 11 + 0.5 * Math.sin(r * 0.4)))
    return { cover: Math.min((end - r) * 6, (1 - Math.abs(a)) * r * 0.6) * mix(1, 0.72, t * (1 - ray)), height: at + 1.2 * (1 - t) + 0.4 * ray + 0.5 * Math.cos(a * 4) * t, color: times(blend(blend(tone, white, 0.35), white, t), 0.62 + 0.42 * ray), metal: 0, rough: 0.2 }
  })
}
/** The number is in its calm middle, so its veins only shine towards the edge. */
const LEAF = { x: 30, y: 138, wide: 20, high: 16.5 }
function leaf(sheet) {
  const { x, y, wide, high } = LEAF
  sheet.stamp({ x, y, reach: wide + 1 }, (u, v) => {
    const a = Math.atan2(u / wide, v / high), out = Math.hypot(u / wide, v / high), turn = Math.atan2(Math.sin(a - 2.55), Math.cos(a - 2.55))
    const d = inOval(u, v, wide, high) - 0.35 - 0.35 * Math.sin(a * 9), notch = (Math.abs(turn) - 0.34 * (out - 0.66)) * Math.hypot(u, v), end = out < 0.66 ? d : Math.min(d, notch)
    if (end < 0) return
    const vein = clamp(1 - Math.abs(Math.sin(a * 8)) * out * 8) * step(0.62, 0.85, out), rim = clamp((0.75 - end) * 6), shining = Math.max(rim, vein * 0.8)
    return { cover: end * 8, height: 3.4 + 1.1 * out ** 4 + 0.3 * rim, color: blend(times(blend(color('#0d3522'), color('#2f7238'), clamp(0.05 + 0.4 * fbm(u / 6 + 3, v / 6) + 0.75 * step(0.55, 1, out))), 0.95 - 0.12 * clamp(1 - Math.abs(Math.sin(a * 8)) * out * 7)), gold, shining), metal: shining, rough: 0.3 }
  })
}
function pad(sheet, x, y, r, turn) {
  sheet.stamp({ x, y, turn, reach: r + 0.5 }, (u, v) => {
    const far = Math.hypot(u, v), a = Math.atan2(u, v), notch = Math.abs(a) - 0.16 - 0.05 * far / r
    if (far > r || notch < 0) return
    const vein = clamp(1 - Math.abs(Math.sin(a * 5.5)) * far * 0.9), rim = clamp((0.55 - Math.min(r - far, notch * far)) * 6)
    return { cover: Math.min((r - far) * 8, notch * far * 8), height: 3 + 0.9 * (far / r) ** 3 + 0.3 * rim, color: blend(times(blend(color('#1c5c33'), color('#4d8f3e'), fbm(u / 3 + x, v / 3)), 0.8 + 0.3 * vein), gold, Math.max(rim, vein * 0.7)), metal: Math.max(rim, vein * 0.7), rough: 0.24 }
  })
}
