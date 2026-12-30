// Making room in a row: the other books slide aside and keep their order.
import type { Pose } from '../../../shared/shelf.ts'
import { bounds, corners, isNear, reach, shift, tolerance, type Item, type Shape } from './geometry.ts'
import { gap, inside, type Moves, type Neighbor, type Stretch } from './space.ts'

/**
 * Puts a book at this pose and pushes the others aside. Returns nothing if there is no room. The books
 * left of `wantedX`, where the user let it go, stay on its left, even if it has to give way itself.
 */
export function push<T extends Item>(
  item: T,
  start: Pose,
  walls: Stretch,
  others: Neighbor<T>[],
  wantedX: number,
): Moves<T> | undefined {
  const relations = relationsOf(others)
  let pose = start
  for (let round = 0; round < 10; round++) {
    const shape = corners(item, pose)
    const shifts = shiftsFor(shape, wantedX, others, relations)
    if (!shifts) return
    const shapes = new Map(others.map((other) => [other, shift(other.shape, shifts.get(other) ?? 0)]))
    const moved = (other: Neighbor<T>) => shapes.get(other)!

    // How far the pushed books now stick out of the compartment.
    let left = 0
    let right = 0
    for (const other of shifts.keys()) {
      const edges = bounds(moved(other))
      left = Math.max(left, walls.left - edges.left)
      right = Math.max(right, edges.right - walls.right)
    }
    if (left < 0.1 && right < 0.1) {
      const overlaps = [...shifts.keys()].some(
        (one) =>
          isNear(moved(one), shape, 0.5) ||
          others.some((two) => two !== one && isNear(moved(one), moved(two), 0.5) && !isNear(one.shape, two.shape, 0.5)),
      )
      if (overlaps) return
      const moves: Moves<T> = new Map([[item, pose]])
      for (const [{ item }, dx] of shifts) moves.set(item, { ...item.pose, x: item.pose.x + dx })
      return moves
    }
    if (left > 0.1 && right > 0.1) return

    // One side is full, so the book itself has to give way too.
    const next = inside(item, { ...pose, x: pose.x + left - right }, walls)
    if (Math.abs(next.x - pose.x) < 0.1) return
    pose = next
  }
}

/** Where two books are to each other before anything moves. Their order stays, so this never has to be worked out again. */
interface Relation {
  /** On which side of the first one the other one is: 1 = right, -1 = left, 0 = they are not at the same height. */
  side: number
  /** Whether the other one lies on it. */
  isOnTop: boolean
}

type Relations = Map<Shape, Map<Shape, Relation>>
/** Kept as long as the row itself, as the same one is asked about in every moment of a drag. */
const known = new WeakMap<readonly Neighbor<unknown>[], Relations>()

function relationsOf(others: readonly Neighbor<unknown>[]): Relations {
  let relations = known.get(others)
  if (!relations) known.set(others, (relations = new Map(others.map(({ shape }) => [shape, new Map()]))))
  return relations
}

function relate(relations: Relations, from: Shape, other: Shape): Relation {
  const all = relations.get(from)!
  let relation = all.get(other)
  if (!relation) {
    const distance = reach(from, other)
    const side = distance === -Infinity ? 0 : Math.sign(reach(other, from) - distance)
    relation = { side, isOnTop: !side && Math.abs(reach(other, from, 1)) < 1.5 }
    all.set(other, relation)
  }
  return relation
}

/** How far each book has to slide when a book with this shape comes in. The pushed books push others too. */
function shiftsFor<T extends Item>(shape: Shape, x: number, others: Neighbor<T>[], relations: Relations) {
  const shifts = new Map<Neighbor<T>, number>()
  const shiftOf = (other: Neighbor<T>) => shifts.get(other) ?? 0
  const moved = (other: Neighbor<T>) => shift(other.shape, shiftOf(other))

  const queue: Neighbor<T>[] = []
  /** Returns whether it works. A book can't be pushed to both sides. */
  const slide = (other: Neighbor<T>, dx: number) => {
    const before = shiftOf(other)
    if (before * dx < 0) return false
    if (Math.abs(dx) > Math.abs(before) + 0.01) {
      shifts.set(other, dx)
      queue.push(other)
    }
    return true
  }
  const needed = (from: Shape, other: Shape, direction: number) =>
    (direction > 0 ? reach(from, other) : reach(other, from)) + gap

  for (const other of others) {
    const direction = other.item.pose.x < x ? -1 : 1
    if (isNear(shape, moved(other), gap) && !slide(other, direction * needed(shape, moved(other), direction))) return
  }
  const edgesOf = new Map(others.map((other) => [other, bounds(other.shape)]))
  for (let count = 1; queue.length; count++) {
    if (count > 400) return
    const from = queue.shift()!
    const fromShape = moved(from)
    const edges = bounds(fromShape)
    const direction = Math.sign(shiftOf(from))
    for (const other of others) {
      if (other === from) continue
      const { side, isOnTop } = relate(relations, from.shape, other.shape)
      let dx: number | undefined
      if (side) {
        // Books keep their order: a pushed book takes along every book on its way, also one it would jump over.
        if (side !== direction) continue
        const { left, right } = edgesOf.get(other)!
        const by = shiftOf(other)
        if (direction > 0 ? edges.right + gap <= left + by : edges.left - gap >= right + by) continue
        const distance = needed(fromShape, moved(other), direction)
        if (distance > tolerance) dx = shiftOf(other) + direction * distance
      } else if (isNear(fromShape, moved(other), gap)) {
        dx = shiftOf(other) + direction * needed(fromShape, moved(other), direction)
      } else if (isOnTop) {
        // It lies on top of the pushed book and moves along.
        dx = direction * Math.max(Math.abs(shiftOf(from)), Math.abs(shiftOf(other)))
      }
      if (dx !== undefined && !slide(other, dx)) return
    }
  }
  return shifts
}
