import { describe, expect, it } from 'vitest'
import { bookNear, bookWidth, infoPlace, placeBooks, titleSize } from './shelf.ts'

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
  expect(places[0]).toEqual({ book: row(1)[0], left: 44, top: 81, width: 56, board: 191 })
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

it.each([
  ['short', 60, 14],
  ['a little too long', 105, 12],
  ['much too long', 2000, 11],
  ['not measured', 0, 14],
])('a title that is %s has a readable size and fits if possible', (_name, length, size) => {
  expect(titleSize(length, 107)).toBe(size)
})

describe('the book at a point', () => {
  // From 44 to 100 and from 102 to 158, 110 and 111 high on the board at 191.
  const places = placeBooks(row(2))
  const at = (x: number, y: number) => bookNear(places, { x, y }, 12)?.book.id

  it('is the one that is hit', () => {
    expect(at(45, 190)).toBe(0)
    expect(at(103, 100)).toBe(1)
  })

  it('is the closest one if a finger just misses it', () => {
    expect(at(33, 150)).toBe(0)
    expect(at(100.5, 150)).toBe(0)
    expect(at(101.5, 150)).toBe(1)
    expect(at(130, 202)).toBe(1)
  })

  it('is none further away', () => {
    expect(at(31, 150)).toBeUndefined()
    expect(at(171, 150)).toBeUndefined()
    expect(at(130, 204)).toBeUndefined()
    expect(at(168, 201)).toBeUndefined()
  })
})

describe('the title and author of a book', () => {
  const at = (board: number, scale: number, top = 100) => infoPlace(board, { top, scale }, 800)

  it('are below the board if a short one fits there', () => {
    expect(at(191, 0.5)).toEqual({ y: 207, above: false, room: 585 })
    expect(at(579, 1, 132)).toEqual({ y: 726, above: false, room: 66 })
  })

  it('are above the tallest possible book otherwise', () => {
    expect(at(579, 1, 133)).toEqual({ y: 552, above: true, room: 544 })
    expect(at(191, 5, -113)).toEqual({ y: 74, above: true, room: 66 })
  })

  it('are at the lower edge of the screen if there is no room above either', () => {
    expect(at(191, 5, -114)).toEqual({ y: 792, above: true, room: 784 })
  })
})
