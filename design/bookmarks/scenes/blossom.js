// Pale porcelain with a gold rim, and the branch of a cherry tree on it, whose blossoms are laid on petal by petal.
// In the middle, its twigs grow around a clear place, for the number of the page.
import { Sheet, blend, clamp, color, cover, dice, fbm, field, mix, noise, range, step, times } from '../kit.js'

const gold = color('#e6b45c'), pink = color('#f7a9c0'), rose = color('#d94f7e'), pale = color('#fdeaf0'), bark = color('#5a3423'), grey = color('#8a6a58')
const board = 'M7 40Q7 14 30 14Q53 14 53 40V236Q53 257 30 257Q7 257 7 236Z'
const BRANCH = [[57, 262], [45, 230], [30, 206], [21, 186], [23, 166], [18, 148], [11.500, 132], [10.500, 112], [14, 95], [22, 78], [24, 52], [31, 32], [32, 18]]
const TWIGS = [[[21, 178], [36, 172], [45, 160]], [[20, 153], [35, 143], [46.500, 130], [49.500, 112], [45, 95], [36, 88]], [[21, 80], [36, 76], [46, 62]], [[23, 60], [15, 48], [14, 36]], [[36, 217], [22, 222], [14, 234]], [[27, 42], [40, 38], [45, 30]]]

export default function draw() {
  const sheet = new Sheet(board, 2.6)
  sheet.watch()
  const { edge } = sheet, say = dice(5)
  sheet.lay(field(1), (x, y) => ({ color: blend(blend(color('#f4efe4'), color('#e9e4dc'), fbm(x / 14, y / 14)), color('#eebccb'), 0.85 * step(120, 262, y + 8 * fbm(x / 9, y / 30))), rough: 0.12 }))
  // A far mountain and mist, painted under the glaze
  const hills = [[196, 13, '#d9a9bd', 0.5], [214, 10, '#c98fa9', 0.5], [232, 8, '#b57896', 0.55]]
  for (const [y0, high, tone, much] of hills) sheet.lay(field(1), (x, y) => { const top = y0 - high * fbm(x / 17 + y0, 3) * 1.6; return { color: blend([0, 1, 2].map((c) => sheet.color[c][Math.floor(y * 10) * 600 + Math.floor(x * 10)]), color(tone), much * step(top, top + 0.5, y) * (1 - 0.8 * step(top, top + 20, y))) } })
  for (let i = 0; i < edge.length; i++) if (edge[i] > 0 && edge[i] < 1.7) sheet.set(i, clamp((1.7 - edge[i]) * 8), { height: 2.7 + 0.8 * Math.sqrt(clamp(1 - ((edge[i] - 0.8) / 0.95) ** 2)), color: gold, metal: 1, rough: 0.22 })

  const wood = (points, from, to) => sheet.ribbon(points, from + 1, (t, side, way, i) => {
    const h = mix(from, to, t) * (0.86 + 0.32 * noise(way / 3.1 + from * 9, side > 0 ? 1 : 5)), s = side / h
    if (Math.abs(s) > 1 || (edge[i] < 1.7 && t < 0.2)) return
    const rough = fbm(way / 0.8, side * 2.5 + from * 7), ring = clamp(1 - Math.abs(noise(way / 1.3, from) - 0.5) * 9)
    return { cover: (h - Math.abs(side)) * 8, height: 2.8 + h * 1.15 * Math.sqrt(1 - s * s * 0.96) + 0.5 * rough + 0.25 * ring, color: times(blend(bark, grey, clamp(rough * 1.5 - 0.35 + 0.5 * ring)), 0.75 + 0.3 * rough), metal: 0, rough: 0.55 }
  })
  for (const twig of TWIGS) wood(twig, 1.3, 0.5)
  wood(BRANCH, 3.3, 1)

  for (const [x, y, r, turn] of [[45, 160, 7, 10], [46, 60, 8, 30], [17, 184, 8, 0], [14, 234, 6.5, 40], [36, 208, 7, 60], [44, 136, 8, 20], [14, 137, 7, 50], [24, 72, 7, 66], [44.5, 92, 7, 33], [15, 92, 5.5, 5], [30, 145, 5, 15]]) blossom(sheet, x, y, r, turn, 5.2, say)
  for (const [x, y, turn] of [[38, 168, 60], [28, 171, 20], [34, 77, 50], [27, 226, -60], [26, 158, 40], [35, 87, -80], [15, 170, -70], [50, 236, 60]]) bud(sheet, x, y, turn)
  // Those at the top stick out over the edge
  for (const [x, y, r, turn, at] of [[12, 42, 9.5, 20, 5.5], [48, 40, 10, 44, 5.6], [40, 13, 11, 8, 6.2], [17, 20, 13, 30, 7], [34, 34, 13.5, 0, 8.2]]) blossom(sheet, x, y, r, turn, at, say)
  // And some petals are falling
  for (const [x, y, turn, r] of [[16, 208, 40, 4.4], [44, 190, 130, 4.4], [31, 238, 75, 4.8], [14, 157, 200, 3.8], [47, 176, 20, 3.6], [24, 248, 160, 3.8]]) petal(sheet, x, y, turn, r, 3, 0.7)
  sheet.cut(sheet.outline)
  return sheet.maps()
}
/** From its root at x and y. It is a bowl with a notch at the end. */
function petal(sheet, x, y, turn, long, at, lift, tone = 0) {
  sheet.stamp({ x, y, turn: turn + 180, reach: long * 1.05 }, (u, v) => {
    const t = v / long
    if (t < 0 || t > 1) return
    const notch = 0.12 * clamp(1 - Math.abs(u / long) * 9), h = long * 0.52 * (t < 0.6 ? Math.sin((Math.PI / 2) * (t / 0.6)) ** 0.8 : Math.sqrt(1 - ((t - 0.6) / 0.41) ** 2))
    const s = u / h, end = (1 - notch - 0.05 * (u / long) ** 2) - t
    if (Math.abs(s) > 1 || end < 0) return
    const vein = Math.abs(Math.sin((u / (0.15 + t)) * 2.2)), wave = Math.sin(t * 5 + u * 1.1 + turn)
    return {
      cover: Math.min((h - Math.abs(u)) * 7, end * long * 7),
      height: at + lift * long * 0.2 * t * t + long * 0.07 * s * s + 0.12 * vein * t + 0.16 * wave * t,
      color: blend(blend(rose, pink, step(0, 0.3, t)), pale, clamp(step(0.2, 0.95, t) * 0.85 + 0.1 * vein * t - tone)), metal: 0, rough: 0.4,
    }
  })
}
function blossom(sheet, x, y, r, turn, at, say) {
  const tone = say(0, 0.25)
  for (const k of [0, 2, 4, 1, 3]) petal(sheet, x, y, turn + k * 72 + say(-5, 5), r * say(0.94, 1.04), at + (k % 2) * 0.35, 1, tone)
  sheet.stamp({ x, y, reach: r * 0.2 }, (u, v) => { const f = Math.hypot(u, v) / (r * 0.17); return f < 1 ? { cover: (1 - f) * 4, height: at + 0.8, color: times(rose, 0.7), metal: 0, rough: 0.5 } : undefined })
  for (const k of range(13)) {
    const a = ((k * 360) / 13 + say(-9, 9)) * (Math.PI / 180), far = r * say(0.24, 0.42), tip = [x + Math.sin(a) * far, y - Math.cos(a) * far]
    sheet.ribbon([[x, y], [mix(x, tip[0], 0.5), mix(y, tip[1], 0.5)], tip], 0.5, (t, d) => (Math.abs(d) < 0.2 ? { height: at + 1 + 0.9 * t, color: color('#f9c6d2'), metal: 0, rough: 0.4 } : undefined))
    sheet.stamp({ x: tip[0], y: tip[1], reach: 1 }, (u, v) => { const f = Math.hypot(u, v) / (0.34 + r * 0.035); return f < 1 ? { cover: (1 - f) * 6, height: at + 2 + 0.6 * Math.sqrt(1 - f * f), color: color('#f2b632'), metal: 0.5, rough: 0.35 } : undefined })
  }
}
function bud(sheet, x, y, turn) {
  sheet.stamp({ x, y, turn, reach: 5 }, (u, v) => {
    const t = (v + 3.2) / 6.4, h = 2.1 * Math.sin(Math.PI * clamp(t) ** 1.2) ** 0.7
    if (t < 0 || t > 1 || Math.abs(u) > h) return
    const cup = t > 0.68, fold = Math.abs(Math.sin(u * 1.6 + v * 0.7))
    return { cover: (h - Math.abs(u)) * 7, height: 4 + h * 0.9 * Math.sqrt(1 - (u / h) ** 2) + 0.25 * fold, color: cup ? color('#7a2f3c') : blend(rose, pink, 0.3 + 0.5 * fold), metal: 0, rough: 0.4 }
  })
}
