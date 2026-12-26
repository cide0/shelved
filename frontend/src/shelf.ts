// How the books are drawn on the shelf and where they stand, in its own pixels. It is 1100 wide.
import type { Point } from './zoom.ts'

const left = 44
const right = 1056
const boards = [191, 385, 579]
/** The height of the tallest books. */
const tallest = 152
/** Between two books. */
export const gap = 2

/** Books without a page count are as wide as those with 200 pages. */
export const bookWidth = (pages: number | null): number =>
  Math.round(Math.min(56, Math.max(20, 16 + 0.07 * (pages ?? 200))))

/** The free space above and below a title together. */
const titleMargin = 16

/** Long titles get a little smaller, so that more of them is visible. `length` is the one at 14 pixels. */
export const titleSize = (length: number, height: number): number =>
  Math.min(14, Math.max(11, (14 * (height - titleMargin - 1)) / length))

/** A book, its left and top edge, and the line of the board it stands on. */
export interface Place<Book> {
  book: Book
  left: number
  top: number
  width: number
  board: number
}

/** One after the other, board by board. Books that do not fit any longer are left out. */
export function placeBooks<Book extends { pages: number | null; height: number }>(books: Book[]) {
  const places: Place<Book>[] = []
  let x = left
  let row = 0
  for (const book of books) {
    const width = bookWidth(book.pages)
    if (x + width > right) {
      x = left
      row++
    }
    const board = boards[row]
    if (board === undefined) break
    places.push({ book, left: x, top: board - book.height, width, board })
    x += width + gap
  }
  return places
}

/** The book at a point or, as fingers are not exact, the closest one that is not further away than `reach`. */
export function bookNear<Book>(places: Place<Book>[], { x, y }: Point, reach: number) {
  let nearest: Place<Book> | undefined
  for (const place of places) {
    const { left, top, width, board } = place
    const distance = Math.hypot(Math.max(left - x, 0, x - left - width), Math.max(top - y, 0, y - board))
    if (distance > reach) continue
    nearest = place
    reach = distance
  }
  return nearest
}

/** Around the box with the title and author, and its height with one line of each. */
const infoMargin = 8
const infoHeight = 66

/**
 * Where the title and author of a book go on a screen of this height. It is the same for all books on
 * a board. `y` is the lower edge of the box if it is `above` the books, otherwise the upper one, and
 * `room` is how high it can get.
 */
export function infoPlace(board: number, shelf: { top: number; scale: number }, screen: number) {
  // Below the front edge of the board.
  const below = shelf.top + (board + 7) * shelf.scale + infoMargin
  const roomBelow = screen - infoMargin - below
  if (roomBelow >= infoHeight) return { y: below, above: false, room: roomBelow }
  const above = shelf.top + (board - tallest) * shelf.scale - infoMargin
  // Zoomed in far, there may be no room above the books either. Then it covers a part of them.
  const y = above - infoMargin >= infoHeight ? above : screen - infoMargin
  return { y, above: true, room: y - infoMargin }
}
