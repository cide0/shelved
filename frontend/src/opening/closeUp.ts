// Zooming in on the closed book. The numbers behind the shelf's zoom are in zoom.ts.
import { clamp, type Point, type Size, type View } from '../zoom.ts'
import type { Layout, Placing } from './layout.ts'
import type { Rotation } from './rotation.ts'
import { bulgeOf } from './spineArc.ts'

/** How much larger the book is, and how far its middle is from the place that it has without zooming. */
export type CloseUp = View

/** The start: the whole book in the middle. It never gets smaller than this. */
export const wholeBook: CloseUp = { scale: 1, x: 0, y: 0 }
const closest = 4

/** How much room the turned book takes on the screen without zooming. */
export function roomOf(layout: Layout, thickness: number, { size, rotation: [x, y, z, w] }: Placing): Size {
  const [width, height, depth] = [layout.width / 2 + bulgeOf(thickness), layout.height / 2, thickness / 2]
  const reach = (a: number, b: number, c: number) =>
    2 * size * (Math.abs(a) * width + Math.abs(b) * height + Math.abs(c) * depth)
  return {
    width: reach(1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)),
    height: reach(2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)),
  }
}

/**
 * Zooms, and moves what is seen at one point to another point, as far as the limits allow it. Both are measured from
 * the middle of the whole book.
 */
export function changeCloseUp(view: CloseUp, room: Size, from: Point, to: Point, factor = 1): CloseUp {
  const scale = clamp(view.scale * factor, 1, closest)
  // Like the shelf, the book always covers the place that it has without zooming. So it cannot get lost, and zooming
  // out ends in the middle.
  const hold = (position: number, size: number) => {
    const most = ((scale - 1) * size) / 2
    return most && clamp(position, -most, most)
  }
  const move = (axis: 'x' | 'y') => to[axis] - (from[axis] - view[axis]) * (scale / view.scale)
  return { scale, x: hold(move('x'), room.width), y: hold(move('y'), room.height) }
}

/** The book as it is seen from close up. The perspective has to be `scale` times as long, so that nothing is distorted. */
export const placingAt = (placing: Placing, { scale, x, y }: CloseUp): Placing => ({
  ...placing,
  x: placing.x + x,
  y: placing.y + y,
  size: placing.size * scale,
})
