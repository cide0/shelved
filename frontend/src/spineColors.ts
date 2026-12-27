// The color of a title on a spine. Nothing is between the letters and the design of the spine, so the color depends on
// what is behind them: the design is drawn very small, and the title gets a color of the cover that can be read well
// there. Where a design has light and dark parts behind the title, no single color can be read on all of them. Then the
// letters also have a thin outline in the opposite tone.
import { paint } from './wheel/coinPicture.ts'

export interface TitleColors {
  ink: string
  /** The color of the outline, if there has to be one. */
  outline?: string
}

/** The place of a title, where the whole spine is 1 wide and 1 high. */
export interface Place {
  x: number
  y: number
  width: number
  height: number
}

/** How wide the outline is on both sides of a line together, at a letter size of 1. */
export const outlineWidth = 0.2

/** The shading of BookSpine, which makes a spine look round: where, which color, and how much of it. */
export const shading = [
  [0, 'dark', 0.52], [9, 'dark', 0.2], [15, 'dark', 0], [15, 'light', 0], [22, 'light', 0.1], [36, 'light', 0.3],
  [50, 'light', 0.1], [62, 'light', 0], [62, 'dark', 0], [66, 'dark', 0.06], [88, 'dark', 0.3], [100, 'dark', 0.58],
] as const

/* ---------- Choosing the colors ---------- */
/** For covers whose own colors are all too similar to what is behind the title. */
const neutral = ['#FFFFFF', '#1B1720']
/** What a title needs at least, as for the contrast of all texts: https://www.w3.org/TR/WCAG22/#contrast-minimum */
const readable = 4.5
/** Only this part of the place may have less, such as a few dots in a pattern. */
const ignored = 0.03
/** The letters and their outline differ at least this much. */
const outlined = 6

/** How much each part of a color shines: https://www.w3.org/TR/WCAG22/#dfn-relative-luminance */
const lights = Array.from({ length: 256 }, (_, i) => (i <= 10 ? i / 255 / 12.92 : ((i / 255 + 0.055) / 1.055) ** 2.4))
/** How light a color is, so that the difference between two of them is their contrast. */
const toneOf = (red: number, green: number, blue: number): number =>
  Math.log(0.2126 * lights[red]! + 0.7152 * lights[green]! + 0.0722 * lights[blue]! + 0.05)
const partsOf = (color: string) => [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16)) as [number, number, number]
const toneOfColor = (color: string): number => toneOf(...partsOf(color))

/** From black to white in small steps: how much of the place behind a title has each tone. */
type Tones = number[]
const steps = 100
const darkest = Math.log(0.05)
const stepSize = (Math.log(1.05) - darkest) / steps
const stepOf = (tone: number): number => Math.round((tone - darkest) / stepSize)

export function tonesOf(pixels: ArrayLike<number>): Tones {
  const tones: Tones = Array(steps + 1).fill(0)
  for (let i = 0; i < pixels.length; i += 4) tones[stepOf(toneOf(pixels[i]!, pixels[i + 1]!, pixels[i + 2]!))]! += 4 / pixels.length
  return tones
}

/** The contrast that a color has at least, without the small part that is ignored. */
export function leastContrast(color: string, tones: Tones): number {
  const own = stepOf(toneOfColor(color))
  let left = ignored
  for (let distance = 0; distance <= steps; distance++) {
    left -= (tones[own - distance] ?? 0) + (distance ? (tones[own + distance] ?? 0) : 0)
    if (left < 0) return Math.exp(distance * stepSize)
  }
  return Infinity
}

const contrast = (a: string, b: string): number => Math.exp(Math.abs(toneOfColor(a) - toneOfColor(b)))
const best = <T>(all: readonly T[], valueOf: (item: T) => number): T =>
  all.reduce((one, other) => (valueOf(other) > valueOf(one) ? other : one))

/**
 * `design` is what is behind the title, and `shaded` the same with the shading of the spine. The first one of the
 * `colors` of the cover is that of its ground.
 */
export function chooseColors(design: Tones, shaded: Tones, colors: string[]): TitleColors {
  // On a single color, the shading alone is no reason for an outline, as on a book without a design. A pixel at the edge
  // may be rounded to the next step.
  const isPlain = design.some((share, step) => share + (design[step + 1] ?? 0) >= 1 - ignored)
  const tones = isPlain ? design : shaded
  for (const inks of [colors, neutral]) {
    const ink = best(inks, (color) => leastContrast(color, tones))
    if (leastContrast(ink, tones) >= readable || (isPlain && inks === neutral)) return { ink }
  }
  // The outline has the color of the ground if possible, so that it looks like a gap in the pattern.
  const outlineFor = (ink: string) =>
    [colors[0]!, best(colors, (color) => contrast(color, ink)), ...neutral].find((color) => contrast(color, ink) >= outlined)
  /** How much a color usually differs from what is behind the title. Those that look like a part of the cover win. */
  const rate = (color: string) => {
    const own = stepOf(toneOfColor(color))
    const difference = tones.reduce((sum, share, step) => sum + share * Math.abs(step - own) * stepSize, 0)
    if (!colors.includes(color)) return difference
    return difference + (outlineFor(color) === colors[0] ? 1 : 0.8)
  }
  const ink = best([...colors, ...neutral].filter(outlineFor), rate)
  return { ink, outline: outlineFor(ink)! }
}

/* ---------- What is behind a title ---------- */
/** Pixels for each drawing unit. About as many as a phone or a computer shows of a book on the shelf. */
const sharpness = 0.6
let pen: CanvasRenderingContext2D | null

type Fields = Record<string, string>

/**
 * Draws an SVG text at once, while a browser needs a moment to load one as a picture. It only knows what the drawings in
 * shared/patterns.ts and shared/designs.ts are made of.
 */
function draw(context: CanvasRenderingContext2D, svg: string) {
  const fills = ['#000']
  for (const [, end, name, text] of svg.matchAll(/<(\/?)(\w+)([^>]*)>/g)) {
    if (name === 'g' && end) {
      fills.pop()
      context.restore()
      continue
    }
    if (name === 'svg') continue
    const fields: Fields = {}
    for (const [, field, value] of text!.matchAll(/([\w-]+)="([^"]*)"/g)) fields[field!] = value!
    const fill = fields.fill ?? fills.at(-1)!
    context.save()
    for (const [, change, values] of (fields.transform ?? '').matchAll(/(\w+)\(([^)]*)\)/g)) {
      const [a, b] = values!.trim().split(/[\s,]+/).map(Number) as [number, number?]
      if (change === 'translate') context.translate(a, b ?? 0)
      else if (change === 'rotate') context.rotate((a * Math.PI) / 180)
      else context.scale(a, b ?? a)
    }
    if (name === 'g') {
      fills.push(fill)
      continue
    }
    const shape = shapeOf(name!, fields)
    context.globalAlpha = Number(fields.opacity ?? 1)
    if (fill !== 'none') {
      context.fillStyle = fill
      context.fill(shape)
    }
    if (fields.stroke) {
      context.strokeStyle = fields.stroke
      context.lineWidth = Number(fields['stroke-width'] ?? 1)
      context.lineCap = (fields['stroke-linecap'] ?? 'butt') as CanvasLineCap
      context.lineJoin = (fields['stroke-linejoin'] ?? 'miter') as CanvasLineJoin
      context.setLineDash((fields['stroke-dasharray'] ?? '').split(' ').filter(Boolean).map(Number))
      context.stroke(shape)
    }
    context.restore()
  }
}

function shapeOf(name: string, { d, ...fields }: Fields): Path2D {
  const shape = new Path2D(d)
  const [x, y, r, width, height] = ['x', 'y', 'r', 'width', 'height'].map((field) => Number(fields[field] ?? 0)) as [
    number, number, number, number, number,
  ]
  if (name === 'rect') shape.rect(x, y, width, height)
  if (name === 'circle' || name === 'ellipse') {
    const middle = [Number(fields.cx ?? 0), Number(fields.cy ?? 0)] as const
    shape.ellipse(...middle, Number(fields.rx ?? r), Number(fields.ry ?? r), 0, 0, 2 * Math.PI)
  }
  return shape
}

/** What is behind a title, without and with the shading, or nothing without a canvas, as in the tests. */
function tonesBehind(svg: string, { x, y, width, height }: Place): [design: Tones, shaded: Tones] | undefined {
  if (!('Path2D' in window)) return
  pen ??= document.createElement('canvas').getContext('2d', { willReadFrequently: true })
  if (!pen) return
  const [left, top, across, down] = /viewBox="([^"]+)"/.exec(svg)![1]!.split(' ').map(Number) as [number, number, number, number]
  const [wide, high] = [across, down].map((size) => Math.max(1, Math.round(size * sharpness))) as [number, number]
  // This also empties it.
  pen.canvas.width = wide
  pen.canvas.height = high
  pen.setTransform(wide / across, 0, 0, high / down, (-left * wide) / across, (-top * high) / down)
  draw(pen, svg)
  // Never beyond the edges, where nothing is drawn.
  const [startX, endX] = [Math.floor(Math.max(0, x) * wide), Math.ceil(Math.min(1, x + width) * wide)]
  const [startY, endY] = [Math.floor(Math.max(0, y) * high), Math.ceil(Math.min(1, y + height) * high)]
  const read = () => tonesOf(pen!.getImageData(startX, startY, Math.max(1, endX - startX), Math.max(1, endY - startY)).data)
  const design = read()
  const round = pen.createLinearGradient(left, 0, left + across, 0)
  for (const [at, color, amount] of shading) {
    const [red, green, blue] = paint(color === 'dark' ? 'var(--color-shadow)' : 'var(--color-text)').match(/[\d.]+/g)!
    round.addColorStop(at / 100, `rgb(${red} ${green} ${blue} / ${amount})`)
  }
  pen.fillStyle = round
  pen.fillRect(left, top, across, down)
  return [design, read()]
}

export interface Spine {
  /** The same for all spines that look the same. */
  id: string
  /** Its design as an SVG text. */
  svg: () => string
  /** The colors of the design, with that of its ground first. */
  colors: string[]
}

const known = new Map<string, TitleColors>()

/** The colors for a title at a place on a spine. Each of them is only worked out once. */
export function titleColors({ id, svg, colors }: Spine, place: Place): TitleColors {
  const key = [id, ...[place.x, place.y, place.width, place.height].map((value) => value.toFixed(2))].join(' ')
  let found = known.get(key)
  if (!found) {
    const ground = tonesOf([...partsOf(colors[0]!), 255])
    const [design, shaded] = tonesBehind(svg(), place) ?? [ground, ground]
    found = chooseColors(design, shaded, colors)
    if (known.size > 2000) known.clear()
    known.set(key, found)
  }
  return found
}
