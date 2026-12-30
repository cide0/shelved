import { describe, expect, it } from 'vitest'
import { allBays, bayAt, bayWith, shelf, type Pose, plainShelf, type ShelfSize } from '../../../shared/shelf.ts'
import { bounds, corners, isNear, overlaps, type Item } from './geometry.ts'
import { makeRoom } from './newBooks.ts'
import { closest, place, turn } from './place.ts'
import { settle } from './settle.ts'
import type { Moves } from './space.ts'

interface Named extends Item {
  name: string
}

const board = 191
const book = (name: string, x: number, y: number, angle = 0, width = 40, height = 140): Named => ({
  name,
  width,
  height,
  pose: { x, y, angle },
})
/** On the first board. */
const standing = (name: string, x: number, width = 40) => book(name, x, board - 70, 0, width)
/** `level` is how many books of the same width are below it. */
const lying = (name: string, x: number, level = 0) => book(name, x, board - 20 - 40 * level, 90)

const apply = (items: Named[], moves: Moves<Named> | undefined): Named[] =>
  items.map((item) => ({ ...item, pose: moves?.get(item) ?? item.pose }))
/** Lets a book go somewhere, and everything falls that has to. */
function letGo(items: Named[], item: Named, pose: Partial<Pose>, space: ShelfSize = plainShelf) {
  const moves = place(item, { ...item.pose, ...pose }, items, space)
  expect(moves).toBeDefined()
  return apply(items, settle(items, space, moves))
}
/** One section more. */
const longer: ShelfSize = { sections: 1, tops: [] }
const poseOf = (items: Named[], name: string) => items.find((item) => item.name === name)!.pose
const order = (items: Named[]) =>
  [...items].sort((a, b) => a.pose.x - b.pose.x).map(({ name }) => name).join('')

function expectNoOverlaps(items: Named[]) {
  const shapes = items.map((item) => corners(item, item.pose))
  shapes.forEach((shape, i) => {
    const { left, right, top, bottom } = bounds(shape)
    const walls = bayWith(bayAt(items[i]!.pose))
    expect(left).toBeGreaterThan(walls.left - 0.5)
    expect(right).toBeLessThan(walls.right + 0.5)
    expect(top).toBeGreaterThan(walls.ceiling - 0.5)
    expect(bottom).toBeLessThan(walls.board + 0.5)
    for (const other of shapes.slice(i + 1)) expect(overlaps(shape, other)).toBe(false)
  })
}

describe('a standing book', () => {
  it('falls straight down when it is let go in the air', () => {
    const a = standing('a', 300)
    const [moved] = letGo([a], a, { x: 700, y: 300 })
    expect(moved!.pose).toEqual({ x: 700, y: 385 - 70, angle: 0 })
  })

  it('falls onto the books below it', () => {
    const items = [lying('a', 300), book('b', 700, 121, 0, 40, 110)]
    expect(poseOf(letGo(items, items[1]!, { x: 300, y: 80 }), 'b').y).toBeCloseTo(board - 40 - 55)
  })

  it('lands next to them if more than half of it would hang over their edge', () => {
    const items = [lying('a', 300), book('b', 700, 121, 0, 40, 110)]
    const { x, y } = poseOf(letGo(items, items[1]!, { x: 375, y: 80 }), 'b')
    expect(x).toBeGreaterThan(300 + 70 + 20)
    expect(y).toBeCloseTo(board - 55)
  })

  it('goes right next to a close neighbor, with a small gap', () => {
    const items = [standing('a', 300), standing('b', 700)]
    expect(poseOf(letGo(items, items[1]!, { x: 347 }), 'b').x).toBeCloseTo(342)
  })
})

describe('a row', () => {
  const items = [...'abcde'].map((name, i) => standing(name, 64 + 42 * i))
  const extra = standing('x', 700)

  it('slides aside for a book and keeps its order', () => {
    const after = letGo([...items, extra], extra, { x: 64 + 42 * 2 + 25 })
    expect(order(after)).toBe('abcxde')
    expectNoOverlaps(after)
    expect(after.every(({ pose }) => pose.y === board - 70)).toBe(true)
  })

  it.each([
    [50, 'xabcde'],
    [64 + 42 + 5, 'abxcde'],
    [64 + 42 * 3 - 5, 'abcxde'],
  ])('gives a thick book the slot where it was dropped, also at the full side (%i)', (x, names) => {
    const thick = standing('x', 700, 56)
    const after = letGo([...items, thick], thick, { x })
    expect(order(after)).toBe(names)
    expectNoOverlaps(after)
  })

  it('has no room if the board is full', () => {
    const full = Array.from({ length: 24 }, (_, i) => standing(`${i}`, 64 + 42 * i))
    expect(place(extra, { ...extra.pose, x: 500, y: 121 }, [...full, extra], plainShelf)).toBeUndefined()
    // It then goes to the closest place, which is on the next board.
    const moves = closest(extra, { x: 500, y: 121, angle: 0 }, [...full, extra], plainShelf)!
    expect(moves.get(extra)).toMatchObject({ y: 385 - 70 })
    expect(moves.size).toBe(1)
  })
})

describe('a tilted book', () => {
  it('leans against the next book', () => {
    const items = [standing('a', 400), standing('b', 300)]
    const { angle } = poseOf(letGo(items, items[1]!, { x: 300, y: 115, angle: 25 }), 'b')
    expect(angle).toBeGreaterThan(25)
    expect(angle).toBeLessThan(80)
  })

  it('leans against the side of the shelf', () => {
    const a = standing('a', 100)
    const { angle } = poseOf(letGo([a], a, { x: 100, y: 115, angle: -25 }), 'a')
    expect(angle).toBeLessThan(-25)
    expect(angle).toBeGreaterThan(-90)
  })

  it('falls flat if nothing holds it', () => {
    const a = standing('a', 500)
    expect(poseOf(letGo([a], a, { angle: 25 }), 'a')).toMatchObject({ angle: 90, y: board - 20 })
  })

  // At 15.9 degrees, the middle of the book is exactly above the corner that it stands on. At 1 degree, both of its
  // lower corners almost touch the board.
  it.each([1, 15.5, 15.9, 16.4, -1, -15.9])('does not balance on its corner (%d)', (angle) => {
    const a = standing('a', 500)
    const flat = { angle: Math.sign(angle) * 90, y: board - 20 }
    expect(poseOf(letGo([a], a, { angle }), 'a')).toMatchObject(flat)
    // Also one that was saved like that.
    const saved = apply([a], turn(a, angle, [a], plainShelf))
    expect(poseOf(saved, 'a').angle).toBeCloseTo(angle)
    expect(poseOf(apply(saved, settle(saved, plainShelf)), 'a')).toMatchObject(flat)
  })

  it.each([1, 20, -20])('does not balance on its corner on another book either (%d)', (angle) => {
    const items = [lying('a', 800), book('b', 500, board - 55, 0, 40, 110)]
    const after = letGo(items, items[1]!, { x: 800, y: 80, angle })
    expect(Math.abs(poseOf(after, 'b').angle)).toBeGreaterThan(80)
    expectNoOverlaps(after)
  })

  it('falls flat when the book it leaned on is moved away', () => {
    const items = [standing('a', 400), standing('b', 300)]
    const leaning = letGo(items, items[1]!, { x: 300, y: 115, angle: 25 })
    const after = letGo(leaning, leaning[0]!, { x: 900 })
    expect(poseOf(after, 'b')).toMatchObject({ angle: 90, y: board - 20 })
  })

  it('does not fall while the user still holds it', () => {
    const a = standing('a', 500)
    const moves = turn(a, 25, [a], plainShelf)!
    expect(settle([a], plainShelf, moves, a).get(a)!.angle).toBe(25)
    expect(settle([a], plainShelf, moves).get(a)!.angle).toBe(90)
  })
})

describe('a lying book', () => {
  it('goes on top of a pile', () => {
    const items = [lying('a', 300), lying('b', 300, 1), lying('c', 700)]
    expect(poseOf(letGo(items, items[2]!, { x: 300 }), 'c').y).toBeCloseTo(board - 100)
  })

  it.each([90, 105, 120, 135, 150, 171])('goes on top of a pile, however low it is dropped (%i)', (y) => {
    const items = [lying('a', 300), lying('b', 310, 1), lying('c', 700)]
    const after = letGo(items, items[2]!, { x: 304, y })
    expect(poseOf(after, 'c').y).toBeCloseTo(board - 100)
    expect(poseOf(after, 'b')).toEqual(items[1]!.pose)
  })

  it('falls down when the one below it is pulled out', () => {
    const items = [lying('a', 300), lying('b', 300, 1), lying('c', 300, 2)]
    const after = letGo(items, items[0]!, { x: 800 })
    expect(poseOf(after, 'b').y).toBeCloseTo(board - 20)
    expect(poseOf(after, 'c').y).toBeCloseTo(board - 60)
  })

  it('stays if at most half of it hangs over', () => {
    const items = [lying('a', 300), lying('b', 700)]
    expect(poseOf(letGo(items, items[1]!, { x: 360, y: 120 }), 'b')).toMatchObject({ x: 360, angle: 90 })
  })

  it('tips down to the board if more than half of it hangs over', () => {
    const items = [lying('a', 300), lying('b', 700)]
    const after = letGo(items, items[1]!, { x: 400, y: 120 })
    const { angle } = poseOf(after, 'b')
    expect(angle).toBeGreaterThan(95)
    expect(bounds(corners(items[1]!, poseOf(after, 'b'))).bottom).toBeCloseTo(board, 0)
    expectNoOverlaps(after)
  })

  it('stays where it is across two supports', () => {
    const items = [lying('a', 200), lying('b', 380), lying('c', 700)]
    expect(poseOf(letGo(items, items[2]!, { x: 290, y: 120 }), 'c')).toMatchObject({ x: 290, angle: 90 })
  })
})

describe('turning a book', () => {
  it('lays it down on the board so that its title can be read, and stands it up again', () => {
    const a = standing('a', 500)
    const [flat] = apply([a], turn(a, 90, [a], plainShelf))
    expect(flat!.pose).toMatchObject({ angle: 90, y: board - 20 })
    expect(turn(flat!, 0, [flat!], plainShelf)!.get(flat!)).toMatchObject({ angle: 0, y: board - 70 })
  })

  it.each([
    [200, -160],
    [-180, 180],
    [540, 180],
  ])('by %i degrees gives an angle of %i', (angle, normal) => {
    const a = standing('a', 500)
    expect(turn(a, angle, [a], plainShelf)!.get(a)!.angle).toBe(normal)
  })
})

describe('room for a new book', () => {
  /** Fills all boards with books that lean and take up far more room than they need. */
  const messy = (angle: number, width: number, distance: number) =>
    shelf.bays.flatMap(({ board }, bay) =>
      Array.from({ length: Math.floor(1000 / distance) }, (_, i) => {
        const size = { width, height: 140 }
        const { bottom, left } = bounds(corners(size, { x: 0, y: 0, angle }))
        return book(`${bay}-${i}`, shelf.left + 2 - left + distance * i, board - bottom, angle, width)
      }),
    )

  it.each([
    ['tilted books', messy(40, 40, 60)],
    ['lying books', messy(90, 40, 142)],
  ])('is made by standing up %s on one board, in the same order', (_name, items) => {
    const extra = book('new', shelf.left, 28)
    const moves = makeRoom(extra, [...items, extra], plainShelf)!
    const bay = bayAt(moves.get(extra)!)
    const inBay = items.filter(({ pose }) => bayAt(pose) === bay)
    const after = apply([...inBay, extra], moves)
    expect(after.every(({ pose }) => pose.angle === 0)).toBe(true)
    expect(order(after)).toBe([...inBay, extra].map(({ name }) => name).join(''))
    expectNoOverlaps(after)
    // The other boards stay as they are.
    expect(moves.size).toBe(after.length)
  })

  it('does not exist if all boards are full', () => {
    const items = shelf.bays.flatMap(({ board }, bay) =>
      Array.from({ length: 24 }, (_, i) => book(`${bay}-${i}`, shelf.left + 20 + 42 * i, board - 70)),
    )
    const extra = book('new', shelf.left, 28)
    expect(closest(extra, extra.pose, [...items, extra], plainShelf)).toBeUndefined()
    expect(makeRoom(extra, [...items, extra], plainShelf)).toBeUndefined()
  })
})

it.each([
  { sections: 0, tops: [] },
  { sections: 2, tops: [] },
  { sections: 1, tops: [3, 1] },
])('never lets books float or overlap, whatever the user does ($sections more sections, $tops on top)', (space) => {
  const { sections, tops } = space
  let seed = 3
  const random = (max: number) => (seed = (seed * 16807) % 2147483647) % max
  let items: Named[] = []
  for (let i = 0; i < 30; i++) {
    const item = book(`${i}`, shelf.left, 28, 0, 20 + random(37), 110 + random(43))
    items.push(item)
    items = apply(items, settle(items, space, closest(item, item.pose, items, space)))
  }
  for (let i = 0; i < 60; i++) {
    const item = items[random(items.length)]!
    const pose = { x: shelf.left + random(1022 + 550 * sections), y: 28 - 198 * tops.length + random(551 + 198 * tops.length), angle: [0, 90, -90, random(180) - 90][i % 4]! }
    const moves = place(item, pose, items, space) ?? closest(item, pose, items, space, 6)
    items = apply(items, settle(items, space, moves))
    expectNoOverlaps(items)
    // Everything rests, so nothing moves any more.
    for (const [moved, pose] of settle(items, space)) {
      expect(Math.hypot(pose.x - moved.pose.x, pose.y - moved.pose.y)).toBeLessThan(0.5)
    }
  }
})

describe('the first part of the shelf', () => {
  // First written down with the code from before there were sections, and again when books could go closer to the post at
  // the left. Nobody's books may move because of sections.
  const expected = [
    [900, 121, 0], [185, 283, 90], [673, 566, 90], [380, 314, -9], [233, 334, 90], [208, 371, 90],
    [330, 315, 0], [910, 509, 0], [1002, 519, 41], [986, 167, 90], [645, 175, -90], [771, 121, 0],
    [239, 121, 0], [264, 509, 0], [676, 315, 0], [638, 315, 0], [144, 175, 90], [522, 367, 90],
    [191, 509, 0], [657, 144, 90], [225, 509, 0], [391, 165, 90], [815, 553, 90], [355, 568, 90],
  ]

  it.each([
    { sections: 0, tops: [] },
    { sections: 1, tops: [] },
    { sections: 20, tops: [] },
  ])('works as it did before there were sections ($sections of them)', (space) => {
    let seed = 5
    const random = (max: number) => (seed = (seed * 16807) % 2147483647) % max
    let items: Named[] = []
    for (let i = 0; i < 24; i++) {
      const bay = i % 3
      items.push(book(`${i}`, 90 + 100 * ((i - bay) / 3), shelf.bays[bay]!.board - 70, 0, 20 + random(37)))
    }
    for (let i = 0; i < 80; i++) {
      const item = items[random(items.length)]!
      const pose = { x: 30 + random(1040), y: 20 + random(570), angle: [0, 90, 0, random(180) - 90][i % 4]! }
      const moves = place(item, pose, items, space)
      if (moves) items = apply(items, settle(items, space, moves))
    }
    expect(items.map(({ pose: { x, y, angle } }) => [x, y, angle].map(Math.round))).toEqual(expected)
  })
})

describe('a book that leaned on the post at its left when it was saved', () => {
  // Compartments started at 44 and 1104 until books could stand closer to the post. A leaning book goes 0.2 further.
  it.each([0, 1060])('stays like that until it is moved (%i)', (part) => {
    const size = { width: 40, height: 140 }
    const { left, bottom } = bounds(corners(size, { x: 0, y: 0, angle: -35 }))
    const items = [book('a', part + 43.8 - left, board - bottom, -35), standing('b', part + 300)]
    expect(settle(items, longer).size).toBe(0)
    expect(poseOf(letGo(items, items[1]!, { x: part + 400 }, longer), 'a')).toEqual(items[0]!.pose)
    const after = letGo(items, items[0]!, { x: items[0]!.pose.x + 3 }, longer)
    expect(bounds(corners(size, poseOf(after, 'a'))).left).toBeCloseTo(part + 34, 0)
  })
})

describe('a post between two parts', () => {
  // The ends of the first part and of the first section, which share the post at 1080.
  const [left, right] = [bayWith(0).right, bayWith(3).left]

  it('has books closer to its right side, like the other ones', () => {
    expect([left, right]).toEqual([1056, 1094])
    expect(allBays({ sections: 2, tops: [] }).map((bay) => bayWith(bay)).filter((_, bay) => bay % 3 === 0)).toEqual([
      { left: 34, right: 1056, ceiling: 28, board: 191 },
      { left: 1094, right: 1606, ceiling: 28, board: 191 },
      { left: 1644, right: 2156, ceiling: 28, board: 191 },
    ])
  })

  it.each([
    [1079, left - 20],
    [1081, right + 20],
  ])('lets no book stand in it (%i)', (x, stands) => {
    const a = standing('a', 300)
    expect(poseOf(letGo([a], a, { x }, longer), 'a').x).toBeCloseTo(stands)
  })

  it('can be passed by a book that is carried', () => {
    const items = [standing('a', left - 20), standing('b', 300)]
    const after = letGo(items, items[1]!, { x: 1400, y: 300 }, longer)
    expect(poseOf(after, 'b')).toEqual({ x: 1400, y: 385 - 70, angle: 0 })
    expect(poseOf(after, 'a')).toEqual(items[0]!.pose)
    // Without the section, it stays in the first part.
    expect(poseOf(letGo(items, items[1]!, { x: 1400, y: 300 }), 'b').x).toBeCloseTo(left - 20)
  })

  it.each([
    ['left', [left - 20, left - 62, left - 104], left - 30, [right + 20]],
    ['right', [right + 20, right + 62, right + 104], right + 30, [left - 20]],
  ])('stops books that are pushed from the %s', (_side, row, x, beyond) => {
    const items = [...row, ...beyond].map((x, i) => standing(`${i}`, x))
    const extra = standing('x', 500, 56)
    const after = letGo([...items, extra], extra, { x }, longer)
    expectNoOverlaps(after)
    // The one on the other side feels nothing.
    expect(poseOf(after, '3')).toEqual(items[3]!.pose)
    expect(after.slice(0, 3).every(({ pose }) => bayAt(pose) === bayAt(items[0]!.pose))).toBe(true)
    expect(bayAt(poseOf(after, 'x'))).toBe(bayAt(items[0]!.pose))
  })

  it('does not let books through when a row is full', () => {
    const full = Array.from({ length: 12 }, (_, i) => standing(`${i}`, right + 20 + 42 * i))
    const extra = standing('x', 500)
    expect(place(extra, { ...extra.pose, x: 1300 }, [...full, extra], longer)).toBeUndefined()
    const moves = closest(extra, { ...extra.pose, x: 1130 }, [...full, extra], longer)!
    expect([...moves.keys()]).toEqual([extra])
    expect(moves.get(extra)!.x).toBeLessThanOrEqual(left - 20)
  })

  it.each([
    [left - 60, 25, -1],
    [right + 60, -25, 1],
  ])('holds a book that leans against it (%i)', (x, angle, side) => {
    const a = standing('a', 300)
    const pose = poseOf(letGo([a], a, { x, y: 115, angle }, longer), 'a')
    expect(Math.abs(pose.angle)).toBeGreaterThan(25)
    expect(Math.abs(pose.angle)).toBeLessThan(80)
    const edges = bounds(corners(a, pose))
    expect(side < 0 ? edges.right : edges.left).toBeCloseTo(side < 0 ? left : right, 0)
  })

  it.each([1040, 1070, 1090, 1120])('keeps a very wide lying book on one side, also on a pile (%i)', (x) => {
    const wide = (name: string, x: number, y = board - 28) => book(name, x, y, 90, 56, 152)
    const items = [wide('a', left - 76), wide('b', right + 76), wide('x', 500)]
    const after = letGo(items, items[2]!, { x, y: 60 }, longer)
    expectNoOverlaps(after)
    expect(poseOf(after, 'x').y).toBeCloseTo(board - 84)
    expect(poseOf(after, 'x').x).toBeCloseTo(x < 1080 ? left - 76 : right + 76)
  })

  it.each([
    [left - 70, left - 150],
    [right + 70, right + 150],
  ])('is no way out for a book that falls next to it (%i)', (low, high) => {
    // The upper one loses its support and falls into the space at the post or beside it.
    const items = [lying('a', low), lying('b', low, 1), lying('c', high, 2), standing('d', 300)]
    for (const [name, x] of [['a', 600], ['b', 600]] as const) {
      const after = letGo(items, items.find((item) => item.name === name)!, { x }, longer)
      expectNoOverlaps(after)
      for (const item of ['b', 'c']) if (item !== name) expect(poseOf(after, item).x < 1080).toBe(low < 1080)
    }
  })
})

it('knows how much space is between books that stand side by side', () => {
  const [a, b] = [standing('a', 300), standing('b', 342)].map((item) => corners(item, item.pose))
  expect(isNear(a!, b!, 2)).toBe(false)
  expect(isNear(a!, b!, 4)).toBe(true)
})
