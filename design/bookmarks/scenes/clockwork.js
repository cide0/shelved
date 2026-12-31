// A pocket watch on a long brass case, through which the wheels can be seen. They turn a drum behind a small
// window, on which the number of the page is.
import { Sheet, blend, clamp, color, cover, distance, fbm, mix, noise, step, times } from '../kit.js'
import { bead } from '../parts.js'

const brass = color('#dba64a'), pale = color('#f0cd85'), copper = color('#c9714a'), steel = color('#aeb6c4'), blue = color('#1d3f9e'), ruby = color('#b01038')
const circle = (x, y, r) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`
const DIAL = [30, 33]
const parts = [circle(...DIAL, 27.5), 'M24 0.500H36Q38 0.500 38 2.500V7H22V2.500Q22 0.500 24 0.500Z', 'M8 46H52V245Q52 257 40 257H20Q8 257 8 245Z']
const outline = cover((c) => parts.forEach((one) => c.fill(new Path2D(one))))
const window = 'M14 66Q30 74 46 66V243Q46 251 38 251H22Q14 251 14 243Z'

/** A wheel with teeth and spokes, seen from the front. */
function wheel(sheet, { x, y, r, teeth, spokes = 5, turn = 0, at, look, hub = 0.24 }) {
  const deep = Math.min(2, (r * 2.2) / teeth * 1.5)
  sheet.stamp({ x, y, reach: r + 1 }, (u, v) => {
    const far = Math.hypot(u, v), angle = Math.atan2(v, u) + turn
    const tooth = clamp(Math.sin(angle * teeth) * 1.6, -1, 1) * 0.5 + 0.5
    let d = (r - deep * (1 - tooth) - far) * 0.75
    const rim = r - deep - Math.max(1.3, r * 0.13)
    if (spokes) {
      const part = (Math.PI * 2) / spokes, off = angle - Math.round(angle / part) * part
      const hole = Math.min(far - r * hub, rim - far, far * Math.abs(Math.sin(off)) - Math.max(0.7, r * 0.06))
      d = Math.min(d, -hole)
    }
    if (d < -0.1) return
    const lines = Math.sin(far * 14) * 0.02
    return { cover: d * 10 + 0.5, height: at + 0.7 * step(0, 0.7, d) + lines + (far < r * hub * 0.75 ? 0.5 : 0), color: times(look, 0.85 + 0.3 * fbm(u / 3 + x, v / 3 + y)), metal: 1, rough: 0.27 + 0.1 * noise(u, v) }
  })
}
/** A ruby in which the axle turns, or a screw. */
const jewel = (sheet, x, y, r, at) => sheet.stamp({ x, y, reach: r + 1.4 }, (u, v) => {
  const far = Math.hypot(u, v)
  if (far > r + 1) return
  if (far > r) return { cover: (r + 1 - far) * 10, height: at + 1.1 * Math.sqrt(clamp(1 - ((far - r - 0.45) / 0.6) ** 2)), color: pale, metal: 1, rough: 0.2 }
  return { height: at + 0.9 * Math.sqrt(1 - (far / r) ** 2 * 0.9) - (far < r * 0.3 ? 0.8 : 0), color: far < r * 0.3 ? steel : ruby, metal: far < r * 0.3 ? 1 : 0, rough: 0.07, shine: far < r * 0.3 ? 0 : 0.25 }
})
const screw = (sheet, x, y, r, at, turn) => sheet.stamp({ x, y, turn, reach: r + 0.5 }, (u, v) => {
  const far = Math.hypot(u, v), slot = Math.abs(v) < r * 0.16
  return far < r ? { cover: (r - far) * 10, height: at + 0.8 * Math.sqrt(1 - (far / r) ** 2 * 0.8) - (slot ? 0.8 : 0), color: slot ? [0.01, 0.01, 0.02] : blue, metal: 1, rough: 0.2 } : undefined
})

export default function draw() {
  const sheet = new Sheet(outline, 5)
  sheet.lay(sheet.outline, (x, y) => ({ color: times(blend(brass, pale, 0.3 * fbm(x / 6, y / 6)), 0.92 + 0.16 * noise(x * 0.6, y * 9)), metal: 1, rough: 0.26 + 0.12 * noise(x * 0.5, y * 12) }))
  for (let i = 0; i < sheet.edge.length; i++) sheet.height[i] -= 1.5 * (1 - step(0, 1.8, sheet.edge[i]))
  // The crown is grooved
  sheet.lay(cover('M22 0H38V7H22Z'), (x) => ({ height: 5.200 - ((x - 30) / 8) ** 2 * 3.2 + 0.5 * Math.abs(Math.sin(x * 2.4)) }))
  // The opening, with a plate at the back that has the stripes of a good watch
  const open = cover(window), deep = distance(open)
  sheet.lay(deep.map((d) => clamp(1 - Math.abs(d + 1.1) / 0.35)), { raise: -0.35 })
  sheet.lay(open, (x, y, i) => {
    const stripe = ((x + y) / 7) % 1
    return { height: mix(5, 0.6, step(0, 0.8, deep[i])) + 0.35 * stripe, color: times(color('#3c4358'), 0.7 + 0.5 * stripe), metal: 1, rough: 0.34 }
  })
  wheel(sheet, { x: 23, y: 83, r: 14, teeth: 28, at: 1.2, look: steel, spokes: 4 })
  wheel(sheet, { x: 40, y: 119, r: 12, teeth: 24, at: 2.1, look: brass, turn: 0.3 })
  wheel(sheet, { x: 20, y: 127, r: 10.5, teeth: 21, at: 1.2, look: copper, turn: 0.2, spokes: 3 })
  wheel(sheet, { x: 33, y: 151, r: 20, teeth: 44, at: 2, look: brass, turn: 0.1, spokes: 6, hub: 0.2 })
  wheel(sheet, { x: 33, y: 151, r: 6.5, teeth: 14, at: 3, look: steel, spokes: 0 })
  wheel(sheet, { x: 20, y: 178, r: 12, teeth: 24, at: 1.1, look: steel, turn: 0.4, spokes: 5 })
  wheel(sheet, { x: 38, y: 192, r: 13.5, teeth: 28, at: 2.1, look: copper, turn: 0.1, spokes: 5 })
  wheel(sheet, { x: 24, y: 218, r: 17, teeth: 36, at: 1.3, look: brass, turn: 0.25, spokes: 5 })
  wheel(sheet, { x: 40, y: 236, r: 9.5, teeth: 20, at: 2.4, look: steel, turn: 0.1, spokes: 4 })
  // What sticks out over the edge of the opening is behind it
  const back = new Sheet(outline, 5)
  const frame = sheet.outline.map((c, i) => clamp(1 - open[i]) * c)
  back.lay(back.outline, (x, y) => ({ color: times(blend(brass, pale, 0.3 * fbm(x / 6, y / 6)), 0.92 + 0.16 * noise(x * 0.6, y * 9)), metal: 1, rough: 0.26 + 0.12 * noise(x * 0.5, y * 12) }))
  sheet.lay(frame, (x, y, i) => ({ height: y < 7 && x > 22 && x < 38 ? sheet.height[i] : 5 - 1.5 * (1 - step(0, 1.8, sheet.edge[i])) - 0.4 * clamp(1 - Math.abs(deep[i] + 1.4) / 0.4), color: [0, 1, 2].map((c) => back.color[c][i]), metal: 1, rough: back.rough[i] }))
  for (const [x, y, r, at] of [[40, 119, 1.7, 3.1], [20, 127, 1.6, 2.2], [33, 151, 2.4, 4], [20, 178, 1.7, 2.1], [38, 192, 1.9, 3.1], [24, 218, 2.3, 2.3], [40, 236, 1.5, 3.4]]) jewel(sheet, x, y, r, at)
  for (const [i, [x, y]] of [[11, 72], [49, 72], [11, 134], [49, 134], [11, 184], [49, 184], [12, 244], [48, 244]].entries()) screw(sheet, x, y, 1.7, 4.8, 20 + i * 67)
  counter(sheet)
  face(sheet)
  return sheet.maps()
}

/** A bridge of brass over the wheels, with the window of the drum in it. */
function counter(sheet) {
  const [x, y] = [30, 99], box = (u, v, wide, high, r) => { const [a, b] = [Math.abs(u) - wide + r, Math.abs(v) - high + r]; return r - Math.hypot(Math.max(a, 0), Math.max(b, 0)) - Math.min(Math.max(a, b), 0) }
  sheet.stamp({ x, y, reach: 24 }, (u, v) => {
    const plate = box(u, v, 22, 13.5, 4), hole = box(u, v, 17.2, 9, 2.2)
    if (plate < 0) return
    if (hole > 1.3) {
      // The drum is round, so its enamel gets darker above and below, and it has grooves at both ends
      const bend = Math.sqrt(1 - (v / 9.6) ** 2), end = Math.abs(u) > 14.6, groove = Math.abs(Math.sin(Math.asin(v / 9.6) * 15))
      if (Math.abs(Math.abs(u) - 14.6) < 0.2) return { height: 1.5, color: [0.01, 0.01, 0.015], metal: 0, rough: 0.5 }
      return end ? { height: 0.8 + 3.4 * bend + 0.4 * groove, color: times(steel, 0.35 + 0.65 * bend), metal: 1, rough: 0.28 } : { height: 0.8 + 3.4 * bend, color: times(color('#fbf3df'), 0.25 + 0.75 * bend), metal: 0, rough: 0.2 }
    }
    if (hole > 0) return { height: 5.8 + 1 * bead(hole, 1.3), color: pale, metal: 1, rough: 0.18 }
    const line = clamp(1 - Math.abs(plate - 1.7) / 0.22)
    return { cover: plate * 8, height: 6 - 1.1 * (1 - step(0, 1, plate)) - 0.3 * line, color: times(blend(brass, pale, 0.35 + 0.3 * fbm(u / 5, v / 5)), 0.92 + 0.16 * noise(u * 9, v * 0.6)), metal: 1, rough: 0.24 + 0.1 * noise(u * 12, v * 0.5) }
  })
  for (const side of [-1, 1]) screw(sheet, x + side * 19.6, y, 1.6, 5.9, 60 + side * 25)
}
function face(sheet) {
  const [x, y] = DIAL, ink = color('#1c1a2a')
  sheet.stamp({ x, y, reach: 29 }, (u, v) => {
    const r = Math.hypot(u, v), angle = Math.atan2(u, -v)
    if (r > 27.5) return
    if (r > 21.5) {
      // The bezel is round, with a grooved ring outside
      const part = (r - 21.5) / 6, groove = part > 0.55 ? 0.35 * Math.abs(Math.sin(angle * 60)) * step(0.55, 0.7, part) : 0
      return { height: 5 + 3.4 * Math.sqrt(clamp(1 - (part * 2 - 0.9) ** 2 * 0.8)) + groove, color: blend(brass, pale, 0.4), metal: 1, rough: 0.2 }
    }
    const minute = angle / (Math.PI / 30), near = Math.abs(minute - Math.round(minute)) * r * (Math.PI / 30)
    const hour = Math.abs(Math.round(minute)) % 5 === 0
    const mark = hour ? Math.min(0.95 - near, r - 13.6, 19.2 - r) : Math.min(0.24 - near, r - 17.4, 19.2 - r)
    const ring = 0.2 - Math.abs(r - 19.8)
    const black = clamp(Math.max(mark, ring) * 10 + 0.5)
    return { height: 5.2 + 0.35 * black + 0.4 * (1 - (r / 21) ** 2), color: blend(times(color('#fbf3df'), 0.9 + 0.12 * fbm(u / 5, v / 5)), ink, black), metal: 0, rough: 0.16 }
  })
  const hand = (degrees, long, wide) => sheet.stamp({ x, y, turn: degrees, reach: long + 2 }, (u, v) => {
    const t = -v / long
    if (t < -0.22 || t > 1) return
    const half = t < 0 ? wide * 0.5 : t < 0.62 ? mix(wide * 0.45, wide, t / 0.62) : (wide * (1 - t)) / 0.38
    return Math.abs(u) < half ? { cover: (half - Math.abs(u)) * 10, height: 7.2 - Math.abs(u) * 0.8, color: color('#1b3f9c'), metal: 1, rough: 0.2 } : undefined
  })
  hand(-58, 12, 1.9)
  hand(48, 18, 1.5)
  sheet.stamp({ x, y, reach: 3 }, (u, v) => { const r = Math.hypot(u, v); return r < 2 ? { cover: (2 - r) * 10, height: 7.4 + 0.8 * Math.sqrt(1 - (r / 2) ** 2), color: pale, metal: 1, rough: 0.15 } : undefined })
}
