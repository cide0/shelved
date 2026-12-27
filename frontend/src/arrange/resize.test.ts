import { describe, expect, it } from 'vitest'
import { bayAt, shelf, plainShelf } from '../../../shared/shelf.ts'
import { bounds, corners, overlaps, type Item } from './geometry.ts'
import { makeRoomFor } from './resize.ts'
import { settle } from './settle.ts'

const board = 191
const standing = (x: number, width = 40): Item => ({ width, height: 140, pose: { x, y: board - 70, angle: 0 } })
const lying = (x: number, bottom: number, width = 40): Item => ({ width, height: 140, pose: { x, y: bottom - width / 2, angle: 90 } })

/** Gives one of the books another thickness, and returns all of them afterwards. */
function resize(items: Item[], index: number, width: number): Item[] {
  const changed = items.map((item, i) => (i === index ? { ...item, width } : item))
  const moves = makeRoomFor(changed[index]!, items[index]!, changed, plainShelf)
  expect(moves).toBeDefined()
  return changed.map((item) => ({ ...item, pose: moves!.get(item) ?? item.pose }))
}

function countProblems(items: Item[]) {
  const shapes = items.map((item) => corners(item, item.pose))
  return shapes.reduce((sum, shape, i) => {
    const { left, right, top, bottom } = bounds(shape)
    const bay = shelf.bays[bayAt(items[i]!.pose)]!
    const isOutside =
      left < shelf.left - 0.5 || right > shelf.right + 0.5 || top < bay.ceiling - 0.5 || bottom > bay.board + 0.5
    return sum + Number(isOutside) + shapes.slice(i + 1).filter((other) => overlaps(shape, other)).length
  }, 0)
}

describe('a book with another thickness', () => {
  it('pushes the books in its row aside and stays in the middle', () => {
    const items = resize([standing(100), standing(142), standing(184), standing(400)], 1, 56)
    expect(items.map(({ pose }) => pose.x)).toEqual([92, 142, 192, 400])
  })

  it('gives way itself at the side of the shelf', () => {
    const items = resize([standing(shelf.left + 20), standing(shelf.left + 62)], 0, 56)
    expect(items.map(({ pose }) => pose.x)).toEqual([shelf.left + 28, shelf.left + 78])
  })

  it('lifts the pile on top of it, or lets it sink', () => {
    const pile = [lying(300, board), lying(300, board - 40), lying(305, board - 80)]
    const thicker = resize(pile, 0, 50)
    expect(thicker.map(({ pose }) => pose.y)).toEqual([board - 25, board - 70, board - 110])
    expect(thicker.map(({ pose }) => pose.x)).toEqual([300, 300, 305])
    const thinner = resize(pile, 0, 20)
    expect(thinner.map(({ pose }) => pose.y)).toEqual([board - 10, board - 40, board - 80])
  })

  it('never pushes a book that leans on it below the board', () => {
    for (const angle of [-75, -65, -55, 55, 65, 75]) {
      const start: Item[] = [lying(500, board), { ...standing(500, 24), pose: { x: 500 + Math.sign(angle) * 90, y: 110, angle } }]
      const moves = settle(start, plainShelf)
      const items = start.map((item) => ({ ...item, pose: moves.get(item) ?? item.pose }))
      expect(countProblems(items)).toBe(0)
      const after = resize(items, 0, 20)
      expect(countProblems(after)).toBe(0)
      expect(settle(after, plainShelf).size).toBe(0)
    }
  })

  it('finds another place if the pile gets too high', () => {
    const pile = [0, 1, 2, 3].map((level) => lying(300, board - 40 * level))
    expect(countProblems(resize(pile, 1, 56))).toBe(0)
  })

  it('leaves room for the books next to it that it no longer needs', () => {
    const items = resize([standing(100), standing(142)], 0, 20)
    expect(items.map(({ pose }) => pose.x)).toEqual([100, 142])
  })

  it('never overlaps another one, whatever is on the shelf', () => {
    let seed = 7
    const random = (from: number, to: number) => {
      seed = (seed * 16807) % 2147483647
      return from + (seed / 2147483647) * (to - from)
    }
    let checked = 0
    for (let round = 0; round < 40; round++) {
      // A shelf that the rules have made themselves, with standing, leaning and lying books.
      let items: Item[] = []
      for (let i = 0; i < 16; i++) {
        const width = Math.round(random(20, 56))
        const angle = [0, 0, 0, 90, -90, 15][Math.floor(random(0, 6))]!
        const item = { width, height: Math.round(random(110, 152)), pose: { x: random(70, 1000), y: [100, 300, 500][i % 3]!, angle } }
        const moves = makeRoomFor(item, item, [...items, item], plainShelf)
        if (moves) items = [...items, item].map((other) => ({ ...other, pose: moves.get(other) ?? other.pose }))
      }
      if (countProblems(items)) continue
      checked++
      const index = Math.floor(random(0, items.length))
      const after = resize(items, index, Math.round(random(20, 56)))
      expect(countProblems(after)).toBe(0)
      expect(settle(after, plainShelf).size).toBe(0)
    }
    expect(checked).toBeGreaterThan(20)
  })
})
