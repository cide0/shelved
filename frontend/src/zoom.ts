// The numbers behind zooming and moving the shelf. No page code in here.
export interface Point {
  x: number
  y: number
}

export interface Size {
  width: number
  height: number
}

/** How far something is drawn beyond the left and the upper edge of its box. */
export interface Overhang {
  left: number
  top: number
}

/** The part of the page that shows the shelf, and the shelf itself at scale 1. */
export interface Sizes {
  room: Size
  content: Size
  /** Belongs to what is visible, but all places are still measured from the corner of the box. */
  overhang?: Overhang
  /** The free height is only below the shelf at the start, and not also above it. */
  atTop?: boolean
}

/** Where the top left corner of the shelf, without its overhang, is in the room, and how big the shelf is drawn. */
export interface View extends Point {
  scale: number
}

const margin = 16

export const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

const noOverhang: Overhang = { left: 0, top: 0 }

const middle = ({ width, height }: Size): Point => ({ x: width / 2, y: height / 2 })

/** The start: everything is visible and in the middle, or at the top. It never gets smaller than this. */
export function wholeView({ room, content, overhang: { left, top } = noOverhang, atTop }: Sizes): View {
  const width = content.width + left
  const height = content.height + top
  const scale = Math.min((room.width - 2 * margin) / width, (room.height - margin) / height)
  return {
    scale,
    x: (room.width - width * scale) / 2 + left * scale,
    y: (atTop ? margin / 2 : (room.height - height * scale) / 2) + top * scale,
  }
}

/** Zooms, and moves what is seen at one point to another point, as far as the limits allow it. */
export function changeView(view: View, sizes: Sizes, from: Point, to: Point, factor = 1): View {
  const { content, overhang: { left, top } = noOverhang } = sizes
  const whole = wholeView(sizes)
  const scale = clamp(view.scale * factor, whole.scale, Math.max(2, 1.5 * whole.scale))
  if (scale === whole.scale) return whole
  // The shelf always covers the place that it has at the start. So it cannot get lost, zooming out ends there, and a
  // point on the shelf can stay in place whenever the user zooms in.
  const first = (start: number, size: number) => start + size * (whole.scale - scale)
  const last = (start: number, over: number) => start + over * (scale - whole.scale)
  const move = (axis: 'x' | 'y') => to[axis] - (from[axis] - view[axis]) * (scale / view.scale)
  // From a start at the top, the limits are lower the more it is zoomed, until they are those of a start in the middle.
  // So the upper part of the shelf gets to the middle too, and there is never only a bit of it at the upper edge. Where
  // it already is higher after zooming, it stays.
  const lower = (wholeView({ ...sizes, atTop: false }).y - whole.y) * Math.min(1, scale / whole.scale - 1)
  const highest = first(whole.y, content.height)
  const highestNow = factor === 1 ? Math.max(highest, Math.min(view.y, highest + lower)) : highest
  return {
    scale,
    x: clamp(move('x'), first(whole.x, content.width), last(whole.x, left)),
    y: clamp(move('y'), highestNow, last(whole.y, top) + lower),
  }
}

/**
 * How far the view moves along with something that is carried to its upper or lower edge. From a start at the top, the
 * shelf could be moved away from there, so this ends where its edge is visible.
 */
export function followY(view: View, { room, content, overhang: { top } = noOverhang, atTop }: Sizes, y: number): number {
  if (!atTop) return y
  const above = margin / 2 - (view.y - top * view.scale)
  const below = view.y + content.height * view.scale - (room.height - margin / 2)
  return clamp(y, -Math.max(0, below), Math.max(0, above))
}

/** A view on the way from one to another. The point around which it zooms stays in place. */
export function viewBetween(from: View, to: View, part: number): View {
  const between = (key: keyof View) => from[key] + (to[key] - from[key]) * part
  return { scale: between('scale'), x: between('x'), y: between('y') }
}

/** What turns a drawing of one view into another view. */
export function shiftOf(view: View, drawing: View): View {
  const scale = view.scale / drawing.scale
  return { scale, x: view.x - drawing.x * scale, y: view.y - drawing.y * scale }
}

/** So many pixels of the screen can be drawn at once without getting too big for a phone: about 48 MB. */
const maxPixels = 12_000_000

/**
 * The drawing for a flight on phones, which is only moved, enlarged and made smaller until the end. All of the shelf may
 * be visible on the way. It is the one of the bigger view, so that nothing gets blurry, or a smaller one if that would be
 * too big. The one that is there already stays if it is good enough.
 */
export function drawingFor(from: View, to: View, now: View, { content }: Sizes, pixelRatio: number): View {
  const biggest = Math.sqrt(maxPixels / (content.width * content.height)) / pixelRatio
  const scale = Math.min(biggest, Math.max(from.scale, to.scale))
  if (now.scale >= scale && now.scale <= biggest) return now
  return { ...(to.scale >= from.scale ? to : from), scale }
}

/** By how much a turn of the wheel zooms. */
export function wheelFactor({ deltaY, ctrlKey }: WheelEvent): number {
  // Two fingers that pinch on a trackpad arrive as a wheel with Ctrl, in much smaller steps.
  return Math.exp(-clamp(deltaY * (ctrlKey ? 0.01 : 0.0015), -0.25, 0.25))
}

/** What two fingers do when one of them moves and the `other` one does not: the point between them, and the zoom. */
export function pinch(other: Point, from: Point, to: Point): [from: Point, to: Point, factor: number] {
  const between = (point: Point) => ({ x: (point.x + other.x) / 2, y: (point.y + other.y) / 2 })
  const distance = (point: Point) => Math.hypot(point.x - other.x, point.y - other.y) || 1
  return [between(from), between(to), distance(to) / distance(from)]
}

/** After a change of the window or the content: the same place stays in the middle, or everything is still visible. */
export function resizeView(view: View, before: Sizes, after: Sizes): View {
  if (view.scale === wholeView(before).scale) return wholeView(after)
  return changeView(view, after, middle(before.room), middle(after.room))
}
