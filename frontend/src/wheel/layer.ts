import { isCalm } from '../device.ts'
import './layer.css'

/** Everything that flies over the page and the open overlay. */
let layer: HTMLElement | undefined
const running = new Set<Promise<unknown>>()
/** The overlays that were already open when the layer came to the front. */
let below: Element[] = []

/** The browser keeps this list up to date by itself, as looking through the whole page for every picture is slow. */
const dialogs = document.getElementsByTagName('dialog')
const openDialogs = () => [...dialogs].filter(({ open }) => open)

/** Brings the layer to the front, also over an overlay that was opened later. */
export function raiseLayer(): HTMLElement {
  if (!layer) {
    layer = document.createElement('div')
    layer.className = 'wheel-effects'
    layer.popover = 'manual'
    layer.ariaHidden = 'true'
  }
  // A popover closes when it moves, and opens again as the newest one.
  document.body.append(layer)
  layer.showPopover?.()
  below = openDialogs()
  return layer
}

/** For everything that still flies when another overlay opens. */
export function stayOnTop() {
  if (openDialogs().some((dialog) => !below.includes(dialog))) raiseLayer()
}

export function track<Result>(effect: Promise<Result>): Promise<Result> {
  running.add(effect)
  void effect.finally(() => running.delete(effect))
  return effect
}

/** Shows an element in the layer until its animation is over. */
export function showFor(element: HTMLElement, frames: Keyframe[], options: KeyframeAnimationOptions) {
  layer!.append(element)
  removeAfter(element, frames, options)
}

/** The same for one that is already there. It stays below everything that came after it. */
export function removeAfter(element: HTMLElement, frames: Keyframe[], options: KeyframeAnimationOptions) {
  void track(element.animate(frames, options).finished.then(() => element.remove()))
}

/** Waits until nothing is flying any more, and takes the layer away. */
export async function layerEmpty() {
  while (running.size) await Promise.all(running)
  layer?.remove()
}

/**
 * How large each canvas is shown. To ask for it with every picture would make the browser arrange the page once more
 * each time.
 */
const sizes = new Map<Element, { width: number; height: number }>()
let observer: ResizeObserver | undefined

function sizeOf(canvas: HTMLCanvasElement) {
  if (!sizes.has(canvas)) {
    sizes.set(canvas, { width: canvas.clientWidth, height: canvas.clientHeight })
    observer ??= new ResizeObserver((changes) => {
      // It also tells when a canvas is taken away. The next flight mostly needs the same size again.
      for (const { target, contentRect } of changes) if (contentRect.width) sizes.set(target, contentRect)
    })
    observer.observe(canvas)
  }
  return sizes.get(canvas)!
}

/**
 * Makes the canvas as large as its place on the page, also after a phone was turned, and empties it. The size of the
 * window would also contain the scroll bar, and everything would be drawn beside its real place.
 */
export function clearCanvas(context: CanvasRenderingContext2D): number {
  const { canvas } = context
  const ratio = Math.min(window.devicePixelRatio, 2)
  const size = sizeOf(canvas)
  const width = Math.round(size.width * ratio)
  const height = Math.round(size.height * ratio)
  if (canvas.width !== width) canvas.width = width
  if (canvas.height !== height) canvas.height = height
  context.setTransform(1, 0, 0, 1, 0, 0)
  context.globalAlpha = 1
  context.clearRect(0, 0, width, height)
  return ratio
}

/** The whole screen lights up for a moment. */
export function flash(strength: number) {
  if (isCalm()) return
  const light = document.createElement('div')
  light.className = 'flash'
  showFor(light, [{ opacity: strength }, { opacity: 0 }], { duration: 700, easing: 'ease-out' })
}
