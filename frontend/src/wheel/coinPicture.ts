// The coin as a picture that can be drawn many times on a canvas.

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
  image.onload = () => context.drawImage(image, middle - size / 2, middle - size / 2, size, size)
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
