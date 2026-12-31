// A dragon of old bronze: worn to a shine where hands touch it, and green in between. Its body winds around
// a disc of jade, which it holds in its claws, and down to the tip of its tail. The number of the page is on the jade.
import { Sheet, blend, blur, clamp, color, cover, curve, distance, fbm, field, mix, noise, range, step, times } from '../kit.js'
import { bead, inOval, scales } from '../parts.js'

const bronze = color('#c98f45'), bright = color('#f3cf85'), brown = color('#4a2a12'), green = color('#2f8f78'), deep = color('#0f3d38')
const BODY = [[40, 34], [40, 52], [36, 69], [27, 85], [17, 101], [13.500, 118], [17.500, 135], [28, 153], [38, 171], [40, 192], [31, 209], [22, 222], [22, 236], [32, 243], [40, 241]]
const skull = 'M2.500 37Q2 30.500 8 29Q13 27.500 20 27Q23 19.500 32 17.500Q43 16.500 49 26Q55 38 52 52L40 55Q33 47.500 27 45Q17 42.500 10 42.500Q3.500 42.500 2.500 37Z'
const jaw = 'M8 47Q7.500 50 11 52Q20 57 30 58.500Q41 60 47 51L32 43Q22 46 14 45.500Q9.500 44.500 8 47Z'

/** The green sits in all that lies deep, and what stands out is bare. `up` goes from 0 to 1. */
const old = (x, y, up, light = 1) => {
  const spots = fbm(x / 3.1 + 40, y / 3.1), bare = clamp(step(0.3, 0.85, up) + 0.9 * (spots - 0.5))
  return { color: times(blend(blend(deep, green, clamp(spots * 1.7 - 0.3)), blend(brown, blend(bronze, bright, step(0.75, 1, up)), step(0.2, 0.7, bare)), step(0.22, 0.6, bare)), light), metal: step(0.3, 0.65, bare), rough: mix(0.62, 0.27, bare) }
}
export default function draw() {
  const sheet = new Sheet(field(0), 2)
  sheet.lay(field(1), { color: deep, rough: 0.6 })
  sheet.watch()
  const stamped = (shape, look) => { for (let i = 0; i < shape.length; i++) sheet.stamped[i] = Math.max(sheet.stamped[i], shape[i]); sheet.lay(shape, look) }
  const all = curve(BODY), end = all.length - 1
  const half = (t) => mix(14, 2.3, clamp((t - 0.06) / 0.94) ** 0.85) * step(-0.1, 0.05, t)
  // The spines along its back
  for (let k = 40; k < end - 30; ) {
    const t = k / end, [x, y] = all[k], [ax, ay] = all[k - 5], [bx, by] = all[k + 5], a = Math.atan2(by - ay, bx - ax)
    const h = half(t), long = 3.4 + h * 0.6
    // Its back is on the right
    const root = [x + Math.sin(a) * h * 0.72, y - Math.cos(a) * h * 0.72]
    const out = [root[0] + Math.sin(a) * long * 1.15 + Math.cos(a) * long * 0.55, root[1] - Math.cos(a) * long * 1.15 + Math.sin(a) * long * 0.55]
    out[0] = Math.min(out[0], 58.8)
    spike(sheet, [root, [mix(root[0], out[0], 0.55) - Math.cos(a) * long * 0.1, mix(root[1], out[1], 0.55) - Math.sin(a) * long * 0.1], out], 0.8 + h * 0.3, 2.5)
    k += Math.round(12 + h * 2.3)
  }
  // The tip of the tail
  const blade = cover('M36 238.500Q41 236 43 229Q51 233 58.500 242.500Q49 247 40.500 254Q41 247 36 243.500Z'), sharp = distance(blade)
  stamped(blade, (x, y, i) => {
    const across = Math.abs(y - 241 - (x - 38) * 0.07), rib = Math.abs(Math.sin((across - (x - 38) * 0.45) * 1.5))
    return { height: 3 + Math.min(sharp[i] * 0.9, 1.6) + 1.3 * step(2.2, 0, across) + 0.35 * rib, ...old(x, y, 0.42 + 0.3 * rib + 0.5 * step(2.5, 1, across) + 0.5 * step(1, 0.2, sharp[i])) }
  })
  sheet.ribbon(BODY, 15, (t, side, way) => {
    const h = half(t), s = side / h
    if (Math.abs(s) > 1) return
    const round = Math.sqrt(1 - s * s * 0.97), size = 1.6 + h * 0.3, bend = Math.asin(clamp(s, -1, 1)) / 1.571
    if (s < -0.36) {
      // Broad plates under the belly
      const plate = (way / (size * 0.95)) % 1, up = step(0, 0.25, plate) * (1 - step(0.8, 1, plate))
      return { cover: (h - Math.abs(side)) * 8, height: 2 + round * h * 0.72 + 0.7 * plate * up, ...old(way, side, 0.25 + 0.6 * up * round) }
    }
    const scale = scales(way, (bend + 0.1) * h * 1.45, size, size * 1.15), keel = clamp(1 - Math.abs(scale.u) * 4)
    const up = scale.edge > 0 ? step(0, 0.35, scale.edge) * (0.45 + 0.55 * scale.t) : 0
    return { cover: (h - Math.abs(side)) * 8, height: 2 + round * h * 0.72 + size * 0.24 * scale.high + 0.25 * keel + 0.3 * up, ...old(way, side + 50, clamp(up * 1.05 * (0.55 + 0.45 * round) + 0.1 * keel)) }
  })

  jade(sheet)

  // The head: two horns, and spikes behind the jaw
  horn(sheet, [[31, 23], [33, 12], [41, 5], [50, 2.500]], 2.7, 5)
  for (const [points, wide] of [[[[44, 38], [52, 40], [58, 49]], 3], [[[42, 46], [50, 51], [55, 62]], 3], [[[36, 52], [41, 60], [42, 70]], 2.6]]) spike(sheet, points, wide, 7.5)
  stamped(cover('M8 41L30 42L40 48L30 52L9 47Z'), { height: 4, color: color('#2a0508'), metal: 0, rough: 0.35 })
  for (const [x, y, long, turn] of [[14, 48, 4.2, 178], [19, 49, 3.6, 176], [24.500, 49.5, 3.4, 176]]) tooth(sheet, x, y, long, turn)
  const lay = (path, high, wide, more) => {
    const shape = cover(path), d = distance(shape), soft = blur(d.map((v) => high * Math.sqrt(clamp(1 - (1 - clamp(v / wide)) ** 2))), 0.8)
    stamped(shape, (x, y, i) => {
      const scale = scales(x * 0.85 + y * 0.5 + 60, y * 0.85 - x * 0.5, 3.4, 3.6), on = more(x, y), up = step(0, 0.35, scale.edge) * (0.5 + 0.5 * (scale.t ?? 0))
      return { height: 4 + soft[i] + on * (0.75 * scale.high + 0.35 * up) + 0.35 * (1 - on) * fbm(x / 1.4, y / 1.4), ...old(x, y, mix(0.35 + 0.5 * clamp(soft[i] / high) + 0.25 * (fbm(x / 2, y / 2) - 0.5), 0.15 + 0.85 * up, on)) }
    })
  }
  lay(jaw, 4.6, 6, (x) => step(20, 30, x))
  for (const [x, y, long, turn] of [[7, 40.5, 5.4, 6], [11.5, 41, 3.4, 4], [15.5, 41.5, 3.8, 2], [20, 42.5, 3.2, 0], [24, 43.5, 2.8, -4]]) tooth(sheet, x, y, long, turn)
  lay(skull, 7, 11, (x, y) => step(24, 33, x + (y - 30) * 0.25))
  // Lips, the bridge of the nose and the brow
  bump(sheet, [[4, 40], [10, 41.3], [18, 41.5], [27, 44], [35, 49]], 1.1, 1.3)
  bump(sheet, [[8, 31], [14, 30], [20, 30]], 1.6, 1)
  bump(sheet, [[17, 32.5], [22, 27.5], [28, 24.5], [36, 25.5], [43, 30]], 2, 3)
  for (const k of range(4)) spike(sheet, [[37 + k * 3.6, 20.5 + k * 3.4], [41.5 + k * 3.7, 18.5 + k * 3.2], [46 + k * 3.4, 18.5 + k * 4]], 1.9, 9)
  spike(sheet, [[9.500, 30.5], [8.500, 27], [9.500, 23]], 1.9, 8)
  sheet.stamp({ x: 6.8, y: 33.5, turn: 30, reach: 3 }, (u, v) => { const r = Math.hypot(u / 1.9, v / 1.1); return r < 1 ? { cover: (1 - r) * 5, raise: -1.6 * Math.sqrt(1 - r), color: [0.01, 0.006, 0.004], metal: 0 } : undefined })
  horn(sheet, [[37, 23], [43, 13], [51, 9], [58, 11]], 3.6, 10.5)
  eye(sheet, 26.5, 30.5)
  sheet.cut()
  return sheet.maps()
}
function jade(sheet) {
  const [x, y, r] = [40, 118, 18.8]
  sheet.stamp({ x, y, reach: r + 1 }, (u, v) => {
    const far = Math.hypot(u, v), d = r - far
    if (d < 0) return
    if (d < 2.4) return { cover: d * 8, height: 8.5 + 1.5 * bead(d, 2.4), ...old(u + 30, v + 60, 0.75 + 0.35 * bead(d, 2.4)) }
    const cloud = fbm(u / 9 + 5, v / 6 + 2)
    return { height: 8.7 + 1.1 * Math.sqrt(clamp((d - 2.4) / 9)), color: blend(color('#7fbf9a'), color('#d3ecd2'), clamp(1.5 * cloud - 0.2)), metal: 0, rough: 0.14, shine: 0.05 }
  })
  // Two feet hold it at its rim
  for (const side of [-1, 1]) {
    const at = (degrees, far) => { const a = ((180 - side * degrees) * Math.PI) / 180; return [x + Math.cos(a) * far, y + Math.sin(a) * far] }
    for (const k of [2, 1, 0]) spike(sheet, [at(34 + k * 6, r + 5), at(28 + k * 15, r + 2.4), at(26 + k * 18, r - 0.6), at(26 + k * 18, r - 4.2)], 3, 10)
    // The scales go on over the back of the foot
    sheet.stamp({ x: at(38, r + 4.4)[0], y: at(38, r + 4.4)[1], turn: side * 38, reach: 7 }, (u, v) => {
      const d = inOval(u, v, 4, 6), scale = scales(v + 40, u, 2.6, 2.8)
      return d > 0 ? { cover: d * 5, height: 10 + 2.6 * Math.sqrt(clamp(d / 4)) + 0.4 * scale.high, ...old(u + 12, v + side * 30, clamp(0.25 + 0.8 * step(0, 0.35, scale.edge))) } : undefined
    })
  }
}
function spike(sheet, points, wide, at) {
  sheet.ribbon(points, wide + 0.5, (t, side, way) => {
    const h = Math.max(0.25, wide * (1 - t) ** 0.8), s = Math.abs(side) / h
    if (s > 1) return
    return { cover: (h - Math.abs(side)) * 8, height: at + 0.5 + h * 1.1 * (1 - s) + 0.6 * t, ...old(way + points[0][0] * 3, side + points[0][1], clamp(0.35 + 0.8 * (1 - s) * 0.6 + 0.5 * t)) }
  })
}
function horn(sheet, points, wide, at) {
  sheet.ribbon(points, wide + 1, (t, side, way) => {
    const ring = Math.abs(Math.sin(way * 1.35 + side * 0.15)) * (1 - step(0.55, 0.85, t)), h = Math.max(0.35, wide * (1 - t) ** 0.7) * (0.94 + 0.06 * ring), s = Math.abs(side) / h
    if (s > 1) return
    return { cover: (h - Math.abs(side)) * 8, height: at + h * 1.15 * Math.sqrt(1 - s * s * 0.97) + 0.4 * ring, ...old(way + 9, side, clamp(0.45 + 0.3 * ring + 0.35 * t + 0.1 * (1 - s))) }
  })
}
function bump(sheet, points, wide, high) {
  sheet.ribbon(points, wide, (t, side) => { const h = wide * Math.min(1, 0.4 + 2.4 * Math.min(t, 1 - t)), s = Math.abs(side) / h; return s < 1 ? { cover: (1 - s) * 3, raise: high * (1 - s * s) ** 1.2, color: bronze, metal: 1, rough: 0.3 } : undefined })
}
const tooth = (sheet, x, y, long, turn) => sheet.stamp({ x, y, turn, reach: long }, (u, v) => {
  const t = v / long, h = long * 0.27 * (1 - t) ** 0.8
  return t >= 0 && t < 1 && Math.abs(u) < h ? { cover: (h - Math.abs(u)) * 8, height: 7.2 + h * 1.2 * Math.sqrt(1 - (u / h) ** 2), color: color('#efe2c0'), metal: 0, rough: 0.25 } : undefined
})
function eye(sheet, x, y) {
  sheet.stamp({ x, y, turn: -14, reach: 6 }, (u, v) => {
    const lid = Math.abs(v) / (2.7 * Math.sqrt(clamp(1 - (u / 4.4) ** 2)) + 0.001)
    if (lid > 1.35 || Math.abs(u) > 4.4) return
    if (lid > 1) return { cover: (1.35 - lid) * 6, height: 11.6, ...old(u, v, 0.8) }
    const r = Math.hypot(u, v), slit = Math.abs(u) / (0.75 * Math.sqrt(clamp(1 - (v / 2.6) ** 2)) + 0.001) < 1
    return { height: 10.6 + 1.7 * Math.sqrt(clamp(1 - (r / 4.4) ** 2)), color: slit ? [0.004, 0.002, 0.001] : blend(color('#ffc21e'), color('#c4300a'), step(0.8, 3.2, r) * (0.75 + 0.4 * noise(Math.atan2(v, u) * 6, 2))), metal: 0, rough: 0.05, shine: slit ? 0 : 0.45 }
  })
}
