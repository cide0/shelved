// Where a book lands while the user carries it around. This is asked again with every step of the finger, but the other
// books stay where they are until it is let go. So everything about them is only worked out once.
import type { Pose } from '../../../shared/shelf.ts'
import { corners, isNear, type Item } from './geometry.ts'
import { distanceTo, placeAmong, spotsFor, spotsToPush } from './place.ts'
import { settle } from './settle.ts'
import {
  fitsInto,
  gap,
  neighbors,
  stretchesOf,
  stretchOnShelf,
  type Moves,
  type Neighbor,
  type Space,
  type Stretch,
} from './space.ts'

/** Remembers the answer for each thing. */
function remember<K, V>(find: (key: K) => V): (key: K) => V {
  const known = new Map<K, V>()
  return (key) => {
    if (!known.has(key)) known.set(key, find(key))
    return known.get(key)!
  }
}

/**
 * Everything that moves if the book is let go at a pose, which always has the same angle. Where there is no place for it,
 * it goes to the closest one, as with `closest`.
 */
export function landings<T extends Item>(item: T, items: readonly T[], space: Space): (pose: Pose) => Moves<T> {
  const othersIn = remember((stretch: Stretch): Neighbor<T>[] => neighbors(items, item, stretch, space))
  const land = (pose: Pose) => {
    const stretch = stretchOnShelf(space, pose)
    return fitsInto(item, pose, stretch) ? placeAmong(item, pose, stretch, othersIn(stretch)) : undefined
  }

  const spots = spotsFor(item, item.pose, stretchesOf(space))
  const isFree = remember((spot: Pose) => {
    const shape = corners(item, spot)
    return !othersIn(stretchOnShelf(space, spot)).some((other) => isNear(shape, other.shape, gap))
  })
  /** With everything that falls after it. */
  const landAt = remember((spot: Pose) => {
    const moves = land(spot)
    return moves && settle(items, space, moves)
  })
  const landNowhere = remember(() => settle(items, space))

  function closestFree(pose: Pose): Pose | undefined {
    let closest: Pose | undefined
    let least = Infinity
    for (const spot of spots) {
      const distance = distanceTo(pose, spot)
      if (distance >= least || !isFree(spot)) continue
      closest = spot
      least = distance
    }
    return closest
  }

  return (pose) => {
    const moves = land(pose)
    if (moves) return settle(items, space, moves)
    const free = closestFree(pose)
    const freely = free && landAt(free)
    if (freely) return freely
    for (const spot of spotsToPush(spots, pose, 6)) {
      const pushed = landAt(spot)
      if (pushed) return pushed
    }
    return landNowhere(undefined)
  }
}
