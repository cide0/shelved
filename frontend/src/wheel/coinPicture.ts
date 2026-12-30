// The coin as a picture that can be drawn many times on a canvas.
import type { Wiggle } from '../coinWiggle.ts'

const coinSize = 26
/** With its glow. */
const pictureSize = 42
/** Stays sharp on phones, too. */
const sharpness = 3

const found = new Map<string, string>()

/** What a color of the app is on a canvas, which doesn't know any variables. */
export function paint(color: string): string {
  if (!found.has(color)) {
    const probe = document.createElement('span')
    probe.style.color = color
    document.body.append(probe)
    found.set(color, getComputedStyle(probe).color)
    probe.remove()
  }
  return found.get(color)!
}

let picture: HTMLCanvasElement | undefined
/**
 * Without its glow, and as finished pixels too, as the browser would draw the image itself anew each time. It has exactly
 * the pixels of the coin in the balance, so that nobody sees when one takes the place of the other.
 */
let plain: HTMLCanvasElement | undefined

/** Has to be called with a coin on the page before others can fly, as it takes a moment to load. */
export function prepareCoin(coin: SVGSVGElement) {
  if (picture) return
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = pictureSize * sharpness
  const context = canvas.getContext('2d')
  if (!context) return
  picture = canvas
  const middle = canvas.width / 2
  const glow = context.createRadialGradient(middle, middle, 0, middle, middle, (coinSize / 2 + 7) * sharpness)
  glow.addColorStop(0.35, paint('color-mix(in srgb, var(--color-gold-bright) 60%, transparent)'))
  glow.addColorStop(0.55, paint('color-mix(in srgb, var(--color-gold-bright) 22%, transparent)'))
  glow.addColorStop(0.7, paint('transparent'))
  context.fillStyle = glow
  context.fillRect(0, 0, canvas.width, canvas.height)

  const size = coinSize * sharpness
  const image = new Image(size, size)
  image.onload = () => {
    context.drawImage(image, middle - size / 2, middle - size / 2, size, size)
    const pixels = document.createElement('canvas')
    pixels.width = pixels.height = Math.round(iconSize * wiggleRatio())
    pixels.getContext('2d')?.drawImage(image, 0, 0, pixels.width, pixels.height)
    plain = pixels
  }
  image.src = addressOf(coin, size)
}

/** The coin as the address of a picture, with the colors of the page written into it. */
function addressOf(coin: SVGSVGElement, size: number): string {
  const copy = coin.cloneNode(true) as SVGSVGElement
  const originals = coin.querySelectorAll('*')
  copy.querySelectorAll<SVGElement>('*').forEach((part, i) => {
    const style = getComputedStyle(originals[i]!)
    for (const name of ['stop-color', 'fill', 'stroke', 'stroke-width', 'opacity']) {
      part.style.setProperty(name, style.getPropertyValue(name))
    }
  })
  copy.removeAttribute('x')
  copy.removeAttribute('y')
  copy.setAttribute('width', `${size}`)
  copy.setAttribute('height', `${size}`)
  return `data:image/svg+xml,${encodeURIComponent(new XMLSerializer().serializeToString(copy))}`
}

/** Draws a coin around a point of the screen. After each half turn, it shows its full face again. */
export function drawCoin(context: CanvasRenderingContext2D, ratio: number, x: number, y: number, size: number, halfTurns: number) {
  if (!picture) return
  const width = 0.12 + 0.88 * Math.abs(Math.cos(Math.PI * halfTurns))
  context.setTransform(ratio * size * width, 0, 0, ratio * size, x * ratio, y * ratio)
  context.drawImage(picture, -pictureSize / 2, -pictureSize / 2, pictureSize, pictureSize)
}

/** The size of the coin in the balance. */
const iconSize = 24
/** How strong the glow around it is, by the distance from its middle. Together, that looks like two soft shadows. */
const halo = [[11, 80], [12, 61], [14, 41], [16, 26], [18, 17], [20, 11], [24, 4], [28, 1], [32, 0]] as const

/**
 * The size of the canvas for it, with room for the glow when it is largest. The same as in layer.css. The 32 pixels on each
 * side of the coin are whole pixels of the screen on nearly all phones, so that it is not between two of them.
 */
const wiggleSize = 88
/** The canvas is small, so it can be as sharp as the page. */
const wiggleRatio = () => Math.min(window.devicePixelRatio, 4)

/** Draws the coin in the balance while others land in it, in the middle of a canvas of its own. */
export function drawWiggle(context: CanvasRenderingContext2D, { angle, scale, strength }: Wiggle) {
  if (!plain) return
  const ratio = wiggleRatio()
  const size = Math.round(wiggleSize * ratio)
  if (context.canvas.width !== size) context.canvas.width = context.canvas.height = size
  context.setTransform(1, 0, 0, 1, 0, 0)
  context.clearRect(0, 0, size, size)
  const turned = (angle * Math.PI) / 180
  const cos = Math.cos(turned) * scale * ratio
  const sin = Math.sin(turned) * scale * ratio
  context.setTransform(cos, sin, -sin, cos, size / 2, size / 2)
  // The glow grows out of the edge of the coin. While it is small, it also fades, or a thin ring would be left at the end.
  const edge = halo[0][0]
  const radius = (distance: number) => edge + (distance - edge) * strength
  const reach = radius(32)
  const glow = context.createRadialGradient(0, 0, 0, 0, 0, reach)
  for (const [distance, part] of halo) {
    glow.addColorStop(radius(distance) / reach, paint(`color-mix(in srgb, var(--color-gold-bright) ${part}%, transparent)`))
  }
  context.fillStyle = glow
  context.globalAlpha = Math.min(1, strength * 3)
  context.fillRect(-reach, -reach, reach * 2, reach * 2)
  context.globalAlpha = 1
  context.drawImage(plain, -iconSize / 2, -iconSize / 2, iconSize, iconSize)
}
