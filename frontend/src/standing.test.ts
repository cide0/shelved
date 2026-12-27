import { describe, expect, it } from 'vitest'
import type { Book } from '../../shared/books.ts'
import { withHeight, type Pose } from '../../shared/shelf.ts'
import { corners, overlaps } from './arrange/geometry.ts'
import { spaceWith } from './decorating.ts'
import { applyPoses, crowdedOut, findPlaces, isCrowdedAfterEdit, isCrowdedFor, placesAfterEdit, standingBooks } from './standing.ts'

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

describe('books that got the height of their cover', () => {
  const edited = (list: Book[], id: number, height: number) => {
    const book = { ...list[id]!, height }
    const next = list.map((other) => (other.id === id ? book : other))
    return applyPoses(next, placesAfterEdit(list, book, 0))
  }
  const bottomOf = ({ pose, height }: Book) => pose!.y + height / 2
  const countOverlaps = (list: Book[]) => {
    const shapes = standingBooks(list).map((item) => corners(item, item.pose))
    return shapes.flatMap((shape, i) => shapes.slice(i + 1).filter((other) => overlaps(shape, other))).length
  }

  it('still stand on the board, and everything else stays', () => {
    const list = applyPoses(books(5), findPlaces(books(5), 0))
    for (const height of [110, 152]) {
      const after = edited(list, 2, height)
      expect(after.map(bottomOf)).toEqual(Array(5).fill(191))
      expect(after.map(({ pose }) => pose!.x)).toEqual(list.map(({ pose }) => pose!.x))
    }
  })

  it('make room when they lie next to others', () => {
    const lying = { id: 0, pages: 200, height: 110, pose: { x: 300, y: 176, angle: 90 } } as Book
    const next = { id: 1, pages: 200, height: 140, pose: { x: 372, y: 121, angle: 0 } } as Book
    const after = edited([lying, next], 0, 152)
    expect(countOverlaps(after)).toBe(0)
    expect(findPlaces(after, 0).size).toBe(0)
  })

  it('still lean on the post after they grew', () => {
    const pose = { x: 999.3768798006345, y: 317.33210815081407, angle: 36.51743463167912 }
    const old = { id: 0, pages: 301, height: 141, pose } as Book
    expect(findPlaces([old], 0).size).toBe(0)
    for (const height of [110, 146, 152]) {
      const grown = { ...old, height, pose: withHeight(pose, height - 141) }
      const [after] = applyPoses([grown], findPlaces([grown], 0))
      expect(Math.abs(after!.pose!.angle - pose.angle)).toBeLessThan(15)
      expect(Math.abs(after!.pose!.x - pose.x)).toBeLessThan(20)
      expect(Math.abs(after!.pose!.y - pose.y)).toBeLessThan(20)
      expect(findPlaces([after!], 0).size).toBe(0)
    }
  })

  it('stay close to their place if the backend has changed the height', () => {
    // The first one lies too close to the next one now, and the last one is partly in the post.
    const list = [
      { id: 0, pages: 200, height: 152, pose: { x: 300, y: 176, angle: 90 } },
      { id: 1, pages: 200, height: 140, pose: { x: 384, y: 121, angle: 0 } },
      { id: 2, pages: 200, height: 152, pose: { x: 990, y: 564, angle: 90 } },
    ] as Book[]
    const after = applyPoses(list, findPlaces(list, 0))
    expect(countOverlaps(after)).toBe(0)
    for (const [i, { pose }] of after.entries()) expect(Math.abs(pose!.x - list[i]!.pose!.x)).toBeLessThan(30)
    expect(after[2]!.pose!.x + 76).toBeLessThanOrEqual(1056)
    expect(findPlaces(after, 0).size).toBe(0)
  })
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

describe('with a decoration at the end of a row', () => {
  // 49 of the widest books fit next to it, and 51 without it.
  const space = spaceWith(0, [{ id: 1, kind: 'plant', place: { bay: 0, x: 999 } }])

  it('puts no book in its place', () => {
    const poses = findPlaces(books(51), space)
    expect(poses.size).toBe(49)
    for (const { x, y } of poses.values()) expect(y < 200 && x > 942 - 28).toBe(false)
  })

  it('knows which books only have no place because of it', () => {
    expect([...crowdedOut(books(51), space)]).toEqual([49, 50])
    expect([...crowdedOut(books(53), space)]).toEqual([49, 50])
    expect(crowdedOut(books(51), 0).size).toBe(0)
    const list = applyPoses(books(49), findPlaces(books(49), space))
    expect(isCrowdedFor(9999, list.slice(1), space)).toBe(false)
    expect(isCrowdedFor(9999, list.map((book, id) => ({ ...book, id: id + 1 })), space)).toBe(true)
  })

  it('knows when it leaves no room for a thicker book', () => {
    // With a thin one, 50 books fit.
    const thin = books(50).map((book) => (book.id ? book : { ...book, pages: 1 }))
    const list = applyPoses(thin, findPlaces(thin, space))
    const thicker = { ...list[0]!, pages: 9999 }
    expect(isCrowdedAfterEdit(list, thicker, space)).toBe(true)
    expect(isCrowdedAfterEdit(list, thicker, 0)).toBe(false)
    expect(isCrowdedAfterEdit(list.slice(0, 40), thicker, space)).toBe(false)
  })
})
