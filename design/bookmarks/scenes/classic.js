// Violet leather with a pattern of lilac and gold foil, a brass eyelet and a silk tassel.
import { Sheet, blend, clamp, color, cover, dice, dome, fbm, mix, noise, range, step, stroke } from '../kit.js'

const outline = 'M13 3H47L56 12V256L30 241L4 256V12Z'
const LONG = 32, FIRST = 6, WIDE = 18.5 // of one eye of the pattern
const EYES = range(8)
const eye = (i, wide) => {
  const at = (side) => range(161).map((k) => `${30 + side * wide * Math.sin((Math.PI * k) / 160) ** 1.15} ${FIRST + LONG * (i + k / 160)}`)
  return `M${at(1).join('L')}L${at(-1).reverse().join('L')}Z`
}
export const silk = blend(color('#9d80f0'), color('#d3c4ff'), 0.6)

export default function draw() {
  const sheet = new Sheet(outline, 2.4)
  const dark = color('#34207c'), mid = color('#4d32ab'), light = color('#8263e6'), foil = color('#c9b4ff'), gold = color('#eebd62')
  sheet.lay(sheet.outline, (x, y) => ({ color: blend(dark, mid, 0.2 + 0.6 * fbm(x / 9, y / 9)), rough: 0.4 + 0.14 * noise(x, y) }))
  const { edge } = sheet
  const inside = edge.map((d) => clamp((d - 5.2) * 10 + 0.5))
  const within = (drawn) => { for (let i = 0; i < drawn.length; i++) drawn[i] *= inside[i]; return drawn }
  const eyes = within(cover((c) => EYES.forEach((i) => c.fill(new Path2D(eye(i, WIDE))))))
  sheet.lay(eyes, (x, y) => ({ color: blend(mid, light, 0.35 + 0.5 * fbm(x / 7, y / 7)) }))
  // Rays between the eyes, from both sides
  const rays = within(cover((c) => {
    c.lineWidth = 0.42
    for (const i of range(9)) for (const side of [-1, 1]) for (const k of range(9)) {
      const [x, y, angle] = [30 + side * 21, FIRST + LONG * i, ((k - 4) * 15 * Math.PI) / 180]
      c.beginPath(); c.moveTo(x - side * Math.cos(angle) * 4.5, y + Math.sin(angle) * 4.5); c.lineTo(x - side * Math.cos(angle) * 14.5, y + Math.sin(angle) * 14.5); c.stroke()
    }
  }))
  for (let i = 0; i < rays.length; i++) rays[i] *= 1 - eyes[i]
  const shiny = { color: foil, metal: 0.8, rough: 0.33, raise: -0.22 }, golden = { color: gold, metal: 1, rough: 0.27, raise: -0.22 }
  sheet.lay(rays, shiny)
  sheet.lay(within(stroke(range(5).flatMap((k) => EYES.map((i) => eye(i, (WIDE * (k + 0.4)) / 5.4))), 0.42)), shiny)
  sheet.lay(within(stroke(EYES.map((i) => eye(i, WIDE)), 1.3)), golden)
  sheet.lay(within(cover((c) => {
    for (const i of range(9)) for (const x of [9, 51]) { c.beginPath(); c.arc(x, FIRST + LONG * i, 2.1, 0, 7); c.fill() }
    for (const i of EYES) { const y = FIRST + LONG * (i + 0.5); c.fill(new Path2D(`M30 ${y - 5}Q30.500 ${y - 0.5} 32.600 ${y}Q30.500 ${y + 0.5} 30 ${y + 5}Q29.500 ${y + 0.5} 27.400 ${y}Q29.500 ${y - 0.5} 30 ${y - 5}Z`)) }
  })), golden)
  // Gilded edges, and a thin line along them
  for (const [at, wide] of [[4.9, 0.4], [0, 1.5]]) sheet.lay(edge.map((d) => clamp((wide - Math.abs(d - at)) * 8 + 0.5)), golden)
  for (let i = 0; i < edge.length; i++) sheet.height[i] -= 1.3 * (1 - step(0, 2.4, edge[i]))

  tassel(sheet, 30, 13)
  return sheet.maps()
}

function tassel(sheet, x, y) {
  const brass = color('#d9a548'), base = 2.4
  // The eyelet, with a hole in it
  sheet.stamp({ x, y, reach: 6 }, (u, v) => {
    const r = Math.hypot(u, v)
    if (r > 5.4) return
    if (r < 2.4) return { height: 0.4, color: [0.004, 0.003, 0.006], metal: 0, rough: 0.8, cover: (2.4 - r) * 10 }
    return { height: base + 1.2 * Math.sqrt(1 - ((r - 3.7) / 1.75) ** 2 * 0.98), color: brass, metal: 1, rough: 0.22, cover: (5.4 - r) * 10 }
  })
  const say = dice(7), strands = range(60).map(() => [say(), say(-1, 1)])
  // The cord, twisted from two threads
  for (const side of [-1, 1]) sheet.stamp({ x, y: y + 7, reach: 9 }, (u, v) => {
    if (v < -7 || v > 9) return
    const d = u - side * 1.05, wide = 1.15
    if (Math.abs(d) > wide) return
    const twist = Math.abs(Math.sin((v * 1.1 + d * 0.8) * Math.PI * 0.55))
    return { height: mix(0.8, base + 1.7, step(-7, -4, v)) + dome(wide - Math.abs(d), wide, 1.1) + 0.35 * twist, color: blend(silk, [0.05, 0.02, 0.16], 0.55 * (1 - twist)), metal: 0, rough: 0.42, cover: (wide - Math.abs(d)) * 10 }
  })
  // The threads, and the head of the tassel that they come from
  sheet.stamp({ x, y: y + 34, reach: 26 }, (u, v) => {
    const down = (v + 16) / 37 // 0 to 1
    if (down < 0) return
    const wide = mix(4.2, 7.4, step(0, 0.35, down)) + 0.5 * Math.sin(down * 7)
    const s = u / wide
    if (Math.abs(s) > 1) return
    const place = (s * 0.5 + 0.5) * 24 + 0.5 * Math.sin(v * 0.13 + s * 3), n = Math.floor(place), part = place - n
    const [tone, off] = strands[n + 3]
    if (down > 0.95 + 0.05 * off) return
    const ridge = Math.sqrt(1 - (part * 2 - 1) ** 2 * 0.96)
    return { height: base + 0.6 + 2.6 * Math.sqrt(1 - s * s * 0.94) + 0.5 * ridge + 0.5 * tone, color: blend(silk, [0.12, 0.05, 0.4], 0.75 - 0.45 * ridge - 0.35 * tone + 0.35 * step(0.75, 1, Math.abs(s))), metal: 0, rough: 0.36, cover: 1 }
  })
  sheet.stamp({ x, y: y + 15, reach: 9 }, (u, v) => {
    const wide = v < 0 ? 4.4 * Math.sqrt(clamp(1 - (v / 4.6) ** 2)) : 4.4 - 0.12 * v
    if (Math.abs(u) > wide || v > 6) return
    const wrapped = v > 0.8 && v < 4.6, ridge = wrapped ? Math.abs(Math.sin((v - 0.8) * Math.PI * 0.79)) : Math.abs(Math.sin(u * 2.2))
    return { height: base + 0.9 + 3 * Math.sqrt(1 - (u / wide) ** 2 * 0.95) * (v < 0 ? Math.sqrt(clamp(1 - (v / 4.8) ** 2)) : 1) + 0.4 * ridge, color: wrapped ? brass : blend(silk, [0.12, 0.05, 0.4], 0.5 - 0.4 * ridge), metal: wrapped ? 1 : 0, rough: wrapped ? 0.3 : 0.4, cover: (wide - Math.abs(u)) * 10 }
  })
}
