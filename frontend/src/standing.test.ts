import { describe, expect, it } from 'vitest'
import type { Book } from '../../shared/books.ts'
import { withHeight, type Pose, plainShelf } from '../../shared/shelf.ts'
import { corners, overlaps } from './arrange/geometry.ts'
import { spaceWith } from './decorating.ts'
import { applyPoses, crowdedOut, findPlaces, isCrowdedAfterEdit, isCrowdedFor, placesAfterEdit, standingBooks } from './standing.ts'

const books = (count: number, pose: (id: number) => Pose | null = () => null) =>
  Array.from({ length: count }, (_, id) => ({ id, pages: 9999, height: 110 + (id % 40), pose: pose(id) }) as Book)

it('puts books without a place in a neat row from left to right and top to bottom', () => {
  const poses = findPlaces(books(50), plainShelf)
  expect(poses.size).toBe(50)
  expect(poses.get(0)).toEqual({ x: 57, y: 191 - 55, angle: 0 })
  expect(poses.get(1)!.x).toBe(105)
  // 21 of the widest books fit on a board.
  const bottoms = standingBooks(applyPoses(books(50), poses)).map(({ pose, height }) => pose.y + height / 2)
  expect(bottoms).toEqual([...Array(21).fill(191), ...Array(21).fill(385), ...Array(8).fill(579)])
  expect(poses.get(21)!.x).toBe(57)
})

it('leaves out what does not fit any longer', () => {
  expect(findPlaces(books(70), plainShelf).size).toBe(63)
})

it('does not touch a shelf on which everything has its place', () => {
  const list = applyPoses(books(20), findPlaces(books(20), plainShelf))
  expect(findPlaces(list, plainShelf).size).toBe(0)
})

it('puts a new book into a free place without moving the others', () => {
  const list = applyPoses(books(3), findPlaces(books(3), plainShelf))
  const added = { ...list[0]!, id: 3, pose: null }
  const poses = findPlaces([...list, added], plainShelf)
  expect([...poses.keys()]).toEqual([3])
  expect(poses.get(3)).toMatchObject({ x: 201, angle: 0 })
})

it('repairs a shelf that was changed in two windows at once', () => {
  // Two books in the same place, and one in the air.
  const poses = findPlaces(books(3, (id) => (id < 2 ? { x: 300, y: 191 - 55, angle: 0 } : { x: 800, y: 100, angle: 0 })), plainShelf)
  expect([...poses.keys()].sort()).toEqual([1, 2])
  expect(poses.get(2)).toEqual({ x: 800, y: 191 - 56, angle: 0 })
})

it('lets what was saved when books were thicker sink onto the board, and all of it stays where it was', () => {
  // Places for books with 200 pages that were 30 thick: a pile of three, a row, and one that leans on the row.
  const saved: Pose[] = [
    ...[176, 146, 116].map((y) => ({ x: 200, y, angle: 90 })),
    ...[400, 432].map((x) => ({ x, y: 121, angle: 0 })),
    { x: 468.6, y: 120.7, angle: -10 },
  ]
  const list = saved.map((pose, id) => ({ id, pages: 200, height: 140, pose }) as Book)
  const after = applyPoses(list, findPlaces(list, plainShelf))
  expect(after.slice(0, 3).map(({ pose }) => pose)).toEqual([178.5, 153.5, 128.5].map((y) => ({ x: 200, y, angle: 90 })))
  expect(after.slice(3, 5).map(({ pose }) => pose)).toEqual(saved.slice(3, 5))
  expect(Math.abs(after[5]!.pose!.x - 468.6)).toBeLessThan(5)
  expect(Math.abs(after[5]!.pose!.angle + 10)).toBeLessThan(5)
  expect(findPlaces(after, plainShelf).size).toBe(0)
})

describe('books that got the height of their cover', () => {
  const edited = (list: Book[], id: number, height: number) => {
    const book = { ...list[id]!, height }
    const next = list.map((other) => (other.id === id ? book : other))
    return applyPoses(next, placesAfterEdit(list, book, plainShelf))
  }
  const bottomOf = ({ pose, height }: Book) => pose!.y + height / 2
  const countOverlaps = (list: Book[]) => {
    const shapes = standingBooks(list).map((item) => corners(item, item.pose))
    return shapes.flatMap((shape, i) => shapes.slice(i + 1).filter((other) => overlaps(shape, other))).length
  }

  it('still stand on the board, and everything else stays', () => {
    const list = applyPoses(books(5), findPlaces(books(5), plainShelf))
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
    expect(findPlaces(after, plainShelf).size).toBe(0)
  })

  it('still lean on the post after they grew', () => {
    const pose = { x: 999.3768798006345, y: 317.33210815081407, angle: 36.51743463167912 }
    const old = { id: 0, pages: 409, height: 141, pose } as Book
    expect(findPlaces([old], plainShelf).size).toBe(0)
    for (const height of [110, 146, 152]) {
      const grown = { ...old, height, pose: withHeight(pose, height - 141) }
      const [after] = applyPoses([grown], findPlaces([grown], plainShelf))
      expect(Math.abs(after!.pose!.angle - pose.angle)).toBeLessThan(15)
      expect(Math.abs(after!.pose!.x - pose.x)).toBeLessThan(20)
      expect(Math.abs(after!.pose!.y - pose.y)).toBeLessThan(20)
      expect(findPlaces([after!], plainShelf).size).toBe(0)
    }
  })

  it('stay close to their place if the backend has changed the height', () => {
    // The first one lies too close to the next one now, and the last one is partly in the post.
    const list = [
      { id: 0, pages: 200, height: 152, pose: { x: 300, y: 176, angle: 90 } },
      { id: 1, pages: 200, height: 140, pose: { x: 384, y: 121, angle: 0 } },
      { id: 2, pages: 200, height: 152, pose: { x: 990, y: 564, angle: 90 } },
    ] as Book[]
    const after = applyPoses(list, findPlaces(list, plainShelf))
    expect(countOverlaps(after)).toBe(0)
    for (const [i, { pose }] of after.entries()) expect(Math.abs(pose!.x - list[i]!.pose!.x)).toBeLessThan(30)
    expect(after[2]!.pose!.x + 76).toBeLessThanOrEqual(1056)
    expect(findPlaces(after, plainShelf).size).toBe(0)
  })
})

describe('with more sections', () => {
  const list = applyPoses(books(63), findPlaces(books(63), plainShelf))
  const added = (id: number) => ({ ...list[0]!, id, pose: null })

  it('goes on in the first section when the first part is full', () => {
    const poses = findPlaces(books(75), { sections: 1, tops: [] })
    expect(poses.size).toBe(75)
    expect(poses.get(62)!.x).toBeLessThan(1056)
    expect(poses.get(63)).toMatchObject({ x: 1094 + 23, y: 191 - 55 - 11.5 })
    expect(Math.max(...[...poses.values()].map(({ x }) => x))).toBeLessThan(1606)
  })

  it('finds places there for books that had none, and moves no others', () => {
    expect(findPlaces([...list, added(100), added(101)], plainShelf).size).toBe(0)
    const poses = findPlaces([...list, added(100), added(101)], { sections: 1, tops: [] })
    expect([...poses.keys()]).toEqual([100, 101])
    expect([...poses.values()].map(({ x }) => x)).toEqual([1094 + 23, 1094 + 71])
  })

  it('takes a free place in the first part before one that is closer to the top left', () => {
    // Free is only the end of the lowest board.
    const poses = findPlaces([...list.slice(0, 62), added(100)], { sections: 3, tops: [] })
    expect(poses.get(100)!.x).toBeLessThan(1056)
    expect(poses.get(100)!.y).toBeGreaterThan(416)
  })
})

describe('with small shelves on top', () => {
  // As many of the widest ones as fit without them.
  const list = applyPoses(books(120), findPlaces(books(120), { sections: 1, tops: [] })).filter(({ pose }) => pose)
  const added = (id: number) => ({ ...list[0]!, id, pose: null })

  it('fills them after everything else, and moves no other books', () => {
    const more = Array.from({ length: 30 }, (_, i) => added(200 + i))
    const poses = findPlaces([...list, ...more], { sections: 1, tops: [2, 1] })
    expect([...poses.keys()]).toEqual(more.map(({ id }) => id))
    const rows = [...poses.values()].map(({ x, y }) => [Math.ceil(-y / 198), x < 550 ? 0 : 1].join())
    expect(rows.filter((row) => row === '1,0')).toHaveLength(10)
    expect(rows.filter((row) => row === '1,1')).toHaveLength(10)
    expect(rows.filter((row) => row === '2,0')).toHaveLength(10)
  })
})

describe('with decorations at the end of every row', () => {
  // 49 of the widest books fit next to them, 16, 16 and 17, and 63 without them.
  const space = spaceWith(plainShelf, [
    { id: 1, kind: 'plant', place: { bay: 0, x: 999 } },
    { id: 2, kind: 'plant', place: { bay: 0, x: 883 } },
    { id: 3, kind: 'plant', place: { bay: 1, x: 999 } },
    { id: 4, kind: 'plant', place: { bay: 1, x: 883 } },
    { id: 5, kind: 'plant', place: { bay: 2, x: 919 } },
    { id: 6, kind: 'cactus', place: { bay: 2, x: 1017 } },
  ])

  it('puts no book in their place', () => {
    const poses = findPlaces(books(51), space)
    expect(poses.size).toBe(49)
    for (const { x, y } of poses.values()) expect(y < 400 && x > 826 - 23).toBe(false)
  })

  it('knows which books only have no place because of them', () => {
    expect([...crowdedOut(books(51), space)]).toEqual([49, 50])
    expect([...crowdedOut(books(65), space)]).toEqual(Array.from({ length: 14 }, (_, i) => 49 + i))
    expect(crowdedOut(books(51), plainShelf).size).toBe(0)
    const list = applyPoses(books(49), findPlaces(books(49), space))
    expect(isCrowdedFor(9999, list.slice(1), space)).toBe(false)
    expect(isCrowdedFor(9999, list.map((book, id) => ({ ...book, id: id + 1 })), space)).toBe(true)
  })

  it('knows when they leave no room for a thicker book', () => {
    // With a thin one, 50 books fit.
    const thin = books(50).map((book) => (book.id ? book : { ...book, pages: 1 }))
    const list = applyPoses(thin, findPlaces(thin, space))
    const thicker = { ...list[0]!, pages: 9999 }
    expect(isCrowdedAfterEdit(list, thicker, space)).toBe(true)
    expect(isCrowdedAfterEdit(list, thicker, plainShelf)).toBe(false)
    expect(isCrowdedAfterEdit(list.slice(0, 40), thicker, space)).toBe(false)
  })
})
