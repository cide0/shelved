// Where decorations can stand. They never move a book: there has to be enough space for them already.
import { allBays, bayAt, bayWith, type ShelfSize } from '../../../shared/shelf.ts'
import { bounds, corners, tolerance, type Item } from './geometry.ts'
import { gap, type Obstacle } from './space.ts'

/** A free part of a board: where the middle of a decoration can be. */
export interface Gap {
  /** The number of the compartment. */
  bay: number
  from: number
  to: number
}

/** The gaps that are wide enough, by compartment and from left to right. What is above a board counts as taken too. */
export function gapsFor(width: number, size: ShelfSize, items: readonly Item[], obstacles: readonly Obstacle[]): Gap[] {
  const taken = [
    ...items.map((item) => ({ bay: bayAt(item.pose), ...bounds(corners(item, item.pose)) })),
    ...obstacles.map(({ bay, x, width }) => ({ bay, left: x - width / 2, right: x + width / 2 })),
  ].sort((a, b) => a.left - b.left)
  return allBays(size).flatMap((bay) => {
    const { left, right } = bayWith(bay)
    const gaps: Gap[] = []
    let start = left
    const add = (end: number) => {
      if (end - start >= width - tolerance) gaps.push({ bay, from: start + width / 2, to: end - width / 2 })
    }
    for (const other of taken) {
      if (other.bay !== bay) continue
      add(other.left - gap)
      start = Math.max(start, other.right + gap)
    }
    add(right)
    return gaps
  })
}

const into = ({ from, to }: Gap, x: number) => Math.min(to, Math.max(from, x))

/** The closest place in one of these gaps. */
export function closestIn(gaps: readonly Gap[], x: number) {
  const places = gaps.map((gap) => ({ bay: gap.bay, x: into(gap, x) }))
  return places.sort((a, b) => Math.abs(a.x - x) - Math.abs(b.x - x))[0]
}
