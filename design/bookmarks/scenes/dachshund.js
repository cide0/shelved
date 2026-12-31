// A long-haired wiener dog that stands on its hind legs and is even longer than usual. It wears a violet collar
// with a tag of brass, which is a bone. The number of the page is on it.
import { Sheet, blend, blur, clamp, color, cover, dice, distance, fbm, field, mix, noise, ramp, range, step } from '../kit.js'

const coat = ramp(0, '#34130a', 0.3, '#6e2c14', 0.6, '#a04820', 0.85, '#c8743a', 1, '#e6a468')
const TORSO = 'M21 34C15 48 11 62 11.500 80C12 104 17 130 16.500 164C16 192 14 214 17 240L46 242C52 222 52 200 50 176C47 138 49 100 48 72C48 56 47 44 43 34Z'
const HEAD = 'M3.500 30.500Q3 27 7 26Q15 24 19.500 19.500Q24 9.500 34 9Q45 9.500 48 22Q49 36 41 43Q31 47 23 42.500Q14 41.500 7.500 39Q4 37 3.500 30.500Z'
const EAR = 'M37 14.500Q45 11 50.500 20Q56 32 55 48Q54 60 47 62Q38 60 35.500 47Q32.500 37 35 27Q38 20 37 14.500Z'
const THIGH = 'M24 208Q34 194 46 202Q54 214 51 232Q48 246 38 248Q26 246 23 234Q20 220 24 208Z'
const FOOT = 'M22 238Q16 246 10 248.500Q6 251 7.500 254.500Q9 257 16 257L40 257Q48 254 48 242L46 234Z'
const BACK_FOOT = 'M20 236Q12 243 6 245.500Q2.500 248 4 251Q6 253.500 13 253L34 252L34 236Z'

export default function draw() {
  const sheet = new Sheet(field(0), 2)
  sheet.lay(field(1), { color: color('#3a150a'), rough: 0.5 })
  sheet.watch()
  const say = dice(11)
  /** A part of the body: round, and covered with hair that flows where `flow` says (0 is down, 90 to the left). */
  const furry = (shape, { at, high, wide, soft = 1.5, flow, long, count, tone, thin = 0.34, curl = 0.35, grown = false, around = 0 }) => {
    const part = typeof shape === 'string' ? cover(shape) : shape, d = distance(part)
    const base = blur(d.map((v) => at + high * Math.sqrt(1 - (1 - clamp(v / wide)) ** 2)), soft)
    // It grows out of what is below it
    const below = grown && blur(sheet.height, 1)
    if (grown) for (let i = 0; i < base.length; i++) if (part[i] > 0) base[i] = mix(below[i], Math.max(below[i], base[i]), step(0, 6, d[i]))
    sheet.lay(grown ? part.map((c, i) => c * step(0, 9, d[i])) : part, (x, y, i) => ({ height: base[i], color: coat(clamp(tone(x, y) - 0.12)), metal: 0, rough: 0.5 }))
    for (let i = 0; i < part.length; i++) sheet.stamped[i] = Math.max(sheet.stamped[i], part[i])
    const inside = []
    for (let i = 0; i < part.length; i += 7) if (d[i] > 0.2 - around * say() ** 2 && (!around || sheet.stamped[i] > 0.5)) inside.push(i)
    if (!inside.length) return
    const hairs = range(count).map(() => { const i = inside[Math.floor(say() * inside.length)]; return [(i % 600) / 10, Math.floor(i / 600) / 10, i] })
    // The hair further up lies over the one further down
    const order = ([x, y]) => { const a = (flow(x, y) * Math.PI) / 180; return -(x * -Math.sin(a) + y * Math.cos(a)) }
    for (const [x, y, i] of hairs.map((one) => [order(one), one]).sort((a, b) => a[0] - b[0]).map(([, one]) => one)) {
      const lock = fbm(x / 2.6 + 7, y / 5.5), length = long(x, y) * say(0.7, 1.25), bend = (lock - 0.5) * 2 * curl, shade = clamp(tone(x, y) + (lock - 0.5) * 0.95 + say(-0.13, 0.13))
      const c = coat(shade), tip = coat(clamp(shade + 0.18)), seed = say(0, 6)
      sheet.stamp({ x, y, turn: flow(x, y) + (lock - 0.5) * 50 + say(-7, 7), reach: length * 1.05 }, (u, v, j) => {
        const t = v / length
        if (t < 0 || t > 1) return
        const off = u - bend * Math.sin(t * 3.4 + seed * 0.12) * length * 0.3, h = thin * Math.sqrt(1 - t) * (0.6 + 0.4 * Math.min(1, t * 6))
        if (Math.abs(off) > h) return
        const under = grown && part[j] < 0.5 && sheet.stamped[j] > 0.5 ? below[j] : base[j]
        return { cover: Math.min(1, (h - Math.abs(off)) * 9) * Math.min(1, t * 9), height: under + 0.3 + 0.7 * lock + 0.22 * (1 - (off / h) ** 2) + 0.12 * t, color: blend(c, tip, t), metal: 0, rough: 0.5 }
      })
    }
  }
  const down = (x, y) => (30 - x) * 0.5
  // The tail with its long feathers
  sheet.ribbon([[42, 236], [52, 234], [56.500, 222], [54.500, 206]], 2.4, (t, d) => { const h = 2.3 * (1 - 0.7 * t); return Math.abs(d) < h ? { height: 4 + h * Math.sqrt(1 - (d / h) ** 2), color: coat(0.45) } : undefined })
  furry(cover((c) => { c.lineWidth = 4.4; c.stroke(new Path2D('M42 236Q54 236 56 220Q56 212 54.500 205')) }), { at: 3, high: 2.4, wide: 2.2, flow: (x, y) => (y > 231 ? -100 : 172), long: () => 7, count: 900, curl: 0.6, tone: () => 0.6 })
  furry(BACK_FOOT, { at: 1.5, high: 5, wide: 7, flow: (x) => mix(75, 20, clamp((x - 6) / 20)), long: () => 4, count: 1600, tone: () => 0.4 })
  paw(sheet, 6.5, 249.5, 5.4)
  arm(furry, sheet, [[27, 90], [21, 103], [13, 104.5]], 2.5, 0.4)
  furry(TORSO, { at: 2, high: 11, wide: 17, flow: down, long: () => 10, count: 11000, curl: 0.6, tone: (x, y) => 0.42 + 0.34 * step(26, 13, x) + 0.1 * fbm(x / 8, y / 14) - 0.14 * step(42, 50, x) })
  furry(FOOT, { at: 5, high: 6.5, wide: 8, flow: (x, y) => mix(80, 10, clamp((x - 9) / 22)), long: () => 4.4, count: 2400, tone: (x) => mix(0.72, 0.52, clamp((x - 8) / 25)) })
  paw(sheet, 9.5, 253, 9)
  furry(THIGH, { grown: true, around: 7, at: 10, high: 7, wide: 15, soft: 4, flow: (x, y) => 16 + (34 - x) * 1.1, long: () => 9, count: 3600, curl: 0.6, tone: (x, y) => 0.52 + 0.12 * fbm(x / 6, y / 8) })
  collar(sheet, distance(cover(TORSO)))
  furry(HEAD, { at: 5, high: 11.5, wide: 14, flow: (x, y) => mix(-84, -28, step(14, 40, x)) + (y > 36 ? 24 * step(36, 42, y) : 0), long: (x) => mix(1.3, 5.4, step(8, 34, x)), count: 8000, thin: 0.24, curl: 0.2, tone: (x, y) => mix(0.72, 0.55, step(8, 30, x)) + 0.18 * step(30, 40, y) * step(34, 20, x) - 0.1 * step(24, 14, y) })
  face(sheet)
  arm(furry, sheet, [[31, 87], [27, 102], [18, 108]], 8.5, 0.6)
  furry(EAR, { at: 15, high: 1.5, wide: 6, soft: 2.5, flow: (x, y) => mix(-30, 6, step(16, 36, y)) + (46 - x) * 0.6, long: (x, y) => mix(5, 10, step(20, 50, y)), count: 4200, thin: 0.34, curl: 0.7, tone: (x, y) => 0.24 + 0.2 * step(30, 62, y) + 0.1 * fbm(x / 4, y / 7) })
  tag(sheet, 30, 83)
  sheet.cut()
  return sheet.maps()
}
/** A front leg, with its paw hanging down. */
function arm(furry, sheet, points, at, tone) {
  const [a, b, c] = points
  furry(cover((p) => { p.lineWidth = 8.5; p.beginPath(); p.moveTo(...a); p.lineTo(...b); p.stroke(); p.lineWidth = 7; p.beginPath(); p.moveTo(...b); p.lineTo(...c); p.lineTo(c[0] - 3.5, c[1] + 3); p.stroke() }), { at, grown: at > 5, high: 5.5, wide: 4.2, soft: 1, flow: (x) => (x > b[0] ? 20 : 62), long: (x) => (x > b[0] ? 5 : 3), count: 1800, thin: 0.28, tone: (x) => tone + 0.2 * step(b[0], c[0], x) })
  paw(sheet, c[0] - 4, c[1] + 4, at + 3.5)
}
/** Toes, each with a claw. */
function paw(sheet, x, y, at) {
  for (const k of [2, 1, 0]) {
    const [tx, ty] = [x + k * 2.1 - 1.6, y + k * 0.9 + 0.8]
    sheet.stamp({ x: tx, y: ty, turn: 30, reach: 3 }, (u, v) => { const r = Math.hypot(u / 1.5, v / 2.1); return r < 1 ? { cover: (1 - r) * 5, height: at + 2.6 * Math.sqrt(1 - r * r), color: coat(0.78 + 0.25 * (fbm(u * 3, v * 1.2) - 0.5)), metal: 0, rough: 0.45 } : undefined })
    sheet.stamp({ x: tx - 0.9, y: ty + 1.7, turn: 30, reach: 2 }, (u, v) => { const h = 0.5 * (1 - clamp(v / 1.5)); return v > -0.4 && v < 1.5 && Math.abs(u) < h ? { cover: (h - Math.abs(u)) * 9, height: at + 1.6 + 0.5 * (1 - v), color: color('#1c1210'), metal: 0, rough: 0.2 } : undefined })
  }
}
function collar(sheet, body) {
  sheet.ribbon([[8, 52], [17, 60], [30, 64], [44, 62], [54, 56]], 3.2, (t, d, way, i) => {
    if (Math.abs(d) > 2.6 || body[i] < -0.9) return
    const seam = Math.abs(Math.abs(d) - 1.9) < 0.2 && (way * 0.9) % 1 < 0.65
    return { cover: Math.min(2.6 - Math.abs(d), body[i] + 0.9) * 8, height: 3.5 + 12 * Math.sqrt(1 - (1 - clamp((body[i] + 1) / 17)) ** 2) + 0.9 * Math.sqrt(1 - (d / 2.7) ** 2) + 0.12 * noise(way * 2, d * 2) + (seam ? 0.2 : 0), color: seam ? color('#cbb8ff') : blend(color('#4a30a0'), color('#7453d6'), fbm(way / 4, d)), metal: 0, rough: 0.4 }
  })
}
function tag(sheet, x, y) {
  const brass = color('#e2ac52'), pale = color('#f3cd84')
  const bone = cover((c) => { c.beginPath(); c.roundRect(x - 15, y - 8.3, 30, 16.6, 1); for (const a of [-1, 1]) for (const b of [-1, 1]) { c.moveTo(x, y); c.arc(x + a * 14.6, y + b * 6, 5.8, 0, 7) } c.fill() })
  const d = distance(blur(bone, 0.7).map((c) => step(0.4, 0.6, c)))
  // A ring through the collar
  sheet.stamp({ x, y: y - 14, reach: 7 }, (u, v) => { const far = 0.75 - Math.abs(Math.hypot(u, v * 0.9) - 4.4); return far > 0 ? { cover: far * 9, height: 17.6 + 0.8 * Math.sqrt(far), color: brass, metal: 1, rough: 0.18 } : undefined })
  sheet.stamp({ x, y, reach: 23 }, (u, v, i) => {
    if (d[i] < 0) return
    const line = clamp(1 - Math.abs(d[i] - 1.9) / 0.3)
    return { cover: d[i] * 8, height: 17.4 + 1.1 * step(0, 1.3, d[i]) - 0.5 * line, color: blend(brass, pale, step(1.5, 3, d[i])), metal: 1, rough: d[i] > 1.9 ? 0.4 : 0.22 }
  })
}
function face(sheet) {
  const black = color('#15100f')
  // The mouth
  sheet.ribbon([[6.5, 35.5], [11, 37], [16, 38], [21.500, 38.5]], 0.8, (t, d) => { const h = 0.42 * (1 - 0.6 * t); return Math.abs(d) < h ? { cover: (h - Math.abs(d)) * 7, raise: -1.1, color: black, metal: 0, rough: 0.6 } : undefined })
  sheet.stamp({ x: 5.2, y: 28.6, turn: 12, reach: 5 }, (u, v) => {
    const r = Math.hypot(u / 3.3, v / (v < 0 ? 2.6 : 3)) , hole = Math.hypot((u + 0.9) / 0.8, (v - 0.4) / 0.6)
    return r < 1 ? { cover: (1 - r) * 8, height: 9.5 + 3.4 * Math.sqrt(1 - r * r) - 1.4 * clamp(1.2 - hole) + 0.14 * noise(u * 5, v * 5), color: hole < 0.9 ? [0.002, 0.002, 0.002] : black, metal: 0, rough: 0.22 } : undefined
  })
  sheet.stamp({ x: 23.500, y: 22.5, turn: -14, reach: 5 }, (u, v) => {
    const r = Math.hypot(u / 2.4, v / 2)
    if (r > 1.42) return
    if (r > 1) return { cover: (1.42 - r) * 5, height: 16 + 0.6 * Math.sqrt(clamp(1 - ((r - 1.18) / 0.24) ** 2)), color: color('#1d0d08'), metal: 0, rough: 0.35 }
    const iris = Math.hypot(u + 0.2, v)
    return { height: 15.6 + 1.7 * Math.sqrt(1 - r * r * 0.95), color: iris < 1 ? [0.002, 0.001, 0.001] : blend(color('#4a220d'), color('#1a0a05'), clamp(iris - 1.3)), metal: 0, rough: 0.04 }
  })
}
