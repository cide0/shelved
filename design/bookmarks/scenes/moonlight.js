// Dark blue enamel over engraved silver, with a crescent and stars of brass, and the moon in mother-of-pearl.
import { Sheet, blend, clamp, color, cover, dice, distance, fbm, mix, range, step, stroke, times } from '../kit.js'

const gold = color('#e9b95c'), night = color('#0a1550'), blue = color('#2348b8'), violet = color('#3d2c8f')
const crescent = 'M44.500 4.500A27 27 0 1 0 55.500 38.500A20.500 20.500 0 1 1 44.500 4.500Z'
const body = 'M30 50Q44 53 53 66V238Q48 251 30 258Q12 251 7 238V66Q16 53 30 50Z'
const PHASES = range(5).map((i) => 98 + i * 32)

export default function draw() {
  const sheet = new Sheet(cover((c) => { c.fill(new Path2D(crescent)); c.fill(new Path2D(body)); c.lineWidth = 1; c.stroke(new Path2D('M44.500 5L43.500 21')); c.fill(new Path2D(star(43, 27, 7.5, 8))) }), 3)
  const bodyEdge = distance(cover(body))
  sheet.lay(sheet.outline, { color: gold, metal: 1, rough: 0.24 })
  const enamel = bodyEdge.map((d) => clamp((d - 3) * 10 + 0.5))
  // Under the enamel, waves run around the moon
  sheet.lay(enamel, (x, y) => {
    const far = Math.hypot(x - 30, y - 40), angle = Math.atan2(x - 30, y - 40)
    const wave = Math.sin(far * 2.6 + 1.3 * Math.sin(angle * 60)) * 0.5 + 0.5
    const deep = blend(blend(blue, night, step(70, 170, y)), violet, 0.75 * step(170, 250, y))
    return { color: times(deep, 0.55 + 0.5 * wave), metal: 0, rough: 0.09, height: 2.5 }
  })
  for (let i = 0; i < enamel.length; i++) if (bodyEdge[i] > -1 && bodyEdge[i] < 3) sheet.height[i] = 2.5 + 1.5 * Math.sqrt(clamp(1 - ((bodyEdge[i] - 1.5) / 1.6) ** 2))
  // The moon as it grows and wanes, down the middle
  PHASES.forEach((y, k) => {
    const r = 8.5
    sheet.stamp({ x: 30, y, reach: r + 2 }, (u, v) => {
      const far = Math.hypot(u, v)
      if (far > r + 0.9) return
      if (far > r) return { cover: (r + 0.9 - far) * 10, height: 3.3, color: gold, metal: 1, rough: 0.22 }
      const across = Math.sqrt(r * r - v * v), edge = [0.55, 0, -1, 0, 0.55][k] * across, side = k < 2 ? 1 : k > 2 ? -1 : 1
      const lit = clamp((side * u - edge) * 8 + 0.5)
      const craters = fbm(u / 2.6 + k * 9 + 4, v / 2.6)
      const pearl = blend(blend(color('#efe3c8'), color('#c3cdf0'), fbm(u / 4, v / 2 + k * 5)), color('#e2b9d6'), 0.6 * fbm(u / 3 + 7, v / 5 + k))
      return { height: 2.6 + 0.9 * lit + 0.6 * Math.sqrt(1 - (far / r) ** 2) - 0.7 * lit * step(0.52, 0.72, craters), color: blend(times(night, 0.7), times(pearl, 1 - 0.42 * step(0.46, 0.66, craters)), lit), metal: 0, rough: mix(0.1, 0.24, lit), shine: 0.05 * lit }
    })
  })
  // The stars, and the lines between some of them
  const say = dice(41)
  const places = [[17, 72, 3.4], [43, 78, 2.6], [15, 86, 2], [45, 95, 3.6], [14, 110, 3], [46, 118, 2.2], [13, 128, 2], [47, 137, 3.2], [15, 145, 3.4], [42, 146, 1.8], [20, 175, 1.8], [41, 204, 1.8], [45, 158, 2], [13, 163, 2.2], [47, 176, 3.4], [15, 184, 3], [45, 198, 2.4], [14, 206, 2], [46, 216, 3], [17, 224, 3.4], [41, 238, 2.4], [30, 246, 3.2], [30, 66, 3]]
  const wires = stroke(['M30 66L43 78L45 95M43 78L17 72', 'M46 118L47 137L42 146M15 145L13 128', 'M13 163L15 184L20 175', 'M47 176L45 198L41 204', 'M17 224L30 246L41 238L46 216'], 0.32)
  sheet.lay(wires, { color: gold, metal: 1, rough: 0.25, raise: 0.25 })
  sheet.lay(cover((c) => { for (const [x, y, r] of places) c.fill(new Path2D(star(x, y, r, 4))) }), { color: color('#ffdc93'), metal: 1, rough: 0.18, raise: 0.5 })
  sheet.lay(cover((c) => { for (const _ of range(120)) { c.beginPath(); c.arc(say(10, 50), say(60, 252), say(0.15, 0.42), 0, 7); c.fill() } }).map((c, i) => c * enamel[i]), { color: color('#ffe9b8'), metal: 0.7, rough: 0.3 })
  // The crescent is round, and beaten with a small hammer
  const shape = cover(crescent), d = distance(shape)
  sheet.lay(shape, (x, y, i) => ({ height: 3 + 6.5 * Math.sqrt(clamp(1 - (1 - clamp(d[i] / 8.5)) ** 2)) + 0.5 * fbm(x / 2.2, y / 2.2), color: blend(gold, color('#ffe0a0'), 0.5 * fbm(x / 5, y / 5)), metal: 1, rough: 0.24 }))
  const small = cover(star(43, 27, 7.5, 8)), e = distance(small)
  sheet.lay(small, (x, y, i) => ({ height: 3 + 2.4 * e[i], color: color('#ffdc93'), metal: 1, rough: 0.16 }))
  return sheet.maps()
}
function star(x, y, r, points) {
  return `M${range(points * 2).map((i) => { const far = i % 2 ? r * (points > 4 ? 0.3 : 0.2) : i % 4 && points > 4 ? r * 0.6 : r, a = (Math.PI * i) / points; return `${x + far * Math.sin(a)} ${y - far * Math.cos(a)}` }).join('L')}Z`
}
