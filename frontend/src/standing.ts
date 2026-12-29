// The books with their places on the shelf, and where those go that have none yet.
import { bookHeights, type Book } from '../../shared/books.ts'
import { bayAt, baysByPart, bayWith, isOnShelf, withHeight, type Pose, type ShelfSize } from '../../shared/shelf.ts'
import { corners, isSamePose, overlaps, type Item } from './arrange/geometry.ts'
import { makeRoom } from './arrange/newBooks.ts'
import { closest, closestFree, place } from './arrange/place.ts'
import { makeRoomFor } from './arrange/resize.ts'
import { settle } from './arrange/settle.ts'
import { gap, inside, isBlocked, stretchAt, stretchesOf, type Moves, type Space, type Stretch } from './arrange/space.ts'
import { bookWidth } from './shelf.ts'

/** A book that has a place on the shelf. */
export interface Standing extends Item {
  book: Book
}

/** The new places of books, by the id of the book. */
export type Poses = Map<number, Pose>

export const standAt = (book: Book, pose: Pose): Standing => ({
  book,
  width: bookWidth(book.pages),
  height: book.height,
  pose,
})

/** Its place may also be in an extension that was put away in another window in the meantime. */
export const hasPlace = ({ pose }: Book, size: ShelfSize): boolean => Boolean(pose && isOnShelf(bayAt(pose), size))

/** Books without a place are not shown. */
export const standingBooks = (books: Book[]): Standing[] =>
  books.flatMap((book) => (book.pose ? [standAt(book, book.pose)] : []))

export const applyPoses = (books: Book[], poses: Poses): Book[] =>
  books.map((book) => (poses.has(book.id) ? { ...book, pose: poses.get(book.id)! } : book))

export const posesOf = (moves: Moves<Standing>): Poses =>
  new Map([...moves].filter(([item, pose]) => !isSamePose(item.pose, pose)).map(([{ book }, pose]) => [book.id, pose]))

/**
 * Finds a place for every book that has none, as far as there is room. The free places of the first part come first,
 * then those of the sections and of the small shelves on top. Only if there are none, other books move for it.
 */
export function findPlaces(list: Book[], space: Space): Poses {
  const books = list.map((book) => (!book.pose || hasPlace(book, space) ? book : { ...book, pose: null }))
  let items: Standing[] = []
  const homeless: Book[] = []
  const add = (book: Book, pose: Pose) => items.push(standAt(book, pose))
  const isTaken = (item: Item) =>
    isBlocked(space, item) ||
    items.some((other) => overlaps(corners(item, item.pose), corners(other, other.pose)))
  /** A book that is higher now than when it got its place may be partly in a post, a board or the ceiling. */
  function slideIn(book: Book, pose: Pose): Pose {
    const next = inside(standAt(book, pose), pose, bayWith(bayAt(pose)))
    return Math.hypot(next.x - pose.x, next.y - pose.y) > 1.5 ? next : pose
  }
  for (const book of books) {
    // Two books, or a book and a decoration, can only be in the same place if the shelf was changed in two windows at
    // once, or if a book got the height of its cover.
    const pose = book.pose && slideIn(book, book.pose)
    if (pose && !isTaken(standAt(book, pose))) add(book, pose)
    else homeless.push(book)
  }

  const topLeft = ({ left, ceiling }: Stretch): Pose => ({ x: left, y: ceiling, angle: 0 })
  /** Without moving other books. */
  function freePlace(item: Standing) {
    for (const part of baysByPart(space)) {
      const bays = stretchesOf(space, part)
      const moves = closestFree(item, topLeft(bays[0]!), items, space, bays)
      if (moves) return moves
    }
  }

  /** For a book that had a place: as close to it as possible, and in the same compartment. */
  function nearby(item: Standing) {
    const moves = place(item, item.pose, items, space)
    if (moves?.size === 1) return moves
    return closestFree(item, item.pose, items, space, [stretchAt(space, item.pose)]) ?? moves
  }

  const isEmpty = books.every(({ pose }) => !pose)
  const all = stretchesOf(space)
  const start = topLeft(all[0]!)
  let x = start.x
  let bay = 0
  for (const book of homeless) {
    const { width, height } = standAt(book, { x: 0, y: 0, angle: 0 })
    if (isEmpty) {
      // A whole shelf without places: a neat row from left to right and from top to bottom.
      while (all[bay] && x + width > all[bay].right) x = all[++bay]?.left ?? x
      if (all[bay]) {
        const { board } = all[bay]
        add(book, { x: x + width / 2, y: board - height / 2, angle: 0 })
        x += width + gap
        continue
      }
    }
    const item = standAt(book, book.pose ?? start)
    const moves =
      (book.pose && nearby(item)) ??
      freePlace(item) ??
      closest(item, start, items, space) ??
      makeRoom(item, items, space)
    if (!moves) continue
    const settled = settle([...items, item], space, moves)
    items = [...items, item].map((item) => ({ ...item, pose: settled.get(item) ?? item.pose }))
  }

  const settled = settle(items, space)
  const poses: Poses = new Map()
  for (const item of items) {
    const pose = settled.get(item) ?? item.pose
    if (!item.book.pose || !isSamePose(item.book.pose, pose)) poses.set(item.book.id, pose)
  }
  return poses
}

const withoutDecorations = ({ sections, tops }: Space): Space => ({ sections, tops })

/** The ids of the books without a place that only the decorations leave no room for. */
export function crowdedOut(books: Book[], space: Space): Set<number> {
  if (!space.split || books.every(({ pose }) => pose)) return new Set()
  const poses = findPlaces(books, space)
  const missing = books.filter(({ id, pose }) => !pose && !poses.has(id))
  const without = missing.length ? findPlaces(books, withoutDecorations(space)) : poses
  return new Set(missing.flatMap(({ id }) => (without.has(id) ? [id] : [])))
}

/** Whether only the decorations leave no room for one more book with this many pages. */
export function isCrowdedFor(pages: number | null, books: Book[], space: Space): boolean {
  // Its height is not known yet.
  const book = { id: 0, pages, height: bookHeights.max, pose: null } as Book
  return crowdedOut([...books, book], space).has(book.id)
}

/** The edited book in its old place, on which it still stands if it is higher or lower now. */
function inOldPlace(books: Book[], edited: Book): { old?: Book; book: Book } {
  const old = books.find(({ id }) => id === edited.id)
  const growth = old ? edited.height - old.height : 0
  return { old, book: edited.pose && growth ? { ...edited, pose: withHeight(edited.pose, growth) } : edited }
}

/** Returns nothing if there is no room for the edited book, as it may be thicker or higher now. */
function movesAfterEdit(books: Book[], edited: Book, space: Space): Moves<Standing> | undefined {
  const { old, book: changed } = inOldPlace(books, edited)
  const items = standingBooks(books.map((book) => (book.id === edited.id ? changed : book)))
  const item = items.find(({ book }) => book === changed)
  if (!item || !old) return new Map()
  const before = { width: bookWidth(old.pages), height: old.height }
  if (before.width === item.width && before.height === item.height) return new Map()
  return makeRoomFor(item, before, items, space)
}

/** The new places after a book was edited. */
export function placesAfterEdit(books: Book[], edited: Book, space: Space): Poses {
  const { book } = inOldPlace(books, edited)
  const poses = posesOf(movesAfterEdit(books, edited, space) ?? new Map())
  if (book.pose && book !== edited && !poses.has(book.id)) poses.set(book.id, book.pose)
  return poses
}

/** Whether only the decorations leave no room for the edited book. */
export const isCrowdedAfterEdit = (books: Book[], edited: Book, space: Space): boolean =>
  space.split !== undefined &&
  !movesAfterEdit(books, edited, space) &&
  movesAfterEdit(books, edited, withoutDecorations(space)) !== undefined

/** The new places after a book is gone: what lay or leaned on it falls. */
export const placesWithout = (books: Book[], space: Space): Poses =>
  posesOf(settle(standingBooks(books), space))
