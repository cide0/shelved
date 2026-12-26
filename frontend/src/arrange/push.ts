// Making room in a row: the other books slide aside and keep their order.
import { bayWith, type Pose } from '../../../shared/shelf.ts'
import { bounds, corners, isNear, reach, shift, tolerance, type Item, type Shape } from './geometry.ts'
import { gap, inside, type Moves, type Neighbor } from './space.ts'

/**
 * Puts a book at this pose and pushes the others aside. Returns nothing if there is no room. The books
 * left of `wantedX`, where the user let it go, stay on its left, even if it has to give way itself.
 */
export function push<T extends Item>(
  item: T,
  start: Pose,
  bay: number,
  others: Neighbor<T>[],
  wantedX: number,
): Moves<T> | undefined {
  const sideOf = rememberSides<T>()
  const walls = bayWith(bay)
  let pose = start
  for (let round = 0; round < 10; round++) {
    const shape = corners(item, pose)
    const shifts = shiftsFor(shape, wantedX, others, sideOf)
    if (!shifts) return
    const moved = (other: Neighbor<T>) => shift(other.shape, shifts.get(other) ?? 0)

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
    const next = inside(item, { ...pose, x: pose.x + left - right }, bay)
    if (Math.abs(next.x - pose.x) < 0.1) return
    pose = next
  }
}

type SideOf<T> = (from: Neighbor<T>, other: Neighbor<T>) => number

/** On which side of a book another one is: 1 = right, -1 = left, 0 = they are not at the same height. */
function rememberSides<T>(): SideOf<T> {
  const sides = new Map<Neighbor<T>, Map<Neighbor<T>, number>>()
  return (from, other) => {
    let known = sides.get(from)
    if (!known) sides.set(from, (known = new Map()))
    let side = known.get(other)
    if (side === undefined) {
      const distance = reach(from.shape, other.shape)
      side = distance === -Infinity ? 0 : Math.sign(reach(other.shape, from.shape) - distance)
      known.set(other, side)
    }
    return side
  }
}

/** How far each book has to slide when a book with this shape comes in. The pushed books push others too. */
function shiftsFor<T extends Item>(shape: Shape, x: number, others: Neighbor<T>[], sideOf: SideOf<T>) {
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
  for (let count = 1; queue.length; count++) {
    if (count > 400) return
    const from = queue.shift()!
    const fromShape = moved(from)
    const edges = bounds(fromShape)
    const direction = Math.sign(shiftOf(from))
    for (const other of others) {
      if (other === from) continue
      const otherShape = moved(other)
      const side = sideOf(from, other)
      let dx: number | undefined
      if (side) {
        // Books keep their order: a pushed book takes along every book on its way, also one it would jump over.
        if (side !== direction) continue
        const { left, right } = bounds(otherShape)
        if (direction > 0 ? edges.right + gap <= left : edges.left - gap >= right) continue
        const distance = needed(fromShape, otherShape, direction)
        if (distance > tolerance) dx = shiftOf(other) + direction * distance
      } else if (isNear(fromShape, otherShape, gap)) {
        dx = shiftOf(other) + direction * needed(fromShape, otherShape, direction)
      } else if (Math.abs(reach(other.shape, from.shape, 1)) < 1.5) {
        // It lies on top of the pushed book and moves along.
        dx = direction * Math.max(Math.abs(shiftOf(from)), Math.abs(shiftOf(other)))
      }
      if (dx !== undefined && !slide(other, dx)) return
    }
  }
  return shifts
}
