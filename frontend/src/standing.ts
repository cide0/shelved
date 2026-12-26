// The books with their places on the shelf, and where those go that have none yet.
import type { Book } from '../../shared/books.ts'
import type { Pose } from '../../shared/shelf.ts'
import { corners, isSamePose, overlaps, type Item } from './arrange/geometry.ts'
import { makeRoom } from './arrange/newBooks.ts'
import { closest, closestFree } from './arrange/place.ts'
import { makeRoomFor } from './arrange/resize.ts'
import { settle } from './arrange/settle.ts'
import { gap, isBlocked, sectionsOf, stretchesOf, type Moves, type Space, type Stretch } from './arrange/space.ts'
import { bookWidth } from './shelf.ts'

/** A book that has a place on the shelf. */
export interface Standing extends Item {
  book: Book
}

/** The new places of books, by the id of the book. */
export type Poses = Map<number, Pose>

const standAt = (book: Book, pose: Pose): Standing => ({
  book,
  width: bookWidth(book.pages),
  height: book.height,
  pose,
})

/** Books without a place are not shown. */
export const standingBooks = (books: Book[]): Standing[] =>
  books.flatMap((book) => (book.pose ? [standAt(book, book.pose)] : []))

export const applyPoses = (books: Book[], poses: Poses): Book[] =>
  books.map((book) => (poses.has(book.id) ? { ...book, pose: poses.get(book.id)! } : book))

export const posesOf = (moves: Moves<Standing>): Poses =>
  new Map([...moves].filter(([item, pose]) => !isSamePose(item.pose, pose)).map(([{ book }, pose]) => [book.id, pose]))

/**
 * Finds a place for every book that has none, as far as there is room. The free places of the first part come first,
 * then those of the sections. Only if there are none, other books move for it.
 */
export function findPlaces(books: Book[], space: Space): Poses {
  let items: Standing[] = []
  const homeless: Book[] = []
  const add = (book: Book, pose: Pose) => items.push(standAt(book, pose))
  const isTaken = (item: Item) =>
    isBlocked(space, item) ||
    items.some((other) => overlaps(corners(item, item.pose), corners(other, other.pose)))
  for (const book of books) {
    // Two books, or a book and a decoration, can only be in the same place if the shelf was changed in two windows at once.
    if (book.pose && !isTaken(standAt(book, book.pose))) add(book, book.pose)
    else homeless.push(book)
  }

  const topLeft = ({ left, ceiling }: Stretch): Pose => ({ x: left, y: ceiling, angle: 0 })
  /** Without moving other books. */
  function freePlace(item: Standing) {
    for (let part = 0; part <= sectionsOf(space); part++) {
      const bays = stretchesOf(space, part)
      const moves = closestFree(item, topLeft(bays[0]!), items, space, bays)
      if (moves) return moves
    }
  }

  const isEmpty = !items.length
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
    const item = standAt(book, start)
    const moves = freePlace(item) ?? closest(item, item.pose, items, space) ?? makeRoom(item, items, space)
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

/** The ids of the books without a place that only the decorations leave no room for. */
export function crowdedOut(books: Book[], space: Space): Set<number> {
  if (typeof space === 'number' || books.every(({ pose }) => pose)) return new Set()
  const poses = findPlaces(books, space)
  const missing = books.filter(({ id, pose }) => !pose && !poses.has(id))
  const without = missing.length ? findPlaces(books, space.sections) : poses
  return new Set(missing.flatMap(({ id }) => (without.has(id) ? [id] : [])))
}

/** Whether only the decorations leave no room for one more book with this many pages. */
export function isCrowdedFor(pages: number | null, books: Book[], space: Space): boolean {
  // Its height is not known yet. The highest one is 152.
  const book = { id: 0, pages, height: 152, pose: null } as Book
  return crowdedOut([...books, book], space).has(book.id)
}

/** Returns nothing if there is no room for the edited book, as it may be thicker now. */
function movesAfterEdit(books: Book[], edited: Book, space: Space): Moves<Standing> | undefined {
  const items = standingBooks(books.map((book) => (book.id === edited.id ? edited : book)))
  const item = items.find(({ book }) => book === edited)
  const old = books.find(({ id }) => id === edited.id)
  const oldWidth = old && bookWidth(old.pages)
  if (!item || !oldWidth || oldWidth === item.width) return new Map()
  return makeRoomFor(item, oldWidth, items, space)
}

/** The new places after a book was edited. */
export const placesAfterEdit = (books: Book[], edited: Book, space: Space): Poses =>
  posesOf(movesAfterEdit(books, edited, space) ?? new Map())

/** Whether only the decorations leave no room for the edited book. */
export const isCrowdedAfterEdit = (books: Book[], edited: Book, space: Space): boolean =>
  typeof space !== 'number' &&
  !movesAfterEdit(books, edited, space) &&
  movesAfterEdit(books, edited, space.sections) !== undefined

/** The new places after a book is gone: what lay or leaned on it falls. */
export const placesWithout = (books: Book[], space: Space): Poses =>
  posesOf(settle(standingBooks(books), space))
