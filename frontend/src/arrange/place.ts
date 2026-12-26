// Where a book ends up when it is let go somewhere, and where a new one goes.
import { shelf, type Pose } from '../../../shared/shelf.ts'
import { bounds, corners, isLying, isNear, isStraight, normalAngle, reach, type Item } from './geometry.ts'
import { push } from './push.ts'
import { bayAt, gap, inside, neighbors, nudge, spaceBelow, type Moves, type Neighbor } from './space.ts'
import { placeTilted, snap } from './tilted.ts'

/** Lets a book go at this pose. Returns nothing if there is no room for it. */
export function place<T extends Item>(item: T, pose: Pose, items: readonly T[]): Moves<T> | undefined {
  const bay = bayAt(pose.y)
  const others = neighbors(items, item, bay)
  const start = inside(item, pose, bay)
  return isStraight(start.angle) ? placeStraight(item, start, bay, others, pose.x) : placeTilted(item, start, bay, others, pose.x)
}

function placeStraight<T extends Item>(item: T, start: Pose, bay: number, others: Neighbor<T>[], wantedX: number) {
  const shapes = others.map(({ shape }) => shape)
  const isFree = (pose: Pose) => {
    const shape = corners(item, pose)
    return !shapes.some((other) => isNear(shape, other, gap))
  }
  // Nothing floats: a book always falls all the way.
  const drop = (pose: Pose): Pose => ({ ...pose, y: pose.y + spaceBelow(item, pose, bay, shapes) })
  const only = (pose: Pose): Moves<T> => new Map([[item, pose]])

  /** On top of the books that it overlaps, if it was held only a little too low. A lying book goes on top of the whole pile. */
  const onTop = () => {
    let pose = start
    for (let n = 0; n < 6 && !isFree(pose); n++) {
      const shape = corners(item, pose)
      const up = Math.max(0, ...shapes.filter((other) => isNear(shape, other, 0)).map((other) => reach(shape, other, 1)))
      if (!up) break
      pose = { ...pose, y: pose.y - up }
    }
    const isClose = start.y - pose.y <= (isLying(start.angle) ? 110 : snap)
    return isClose && Math.abs(inside(item, pose, bay).y - pose.y) < 0.1 && isFree(pose) ? pose : start
  }

  const pose = drop(isFree(start) ? start : onTop())
  if (isFree(pose)) {
    // Close to a neighbor, it goes right next to it.
    const shape = corners(item, pose)
    const spaceLeft = -Math.max(-Infinity, ...shapes.map((other) => reach(other, shape)))
    const spaceRight = -Math.max(-Infinity, ...shapes.map((other) => reach(shape, other)))
    const isClose = (space: number) => space > gap && space < 10
    if (isClose(spaceLeft)) {
      const next = drop({ ...pose, x: pose.x - spaceLeft + gap })
      if (isFree(next)) return only(next)
    }
    if (isClose(spaceRight)) {
      const next = drop({ ...pose, x: pose.x + spaceRight - gap })
      if (isFree(next)) return only(next)
    }
    return only(pose)
  }
  for (let distance = 1; distance <= nudge; distance++) {
    for (const dx of [-distance, distance]) {
      const next = drop({ ...pose, x: pose.x + dx })
      if (Math.abs(inside(item, next, bay).x - next.x) < 0.1 && isFree(next)) return only(next)
    }
  }
  return push(item, pose, bay, others, wantedX)
}

/**
 * The closest place where a book fits: first without moving other books, then by pushing them aside.
 * The second part is slow, so `tries` limits it.
 */
export function closest<T extends Item>(item: T, pose: Pose, items: readonly T[], tries = 60): Moves<T> | undefined {
  const spots = shelf.bays.flatMap(({ board }, bay) => {
    const row = []
    for (let x = shelf.left; x <= shelf.right; x += 8) {
      const spot = inside(item, { x, y: board, angle: pose.angle }, bay)
      row.push({ spot, distance: Math.hypot(spot.x - pose.x, spot.y - pose.y) })
    }
    return row
  })
  spots.sort((a, b) => a.distance - b.distance)

  const others = shelf.bays.map((_, bay) => neighbors(items, item, bay))
  for (const { spot } of spots) {
    const shape = corners(item, spot)
    const isFree = !others[bayAt(spot.y)]!.some((other) => isNear(shape, other.shape, gap))
    if (isFree) return place(item, spot, items)
  }
  for (const { spot } of spots.filter((_, i) => i % 6 === 0).slice(0, tries)) {
    const moves = place(item, spot, items)
    if (moves) return moves
  }
}

/** Turns a book where it is, so that it rests at the same height again. */
export function turn<T extends Item>(item: T, angle: number, items: readonly T[]): Moves<T> | undefined {
  const { pose } = item
  const turned = { ...pose, angle: normalAngle(angle) }
  const bottom = (pose: Pose) => bounds(corners(item, pose)).bottom
  const y = pose.y + bottom(pose) - bottom(turned)
  return place(item, inside(item, { ...turned, y }, bayAt(pose.y)), items)
}
