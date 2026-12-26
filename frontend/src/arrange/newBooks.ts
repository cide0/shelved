// The places of books that have none yet.
import { shelf, type Pose } from '../../../shared/shelf.ts'
import { bounds, corners, isLying, isStraight, tolerance, type Item } from './geometry.ts'
import { closest } from './place.ts'
import { settle } from './settle.ts'
import { gap, neighbors, type Moves } from './space.ts'

/** Books that move together, for example a pile, and where their left edge goes. */
interface Unit<T> {
  left: number
  right: number
  poses: [T, Pose][]
  goesTo: number
}

/**
 * For a new book when no place is wide enough: on one board, tilted books stand up straight. If that
 * is not enough, lying books stand up too. The order from left to right stays the same.
 */
export function makeRoom<T extends Item>(item: T, items: readonly T[]): Moves<T> | undefined {
  for (const alsoLying of [false, true]) {
    let best: { spare: number; row: Unit<T>[] } | undefined
    shelf.bays.forEach(({ board }, bay) => {
      const upright = (book: T, x: number): Unit<T> => ({
        left: x - book.width / 2,
        right: x + book.width / 2,
        poses: [[book, { x, y: board - book.height / 2, angle: 0 }]],
        goesTo: 0,
      })
      const standing: Unit<T>[] = []
      const resting: Unit<T>[] = []
      const fromLeft = neighbors(items, item, bay).sort(
        ({ item: a }, { item: b }) => a.pose.x - b.pose.x || b.pose.y - a.pose.y,
      )
      for (const { item: book, shape } of fromLeft) {
        const { angle, x } = book.pose
        if (!isStraight(angle) || (alsoLying && isLying(angle))) standing.push(upright(book, x))
        else resting.push({ ...bounds(shape), poses: [[book, book.pose]], goesTo: 0 })
      }

      const row = [...joinPiles(resting), ...standing].sort((a, b) => a.left + a.right - b.left - b.right)
      row.push(upright(item, shelf.right - item.width / 2))
      const needed = row.reduce((sum, { left, right }) => sum + right - left + gap, -gap)
      const spare = shelf.right - shelf.left - needed
      if (spare < 0 || (best && spare <= best.spare)) return
      lineUp(row)
      best = { spare, row }
    })
    if (!best) continue
    const moved = ({ left, goesTo, poses }: Unit<T>) =>
      poses.map(([book, pose]): [T, Pose] => [book, { ...pose, x: pose.x + goesTo - left }])
    return new Map(best.row.flatMap(moved))
  }
}

/** Books that lie or stand on each other become one unit. */
function joinPiles<T>(units: Unit<T>[]): Unit<T>[] {
  const piles: Unit<T>[] = []
  for (const unit of units.sort((a, b) => a.left - b.left)) {
    const last = piles.at(-1)
    if (last && unit.left < last.right - tolerance) {
      last.right = Math.max(last.right, unit.right)
      last.poses.push(...unit.poses)
    } else {
      piles.push(unit)
    }
  }
  return piles
}

/** Each unit moves only as far as it has to, first to the right and then back to the left. */
function lineUp(row: Unit<unknown>[]) {
  let x = shelf.left
  for (const unit of row) {
    unit.goesTo = Math.max(unit.left, x)
    x = unit.goesTo + unit.right - unit.left + gap
  }
  x = shelf.right
  for (const unit of [...row].reverse()) {
    unit.goesTo = Math.min(unit.goesTo, x - (unit.right - unit.left))
    x = unit.goesTo - gap
  }
}
