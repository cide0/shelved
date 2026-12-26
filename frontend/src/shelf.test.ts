import { describe, expect, it } from 'vitest'
import { bookNear, bookWidth, headsFor, infoPlace, requestHeight, titleSize } from './shelf.ts'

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
  const items = [110, 111].map((height, id) => ({
    id,
    width: 56,
    height,
    pose: { x: 72 + 58 * id, y: 191 - height / 2, angle: 0 },
  }))
  const at = (x: number, y: number) => bookNear(items, { x, y }, 12)?.id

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

it('finds a tilted book where it is seen, and not in the corners around it', () => {
  const tilted = { width: 20, height: 140, pose: { x: 300, y: 120, angle: 45 } }
  expect(bookNear([tilted], { x: 340, y: 80 }, 0)).toBe(tilted)
  expect(bookNear([tilted], { x: 260, y: 80 }, 12)).toBeUndefined()
})

describe('the title and author of a book', () => {
  // The highest book on its board has a height of 152.
  const at = (board: number, scale: number, top = 100, height = 152) => {
    const item = (height: number) => ({ width: 30, height, pose: { x: 300, y: board - height / 2, angle: 0 } })
    const small = item(110)
    return infoPlace(small, [small, item(height)], { left: 0, top, scale }, 800)
  }

  it('are below the board if a short one fits there', () => {
    expect(at(191, 0.5)).toEqual({ y: 207, above: false, room: 585, covers: false })
    expect(at(579, 1, 132)).toEqual({ y: 726, above: false, room: 66, covers: false })
  })

  it('are above the highest book of the board otherwise', () => {
    expect(at(579, 1, 133)).toEqual({ y: 552, above: true, room: 544, covers: false })
    // For example a pile.
    expect(at(579, 1, 133, 163)).toMatchObject({ y: 541, above: true })
    expect(at(191, 5, -113)).toEqual({ y: 74, above: true, room: 66, covers: false })
  })

  it('need more room with a button', () => {
    const small = { width: 30, height: 110, pose: { x: 60, y: 191 - 55, angle: 0 } }
    const place = (more: number) => infoPlace(small, [small], { left: 0, top: 0, scale: 1 }, 300, more)
    expect(place(0)).toMatchObject({ y: 206, above: false, covers: false })
    expect(place(requestHeight)).toEqual({ y: 292, above: true, room: 284, covers: true })
  })

  it('are at the lower edge of the screen if there is no room above either', () => {
    expect(at(191, 5, -114)).toEqual({ y: 792, above: true, room: 784, covers: true })
  })
})

describe('a mouse', () => {
  const box = { left: 100, top: 200, right: 300, bottom: 260 }
  const from = { x: 200, y: 100 }
  it.each([
    ['straight down', { x: 200, y: 140 }, true],
    ['towards a corner', { x: 160, y: 140 }, true],
    ['into it', { x: 220, y: 230 }, true],
    ['too far to the side', { x: 140, y: 140 }, false],
    ['sideways', { x: 260, y: 100 }, false],
    ['away from it', { x: 200, y: 60 }, false],
    ['past it', { x: 200, y: 300 }, false],
    ['only a little, which can be any way', { x: 203, y: 97 }, true],
  ])('that moves %s', (_name, now, heads) => {
    expect(headsFor(box, from, now)).toBe(heads)
  })
})
