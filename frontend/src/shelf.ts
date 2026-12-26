// How the books are drawn on the shelf, and where the things around them go on the screen.
import { shelf, type Pose } from '../../shared/shelf.ts'
import { bounds, corners, type Item } from './arrange/geometry.ts'
import { bayAt } from './arrange/space.ts'
import type { Point } from './zoom.ts'

/** Books without a page count are as wide as those with 200 pages. */
export const bookWidth = (pages: number | null): number =>
  Math.round(Math.min(56, Math.max(20, 16 + 0.07 * (pages ?? 200))))

/** The free space above and below a title together. */
const titleMargin = 16

/** Long titles get a little smaller, so that more of them is visible. `length` is the one at 14 pixels. */
export const titleSize = (length: number, height: number): number =>
  Math.min(14, Math.max(11, (14 * (height - titleMargin - 1)) / length))

/** The book at a point or, as fingers are not exact, the closest one that is not further away than `reach`. */
export function bookNear<T extends Item>(items: readonly T[], { x, y }: Point, reach: number): T | undefined {
  let nearest: T | undefined
  for (const item of items) {
    const { width, height, pose } = item
    // The point as seen from the book, which may be tilted.
    const radians = (pose.angle * Math.PI) / 180
    const dx = x - pose.x
    const dy = y - pose.y
    const across = Math.abs(dx * Math.cos(radians) + dy * Math.sin(radians)) - width / 2
    const along = Math.abs(dy * Math.cos(radians) - dx * Math.sin(radians)) - height / 2
    const distance = Math.hypot(Math.max(across, 0), Math.max(along, 0))
    if (distance > reach) continue
    nearest = item
    reach = distance
  }
  return nearest
}

/** Where the shelf is on the screen, and how big it is drawn. */
export interface OnScreen {
  left: number
  top: number
  scale: number
}

/** Just below the front edge of the board that a book is on. */
export const belowBoard = (pose: Pose, { top, scale }: OnScreen) =>
  top + (shelf.bays[bayAt(pose.y)]!.board + 7) * scale

/** How far a mouse has to move until it is clear where it is going. */
const clearWay = 10

/** Whether a mouse that has moved in a straight line will get to a box, or is already in it. */
export function headsFor(
  { left, top, right, bottom }: Pick<DOMRect, 'left' | 'top' | 'right' | 'bottom'>,
  from: Point,
  now: Point,
): boolean {
  const [dx, dy] = [now.x - from.x, now.y - from.y]
  if (Math.hypot(dx, dy) < clearWay) return true
  // When the line enters and leaves the box, where 1 is now. Nobody moves the mouse exactly.
  let [enters, leaves] = [0, Infinity]
  for (const [start, way, min, max] of [[from.x, dx, left - 8, right + 8], [from.y, dy, top - 8, bottom + 8]] as const) {
    if (way === 0 && (start < min || start > max)) return false
    if (way === 0) continue
    const times = [(min - start) / way, (max - start) / way]
    enters = Math.max(enters, Math.min(...times))
    leaves = Math.min(leaves, Math.max(...times))
  }
  return enters <= leaves && leaves >= 1
}

/** Around the box with the title and author, and its height with one line of each. */
const infoMargin = 8
const infoHeight = 66
/** What the button for a request adds to it, with a text below. */
export const requestHeight = 81
/** The same for the line that says who has the book. */
export const loanHeight = 36

/**
 * Where the title and author of a book go on a screen of this height. It is the same for all books on
 * a board. `y` is the lower edge of the box if it is `above` the books, otherwise the upper one, and
 * `room` is how high it can get. It needs `more` room than for two short lines if there is something else in it.
 * Only if there is no other way, it `covers` a part of the books on the board.
 */
export function infoPlace({ pose }: Item, items: readonly Item[], onScreen: OnScreen, screen: number, more = 0) {
  const needed = infoHeight + more
  const below = belowBoard(pose, onScreen) + infoMargin
  const roomBelow = screen - infoMargin - below
  if (roomBelow >= needed) return { y: below, above: false, room: roomBelow, covers: false }
  const bay = bayAt(pose.y)
  const tops = items
    .filter((item) => bayAt(item.pose.y) === bay)
    .map((item) => bounds(corners(item, item.pose)).top)
  const above = onScreen.top + Math.min(...tops) * onScreen.scale - infoMargin
  // Zoomed in far, there may be no room above the books either.
  const covers = above - infoMargin < needed
  const y = covers ? screen - infoMargin : above
  return { y, above: true, room: y - infoMargin, covers }
}
