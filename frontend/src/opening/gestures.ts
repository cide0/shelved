// The mouse and the fingers on a book that is taken off the shelf: they spin and zoom the closed book and turn pages.
import { pinch, wheelFactor, type Point } from '../zoom.ts'

export interface Gestures {
  /** What a movement does right now, if anything. */
  mode: () => 'spin' | 'turn' | undefined
  /** The pointer has started to press the closed book. */
  hold: () => void
  /** By how many pixels the closed book was dragged. */
  spin: (x: number, y: number) => void
  /** It was let go with this speed, in pixels per millisecond. */
  throwAway: (x: number, y: number) => void
  /** The wheel or two fingers zoom the closed book, and move what is seen at one point of the screen to another. */
  zoom: (from: Point, to: Point, factor: number) => void
  /** The mouse or a finger starts to turn a page: 1 = to the next one, -1 = back. Returns false if there is none. */
  startTurn: (direction: 1 | -1) => boolean
  /** How far it has moved the page, from 0 to 1. */
  turn: (part: number) => void
  endTurn: (isDone: boolean) => void
  /** How far it moves to turn a whole page. */
  width: () => number
}

type Step = [time: number, x: number, y: number]

/** Listeners for the element around the book. */
export function useGestures(book: Gestures) {
  let press: { event: PointerEvent; x: number; y: number; isDrag: boolean; direction?: 1 | -1 } | undefined
  /** The latest movements, for the speed at the end. */
  let trail: Step[] = []
  /** How far a page has turned. */
  let part = 0
  // The click after a press is only one if nothing was dragged. A tap that opened the book also ends in a
  // click, which the browser sends to what is there now: the overlay with the book.
  let canClick = false
  /** Where the fingers on the closed book were last, up to two of them. */
  const fingers = new Map<number, Point>()

  const pointOf = (event: MouseEvent): Point => ({ x: event.clientX, y: event.clientY })

  function capture({ currentTarget, pointerId }: PointerEvent) {
    try {
      ;(currentTarget as Element).setPointerCapture(pointerId)
    } catch {
      // The pointer is already gone.
    }
  }

  /** Two fingers zoom and move the book. Until both are gone, they do nothing else, and are no tap either. */
  function addFinger(event: PointerEvent) {
    // Forget anything left over, so that it never counts as a second finger.
    if (event.isPrimary) fingers.clear()
    if (event.pointerType !== 'touch' || book.mode() !== 'spin' || fingers.size > 1) return
    fingers.set(event.pointerId, pointOf(event))
    if (fingers.size < 2) return
    press = undefined
    canClick = false
    book.hold()
  }

  function moveFinger(event: PointerEvent) {
    const from = fingers.get(event.pointerId)
    if (!from) return
    const to = pointOf(event)
    fingers.set(event.pointerId, to)
    const other = [...fingers].find(([id]) => id !== event.pointerId)?.[1]
    if (other && book.mode() === 'spin') book.zoom(...pinch(other, from, to))
  }

  function wheel(event: WheelEvent) {
    // The page itself never zooms, whatever the book does.
    if (event.ctrlKey) event.preventDefault()
    if (book.mode() !== 'spin') return
    event.preventDefault()
    if (press || !event.deltaY) return
    const point = pointOf(event)
    book.zoom(point, point, wheelFactor(event))
  }

  function pointerdown(event: PointerEvent) {
    // Its reader pulls the bookmark out of the book, which has nothing to do with the book itself.
    if ((event.target as Element).closest('.pullable')) return void (canClick = false)
    addFinger(event)
    if (!event.isPrimary) return
    if (press) end(event, false)
    canClick = true
    if (event.button || !book.mode()) return
    // Buttons and links on a page are only clicked, except for its edges.
    if (book.mode() === 'turn' && (event.target as Element).closest('button:not(.edge), a')) return
    press = { event, x: event.clientX, y: event.clientY, isDrag: false }
    trail = []
    if (book.mode() === 'spin') book.hold()
  }

  function pointermove(event: PointerEvent) {
    moveFinger(event)
    if (!press || !event.isPrimary) return
    // The mouse was let go where nobody noticed, for example outside of the window.
    if (event.pointerType === 'mouse' && !event.buttons) return end(event, false)
    const x = event.clientX - press.x
    const y = event.clientY - press.y
    if (press.direction) {
      part = Math.min(0.98, Math.max(0, (-x * press.direction) / (book.width() * 0.95)))
      return book.turn(part)
    }
    const mode = book.mode()
    if (!press.isDrag) {
      if (Math.hypot(x, y) < (event.pointerType === 'mouse' ? 5 : 10)) return
      if (mode === 'turn' && (Math.abs(x) < 10 || Math.abs(x) < Math.abs(y))) return
      press.isDrag = true
      canClick = false
      capture(event)
    }
    if (mode === 'turn') {
      const direction = x < 0 ? 1 : -1
      part = 0
      if (book.startTurn(direction)) press = { ...press, x: event.clientX, direction }
      else press = undefined
    } else if (mode === 'spin') {
      press.x = event.clientX
      press.y = event.clientY
      book.spin(x, y)
      trail = [...trail, [event.timeStamp, x, y] satisfies Step].filter(([time]) => event.timeStamp - time < 90)
    }
  }

  function end(event: PointerEvent, isUp: boolean) {
    fingers.delete(event.pointerId)
    if (!press || !event.isPrimary) return
    const { direction, event: start } = press
    press = undefined
    if (direction) {
      const speed = (part * book.width()) / Math.max(1, event.timeStamp - start.timeStamp)
      return book.endTurn(isUp && (part > 0.35 || (part > 0.05 && speed > 0.3)))
    }
    const latest = trail.filter(([time]) => event.timeStamp - time < 90)
    if (!isUp || latest.length < 2 || book.mode() !== 'spin') return
    const time = Math.max(16, event.timeStamp - latest[0]![0])
    const sum = (i: 1 | 2) => latest.reduce((sum, step) => sum + step[i], 0)
    book.throwAway(sum(1) / time, sum(2) / time)
  }

  /** Has to come before all other clicks. Those of the keyboard have no detail and always count. */
  function filterClick(event: MouseEvent) {
    if (event.detail && !canClick) {
      event.stopPropagation()
      event.preventDefault()
    }
    canClick = false
  }

  return {
    filterClick,
    listeners: {
      wheel,
      pointerdown,
      pointermove,
      pointerup: (event: PointerEvent) => end(event, true),
      pointercancel: (event: PointerEvent) => end(event, false),
    },
  }
}
