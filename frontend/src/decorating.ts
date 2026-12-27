// The decorations on the shelf, and where they go. The backend only knows the size of the shelf, so all of this is
// worked out here.
import { decorationSizes, type Decoration, type DecorationKind, type DecorationPlace } from '../../shared/decorations.ts'
import { bayOnShelf, bayWith, rowOf, type Pose, type ShelfSize } from '../../shared/shelf.ts'
import { closestIn, gapsFor, type Gap } from './arrange/gaps.ts'
import type { Item } from './arrange/geometry.ts'
import { furnish, type Obstacle, type Space } from './arrange/space.ts'

/** A decoration that has a place on the shelf. */
export interface StandingDecoration extends Item {
  decoration: Decoration & { place: DecorationPlace }
}

/** For a book that would have a place without the decorations. */
export const shelfCrowded = 'Put away a decoration to make room.'

/** The new places of decorations by their id, or null to put them away. */
export type DecorationPlaces = Map<number, DecorationPlace | null>

/** They always stand upright on a board. */
export const poseAt = (kind: DecorationKind, { bay, x }: DecorationPlace): Pose => ({
  x,
  y: bayWith(bay).board - decorationSizes[kind].height / 2,
  angle: 0,
})

/** The small shelves on top have negative numbers, and come after the shelf itself. */
const orderOf = (bay: number) => (bay < 0 ? 1e9 - bay : bay)

/** In the order of the shelf. */
export const standingDecorations = (decorations: Decoration[]): StandingDecoration[] =>
  decorations
    .flatMap((decoration) => {
      const { kind, place } = decoration
      return place ? [{ decoration: { ...decoration, place }, ...decorationSizes[kind], pose: poseAt(kind, place) }] : []
    })
    .sort(({ decoration: { place: a } }, { decoration: { place: b } }) => orderOf(a.bay) - orderOf(b.bay) || a.x - b.x)

const obstacleOf = ({ width, decoration: { place } }: StandingDecoration): Obstacle => ({ ...place, width })

/** What the shelf is for the books. */
export const spaceWith = (size: ShelfSize, decorations: Decoration[]): Space =>
  furnish(size, standingDecorations(decorations).map(obstacleOf))

/** The gaps between everything else that are wide enough for a decoration, which may also be put away. */
export function gapsAround({ id, kind }: Decoration, decorations: Decoration[], books: Item[], size: ShelfSize): Gap[] {
  const others = standingDecorations(decorations.filter((other) => other.id !== id))
  return gapsFor(decorationSizes[kind].width, size, books, others.map(obstacleOf))
}

/** Where a decoration stands when it is let go here: on the closest board, but only if there is a gap. */
export function placeIn(gaps: Gap[], pose: Pose, size: ShelfSize): DecorationPlace | undefined {
  const bay = bayOnShelf(pose, size)
  return closestIn(gaps.filter((gap) => gap.bay === bay), pose.x)
}

/** In the middle of the widest gap. */
export function widestPlace(gaps: Gap[]): DecorationPlace | undefined {
  const [widest] = [...gaps].sort((a, b) => b.to - b.from - (a.to - a.from))
  return widest && { bay: widest.bay, x: (widest.from + widest.to) / 2 }
}

/** The next place to one side: an end or the middle of a gap on the same row. Or the closest one on another row. */
export function nextPlace(
  gaps: Gap[],
  { bay, x }: DecorationPlace,
  way: { right: number; down: number },
): DecorationPlace | undefined {
  if (way.down) {
    const row = rowOf(bay) + way.down
    return closestIn(gaps.filter((gap) => rowOf(gap.bay) === row), x)
  }
  return gaps
    .filter((gap) => rowOf(gap.bay) === rowOf(bay))
    .flatMap(({ bay, from, to }) => [from, (from + to) / 2, to].map((x) => ({ bay, x })))
    .filter((place) => (place.x - x) * way.right > 1)
    .sort((a, b) => (a.x - b.x) * way.right)[0]
}

/**
 * Two windows may have put a decoration and a book into the same place. The book stays there, and the decoration goes
 * to the closest gap. Without one, it is put away.
 */
export function repairDecorations(decorations: Decoration[], books: Item[], size: ShelfSize): DecorationPlaces {
  const places: DecorationPlaces = new Map()
  const known: Decoration[] = []
  for (const decoration of decorations) {
    const { id, kind, place } = decoration
    if (!place) continue
    const gaps = gapsAround(decoration, known, books, size)
    const isFree = gaps.some(({ bay, from, to }) => bay === place.bay && place.x > from - 1 && place.x < to + 1)
    const next = isFree ? place : (placeIn(gaps, poseAt(kind, place), size) ?? widestPlace(gaps) ?? null)
    if (next !== place) places.set(id, next)
    known.push({ ...decoration, place: next })
  }
  return places
}

export const applyPlaces = (decorations: Decoration[], places: DecorationPlaces): Decoration[] =>
  decorations.map((decoration) =>
    places.has(decoration.id) ? { ...decoration, place: places.get(decoration.id)! } : decoration,
  )
