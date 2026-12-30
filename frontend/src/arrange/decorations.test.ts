// Books next to decorations, which are as solid as the posts of the shelf.
import { describe, expect, it } from 'vitest'
import type { Decoration } from '../../../shared/decorations.ts'
import { bayAt, bayWith, type Pose, plainShelf } from '../../../shared/shelf.ts'
import { applyPlaces, gapsAround, nextPlace, placeIn, repairDecorations, spaceWith, standingDecorations, widestPlace } from '../decorating.ts'
import { bounds, corners, overlaps, type Item } from './geometry.ts'
import { closest, place, turn } from './place.ts'
import { settle } from './settle.ts'
import type { Moves } from './space.ts'

interface Named extends Item {
  name: string
}

const board = 191
const book = (name: string, x: number, y: number, angle = 0, width = 40, height = 140): Named => ({ name, width, height, pose: { x, y, angle } })
const standing = (name: string, x: number) => book(name, x, board - 70)
const lying = (name: string, x: number, level = 0) => book(name, x, board - 20 - 40 * level, 90)
const plant = (id: number, x: number, bay = 0): Decoration => ({ id, kind: 'plant', place: { bay, x } })

const apply = (items: Named[], moves: Moves<Named> | undefined): Named[] =>
  items.map((item) => ({ ...item, pose: moves?.get(item) ?? item.pose }))
const poseOf = (items: Named[], name: string) => items.find((item) => item.name === name)!.pose
const sides = (item: Named) => bounds(corners(item, item.pose))

/** A plant is 114 wide, so this one takes the space from 543 to 657. */
const middle = [plant(1, 600)]
const space = spaceWith(plainShelf, middle)

function letGo(items: Named[], item: Named, pose: Partial<Pose>, decorations = middle) {
  const space = spaceWith(plainShelf, decorations)
  const to = { ...item.pose, ...pose }
  const moves = place(item, to, items, space) ?? closest(item, to, items, space, 6)
  return apply(items, settle(items, space, moves))
}

function expectApart(items: Named[], decorations: Decoration[]) {
  const plants = standingDecorations(decorations)
  items.forEach((item, i) => {
    const { left, right, top, bottom } = sides(item)
    const bay = bayAt(item.pose)
    const walls = bayWith(bay)
    expect(left).toBeGreaterThan(walls.left - 0.5)
    expect(right).toBeLessThan(walls.right + 0.5)
    expect(top).toBeGreaterThan(walls.ceiling - 0.5)
    expect(bottom).toBeLessThan(walls.board + 0.5)
    for (const other of items.slice(i + 1)) {
      expect(overlaps(corners(item, item.pose), corners(other, other.pose))).toBe(false)
    }
    // Nothing is in front of, below or on top of a decoration.
    for (const { pose, width, decoration } of plants) {
      if (decoration.place.bay === bay) expect(right <= pose.x - width / 2 || left >= pose.x + width / 2).toBe(true)
    }
  })
}

describe('a book next to a decoration', () => {
  it.each([
    [560, 543 - 2 - 20],
    [640, 657 + 2 + 20],
  ])('goes to the closer side when it is dropped on it (%i)', (x, expected) => {
    const items = [standing('a', 200)]
    expect(poseOf(letGo(items, items[0]!, { x }), 'a')).toEqual({ x: expected, y: board - 70, angle: 0 })
  })

  it.each([
    ['left', 1, [437, 479, 521]],
    ['right', -1, [763, 721, 679]],
  ])('pushes others only up to it (%s)', (_, way, expected) => {
    const items = [standing('a', expected[1]!), standing('b', expected[2]!), standing('new', 100)]
    const after = letGo(items, items[2]!, { x: expected[1]! - way * 15 })
    expect(['new', 'a', 'b'].map((name) => Math.round(poseOf(after, name).x))).toEqual(expected)
    expectApart(after, middle)
  })

  // At 15.9 degrees, the middle of the book is exactly above the corner that it stands on.
  it.each([
    [500, 25],
    [500, 15.9],
    [500, 1],
    [700, -25],
    [700, -15.9],
    [700, -1],
  ])('never leans on it, but lies flat beside it (%i, %d)', (x, angle) => {
    const items = [standing('a', 200)]
    const after = letGo(items, items[0]!, { x, angle })
    expect(Math.abs(poseOf(after, 'a').angle)).toBe(90)
    expect(sides(after[0]!).bottom).toBeCloseTo(board)
    expectApart(after, middle)
  })

  it.each([540, 660])('never lies on it, nor hangs over it on a pile (%i)', (x) => {
    const near = x < 600 ? 471 : 729
    const items = [lying('a', near), lying('b', near, 1), lying('new', 200)]
    expectApart(letGo(items, items[2]!, { x, y: 60 }), middle)
  })

  it('falls beside it when the one below is pulled out', () => {
    const items = [lying('a', 471), book('b', 471, board - 60, 90)]
    const after = letGo(items, items[0]!, { x: 900 })
    expect(sides(after[1]!).bottom).toBeCloseTo(board)
    expectApart(after, middle)
  })

  it('only lies down if there is room', () => {
    // 100 are free between the side of the shelf and the plant, and the book is 140 high.
    const items = [standing('a', 90)]
    const tight = spaceWith(plainShelf, [plant(1, 34 + 100 + 57)])
    expect(turn(items[0]!, 90, items, tight)).toBeUndefined()
    expect(turn(items[0]!, 90, items, space)).toBeDefined()
  })

  it('stands between two of them only if it fits', () => {
    const items = [standing('a', 900)]
    const between = (gap: number) => [plant(1, 300), plant(2, 300 + 114 + gap)]
    expect(poseOf(letGo(items, items[0]!, { x: 380 }, between(44)), 'a').x).toBeCloseTo(379)
    const after = letGo(items, items[0]!, { x: 380 }, between(40))
    expect(poseOf(after, 'a').x).not.toBeCloseTo(377)
    expectApart(after, between(40))
  })
})

describe('a decoration', () => {
  const cactus: Decoration = { id: 9, kind: 'cactus', place: null }
  const gaps = (books: Item[], decorations = middle) => gapsAround(cactus, [...decorations, cactus], books, plainShelf)
  const at = (x: number, y = 121) => ({ x, y, angle: 0 })

  it('needs a gap on the board where it is let go, also above lying books', () => {
    const row = Array.from({ length: 11 }, (_, i) => standing(`${i}`, 64 + 42 * i))
    const pile = [lying('a', 740), lying('b', 740, 1)]
    // Left of the plant is a full row, and right of it lies a pile up to 810.
    expect(placeIn(gaps([...row, ...pile]), at(300), plainShelf)).toEqual({ bay: 0, x: 812 + 39 })
    expect(placeIn(gaps([...row, ...pile]), at(740), plainShelf)).toEqual({ bay: 0, x: 812 + 39 })
    expect(placeIn(gaps([...row, lying('a', 740), lying('b', 900), standing('c', 1010)]), at(300), plainShelf)).toBeUndefined()
  })

  it('may stand right next to another one, but not in it', () => {
    const { x } = placeIn(gaps([]), at(610), plainShelf)!
    expect(x).toBeGreaterThanOrEqual(657 + 39)
    expect(x).toBeLessThanOrEqual(657 + 39 + 2)
  })

  it('first stands in the middle of the widest gap of the whole shelf', () => {
    expect(widestPlace(gaps([standing('a', 64)], [plant(1, 600), plant(2, 500, 1)]))).toEqual({ bay: 2, x: 545 })
    expect(widestPlace([])).toBeUndefined()
  })

  it('goes through the gaps with the arrow keys', () => {
    const all = gaps([])
    const right = { right: 1, down: 0 }
    const first = nextPlace(all, { bay: 0, x: 100 }, right)!
    const second = nextPlace(all, first, right)!
    const third = nextPlace(all, second, right)!
    expect([first, second, third].map(({ x }) => x > 600)).toEqual([false, false, true])
    expect(nextPlace(all, first, { right: 0, down: 1 })).toEqual({ bay: 1, x: first.x })
    expect(nextPlace(all, first, { right: 0, down: -1 })).toBeUndefined()
  })

  it('gives way to a book that another window has put there, or is put away', () => {
    const moved = repairDecorations(middle, [standing('a', 600)], plainShelf).get(1)!
    expect(moved.bay).toBe(0)
    expect(Math.abs(moved.x - 600)).toBeGreaterThan(57 + 20)
    const full = [0, 1, 2].flatMap((bay) => Array.from({ length: 24 }, (_, i) => book('', 64 + 42 * i, bayWith(bay).board - 70)))
    expect(repairDecorations(middle, full, plainShelf)).toEqual(new Map([[1, null]]))
    expect(repairDecorations(middle, [standing('a', 200)], plainShelf).size).toBe(0)
  })
})

it.each([
  { sections: 0, tops: [] },
  { sections: 2, tops: [] },
  { sections: 1, tops: [3, 1] },
])('nothing floats, overlaps or gets lost, whatever the user does ($sections more sections, $tops on top)', (size) => {
  const { sections, tops } = size
  let seed = 11
  const random = (max: number) => (seed = (seed * 16807) % 2147483647) % max
  const anywhere = () => ({ x: 34 + random(1022 + 550 * sections), y: 28 - 198 * tops.length + random(551 + 198 * tops.length) })
  let decorations: Decoration[] = Array.from({ length: 5 + 3 * sections }, (_, id) => ({ id, kind: id % 2 ? 'plant' : 'cactus', place: null }))
  let items: Named[] = []
  const moveDecoration = (id: number) => {
    const to = placeIn(gapsAround(decorations[id]!, decorations, items, size), { ...anywhere(), angle: 0 }, size)
    if (to) decorations = applyPlaces(decorations, new Map([[id, to]]))
  }
  decorations.forEach(({ id }) => moveDecoration(id))
  for (let i = 0; i < 22; i++) {
    const item = book(`${i}`, 34, 28, 0, 20 + random(37), 110 + random(43))
    const space = spaceWith(size, decorations)
    const moves = closest(item, item.pose, [...items, item], space)
    if (moves) items = apply([...items, item], settle([...items, item], space, moves))
  }
  const count = items.length
  for (let i = 0; i < 80; i++) {
    if (i % 5 === 4) moveDecoration(random(decorations.length))
    else {
      const item = items[random(items.length)]!
      items = letGoOn(item, { ...anywhere(), angle: [0, 90, -90, random(180) - 90][i % 4]! })
    }
    expect(items).toHaveLength(count)
    expectApart(items, decorations)
    expect(repairDecorations(decorations, items, size).size).toBe(0)
    for (const [moved, pose] of settle(items, spaceWith(size, decorations))) {
      expect(Math.hypot(pose.x - moved.pose.x, pose.y - moved.pose.y)).toBeLessThan(0.5)
    }
  }

  function letGoOn(item: Named, pose: Pose) {
    const space = spaceWith(size, decorations)
    const moves = place(item, pose, items, space) ?? closest(item, pose, items, space, 6)
    return apply(items, settle(items, space, moves))
  }
})
