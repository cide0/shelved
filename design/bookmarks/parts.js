// What several bookmarks are made of.
import { clamp, noise, step, times } from './kit.js'

/** How far a place is inside an oval, from its middle. */
export const inOval = (u, v, wide, high) => { const r = Math.hypot(u / wide, v / high); return r < 0.01 ? high : ((1 - r) * r) / Math.hypot(u / wide ** 2, v / high ** 2) }
/** A round rim, `wide` across: how high it is where it is `d` from its outer edge. */
export const bead = (d, wide) => Math.sqrt(clamp(1 - (d / (wide / 2) - 1) ** 2))

/**
 * A feather that hangs down from x and y. `look` says its color: how far down (0 to 1), how far from the shaft (-1 to 1) and
 * a number for the barb. It lies `at` that height, and its tip `lift` higher, so that it covers those below.
 */
export function feather(sheet, { x, y, turn = 0, long, wide, at, lift = 0.9, tip = 0.5, barbs = 2.6, shaft, look, rough = 0.34, metal = 0, seed = 0, split = 0.35 }) {
  sheet.stamp({ x, y, turn, reach: long * 1.02 }, (u, v) => {
    const t = v / long
    if (t < 0 || t > 1) return
    const bent = u + 0.02 * long * Math.sin(t * 3 + seed)
    // Wide soon, and round at the tip
    const half = wide * 0.5 * Math.min(1, 0.55 + t * 2.2) * (t > 1 - tip ? Math.sqrt(1 - ((t - 1 + tip) / tip) ** 2) : 1)
    const s = bent / half
    if (Math.abs(s) > 1.02) return
    const along = v - Math.abs(bent) * 1.25, barb = along * barbs
    // Here and there, the barbs have come apart
    const gap = noise(along * 0.9 + seed * 7, bent > 0 ? seed : seed + 40)
    if (Math.abs(s) > 1 - split * step(0.72, 0.95, gap)) return
    const ridge = Math.abs(Math.sin(barb * Math.PI)), quill = clamp(1 - Math.abs(bent) / (0.34 * (1.25 - t)))
    const found = look(t, s, Math.floor(barb))
    return {
      cover: clamp((1 - Math.abs(s)) * half * 8),
      height: at + lift * t + 0.9 * (1 - s * s) * Math.min(1, wide / 9) + 0.16 * ridge + 0.45 * quill - 0.4 * step(0.8, 1, Math.abs(s)),
      color: quill > 0.3 && shaft ? shaft : times(found, 0.82 + 0.2 * ridge + 0.12 * noise(Math.floor(barb) * 3.7, seed)),
      metal: quill > 0.3 && shaft ? 1 : metal, rough,
    }
  })
}
/** The scales of a fish or a dragon, `size` long: how high each place is (0 to 1), and how far it is from the edge of its scale. */
export function scales(way, side, size, across = size) {
  let best = { high: 0, edge: 0, id: 0 }
  // The next row lies under this one
  for (const row of [Math.floor(way / size), Math.floor(way / size) - 1]) {
    const shift = Math.abs(row) % 2 ? 0.5 : 0, column = Math.round(side / across - shift)
    const u = (side / across - shift - column) * 2, t = (way / size - row) / 2
    const edge = 1 - Math.hypot(u * 0.92, Math.max(0, t * 1.9 - 0.75) / 1.12)
    if (edge > 0) best = { high: 0.25 + 0.75 * t, edge, id: row * 31 + column, u, t }
  }
  return best
}
