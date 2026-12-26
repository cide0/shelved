// The books with their places on the shelf, and where those go that have none yet.
import type { Book } from '../../shared/books.ts'
import { baysOf, bayWith, countBays, type Pose } from '../../shared/shelf.ts'
import { corners, isSamePose, overlaps, type Item } from './arrange/geometry.ts'
import { makeRoom } from './arrange/newBooks.ts'
import { closest, closestFree } from './arrange/place.ts'
import { makeRoomFor } from './arrange/resize.ts'
import { settle } from './arrange/settle.ts'
import { gap, type Moves } from './arrange/space.ts'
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
export function findPlaces(books: Book[], sections: number): Poses {
  let items: Standing[] = []
  const homeless: Book[] = []
  const add = (book: Book, pose: Pose) => items.push(standAt(book, pose))
  const isTaken = (item: Item) =>
    items.some((other) => overlaps(corners(item, item.pose), corners(other, other.pose)))
  for (const book of books) {
    // Two books can only be in the same place if the shelf was changed in two windows at once.
    if (book.pose && !isTaken(standAt(book, book.pose))) add(book, book.pose)
    else homeless.push(book)
  }

  const topLeft = (bay: number): Pose => ({ x: bayWith(bay).left, y: bayWith(bay).ceiling, angle: 0 })
  /** Without moving other books. */
  function freePlace(item: Standing) {
    for (let part = 0; part <= sections; part++) {
      const bays = baysOf(part)
      const moves = closestFree(item, topLeft(bays[0]!), items, sections, bays)
      if (moves) return moves
    }
  }

  const isEmpty = !items.length
  const start = topLeft(0)
  let x = start.x
  let bay = 0
  for (const book of homeless) {
    const { width, height } = standAt(book, { x: 0, y: 0, angle: 0 })
    if (isEmpty) {
      // A whole shelf without places: a neat row from left to right and from top to bottom.
      if (x + width > bayWith(bay).right) x = bayWith(++bay).left
      if (bay < countBays(sections)) {
        const { board } = bayWith(bay)
        add(book, { x: x + width / 2, y: board - height / 2, angle: 0 })
        x += width + gap
        continue
      }
    }
    const item = standAt(book, start)
    const moves = freePlace(item) ?? closest(item, item.pose, items, sections) ?? makeRoom(item, items, sections)
    if (!moves) continue
    const settled = settle([...items, item], sections, moves)
    items = [...items, item].map((item) => ({ ...item, pose: settled.get(item) ?? item.pose }))
  }

  const settled = settle(items, sections)
  const poses: Poses = new Map()
  for (const item of items) {
    const pose = settled.get(item) ?? item.pose
    if (!item.book.pose || !isSamePose(item.book.pose, pose)) poses.set(item.book.id, pose)
  }
  return poses
}

/** The new places after a book was edited, as it may be thicker or thinner now. */
export function placesAfterEdit(books: Book[], edited: Book, sections: number): Poses {
  const items = standingBooks(books.map((book) => (book.id === edited.id ? edited : book)))
  const item = items.find(({ book }) => book === edited)
  const old = books.find(({ id }) => id === edited.id)
  const oldWidth = old && bookWidth(old.pages)
  if (!item || !oldWidth || oldWidth === item.width) return new Map()
  return posesOf(makeRoomFor(item, oldWidth, items, sections) ?? new Map())
}

/** The new places after a book is gone: what lay or leaned on it falls. */
export const placesWithout = (books: Book[], sections: number): Poses =>
  posesOf(settle(standingBooks(books), sections))
