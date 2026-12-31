// How the books are drawn on the shelf, and where the things around them go on the screen.
import { bayAt, bayWith, shelf, type Pose, type ShelfSize } from '../../shared/shelf.ts'
import { bounds, corners, type Item } from './arrange/geometry.ts'
import type { Overhang, Point } from './zoom.ts'

/** Everybody sees the shelf from the left and from above: on its way to the back, everything runs this far to there. */
export const shelfDepth: Overhang = { left: 14, top: 18 }

/** How far the shelf is drawn beyond its box, to which the small shelves on top don't belong. */
export const overhangOf = ({ tops }: ShelfSize): Overhang => ({
  left: shelfDepth.left,
  top: shelfDepth.top + shelf.topHeight * tops.length,
})

/** Books without a page count are as wide as those with 200 pages. */
export const bookWidth = (pages: number | null): number =>
  Math.round(Math.min(46, Math.max(17, 13.3 + 0.058 * (pages ?? 200))))

/** How thick a bookmark is on the shelf, like cardboard, and how far it sticks out of a book if there is enough room. */
export const markThickness = 1
const markHead = 12
/** How far down the upper end of a spine is curved, as a part of its width, see BookSpine. */
const spineCurve = 0.11

/**
 * How far behind the front cover a bookmark is, where a book is as wide as on the shelf. It is the same everywhere, so
 * that the bookmark never moves in its book. The first page is right behind the cover, which has some thickness itself.
 */
export const bookmarkDepth = (at: number, width: number): number => 2 + at * (width - 4)

/** The bookmark that sticks out of a book on the shelf. It lies between the pages, so only its edge can be seen. */
export function shelfBookmark(at: number, { width, height }: { width: number; height: number }, angle = 0) {
  const radians = (angle * Math.PI) / 180
  const [cos, sin] = [Math.cos(radians), Math.sin(radians)]
  // A book starts at its front, which is on the right here.
  const offset = width / 2 - bookmarkDepth(at, width)
  // From the place where it leaves the book to the next board.
  const { board, ceiling } = shelf.bays[0]!
  const room = board - ceiling - 1 - height * cos - (width / 2) * Math.abs(sin) + offset * sin
  // If the book stands on its head, the board pushes all of it in.
  const pushed = Math.min(1, Math.max(0, cos / 0.9 + 1))
  return {
    /** From the middle of the spine to its own middle. */
    offset,
    out: Math.min(markHead, Math.max(0, room) / Math.max(0.1, cos)) * pushed,
    /** It goes on behind the curved end of the spine. */
    below: width * spineCurve,
  }
}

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
  top + (bayWith(bayAt(pose)).board + 7) * scale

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
/** What the button for a request adds to it, with a text below and the label of the request above. */
export const requestHeight = 113
/** The same for the line that says who has the book. */
export const loanHeight = 36
/** And for the page that the user is on. */
export const pageHeight = 54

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
  const bay = bayAt(pose)
  const tops = items
    .filter((item) => bayAt(item.pose) === bay)
    .map((item) => bounds(corners(item, item.pose)).top)
  const above = onScreen.top + Math.min(...tops) * onScreen.scale - infoMargin
  // Zoomed in far, there may be no room above the books either.
  const covers = above - infoMargin < needed
  const y = covers ? screen - infoMargin : above
  return { y, above: true, room: y - infoMargin, covers }
}
