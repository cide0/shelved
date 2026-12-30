import { describe, expect, it } from 'vitest'
import { decorationSizes, type Decoration, type DecorationKind } from '../../../shared/decorations.ts'
import type { Pose } from '../../../shared/shelf.ts'
import { spaceWith } from '../decorating.ts'
import { landings } from './carry.ts'
import { bounds, corners, type Item } from './geometry.ts'
import { closest, place } from './place.ts'
import { settle } from './settle.ts'
import type { Moves } from './space.ts'

/** The same numbers in every run. */
function numbers(seed: number) {
  return (from: number, to: number) => {
    seed = (seed * 1664525 + 1013904223) >>> 0
    return from + (seed / 2 ** 32) * (to - from)
  }
}

const size = { sections: 0, tops: [2] }
const at = (id: number, kind: DecorationKind, bay: number, x: number): Decoration => ({ id, kind, place: { bay, x } })
const decorations = [
  at(1, 'candle', 0, 300),
  at(2, 'terrarium', 1, 700),
  at(3, 'globe', 2, 90),
  at(4, 'lavaLamp', 2, 520),
  at(5, 'gramophone', 2, 900),
]
const space = spaceWith(size, decorations)

const land = (item: Item, pose: Pose, items: Item[]) =>
  settle(items, space, place(item, pose, items, space) ?? closest(item, pose, items, space, 6))

/** A crowded shelf on which some books lie or lean, as it is after they were dropped anywhere. */
function crowd(count: number, next: ReturnType<typeof numbers>) {
  let items: Item[] = []
  for (let i = 0; i < count; i++) {
    const angle = [0, 0, 0, 0, 90, -90, 20, -20][Math.floor(next(0, 8))]!
    const pose = { x: next(0, 1100), y: next(-150, 600), angle }
    const item: Item = { width: Math.round(next(17, 46)), height: Math.round(next(105, 152)), pose }
    const all = [...items, item]
    const moves = land(item, pose, all)
    if (moves.has(item)) items = all.map((item) => ({ ...item, pose: moves.get(item) ?? item.pose }))
  }
  return items
}

/** Drags some books over the whole shelf, and calls back with everything that moves in each step. */
function drag(items: Item[], next: ReturnType<typeof numbers>, check: (item: Item, pose: Pose, moves: Moves<Item>) => void) {
  for (let i = 0; i < 12; i++) {
    const item = items[Math.floor(next(0, items.length))]!
    const landAt = landings(item, items, space)
    for (let step = 0; step < 25; step++) {
      const pose = { ...item.pose, x: next(-20, 1120), y: next(-150, 600) }
      check(item, pose, landAt(pose))
    }
  }
}

describe.each([
  ['with some room', 30, 636, 701107.346],
  ['that is full', 75, 312, 366577.043],
])('a book that is carried over a shelf %s', (_, count, moved, sum) => {
  const next = numbers(count)
  const items = crowd(count, next)

  it('always lands where it did when every step was worked out from the start', () => {
    const total = { moved: 0, sum: 0 }
    drag(items, next, (item, pose, moves) => {
      expect([...moves]).toEqual([...land(item, pose, items)])
      for (const { x, y, angle } of moves.values()) {
        total.moved++
        total.sum += x + 2 * y + 3 * angle
      }
    })
    // Only changes if the books land somewhere else than before.
    expect(total.moved).toBe(moved)
    expect(total.sum).toBeCloseTo(sum, 3)
  })

  it('never lands in a decoration', () => {
    drag(items, next, (item, _, moves) => {
      const pose = moves.get(item) ?? item.pose
      const { left, right, top, bottom } = bounds(corners(item, pose))
      for (const { kind, place } of decorations) {
        const { width, height } = decorationSizes[kind]
        const board = [191, 385, 579][place!.bay]!
        const isBeside = right <= place!.x - width / 2 || left >= place!.x + width / 2
        expect(isBeside || bottom < board - height || top > board).toBe(true)
      }
    })
  })
})
