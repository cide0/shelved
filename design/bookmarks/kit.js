// Draws the maps of a bookmark in the browser: its outline, its height, its colors and what it is made of. All places are
// in the units of the bookmark, which is 60 wide and 260 high.
export const K = 10
export const [W, H] = [60 * K, 260 * K]
export const field = (value = 0) => new Float32Array(W * H).fill(value)
export const range = (count) => Array.from({ length: count }, (_, i) => i)
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x))
export const mix = (a, b, t) => a + (b - a) * t
export const step = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t) }
/** The same numbers every time. */
export function dice(seed) {
  return (min = 0, max = 1) => {
    seed = (seed * 16807) % 2147483647
    return min + (seed / 2147483647) * (max - min)
  }
}
const linear = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
/** A color as light, from #RRGGBB. */
export const color = (hex) => [1, 3, 5].map((at) => linear(parseInt(hex.slice(at, at + 2), 16) / 255))
export const blend = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)]
export const times = (a, k) => [a[0] * k, a[1] * k, a[2] * k]
/** Several colors one after the other: [0, '#...', 0.4, '#...', ...]. */
export function ramp(...stops) {
  const all = range(stops.length / 2).map((i) => [stops[i * 2], color(stops[i * 2 + 1])])
  return (t) => {
    let i = 0
    while (i < all.length - 2 && t > all[i + 1][0]) i++
    const [[a, from], [b, to]] = [all[i], all[i + 1]]
    return blend(from, to, clamp((t - a) / (b - a)))
  }
}
const cell = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s) }
/** Soft noise from 0 to 1, about one bump per unit. */
export function noise(x, y) {
  const [i, j] = [Math.floor(x), Math.floor(y)], [f, g] = [x - i, y - j]
  const [u, v] = [f * f * (3 - 2 * f), g * g * (3 - 2 * g)]
  return mix(mix(cell(i, j), cell(i + 1, j), u), mix(cell(i, j + 1), cell(i + 1, j + 1), u), v)
}
export const fbm = (x, y) => noise(x, y) * 0.52 + noise(x * 2.03 + 11, y * 2.03 + 7) * 0.26 + noise(x * 4.1 + 3, y * 4.1 + 5) * 0.14 + noise(x * 8.3, y * 8.3) * 0.08

const canvas = new OffscreenCanvas(W, H), pen = canvas.getContext('2d', { willReadFrequently: true })
/** How much of each place is covered by what is drawn in white. `draw` gets the pen, or it is a path. */
export function cover(draw) {
  pen.setTransform(1, 0, 0, 1, 0, 0)
  pen.globalCompositeOperation = 'source-over'
  pen.clearRect(0, 0, W, H)
  pen.setTransform(K, 0, 0, K, 0, 0)
  pen.fillStyle = pen.strokeStyle = '#fff'
  pen.lineCap = pen.lineJoin = 'round'
  if (typeof draw === 'string') pen.fill(new Path2D(draw))
  else draw(pen)
  const { data } = pen.getImageData(0, 0, W, H), out = field()
  for (let i = 0; i < out.length; i++) out[i] = data[i * 4 + 3] / 255
  return out
}
export const stroke = (path, width) => cover((c) => { c.lineWidth = width; for (const one of [path].flat()) c.stroke(new Path2D(one)) })

const FAR = 1e10
function pass(grid, offset, stride, length, f, v, z) {
  v[0] = 0; z[0] = -FAR; z[1] = FAR; f[0] = grid[offset]
  for (let q = 1, k = 0, s = 0; q < length; q++) {
    f[q] = grid[offset + q * stride]
    do { const r = v[k]; s = (f[q] - f[r] + q * q - r * r) / (q - r) / 2 } while (s <= z[k] && --k > -1)
    k++; v[k] = q; z[k] = s; z[k + 1] = FAR
  }
  for (let q = 0, k = 0; q < length; q++) {
    while (z[k + 1] < q) k++
    grid[offset + q * stride] = f[v[k]] + (q - v[k]) ** 2
  }
}
function flood(grid) {
  const n = Math.max(W, H), f = new Float64Array(n), v = new Uint16Array(n), z = new Float64Array(n + 1)
  for (let x = 0; x < W; x++) pass(grid, x, W, H, f, v, z)
  for (let y = 0; y < H; y++) pass(grid, y * W, 1, W, f, v, z)
}
/** How far it is to the edge: more than 0 inside, less outside. */
export function distance(covered) {
  const outer = new Float64Array(W * H).fill(FAR), inner = new Float64Array(W * H), out = field()
  for (let i = 0; i < covered.length; i++) {
    const a = covered[i]
    if (a > 0.99) { outer[i] = 0; inner[i] = FAR }
    else if (a > 0.01) { const d = 0.5 - a; outer[i] = d > 0 ? d * d : 0; inner[i] = d < 0 ? d * d : 0 }
  }
  flood(outer); flood(inner)
  for (let i = 0; i < out.length; i++) out[i] = (Math.sqrt(inner[i]) - Math.sqrt(outer[i])) / K
  return out
}
export function blur(source, radius) {
  const r = Math.max(1, Math.round((radius * K) / 2)), share = 1 / (2 * r + 1)
  let a = Float32Array.from(source), b = field()
  const along = (from, to, count, length, stride, next) => {
    for (let l = 0; l < count; l++) {
      const start = l * next
      let sum = 0
      for (let q = -r; q <= r; q++) sum += from[start + clamp(q, 0, length - 1) * stride]
      for (let q = 0; q < length; q++) {
        to[start + q * stride] = sum * share
        sum += from[start + Math.min(length - 1, q + r + 1) * stride] - from[start + Math.max(0, q - r) * stride]
      }
    }
  }
  for (let time = 0; time < 3; time++) { along(a, b, H, W, 1, W); along(b, a, W, H, W, 1) }
  return a
}
/** A round edge that is `high` as soon as it is `wide` away from the outline. */
export const dome = (d, wide, high) => { const t = 1 - clamp(d / wide); return high * Math.sqrt(1 - t * t) }
export const map = (source, change) => { const out = field(); for (let i = 0; i < out.length; i++) out[i] = change(source[i], (i % W + 0.5) / K, (Math.floor(i / W) + 0.5) / K, i); return out }

/** A soft curve through all points, in small steps. */
export function curve(points, dense = 5) {
  const p = [points[0], ...points, points.at(-1)], out = []
  for (let i = 1; i < p.length - 2; i++) {
    const steps = Math.ceil(Math.hypot(p[i + 1][0] - p[i][0], p[i + 1][1] - p[i][1]) * dense)
    for (let k = 0; k < steps; k++) {
      const t = k / steps
      out.push([0, 1].map((c) => 0.5 * (2 * p[i][c] + (p[i + 1][c] - p[i - 1][c]) * t + (2 * p[i - 1][c] - 5 * p[i][c] + 4 * p[i + 1][c] - p[i + 2][c]) * t * t + (3 * p[i][c] - p[i - 1][c] - 3 * p[i + 1][c] + p[i + 2][c]) * t ** 3)))
    }
  }
  return [...out, points.at(-1)]
}

/** The bookmark as it grows, layer by layer. */
export class Sheet {
  constructor(outline, height = 2) {
    this.outline = typeof outline === 'string' ? cover(outline) : outline
    this.edge = distance(this.outline)
    this.height = field(height); this.metal = field(); this.rough = field(0.5); this.shine = field()
    this.color = [field(0.2), field(0.2), field(0.2)]
  }
  /** Changes one place. What is not said stays as it is. A height can start from the one below. */
  set(i, share, { height, raise, metal, rough, color, shine }) {
    if (share <= 0) return
    if (raise !== undefined) this.height[i] += raise * share
    if (height !== undefined) this.height[i] = mix(this.height[i], height, share)
    if (metal !== undefined) this.metal[i] = mix(this.metal[i], metal, share)
    if (rough !== undefined) this.rough[i] = mix(this.rough[i], rough, share)
    if (shine !== undefined) this.shine[i] = mix(this.shine[i], shine, share)
    if (color) for (const c of [0, 1, 2]) this.color[c][i] = mix(this.color[c][i], color[c], share)
  }
  /** `look` is the same everywhere, or says it for each place. */
  lay(covered, look) {
    const says = typeof look === 'function'
    for (let i = 0; i < covered.length; i++) if (covered[i] > 0) this.set(i, covered[i], says ? look((i % W + 0.5) / K, (Math.floor(i / W) + 0.5) / K, i) : look)
    return this
  }
  /** One small thing at a place, turned by some degrees: `look` gets the place from its middle, and says how much is covered. */
  stamp({ x, y, turn = 0, reach }, look) {
    const [s, c] = [Math.sin((turn * Math.PI) / 180), Math.cos((turn * Math.PI) / 180)]
    const [x0, x1] = [Math.max(0, Math.floor((x - reach) * K)), Math.min(W - 1, Math.ceil((x + reach) * K))]
    const [y0, y1] = [Math.max(0, Math.floor((y - reach) * K)), Math.min(H - 1, Math.ceil((y + reach) * K))]
    for (let py = y0; py <= y1; py++) for (let px = x0; px <= x1; px++) {
      const [dx, dy] = [(px + 0.5) / K - x, (py + 0.5) / K - y], i = py * W + px
      const found = look(dx * c + dy * s, dy * c - dx * s, i)
      if (!found) continue
      const share = clamp(found.cover ?? 1)
      this.set(i, share, found)
      if (this.stamped) this.stamped[i] = Math.max(this.stamped[i], share)
    }
    return this
  }
  /**
   * Something long that bends along a curve: `look` gets how far along it is (0 to 1), how far to the side (less than 0 is on
   * the left on the way), and how long the way was until there.
   */
  ribbon(points, reach, look) {
    const all = curve(points), near = new Map()
    let way = 0
    all.forEach(([x, y], k) => {
      if (k) way += Math.hypot(x - all[k - 1][0], y - all[k - 1][1])
      const [bx, by] = all[Math.min(k + 1, all.length - 1)], [ax, ay] = all[Math.max(k - 1, 0)]
      for (let py = Math.max(0, Math.floor((y - reach) * K)); py <= Math.min(H - 1, (y + reach) * K); py++)
        for (let px = Math.max(0, Math.floor((x - reach) * K)); px <= Math.min(W - 1, (x + reach) * K); px++) {
          const [dx, dy] = [(px + 0.5) / K - x, (py + 0.5) / K - y], far = Math.hypot(dx, dy), i = py * W + px, old = near.get(i)
          if (far < reach && (!old || far < old[0])) near.set(i, [far, k / (all.length - 1), Math.sign((bx - ax) * dy - (by - ay) * dx) * -far, way])
        }
    })
    for (const [i, [, t, side, along]] of near) {
      const found = look(t, side, along, i)
      if (!found) continue
      const share = clamp(found.cover ?? 1)
      this.set(i, share, found)
      if (this.stamped) this.stamped[i] = Math.max(this.stamped[i], share)
    }
    return this
  }
  /** From here on, it remembers where something was stamped. That can become the new outline, such as the tips of feathers. */
  watch() { this.stamped = field() }
  cut(also) {
    this.outline = this.stamped.map((c, i) => Math.max(c, also ? also[i] : 0))
    this.edge = distance(this.outline)
    // The cut itself doesn't shine
    for (let i = 0; i < this.edge.length; i++) if (this.edge[i] < 0.15) { this.metal[i] = 0; this.rough[i] = 0.9; for (const c of this.color) c[i] *= 0.6 }
  }
  maps() {
    // Outside, the height goes on as at the edge, so that the edge is not steep.
    let edge = range(W * H).filter((i) => this.edge[i] >= -0.05)
    const known = new Uint8Array(W * H)
    for (const i of edge) known[i] = 1
    for (let time = 0; time < 60; time++) {
      const next = []
      for (const i of edge) for (const j of [i - 1, i + 1, i - W, i + W]) if (j >= 0 && j < W * H && !known[j]) {
        known[j] = 1; next.push(j)
        this.height[j] = this.height[i]; this.metal[j] = this.metal[i]; this.rough[j] = this.rough[i]; this.shine[j] = this.shine[i]
        for (const c of this.color) c[j] = c[i]
      }
      edge = next
    }
    const relief = new Float32Array(W * H * 4), paint = new Float32Array(W * H * 4)
    for (let i = 0; i < W * H; i++) {
      relief.set([this.edge[i], this.height[i], this.metal[i], this.rough[i]], i * 4)
      paint.set([this.color[0][i], this.color[1][i], this.color[2][i], this.shine[i]], i * 4)
    }
    return { width: W, height: H, relief, paint }
  }
}
