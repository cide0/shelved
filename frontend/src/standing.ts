// The books with their places on the shelf, and where those go that have none yet.
import type { Book } from '../../shared/books.ts'
import { shelf, type Pose } from '../../shared/shelf.ts'
import { corners, isSamePose, overlaps, type Item } from './arrange/geometry.ts'
import { makeRoom } from './arrange/newBooks.ts'
import { closest } from './arrange/place.ts'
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

/** Finds a place for every book that has none, as far as there is room. Other books may move for it. */
export function findPlaces(books: Book[]): Poses {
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

  const isEmpty = !items.length
  let x = shelf.left
  let bay = 0
  for (const book of homeless) {
    const { width, height } = standAt(book, { x: 0, y: 0, angle: 0 })
    if (isEmpty) {
      // A whole shelf without places: a neat row from left to right and from top to bottom.
      if (x + width > shelf.right) {
        x = shelf.left
        bay++
      }
      const board = shelf.bays[bay]?.board
      if (board) {
        add(book, { x: x + width / 2, y: board - height / 2, angle: 0 })
        x += width + gap
        continue
      }
    }
    const item = standAt(book, { x: shelf.left, y: shelf.bays[0]!.ceiling, angle: 0 })
    const moves = closest(item, item.pose, items) ?? makeRoom(item, items)
    if (!moves) continue
    const settled = settle([...items, item], moves)
    items = [...items, item].map((item) => ({ ...item, pose: settled.get(item) ?? item.pose }))
  }

  const settled = settle(items)
  const poses: Poses = new Map()
  for (const item of items) {
    const pose = settled.get(item) ?? item.pose
    if (!item.book.pose || !isSamePose(item.book.pose, pose)) poses.set(item.book.id, pose)
  }
  return poses
}
