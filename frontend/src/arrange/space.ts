// What is where in the compartments of the shelf.
import { allBays, bayAt, bayOnShelf, bayWith, type Bay, type Pose, type ShelfSize } from '../../../shared/shelf.ts'
import { bounds, corners, reach, tolerance, type Item, type Shape, type Size } from './geometry.ts'

/** Between two books side by side. */
export const gap = 2
/** A book slides this far by itself to fit into a free place before it pushes others aside. */
export const nudge = 26

/** A decoration, which books can neither push nor pass. */
export interface Obstacle {
  /** The number of its compartment. */
  bay: number
  /** Its middle. */
  x: number
  width: number
}

/** What no book can leave without being carried: a compartment, or a part of it next to a decoration. */
export interface Stretch extends Bay {
  /** The number of the compartment. */
  bay: number
  /** Whether a decoration is at this side. Unlike a post, it does not hold a book that leans against it. */
  isLeftSoft: boolean
  isRightSoft: boolean
  /** Everything from here to the next stretch counts as in this one. */
  from: number
}

/** The shelf around the books. */
export interface Space extends ShelfSize {
  /** The compartments with decorations in them, if there are any. */
  split?: Map<number, Stretch[]>
}

const whole = new Map<number, Stretch>()
/** Always the same object for a compartment, so that two of them can be compared. */
function wholeBay(bay: number): Stretch {
  let known = whole.get(bay)
  if (!known) {
    known = { bay, ...bayWith(bay), isLeftSoft: false, isRightSoft: false, from: -Infinity }
    whole.set(bay, known)
  }
  return known
}

/** The shelf with decorations. What is left between them can be too narrow for a book, or for anything at all. */
export function furnish({ sections, tops }: ShelfSize, obstacles: readonly Obstacle[]): Space {
  if (!obstacles.length) return { sections, tops }
  const split = new Map<number, Stretch[]>()
  for (const { bay, x, width } of [...obstacles].sort((a, b) => a.x - b.x)) {
    const stretches = split.get(bay) ?? [wholeBay(bay)]
    const last = stretches.at(-1)!
    const half = width / 2 + gap
    const before = { ...last, right: x - half, isRightSoft: true }
    split.set(bay, [...stretches.slice(0, -1), before, { ...last, left: x + half, isLeftSoft: true, from: x }])
  }
  return { sections, tops, split }
}

const stretchIn = (space: Space, bay: number, x: number): Stretch => {
  let found: Stretch | undefined
  for (const stretch of space.split?.get(bay) ?? []) if (stretch.from <= x) found = stretch
  return found ?? wholeBay(bay)
}

/** Where a book is. */
export const stretchAt = (space: Space, pose: Pose): Stretch => stretchIn(space, bayAt(pose), pose.x)
/** The same, but only what is on the shelf. */
export const stretchOnShelf = (space: Space, pose: Pose): Stretch =>
  stretchIn(space, bayOnShelf(pose, space), pose.x)

/** All of them, or only those in some compartments. */
export const stretchesOf = (space: Space, bays = allBays(space)): Stretch[] =>
  bays.flatMap((bay) => space.split?.get(bay) ?? [wholeBay(bay)])

/** The new poses of all books that move. */
export type Moves<T> = Map<T, Pose>

/** Another book in the same stretch. */
export interface Neighbor<T> {
  item: T
  shape: Shape
}

export const neighbors = <T extends Item>(items: readonly T[], except: T, stretch: Stretch, space: Space): Neighbor<T>[] =>
  items
    .filter((item) => item !== except && stretchAt(space, item.pose) === stretch)
    .map((item) => ({ item, shape: corners(item, item.pose) }))

/** Only those that a book can touch without moving more than a nudge to the side. Most of a long row is further away. */
export function closeTo<T>(others: readonly Neighbor<T>[], shape: Shape): Neighbor<T>[] {
  const { left, right } = bounds(shape)
  const most = nudge + 2 * gap
  return others.filter((other) => {
    const edges = bounds(other.shape)
    return edges.right > left - most && edges.left < right + most
  })
}

/** Whether a stretch is wide enough for a book at this angle. */
export function fitsInto(size: Size, pose: Pose, walls: Stretch): boolean {
  const { left, right } = bounds(corners(size, pose))
  return right - left <= walls.right - walls.left + 0.3
}

/** Whether a decoration is in the same place as a book, or in between. */
export function isBlocked(space: Space, item: Item): boolean {
  if (!space.split) return false
  const walls = stretchAt(space, item.pose)
  const { left, right } = bounds(corners(item, item.pose))
  return (walls.isLeftSoft && left < walls.left - gap) || (walls.isRightSoft && right > walls.right + gap)
}

/** Moves a book into a stretch, as far as it sticks out. */
export function inside(size: Size, pose: Pose, walls: Bay): Pose {
  const { left, right, top, bottom } = bounds(corners(size, pose))
  const { x, y } = pose
  return {
    ...pose,
    x: Math.min(walls.right - (right - x), Math.max(walls.left + (x - left), x)),
    y: Math.min(walls.board - (bottom - y), Math.max(walls.ceiling + (y - top), y)),
  }
}

/** The space below a book down to the board or the next book. */
export function spaceBelow(size: Size, pose: Pose, { board }: Bay, others: readonly Shape[]): number {
  const shape = corners(size, pose)
  let space = board - bounds(shape).bottom
  for (const other of others) {
    const distance = -reach(shape, other, 1)
    if (distance > -tolerance && distance < space) space = distance
  }
  return Math.max(0, space)
}
