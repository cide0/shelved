// A book that has got another thickness or height, as its number of pages or its cover was changed.
import type { Pose } from '../../../shared/shelf.ts'
import { bounds, corners, isLying, isStraight, overlaps, reach, type Item, type Size } from './geometry.ts'
import { makeRoom } from './newBooks.ts'
import { closest, place } from './place.ts'
import { push } from './push.ts'
import { settle } from './settle.ts'
import { fitsInto, inside, neighbors, stretchAt, type Moves, type Space } from './space.ts'

/** The size that a book had until now. */
type OldSize = Partial<Size>

/**
 * Expects the book with its new size. It stays at its place, and the others slide aside or, on top of it,
 * rise. Returns nothing if there is no room on the whole shelf.
 */
export function makeRoomFor<T extends Item>(item: T, old: OldSize, items: readonly T[], space: Space): Moves<T> | undefined {
  const moves =
    (old.height === undefined || old.height === item.height
      ? stay(item, old.width ?? item.width, items, space)
      : place(item, item.pose, items, space)) ??
    closest(item, item.pose, items, space) ??
    closest(item, { ...item.pose, angle: 0 }, items, space) ??
    makeRoom(item, items, space)
  return moves && settle(items, space, moves)
}

function stay<T extends Item>(item: T, oldWidth: number, items: readonly T[], space: Space): Moves<T> | undefined {
  const { pose } = item
  const { angle } = pose
  const bay = stretchAt(space, pose)
  if (isLying(angle)) return lift(item, item.width - oldWidth, items, space)
  if (!isStraight(angle)) return place(item, pose, items, space)
  if (!fitsInto(item, pose, bay)) return
  return push(item, inside(item, pose, bay), bay, neighbors(items, item, bay, space), pose.x)
}

/** A lying book stays on what is below it, and all books on top of it rise or sink with its upper side. */
function lift<T extends Item>(item: T, growth: number, items: readonly T[], space: Space): Moves<T> | undefined {
  const old = corners({ ...item, width: item.width - growth }, item.pose)
  const bay = stretchAt(space, item.pose)
  const others = neighbors(items, item, bay, space)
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
  // Too high for the compartment, into the board as it leans on the pile from there, or against a book that leans over
  // the pile.
  const moved = [...moves].map(([item, pose]) => corners(item, pose))
  const isBlocked = moved.some(
    (shape) =>
      bounds(shape).top < bay.ceiling - 0.2 ||
      bounds(shape).bottom > bay.board + 0.2 ||
      others.some((other) => !moves.has(other.item) && overlaps(shape, other.shape)),
  )
  return isBlocked ? undefined : moves
}
