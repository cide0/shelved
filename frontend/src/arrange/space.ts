// What is where in the compartments of the shelf.
import { allBays, bayAt, bayOnShelf, baysOf, bayWith, type Bay, type Pose } from '../../../shared/shelf.ts'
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

/** The shelf around the books: only the number of its sections if there are no decorations on it. */
export type Space = number | { sections: number; split: Map<number, Stretch[]> }

export const sectionsOf = (space: Space) => (typeof space === 'number' ? space : space.sections)

const whole: Stretch[] = []
/** Always the same object for a compartment, so that two of them can be compared. */
const wholeBay = (bay: number): Stretch =>
  (whole[bay] ??= { bay, ...bayWith(bay), isLeftSoft: false, isRightSoft: false, from: -Infinity })

/** The shelf with decorations. What is left between them can be too narrow for a book, or for anything at all. */
export function furnish(sections: number, obstacles: readonly Obstacle[]): Space {
  if (!obstacles.length) return sections
  const split = new Map<number, Stretch[]>()
  for (const { bay, x, width } of [...obstacles].sort((a, b) => a.x - b.x)) {
    const stretches = split.get(bay) ?? [wholeBay(bay)]
    const last = stretches.at(-1)!
    const half = width / 2 + gap
    const before = { ...last, right: x - half, isRightSoft: true }
    split.set(bay, [...stretches.slice(0, -1), before, { ...last, left: x + half, isLeftSoft: true, from: x }])
  }
  return { sections, split }
}

const stretchIn = (space: Space, bay: number, x: number): Stretch => {
  const stretches = typeof space === 'number' ? undefined : space.split.get(bay)
  return stretches?.filter(({ from }) => from <= x).at(-1) ?? wholeBay(bay)
}

/** Where a book is. */
export const stretchAt = (space: Space, pose: Pose): Stretch => stretchIn(space, bayAt(pose), pose.x)
/** The same, but only what is on the shelf. */
export const stretchOnShelf = (space: Space, pose: Pose): Stretch =>
  stretchIn(space, bayOnShelf(pose, sectionsOf(space)), pose.x)

/** All of them, or only those of one part of the shelf. */
export const stretchesOf = (space: Space, part?: number): Stretch[] =>
  (part === undefined ? allBays(sectionsOf(space)) : baysOf(part)).flatMap(
    (bay) => (typeof space === 'number' ? undefined : space.split.get(bay)) ?? [wholeBay(bay)],
  )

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

/** Whether a stretch is wide enough for a book at this angle. */
export function fitsInto(size: Size, pose: Pose, walls: Stretch): boolean {
  const { left, right } = bounds(corners(size, pose))
  return right - left <= walls.right - walls.left + 0.3
}

/** Whether a decoration is in the same place as a book, or in between. */
export function isBlocked(space: Space, item: Item): boolean {
  if (typeof space === 'number') return false
  const walls = stretchAt(space, item.pose)
  const { left, right } = bounds(corners(item, item.pose))
  return (walls.isLeftSoft && left < walls.left - gap) || (walls.isRightSoft && right > walls.right + gap)
}

/** Moves a book into a stretch, as far as it sticks out. */
export function inside(size: Size, pose: Pose, walls: Stretch): Pose {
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
