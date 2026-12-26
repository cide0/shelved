import { describe, expect, it } from 'vitest'
import { shelf, type Pose } from '../../../shared/shelf.ts'
import { bounds, corners, isNear, overlaps, type Item } from './geometry.ts'
import { makeRoom } from './newBooks.ts'
import { closest, place, turn } from './place.ts'
import { settle } from './settle.ts'
import { bayAt, type Moves } from './space.ts'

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
function letGo(items: Named[], item: Named, pose: Partial<Pose>) {
  const moves = place(item, { ...item.pose, ...pose }, items)
  expect(moves).toBeDefined()
  return apply(items, settle(items, moves))
}
const poseOf = (items: Named[], name: string) => items.find((item) => item.name === name)!.pose
const order = (items: Named[]) =>
  [...items].sort((a, b) => a.pose.x - b.pose.x).map(({ name }) => name).join('')

function expectNoOverlaps(items: Named[]) {
  const shapes = items.map((item) => corners(item, item.pose))
  shapes.forEach((shape, i) => {
    const { left, right, top, bottom } = bounds(shape)
    const { ceiling, board } = shelf.bays[bayAt(items[i]!.pose.y)]!
    expect(left).toBeGreaterThan(shelf.left - 0.5)
    expect(right).toBeLessThan(shelf.right + 0.5)
    expect(top).toBeGreaterThan(ceiling - 0.5)
    expect(bottom).toBeLessThan(board + 0.5)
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
    expect(place(extra, { ...extra.pose, x: 500, y: 121 }, [...full, extra])).toBeUndefined()
    // It then goes to the closest place, which is on the next board.
    const moves = closest(extra, { x: 500, y: 121, angle: 0 }, [...full, extra])!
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

  it('falls flat when the book it leaned on is moved away', () => {
    const items = [standing('a', 400), standing('b', 300)]
    const leaning = letGo(items, items[1]!, { x: 300, y: 115, angle: 25 })
    const after = letGo(leaning, leaning[0]!, { x: 900 })
    expect(poseOf(after, 'b')).toMatchObject({ angle: 90, y: board - 20 })
  })

  it('does not fall while the user still holds it', () => {
    const a = standing('a', 500)
    const moves = turn(a, 25, [a])!
    expect(settle([a], moves, a).get(a)!.angle).toBe(25)
    expect(settle([a], moves).get(a)!.angle).toBe(90)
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
    const [flat] = apply([a], turn(a, 90, [a]))
    expect(flat!.pose).toMatchObject({ angle: 90, y: board - 20 })
    expect(turn(flat!, 0, [flat!])!.get(flat!)).toMatchObject({ angle: 0, y: board - 70 })
  })

  it.each([
    [200, -160],
    [-180, 180],
    [540, 180],
  ])('by %i degrees gives an angle of %i', (angle, normal) => {
    const a = standing('a', 500)
    expect(turn(a, angle, [a])!.get(a)!.angle).toBe(normal)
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
    const extra = book('new', 44, 28)
    const moves = makeRoom(extra, [...items, extra])!
    const bay = bayAt(moves.get(extra)!.y)
    const inBay = items.filter(({ pose }) => bayAt(pose.y) === bay)
    const after = apply([...inBay, extra], moves)
    expect(after.every(({ pose }) => pose.angle === 0)).toBe(true)
    expect(order(after)).toBe([...inBay, extra].map(({ name }) => name).join(''))
    expectNoOverlaps(after)
    // The other boards stay as they are.
    expect(moves.size).toBe(after.length)
  })

  it('does not exist if all boards are full', () => {
    const items = shelf.bays.flatMap(({ board }, bay) =>
      Array.from({ length: 24 }, (_, i) => book(`${bay}-${i}`, 64 + 42 * i, board - 70)),
    )
    const extra = book('new', 44, 28)
    expect(closest(extra, extra.pose, [...items, extra])).toBeUndefined()
    expect(makeRoom(extra, [...items, extra])).toBeUndefined()
  })
})

it('never lets books float or overlap, whatever the user does', () => {
  let seed = 3
  const random = (max: number) => (seed = (seed * 16807) % 2147483647) % max
  let items: Named[] = []
  for (let i = 0; i < 30; i++) {
    const item = book(`${i}`, 44, 28, 0, 20 + random(37), 110 + random(43))
    items.push(item)
    items = apply(items, settle(items, closest(item, item.pose, items)))
  }
  for (let i = 0; i < 60; i++) {
    const item = items[random(items.length)]!
    const pose = { x: 44 + random(1012), y: 28 + random(551), angle: [0, 90, -90, random(180) - 90][i % 4]! }
    items = apply(items, settle(items, place(item, pose, items) ?? closest(item, pose, items, 6)))
    expectNoOverlaps(items)
    // Everything rests, so nothing moves any more.
    for (const [moved, pose] of settle(items)) {
      expect(Math.hypot(pose.x - moved.pose.x, pose.y - moved.pose.y)).toBeLessThan(0.5)
    }
  }
})

it('knows how much space is between books that stand side by side', () => {
  const [a, b] = [standing('a', 300), standing('b', 342)].map((item) => corners(item, item.pose))
  expect(isNear(a!, b!, 2)).toBe(false)
  expect(isNear(a!, b!, 4)).toBe(true)
})
