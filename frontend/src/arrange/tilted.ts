// Tilted books: they stand on something with their lowest corner and lean against something.
import type { Bay, Pose } from '../../../shared/shelf.ts'
import { bounds, corners, isApart, isNear, isStraight, lowestCorner, reach, type Item, type Shape } from './geometry.ts'
import { push } from './push.ts'
import { closeTo, gap, inside, nudge, spaceBelow, type Moves, type Neighbor, type Stretch } from './space.ts'

/** A book that is held this much too low on others is still put on top of them. */
export const snap = 18

/** The heights that a corner at this place could stand on, highest first: flat tops of books, and the board. */
export function levelsBelow(x: number, y: number, { board }: Bay, others: Neighbor<Item>[], tooLow: number): number[] {
  const tops = others
    .filter(({ item }) => isStraight(item.pose.angle))
    .map(({ shape }) => bounds(shape))
    .filter(({ left, right, top }) => left <= x && right >= x && top >= y - tooLow)
    .map(({ top }) => top)
  return [...tops.sort((a, b) => a - b), board]
}

/** Puts a tilted book down close to this pose, or pushes others aside for it. */
export function placeTilted<T extends Item>(item: T, pose: Pose, bay: Stretch, others: Neighbor<T>[], wantedX: number) {
  const start = corners(item, pose)
  const [x, y] = lowestCorner(start)
  const near = closeTo(others, start)
  const levels = levelsBelow(x, y, bay, near, snap)
  for (const level of levels) {
    for (let distance = 0; distance <= nudge; distance++) {
      for (const dx of distance ? [-distance, distance] : [0]) {
        const next = { ...pose, x: pose.x + dx, y: pose.y + level - y }
        const fitting = inside(item, next, bay)
        if (Math.abs(fitting.x - next.x) + Math.abs(fitting.y - next.y) > 0.1) continue
        const shape = corners(item, next)
        if (near.some((other) => isNear(shape, other.shape, gap))) continue
        // After the move to the side, the corner may be beside what it was going to stand on.
        const [highest] = levelsBelow(x + dx, level, bay, near, 0.5)
        if (Math.abs(highest! - level) < 0.6) return new Map([[item, next]]) as Moves<T>
      }
    }
  }
  return push(item, inside(item, { ...pose, y: pose.y + levels.at(-1)! - y }, bay), bay, others, wantedX)
}

/** Lets a tilted book fall to its side until it leans against a book or the side of the shelf, or lies flat. */
export function fall<T extends Item>(item: T, pose: Pose, walls: Stretch, others: Neighbor<T>[]): Pose {
  const flat = pose.angle > 0 ? 90 : -90
  const way = Math.sign(flat - pose.angle)
  if (!way) return pose

  // It turns around the corner that it stands on.
  const start = corners(item, pose)
  const foot = lowestCorner(start)
  const index = start.indexOf(foot)
  const turned = (angle: number): Pose => {
    const [x, y] = corners(item, { x: 0, y: 0, angle })[index]!
    return { x: foot[0] - x, y: foot[1] - y, angle }
  }

  const spaceTo = (shape: Shape, other: Shape) => Math.max(-reach(shape, other), -reach(other, shape))
  const spaces = others.map(({ shape }) => spaceTo(start, shape))
  const isStopped = (angle: number) => {
    const shape = corners(item, turned(angle))
    const { left, right } = bounds(shape)
    if (left < walls.left - 0.2 || right > walls.right + 0.2) return true
    return others.some((other, i) => {
      if (isApart(shape, other.shape, 1)) return false
      const space = spaceTo(shape, other.shape)
      return space < 1 && space < spaces[i]! - 0.001
    })
  }

  let free = pose.angle
  while (free !== flat) {
    const next = Math.abs(flat - free) < 1.5 ? flat : free + 1.5 * way
    if (isStopped(next)) {
      free = lastFree(free, next, (angle) => !isStopped(angle))
      return Math.abs(free - pose.angle) < 0.05 ? pose : turned(free)
    }
    free = next
  }
  const lying = inside(item, turned(flat), walls)
  return { ...lying, y: lying.y + spaceBelow(item, lying, walls, others.map(({ shape }) => shape)) }
}

/** Whether only a decoration keeps a tilted book from falling on. */
export function needsDecoration(item: Item, pose: Pose, walls: Stretch, others: Neighbor<Item>[]): boolean {
  const { isLeftSoft, isRightSoft } = walls
  if (!isLeftSoft && !isRightSoft) return false
  const open = { ...walls, ...(isLeftSoft && { left: -Infinity }), ...(isRightSoft && { right: Infinity }) }
  return Math.abs(fall(item, pose, open, others).angle - pose.angle) > 0.5
}

/** The last value on the way from a free one to a blocked one that is still free. */
export function lastFree(free: number, blocked: number, isFree: (value: number) => boolean): number {
  for (let i = 0; i < 9; i++) {
    const middle = (free + blocked) / 2
    if (isFree(middle)) free = middle
    else blocked = middle
  }
  return free
}
