import { expect, it } from 'vitest'
import { bookWidth, placeBooks } from './shelf.ts'

it.each([
  [80, 22],
  [312, 38],
  [null, 30],
  [1, 20],
  [571, 56],
  [9999, 56],
])('a book with %s pages is %s pixels wide', (pages, width) => {
  expect(bookWidth(pages)).toBe(width)
})

const row = (count: number, pages = 9999) =>
  Array.from({ length: count }, (_, id) => ({ id, pages, height: 110 + (id % 40) }))

it('puts the books on the boards from left to right and top to bottom', () => {
  const places = placeBooks(row(40))
  expect(places).toHaveLength(40)
  expect(places[0]).toEqual({ book: row(1)[0], left: 44, top: 81, width: 56 })
  expect(places[1]!.left).toBe(102)
  // 17 of the widest books fit on a board.
  expect(places.map(({ book, top }) => top + book.height)).toEqual([
    ...Array(17).fill(191),
    ...Array(17).fill(385),
    ...Array(6).fill(579),
  ])
  expect(places[17]!.left).toBe(44)
  expect(Math.max(...places.map(({ left, width }) => left + width))).toBeLessThanOrEqual(1056)
})

it('leaves out what does not fit any longer', () => {
  expect(placeBooks(row(60))).toHaveLength(51)
})
