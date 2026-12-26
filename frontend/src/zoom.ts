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
  /** How much of the content the start shows, from its left side. Without it, all of it. */
  startWidth?: number
}

/** Where the top left corner of the shelf is in the room, and how big the shelf is drawn. */
export interface View extends Point {
  scale: number
}

const margin = 16

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

const middle = ({ width, height }: Size): Point => ({ x: width / 2, y: height / 2 })

/** As big as this width of the content fits into the room, and in the middle, or at the left if there is more of it. */
function fit({ room, content }: Sizes, width: number): View {
  const scale = Math.min((room.width - 2 * margin) / width, (room.height - margin) / content.height)
  const middle = (room.width - content.width * scale) / 2
  return {
    scale,
    x: width < content.width ? Math.max(margin, middle) : middle,
    y: (room.height - content.height * scale) / 2,
  }
}

/** Everything is visible and in the middle. It never gets smaller than this. */
export const wholeView = (sizes: Sizes): View => fit(sizes, sizes.content.width)

/** The same with the first part of a content that is longer. What else has room beside it is visible too. */
export const startView = (sizes: Sizes): View => fit(sizes, sizes.startWidth ?? sizes.content.width)

/** Zooms, and moves what is seen at one point to another point, as far as the limits allow it. */
export function changeView(view: View, sizes: Sizes, from: Point, to: Point, factor = 1): View {
  const { room, content } = sizes
  const whole = wholeView(sizes)
  const start = startView(sizes)
  const scale = clamp(view.scale * factor, whole.scale, Math.max(2, 1.5 * start.scale))
  // The shelf always covers the place that it has at the start, or stays in the middle while it is smaller. So it
  // cannot get lost, zooming out ends in the middle, and a point on the shelf can stay in place whenever the user
  // zooms in.
  const hold = (position: number, first: number, room: number, size: number) => {
    const last = room - first - size * scale
    return last < first ? clamp(position, last, first) : (room - size * scale) / 2
  }
  const move = (axis: 'x' | 'y') => to[axis] - (from[axis] - view[axis]) * (scale / view.scale)
  return {
    scale,
    x: hold(move('x'), start.x, room.width, content.width),
    y: hold(move('y'), start.y, room.height, content.height),
  }
}

/** A view on the way from one to another. The point around which it zooms stays in place. */
export function viewBetween(from: View, to: View, part: number): View {
  const between = (key: keyof View) => from[key] + (to[key] - from[key]) * part
  return { scale: between('scale'), x: between('x'), y: between('y') }
}

const isSame = (a: View, b: View) => a.scale === b.scale && a.x === b.x && a.y === b.y

/**
 * After a change of the window size: the same place stays in the middle, or it is still the start or everything. Who
 * has not zoomed still sees the whole height.
 */
export function resizeView(view: View, before: Sizes, after: Sizes): View {
  const start = startView(before)
  if (isSame(view, start)) return startView(after)
  if (view.scale === wholeView(before).scale) return wholeView(after)
  const factor = view.scale === start.scale ? startView(after).scale / start.scale : 1
  return changeView(view, after, middle(before.room), middle(after.room), factor)
}
