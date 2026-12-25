// Where the books stand on the shelf, in its own pixels. It is 1100 wide.
const left = 44
const right = 1056
const boards = [191, 385, 579]
const gap = 2

/** Books without a page count are as wide as those with 200 pages. */
export const bookWidth = (pages: number | null): number =>
  Math.round(Math.min(56, Math.max(20, 16 + 0.07 * (pages ?? 200))))

/** One after the other, board by board. Books that do not fit any longer are left out. */
export function placeBooks<Book extends { pages: number | null; height: number }>(books: Book[]) {
  const places: { book: Book; left: number; top: number; width: number }[] = []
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
    places.push({ book, left: x, top: board - book.height, width })
    x += width + gap
  }
  return places
}
