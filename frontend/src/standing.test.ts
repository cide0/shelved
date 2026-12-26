import { describe, expect, it } from 'vitest'
import type { Book } from '../../shared/books.ts'
import type { Pose } from '../../shared/shelf.ts'
import { applyPoses, findPlaces, standingBooks } from './standing.ts'

const books = (count: number, pose: (id: number) => Pose | null = () => null) =>
  Array.from({ length: count }, (_, id) => ({ id, pages: 9999, height: 110 + (id % 40), pose: pose(id) }) as Book)

it('puts books without a place in a neat row from left to right and top to bottom', () => {
  const poses = findPlaces(books(40), 0)
  expect(poses.size).toBe(40)
  expect(poses.get(0)).toEqual({ x: 72, y: 191 - 55, angle: 0 })
  expect(poses.get(1)!.x).toBe(130)
  // 17 of the widest books fit on a board.
  const bottoms = standingBooks(applyPoses(books(40), poses)).map(({ pose, height }) => pose.y + height / 2)
  expect(bottoms).toEqual([...Array(17).fill(191), ...Array(17).fill(385), ...Array(6).fill(579)])
  expect(poses.get(17)!.x).toBe(72)
})

it('leaves out what does not fit any longer', () => {
  expect(findPlaces(books(60), 0).size).toBe(51)
})

it('does not touch a shelf on which everything has its place', () => {
  const list = applyPoses(books(20), findPlaces(books(20), 0))
  expect(findPlaces(list, 0).size).toBe(0)
})

it('puts a new book into a free place without moving the others', () => {
  const list = applyPoses(books(3), findPlaces(books(3), 0))
  const added = { ...list[0]!, id: 3, pose: null }
  const poses = findPlaces([...list, added], 0)
  expect([...poses.keys()]).toEqual([3])
  expect(poses.get(3)).toMatchObject({ x: 246, angle: 0 })
})

it('repairs a shelf that was changed in two windows at once', () => {
  // Two books in the same place, and one in the air.
  const poses = findPlaces(books(3, (id) => (id < 2 ? { x: 300, y: 191 - 55, angle: 0 } : { x: 800, y: 100, angle: 0 })), 0)
  expect([...poses.keys()].sort()).toEqual([1, 2])
  expect(poses.get(2)).toEqual({ x: 800, y: 191 - 56, angle: 0 })
})

describe('with more sections', () => {
  const list = applyPoses(books(51), findPlaces(books(51), 0))
  const added = (id: number) => ({ ...list[0]!, id, pose: null })

  it('goes on in the first section when the first part is full', () => {
    const poses = findPlaces(books(75), 1)
    expect(poses.size).toBe(75)
    expect(poses.get(50)!.x).toBeLessThan(1056)
    expect(poses.get(51)).toMatchObject({ x: 1104 + 28, y: 191 - 55 - 5.5 })
    expect(Math.max(...[...poses.values()].map(({ x }) => x))).toBeLessThan(1606)
  })

  it('finds places there for books that had none, and moves no others', () => {
    expect(findPlaces([...list, added(100), added(101)], 0).size).toBe(0)
    const poses = findPlaces([...list, added(100), added(101)], 1)
    expect([...poses.keys()]).toEqual([100, 101])
    expect([...poses.values()].map(({ x }) => x)).toEqual([1104 + 28, 1104 + 86])
  })

  it('takes a free place in the first part before one that is closer to the top left', () => {
    // Free is only the end of the lowest board.
    const poses = findPlaces([...list.slice(0, 50), added(100)], 3)
    expect(poses.get(100)!.x).toBeLessThan(1056)
    expect(poses.get(100)!.y).toBeGreaterThan(416)
  })
})
