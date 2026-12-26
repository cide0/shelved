// A book that has got another thickness, as its number of pages was changed.
import { bayAt, bayWith, type Pose } from '../../../shared/shelf.ts'
import { bounds, corners, isLying, isStraight, overlaps, reach, type Item } from './geometry.ts'
import { makeRoom } from './newBooks.ts'
import { closest, place } from './place.ts'
import { push } from './push.ts'
import { settle } from './settle.ts'
import { inside, neighbors, type Moves } from './space.ts'

/**
 * Expects the book with its new width. It stays at its place, and the others slide aside or, on top of it,
 * rise. Returns nothing if there is no room on the whole shelf.
 */
export function makeRoomFor<T extends Item>(item: T, oldWidth: number, items: readonly T[], sections: number): Moves<T> | undefined {
  const moves =
    stay(item, oldWidth, items, sections) ??
    closest(item, item.pose, items, sections) ??
    closest(item, { ...item.pose, angle: 0 }, items, sections) ??
    makeRoom(item, items, sections)
  return moves && settle(items, sections, moves)
}

function stay<T extends Item>(item: T, oldWidth: number, items: readonly T[], sections: number): Moves<T> | undefined {
  const { pose } = item
  const { angle } = pose
  const bay = bayAt(pose)
  if (isLying(angle)) return lift(item, item.width - oldWidth, items)
  if (!isStraight(angle)) return place(item, pose, items, sections)
  return push(item, inside(item, pose, bay), bay, neighbors(items, item, bay), pose.x)
}

/** A lying book stays on what is below it, and all books on top of it rise or sink with its upper side. */
function lift<T extends Item>(item: T, growth: number, items: readonly T[]): Moves<T> | undefined {
  const old = corners({ ...item, width: item.width - growth }, item.pose)
  const others = neighbors(items, item, bayAt(item.pose))
  const higher = (pose: Pose, by: number): Pose => ({ ...pose, y: pose.y - by })
  const moves: Moves<T> = new Map([[item, higher(item.pose, growth / 2)]])
  const shapes = [old]
  for (const shape of shapes) {
    for (const other of others) {
      if (moves.has(other.item) || Math.abs(reach(other.shape, shape, 1)) > 1.5) continue
      moves.set(other.item, higher(other.item.pose, growth))
      shapes.push(other.shape)
    }
  }
  // Too high for the compartment, or against a book that leans over the pile.
  const moved = [...moves].map(([item, pose]) => corners(item, pose))
  const { ceiling } = bayWith(bayAt(item.pose))
  const isBlocked = moved.some(
    (shape) =>
      bounds(shape).top < ceiling - 0.2 ||
      others.some((other) => !moves.has(other.item) && overlaps(shape, other.shape)),
  )
  return isBlocked ? undefined : moves
}
