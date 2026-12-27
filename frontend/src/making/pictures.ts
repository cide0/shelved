// The pictures on the book that is being made, drawn on canvases: its boards, and the design with the texts of the page.
import { placeOf, shapeSvg, spineShift, type Design } from '../../../shared/designs.ts'
import { coverHeight, coverWidth, type CoverPart } from '../../../shared/patterns.ts'
import type { CoveredBook } from '../designs/designing.ts'
import { backLettering, fontOf, frontLettering, googleHeight, spineLettering, type Lettering } from '../designs/text.ts'
import { outlineWidth } from '../spineColors.ts'
import { paint } from '../wheel/coinPicture.ts'

/** Pixels for each drawing unit. */
const sharpness = 4.8

export function drawCanvas(width: number, height: number, draw?: (context: CanvasRenderingContext2D) => void): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  draw?.(canvas.getContext('2d')!)
  return canvas
}

function load(address: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('A picture can’t be loaded.'))
    image.src = address
  })
}

/** Waits no longer than this for something that also works without. */
const soon = <Result>(promise: Promise<Result>): Promise<Result | undefined> =>
  Promise.race([promise.catch(() => undefined), new Promise<undefined>((resolve) => setTimeout(resolve, 3000))])

/** Grey cardboard. */
export const drawBoard = () =>
  drawCanvas(512, 768, (context) => {
    context.fillStyle = paint('var(--color-board)')
    context.fillRect(0, 0, 512, 768)
    context.fillStyle = paint('var(--color-board-grain)')
    for (let i = 0; i < 5000; i++) {
      context.globalAlpha = Math.random() * 0.2
      context.fillRect(Math.random() * 512, Math.random() * 768, 1 + Math.random() * 5, 1 + Math.random() * 1.5)
    }
  })

/** The edges of many pages. */
export const drawPages = () =>
  drawCanvas(8, 128, (context) => {
    const [light, dark] = [paint('var(--color-paper)'), paint('var(--color-page-lines)')]
    for (let y = 0; y < 128; y++) {
      context.fillStyle = y % 5 < 3 ? light : dark
      context.fillRect(0, y, 8, 1)
    }
  })

/** The same as CoverText on the page. */
function drawLettering(context: CanvasRenderingContext2D, lettering: Lettering) {
  const { box, ground, ink, outline, outlineSize = outlineWidth, family, lines, frame, centered, start } = lettering
  context.save()
  // As on the page, where a browser would round the width of each letter otherwise.
  context.textRendering = 'geometricPrecision'
  if (ground) {
    context.fillStyle = ground
    context.beginPath()
    context.roundRect(box.x, box.y, box.width, box.height, 3)
    context.fill()
  }
  context.fillStyle = context.strokeStyle = ink
  if (frame) {
    context.lineWidth = frame.stroke
    context.beginPath()
    context.roundRect(frame.x, frame.y, frame.width, frame.height, 2)
    context.stroke()
  }
  if (start) {
    context.translate(start.x, start.y)
    context.rotate(-Math.PI / 2)
  }
  if (centered) context.textAlign = 'center'
  if (outline) {
    context.strokeStyle = outline
    context.lineJoin = 'round'
    for (const { text, size, weight, x, y } of lines) {
      context.font = `${weight} ${size}px ${family}`
      context.lineWidth = size * outlineSize
      context.strokeText(text, x, y)
    }
  }
  for (const { text, size, weight, x, y } of lines) {
    context.font = `${weight} ${size}px ${family}`
    context.fillText(text, x, y)
  }
  context.restore()
}

/** The logo and the link below the summary, in the same place as in FlatCover. */
function drawGoogle(context: CanvasRenderingContext2D, { box, ink, outline, outlineSize, family }: Lettering, weight: number, logo?: HTMLImageElement) {
  context.save()
  context.textRendering = 'geometricPrecision'
  context.translate(26, box.y + box.height - googleHeight)
  context.fillStyle = paint('var(--color-text)')
  context.beginPath()
  context.roundRect(0, 0, 31, 15, 1.6)
  context.fill()
  if (logo) context.drawImage(logo, 3, 1.5, 25, 12)
  context.fillStyle = ink
  context.strokeStyle = outline!
  context.lineWidth = 6.2 * outlineSize!
  context.lineJoin = 'round'
  context.font = `${weight} 6.2px ${family}`
  context.strokeText('Google Books', 36, 9.6)
  context.fillText('Google Books', 36, 9.6)
  context.fillRect(36, 10.4, context.measureText('Google Books').width, 0.4)
  context.restore()
}

export interface Face {
  canvas: HTMLCanvasElement
  /** Where its text is stamped. */
  lettering?: Lettering
  /** Draws its base color, with the first shapes on it. */
  draw: (shapes: number, withText: boolean) => void
}

/** Resolves when the shapes and the font are there. */
export async function prepareFaces(design: Design, book: CoveredBook): Promise<Record<CoverPart, Face>> {
  const font = fontOf(design)
  const summary = book.summary?.text ?? ''
  const text = `${book.title} ${book.author} ${summary} Google Books…`
  const fonts = [font.bold, font.plain].map((weight) => document.fonts.load(`${weight} 20px ${font.family}`, text))
  const [logo] = await Promise.all([summary ? soon(load('/powered-by-google.png')) : undefined, soon(Promise.all(fonts))])

  async function prepare(part: CoverPart, lettering: Lettering | undefined): Promise<Face> {
    const { base, items } = design[part]
    const width = part === 'spine' ? book.spine : coverWidth
    const shift = part === 'spine' ? spineShift(book.spine) : 0
    const canvas = drawCanvas(Math.round(width * sharpness), coverHeight * sharpness)
    const context = canvas.getContext('2d')!
    const shapes = await Promise.all(
      items.map((item) => {
        const shape = `<g transform="${placeOf({ ...item, x: item.x + shift })}">${shapeSvg(item, base)}</g>`
        const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${canvas.width}" height="${canvas.height}" viewBox="0 0 ${width} ${coverHeight}" preserveAspectRatio="none">${shape}</svg>`
        return load(`data:image/svg+xml,${encodeURIComponent(svg)}`)
      }),
    )
    return {
      canvas,
      lettering,
      draw(count, withText) {
        context.setTransform(1, 0, 0, 1, 0, 0)
        context.fillStyle = base
        context.fillRect(0, 0, canvas.width, canvas.height)
        for (const shape of shapes.slice(0, count)) context.drawImage(shape, 0, 0, canvas.width, canvas.height)
        if (!withText || !lettering) return
        context.scale(canvas.width / width, sharpness)
        drawLettering(context, lettering)
        if (part === 'back') drawGoogle(context, lettering, font.bold, logo)
      },
    }
  }
  const [front, spine, back] = await Promise.all([
    prepare('front', frontLettering(design, book)),
    prepare('spine', spineLettering(design, book.title, book.spine)),
    prepare('back', backLettering(design, summary)),
  ])
  return { front, spine, back }
}
