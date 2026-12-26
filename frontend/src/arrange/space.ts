// What is where in the compartments of the shelf.
import { shelf, type Pose } from '../../../shared/shelf.ts'
import { bounds, corners, reach, tolerance, type Item, type Shape, type Size } from './geometry.ts'

/** Between two books side by side. */
export const gap = 2
/** A book slides this far by itself to fit into a free place before it pushes others aside. */
export const nudge = 26

/** The new poses of all books that move. */
export type Moves<T> = Map<T, Pose>

/** Another book in the same compartment. */
export interface Neighbor<T> {
  item: T
  shape: Shape
}

/** The compartment at this height, or the closest one. */
export function bayAt(y: number): number {
  const distances = shelf.bays.map(({ ceiling, board }) => Math.abs(y - (ceiling + board) / 2))
  return distances.indexOf(Math.min(...distances))
}

export const neighbors = <T extends Item>(items: readonly T[], except: T, bay: number): Neighbor<T>[] =>
  items
    .filter((item) => item !== except && bayAt(item.pose.y) === bay)
    .map((item) => ({ item, shape: corners(item, item.pose) }))

/** Moves a book into the compartment, as far as it sticks out. */
export function inside(size: Size, pose: Pose, bay: number): Pose {
  const { ceiling, board } = shelf.bays[bay]!
  const { left, right, top, bottom } = bounds(corners(size, pose))
  const { x, y } = pose
  return {
    ...pose,
    x: Math.min(shelf.right - (right - x), Math.max(shelf.left + (x - left), x)),
    y: Math.min(board - (bottom - y), Math.max(ceiling + (y - top), y)),
  }
}

/** The space below a book down to the board or the next book. */
export function spaceBelow(size: Size, pose: Pose, bay: number, others: readonly Shape[]): number {
  const shape = corners(size, pose)
  let space = shelf.bays[bay]!.board - bounds(shape).bottom
  for (const other of others) {
    const distance = -reach(shape, other, 1)
    if (distance > -tolerance && distance < space) space = distance
  }
  return Math.max(0, space)
}
