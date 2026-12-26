// Whether a book has enough below it, and what happens to a lying book that sticks out too far.
import { bayWith, type Pose } from '../../../shared/shelf.ts'
import { bounds, corners, overlaps, slice, tolerance, type Shape, type Size } from './geometry.ts'
import { lastFree } from './tilted.ts'

/** Where a book touches what is below it: from the left to the right end, or nothing. */
export interface Support {
  left: number
  right: number
}

export function supportOf(shape: Shape, bay: number, others: readonly Shape[], close = 1.5): Support | undefined {
  const { board } = bayWith(bay)
  const xs = shape.filter(([, y]) => y > board - close).map(([x]) => x)
  const own = bounds(shape)
  for (const other of others) {
    const below = bounds(other)
    const from = Math.max(own.left, below.left)
    const to = Math.min(own.right, below.right)
    if (to - from <= tolerance || below.top > own.bottom + close || below.bottom < own.top) continue
    const between = [...shape, ...other].map(([x]) => x).filter((x) => x > from && x < to)
    for (const x of [from + 1e-4, to - 1e-4, ...between]) {
      if (Math.abs(slice(other, 1, x)[0] - slice(shape, 1, x)[1]) < close) xs.push(x)
    }
  }
  return xs.length ? { left: Math.min(...xs), right: Math.max(...xs) } : undefined
}

/** A book stays where it is while its middle is above its support, or between two supports. */
export const isBalanced = ({ x }: Pose, support: Support | undefined): support is Support =>
  support !== undefined && support.left <= x + 1 && support.right >= x - 1

/** The side to which a book falls that is not balanced, and the edge there: 1 = right, -1 = left. */
export const edgeOf = ({ x }: Pose, { left, right }: Support) =>
  right < x ? { side: 1, edge: right } : { side: -1, edge: left }

/** Tips a lying book over the edge below it until its end lies on the board or on another book. */
export function tipOver(size: Size, start: Pose, bay: number, others: readonly Shape[]): Pose | undefined {
  const { ceiling, board, ...walls } = bayWith(bay)
  const { top, bottom } = bounds(corners(size, start))
  // What lies on the book does not count, as it falls too.
  const shapes = others.filter((other) => bounds(other).bottom > top + 2)
  const fits = (pose: Pose) => {
    const shape = corners(size, pose)
    const { left, right, top, bottom } = bounds(shape)
    const isInside =
      left > walls.left - 0.2 && right < walls.right + 0.2 && top > ceiling - 0.2 && bottom < board + 0.2
    return isInside && !shapes.some((other) => overlaps(shape, other))
  }
  const support = supportOf(corners(size, start), bay, shapes)
  if (!support) return
  const { side, edge } = edgeOf(start, support)

  // Each step turns it around the edge until it touches something, which may then be the next edge.
  let pose = start
  for (let step = 0; step < 8 && Math.abs(pose.angle - start.angle) < 65; step++) {
    const shape = corners(size, pose)
    const support = supportOf(shape, bay, shapes)
    if (!support) break
    if (isBalanced(pose, support)) return pose
    const { side, edge: x } = edgeOf(pose, support)
    const turned = turnAround(pose, x, slice(shape, 1, x)[1], side)
    let free = 0
    while (free < 65 && fits(turned(free + 1.5))) free += 1.5
    if (free < 65) free = lastFree(free, free + 1.5, (degrees) => fits(turned(degrees)))
    if (free < 0.02) break
    pose = turned(free)
  }

  // It can't simply tip there. So it slides over the edge until its end is on the board. `below` is how
  // much of its lower side is beyond the edge.
  const depth = board - bottom
  const sticksOut = Math.abs(start.x + (side * size.height) / 2 - edge)
  const steps = []
  for (let below = size.height; below >= size.height / 2 + 2; below -= 3) steps.push(below)
  steps.sort((a, b) => Math.abs(a - sticksOut) - Math.abs(b - sticksOut))
  for (const below of steps) {
    if (depth / below > 0.97) continue
    const angle = Math.asin(depth / below)
    const beyond = below - size.height / 2
    const pose = {
      x: edge + side * beyond * Math.cos(angle) + (Math.sin(angle * side) * size.width) / 2,
      y: bottom + beyond * Math.sin(angle) - (Math.cos(angle) * size.width) / 2,
      angle: start.angle + (angle * side * 180) / Math.PI,
    }
    if (fits(pose) && isBalanced(pose, supportOf(corners(size, pose), bay, shapes))) return pose
  }
}

/** Turns a book around a point by some degrees to one side. */
const turnAround = (pose: Pose, x: number, y: number, side: number) => (degrees: number): Pose => {
  const radians = (degrees * side * Math.PI) / 180
  const cos = Math.cos(radians)
  const sin = Math.sin(radians)
  const dx = pose.x - x
  const dy = pose.y - y
  return { x: x + dx * cos - dy * sin, y: y + dx * sin + dy * cos, angle: pose.angle + degrees * side }
}
