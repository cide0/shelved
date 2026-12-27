// The numbers behind zooming and moving the shelf. No page code in here.
export interface Point {
  x: number
  y: number
}

export interface Size {
  width: number
  height: number
}

/** The part of the page that shows the shelf, and the shelf itself at scale 1. */
export interface Sizes {
  room: Size
  content: Size
}

/** Where the top left corner of the shelf is in the room, and how big the shelf is drawn. */
export interface View extends Point {
  scale: number
}

const margin = 16

export const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

const middle = ({ width, height }: Size): Point => ({ x: width / 2, y: height / 2 })

/** The start: everything is visible and in the middle. It never gets smaller than this. */
export function wholeView({ room, content }: Sizes): View {
  const scale = Math.min((room.width - 2 * margin) / content.width, (room.height - margin) / content.height)
  return { scale, x: (room.width - content.width * scale) / 2, y: (room.height - content.height * scale) / 2 }
}

/** Zooms, and moves what is seen at one point to another point, as far as the limits allow it. */
export function changeView(view: View, sizes: Sizes, from: Point, to: Point, factor = 1): View {
  const { room, content } = sizes
  const whole = wholeView(sizes)
  const scale = clamp(view.scale * factor, whole.scale, Math.max(2, 1.5 * whole.scale))
  if (scale === whole.scale) return whole
  // The shelf always covers the place that it has at the start. So it cannot get lost, zooming out ends in the middle,
  // and a point on the shelf can stay in place whenever the user zooms in.
  const hold = (position: number, first: number, room: number, size: number) =>
    clamp(position, room - first - size * scale, first)
  const move = (axis: 'x' | 'y') => to[axis] - (from[axis] - view[axis]) * (scale / view.scale)
  return {
    scale,
    x: hold(move('x'), whole.x, room.width, content.width),
    y: hold(move('y'), whole.y, room.height, content.height),
  }
}

/** A view on the way from one to another. The point around which it zooms stays in place. */
export function viewBetween(from: View, to: View, part: number): View {
  const between = (key: keyof View) => from[key] + (to[key] - from[key]) * part
  return { scale: between('scale'), x: between('x'), y: between('y') }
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
