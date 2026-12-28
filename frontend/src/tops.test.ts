// The small shelves on top: where they are, and which one is meant by a place.
import { describe, expect, it } from 'vitest'
import { allBays, bayAt, bayInRow, bayOnShelf, bayWith, inUse, isOnShelf, nonePlaced, plainShelf, rowOf, topBay, withoutExtension, withTop, type ShelfSize } from '../../shared/shelf.ts'
import { nextPlace } from './decorating.ts'
import { gapsFor } from './arrange/gaps.ts'

const size: ShelfSize = { sections: 1, tops: [3, 1] }

it('go next to each other, and into a new row only when there is no more space in a lower one', () => {
  let shelf: ShelfSize = plainShelf
  const buy = () => (shelf = { ...shelf, tops: withTop(shelf) }).tops
  expect([buy(), buy(), buy()]).toEqual([[1], [2], [2, 1]])
  shelf = { ...shelf, sections: 1 }
  expect([buy(), buy(), buy(), buy()]).toEqual([[3, 1], [3, 2], [3, 3], [3, 3, 1]])
})

it('never change their numbers, however big the shelf gets', () => {
  const bigger = allBays({ sections: 4, tops: [6, 5, 1] })
  for (const bay of allBays(size)) expect(bigger).toContain(bay)
  expect(new Set(bigger).size).toBe(15 + 12)
})

it('are as high inside as the compartments of the shelf, and their posts are above its posts', () => {
  const [a, b, c, above] = [topBay(0, 0), topBay(0, 1), topBay(0, 2), topBay(1, 0)].map(bayWith)
  expect(a).toEqual({ left: 34, right: 526, ceiling: -170, board: -7 })
  expect(b).toEqual({ left: 564, right: 1056, ceiling: -170, board: -7 })
  expect([c!.left, c!.right]).toEqual([bayWith(3).left, bayWith(3).right])
  expect(above).toEqual({ left: 34, right: 526, ceiling: -368, board: -205 })
  // Ten of the widest books.
  expect(a!.right - a!.left).toBeGreaterThan(10 * 46 + 9 * 2)
})

it('are known by every place in them', () => {
  for (const bay of allBays(size)) {
    const { left, right, ceiling, board } = bayWith(bay)
    for (const x of [left, right]) for (const y of [ceiling, board]) expect(bayAt({ x, y })).toBe(bay)
    expect(isOnShelf(bay, size)).toBe(true)
  }
  for (const bay of [topBay(1, 1), topBay(2, 0), topBay(0, 3), 6]) expect(isOnShelf(bay, size)).toBe(false)
})

describe('a place in the air', () => {
  it.each([
    [300, -5000, topBay(1, 0)],
    [800, -300, topBay(0, 1)],
    [9000, -5000, topBay(0, 2)],
    [9000, 100, 3],
  ])('belongs to the highest compartment below it (%i, %i)', (x, y, bay) => {
    expect(bayOnShelf({ x, y }, size)).toBe(bay)
  })

  it.each([[300, 0], [1300, 3], [9000, 3]])('belongs to the shelf itself if there is nothing on top (%i)', (x, bay) => {
    expect(bayOnShelf({ x, y: -300 }, { sections: 1, tops: [] })).toBe(bay)
  })
})

describe('the arrow keys', () => {
  it('lead up and down through all rows, to the closest compartment', () => {
    expect([bayInRow(-1, 1300, size), bayInRow(-2, 1300, size), bayInRow(-3, 300, size)]).toEqual([topBay(0, 2), topBay(1, 0), undefined])
    expect([bayInRow(0, 800, size), bayInRow(2, 1300, size), bayInRow(3, 300, size)]).toEqual([0, 5, undefined])
    expect([rowOf(topBay(1, 0)), rowOf(topBay(0, 2)), rowOf(5)]).toEqual([-2, -1, 2])
  })

  it('move decorations there too', () => {
    const gaps = gapsFor(100, size, [], [])
    const up = { right: 0, down: -1 }
    const first = nextPlace(gaps, { bay: 0, x: 300 }, up)!
    expect(first).toEqual({ bay: topBay(0, 0), x: 300 })
    const second = nextPlace(gaps, first, up)!
    expect(second).toEqual({ bay: topBay(1, 0), x: 300 })
    expect(nextPlace(gaps, second, up)).toBeUndefined()
    expect(nextPlace(gaps, second, { right: 0, down: 1 })).toEqual(first)
  })
})

describe('putting an extension away', () => {
  const without = (kind: 'section' | 'top', size: ShelfSize, ...used: number[]) => withoutExtension(kind, size, new Set(used))

  it('takes a section only from the right end, when it is empty', () => {
    expect(without('section', { sections: 2, tops: [] }, 0, 1, 2, 3, 4, 5)).toEqual({ sections: 1, tops: [] })
    for (const bay of [6, 7, 8]) expect(without('section', { sections: 2, tops: [] }, bay)).toBe(inUse.section)
    expect(without('section', plainShelf)).toBe(nonePlaced)
  })

  it('never leaves a small shelf in the air', () => {
    expect(without('section', { sections: 1, tops: [3] })).toBe(inUse.sectionBelowTop)
    expect(without('section', { sections: 2, tops: [3, 3] })).toEqual({ sections: 1, tops: [3, 3] })
    expect(without('section', { sections: 1, tops: [2, 2] }, topBay(0, 1))).toEqual({ sections: 0, tops: [2, 2] })
  })

  it('takes a small shelf from the end of the highest row that can go', () => {
    expect(without('top', size)).toEqual({ sections: 1, tops: [3] })
    expect(without('top', size, topBay(1, 0))).toEqual({ sections: 1, tops: [2, 1] })
    expect(without('top', size, topBay(1, 0), topBay(0, 2))).toBe(inUse.top)
    // The one below the other one can't go, although it is empty.
    expect(without('top', { sections: 0, tops: [1, 1] }, topBay(1, 0))).toBe(inUse.top)
    expect(without('top', { sections: 0, tops: [1] })).toEqual(plainSize)
    expect(without('top', plainShelf)).toBe(nonePlaced)
  })
  const plainSize = { sections: 0, tops: [] }

  it('changes no numbers of the compartments that stay', () => {
    for (const kind of ['section', 'top'] as const) {
      const big = { sections: 3, tops: [4, 2] }
      const left = without(kind, big) as ShelfSize
      expect(allBays(left)).toHaveLength(allBays(big).length - (kind === 'section' ? 3 : 1))
      for (const bay of allBays(left)) expect(allBays(big)).toContain(bay)
    }
  })
})
