// The numbers behind zooming into the flat cover. It is drawn again at every size, so it always stays sharp.
import { clamp, type Point } from '../zoom.ts'

/** The visible part of the drawing, in its own units. */
export type CoverView = [x: number, y: number, width: number, height: number]

/** Enough to place something on the spine of a thin book. */
const maxZoom = 6

/**
 * Zooms, and moves what is seen at one point of the screen to another one. Nothing outside of the `whole` view is ever
 * visible, so zooming out always ends there. `onScreen` is how wide the drawing is on the screen.
 */
export function closeUp(view: CoverView, whole: CoverView, onScreen: number, from: Point, to: Point, factor = 1): CoverView {
  const width = clamp(view[2] / factor, whole[2] / maxZoom, whole[2])
  if (width === whole[2]) return whole
  const height = (whole[3] * width) / whole[2]
  const place = (start: number, from: number, to: number) => start + (from * view[2] - to * width) / onScreen
  return [
    clamp(place(view[0], from.x, to.x), whole[0], whole[0] + whole[2] - width),
    clamp(place(view[1], from.y, to.y), whole[1], whole[1] + whole[3] - height),
    width,
    height,
  ]
}
