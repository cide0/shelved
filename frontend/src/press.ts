// Where the user has last pressed, and whether that is still a place to show something at.
import type { Point } from './wheel/confetti.ts'

export interface Press {
  point: Point
  /** The button, or whatever else was pressed, and where it was. */
  control: Element
  box: DOMRect
}

const controls = 'button, a, label, input, select, textarea, summary, [role="button"]'

export function pressOf({ target, clientX: x, clientY: y }: MouseEvent): Press | undefined {
  if (!(target instanceof Element)) return
  const control = target.closest(controls) ?? target
  return { point: { x, y }, control, box: control.getBoundingClientRect() }
}

/** In pixels. */
const tolerance = 4

/** What was pressed can be gone, somewhere else or covered by now. Then this is no place any more. */
export function placeOf(press: Press | undefined): Point | undefined {
  if (!press) return
  const { point, control, box } = press
  const now = control.getBoundingClientRect()
  // Without a size, it is hidden or no longer in the page.
  if (!now.width || !now.height) return
  if ((['left', 'top', 'width', 'height'] as const).some((side) => Math.abs(now[side] - box[side]) > tolerance)) return
  if (!isOnScreen(point)) return
  // Everything behind an open overlay is not found here, as nobody can press it. What flies is not in the way.
  if (control.contains(document.elementFromPoint(point.x, point.y))) return point
}

/** The keyboard of a phone can cover the lower part of the page. */
function isOnScreen({ x, y }: Point) {
  const screen = window.visualViewport
  if (!screen) return true
  const { offsetLeft, offsetTop, width, height } = screen
  return x >= offsetLeft && x <= offsetLeft + width && y >= offsetTop && y <= offsetTop + height
}
