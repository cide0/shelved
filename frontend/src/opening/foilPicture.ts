// How the holo foil of ReadingTint looks: wide bands of color, and a soft light that crosses them the other way. It
// exists as a small picture, which costs a phone next to nothing, and as two layers of CSS that can flow. Both look the
// same. All lengths are shares of the height of the book, which is the same for its spine and its cover.

/** Its color, how much of it there is in percent, and its place, where 1 is the end of the band. */
type Stop = [color: string, percent: number, at: number]

export interface Layer {
  /** The height of a band. After each one, the colors start again. */
  period: number
  /** How steeply it falls to the right, in degrees. */
  lean: number
  /** How far it flows by itself, in bands, and how long that takes until it turns back, in milliseconds. */
  way: number
  time: number
  stops: Stop[]
}

export const bands: Layer = {
  period: 0.76,
  lean: -32,
  way: -0.5,
  time: 12_000,
  stops: [['violet', 44, 0], ['pink', 40, 0.28], ['lilac', 28, 0.46], ['blue', 40, 0.7], ['violet', 44, 1]],
}

/** As on real foil, its edges have colors. */
export const light: Layer = {
  period: 0.9,
  lean: 40,
  way: 0.5,
  time: 16_000,
  stops: [['pink', 0, 0], ['pink', 0, 0.24], ['pink', 20, 0.38], ['shine', 30, 0.5], ['ice', 20, 0.62], ['ice', 0, 0.76], ['ice', 0, 1]],
}

/** Everything about a layer that the style of ReadingTint needs to know. */
export const styleOf = ({ period, lean, way, time, stops }: Layer) => ({
  '--period': `${period * 100}cqh`,
  '--lean': `${lean}deg`,
  '--way': way,
  animationDuration: `${time}ms`,
  backgroundImage: `repeating-linear-gradient(${stops
    .map(([color, percent, at]) => `color-mix(in srgb, var(--color-holo-${color}) ${percent}%, transparent) calc(var(--period) * ${at})`)
    .join()})`,
})

type Color = [red: number, green: number, blue: number, alpha: number]

const steps = 256
/** The colors of a whole band, each already multiplied by its alpha, as CSS mixes them too. */
function colorsOf({ stops }: Layer, colorOf: (name: string) => number[]): Color[] {
  const mixed = stops.map(([name, percent]) => [...colorOf(name).map((part) => (part * percent) / 100), percent / 100])
  return Array.from({ length: steps }, (_, step) => {
    const at = (step + 0.5) / steps
    const next = stops.findIndex((stop) => stop[2] > at)
    const [from, to] = [stops[next - 1]![2], stops[next]![2]]
    const part = (at - from) / (to - from)
    return mixed[next]!.map((end, i) => mixed[next - 1]![i]! * (1 - part) + end * part) as Color
  })
}

/** Which color of a band is at a place. `moved` is how far the layer has moved, in bands. */
export function placeIn({ period, lean }: Layer, x: number, y: number, moved: number): number {
  const place = (y - x * Math.tan((lean * Math.PI) / 180)) / period - moved
  return place - Math.floor(place)
}

/** How bright the thin edge is that catches the light, by the distance from it. */
const edgeAt = (distance: number) =>
  distance < 0.0075 ? 0.13 - (0.09 * distance) / 0.0075 : Math.max(0, (0.04 * (0.016 - distance)) / 0.0085)

const height = 128
/** The last pictures. Each strip of the round spine shows the same one, which is also the one from the shelf at first. */
const pictures = new Map<string, ImageData>()
let known: { edge: number[]; bands: Color[]; light: Color[] } | undefined

/** Draws the foil, or without `moved` only its edge. `before` is how much of the book is to the left of this side. */
export function drawFoil(canvas: HTMLCanvasElement, shape: number, before: number, moved?: { bands: number; light: number }) {
  if (!known) {
    const style = getComputedStyle(document.documentElement)
    const colorOf = (name: string) => {
      const digits = style.getPropertyValue(`--color-holo-${name}`).trim().slice(1)
      return [0, 2, 4].map((start) => parseInt(digits.slice(start, start + 2), 16))
    }
    // The tests have no colors.
    if (Number.isNaN(colorOf('lilac')[0])) return
    known = { edge: colorOf('lilac'), bands: colorsOf(bands, colorOf), light: colorsOf(light, colorOf) }
  }
  const width = Math.max(8, Math.round(height * shape))
  if (canvas.width !== width) canvas.width = width
  if (canvas.height !== height) canvas.height = height
  // Then the browser draws it together with everything around it. Otherwise, it would be a layer of its own.
  const context = canvas.getContext('2d', { willReadFrequently: true })
  if (!context) return
  const name = [width, before, moved?.bands, moved?.light].join()
  const last = pictures.get(name)
  if (last) return context.putImageData(last, 0, 0)
  const picture = context.createImageData(width, height)
  if (pictures.size > 11) pictures.clear()
  pictures.set(name, picture)
  const { data } = picture
  for (let row = 0, i = 0; row < height; row++) {
    const y = (row + 0.5) / height
    const edgeY = 1 - (1 - edgeAt(y)) * (1 - edgeAt(1 - y))
    for (let column = 0; column < width; column++, i += 4) {
      const x = ((column + 0.5) / width) * shape
      const edge = 1 - (1 - edgeY) * (1 - edgeAt(x)) * (1 - edgeAt(shape - x))
      const below = moved && known.bands[Math.floor(placeIn(bands, before + x, y, moved.bands) * steps)]
      const above = moved && known.light[Math.floor(placeIn(light, before + x, y, moved.light) * steps)]
      const shown = 1 - (above?.[3] ?? 0)
      const alpha = 1 - (1 - edge) * (1 - (below?.[3] ?? 0)) * shown
      if (!alpha) continue
      for (let part = 0; part < 3; part++) {
        const mixed = (known.edge[part]! * edge * (1 - (below?.[3] ?? 0)) + (below?.[part] ?? 0)) * shown + (above?.[part] ?? 0)
        data[i + part] = mixed / alpha
      }
      data[i + 3] = alpha * 255
    }
  }
  context.putImageData(picture, 0, 0)
}
