// Books as rectangles that can be turned. Only numbers, and nothing about the shelf.
import type { Pose } from '../../../shared/shelf.ts'

export interface Size {
  width: number
  height: number
}

/** Something that has a place on the shelf. */
export interface Item extends Size {
  pose: Pose
}

type Corner = readonly [x: number, y: number]
/** The four corners of a book, in the order in which they are connected. */
export type Shape = readonly Corner[]
/** 0 compares along x, so from left to right, and 1 along y, so from top to bottom. */
type Axis = 0 | 1

/** Differences up to this many pixels do not count. */
export const tolerance = 0.5

export function corners({ width, height }: Size, { x, y, angle }: Pose): Shape {
  const radians = (angle * Math.PI) / 180
  const cos = Math.cos(radians)
  const sin = Math.sin(radians)
  const w = width / 2
  const h = height / 2
  const turn = (dx: number, dy: number): Corner => [x + dx * cos - dy * sin, y + dx * sin + dy * cos]
  return [turn(-w, -h), turn(w, -h), turn(w, h), turn(-w, h)]
}

export function bounds(shape: Shape) {
  const xs = shape.map(([x]) => x)
  const ys = shape.map(([, y]) => y)
  return { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) }
}

export const lowestCorner = (shape: Shape): Corner =>
  shape.reduce((lowest, corner) => (corner[1] > lowest[1] ? corner : lowest))

export const shift = (shape: Shape, dx: number): Shape => shape.map(([x, y]) => [x + dx, y])

export const isLying = (angle: number): boolean => Math.abs(Math.abs(angle) - 90) < 0.01

/** Standing or lying, so not tilted. */
export const isStraight = (angle: number): boolean => Math.abs(angle - 90 * Math.round(angle / 90)) < 0.01

/** The same angle from -180 to 180, but never -180 itself. */
export const normalAngle = (angle: number): number => 180 - ((((180 - angle) % 360) + 360) % 360)

export const isSamePose = (a: Pose, b: Pose): boolean =>
  Math.abs(a.x - b.x) + Math.abs(a.y - b.y) + Math.abs(a.angle - b.angle) < 0.01

/** Where a line crosses a shape: from where to where, along the axis. The line is at `at` on the other axis. */
export function slice(shape: Shape, axis: Axis, at: number): [from: number, to: number] {
  const other = axis ? 0 : 1
  let from = Infinity
  let to = -Infinity
  const add = (value: number) => {
    from = Math.min(from, value)
    to = Math.max(to, value)
  }
  shape.forEach((start, i) => {
    const end = shape[(i + 1) % shape.length]!
    const a = start[other]
    const b = end[other]
    if (at < Math.min(a, b) - 1e-6 || at > Math.max(a, b) + 1e-6) return
    if (Math.abs(b - a) < 1e-6) {
      add(start[axis])
      add(end[axis])
    } else {
      add(start[axis] + ((end[axis] - start[axis]) * (at - a)) / (b - a))
    }
  })
  return [from, to]
}

/**
 * How far b has to move to the right (axis 0) or down (axis 1) to be just past a. If it is negative,
 * that much space is between them. It is -Infinity if they can't touch in this direction.
 */
export function reach(a: Shape, b: Shape, axis: Axis = 0): number {
  const other = axis ? 0 : 1
  const inA = a.map((corner) => corner[other])
  const inB = b.map((corner) => corner[other])
  const from = Math.max(Math.min(...inA), Math.min(...inB))
  const to = Math.min(Math.max(...inA), Math.max(...inB))
  if (to - from <= tolerance) return -Infinity
  // The sides are straight, so the closest point is always at a corner or at the end of the common part.
  let most = -Infinity
  for (const at of [from + 1e-4, to - 1e-4, ...inA, ...inB]) {
    if (at > from && at < to) most = Math.max(most, slice(a, axis, at)[1] - slice(b, axis, at)[0])
  }
  return most
}

/** A quick answer: whether already the rectangles around them do not touch. */
export function isApart(a: Shape, b: Shape, space: number): boolean {
  const p = bounds(a)
  const q = bounds(b)
  return p.right + space <= q.left || q.right + space <= p.left || p.bottom <= q.top || q.bottom <= p.top
}

/** Whether two shapes overlap or have less than this space between them from side to side. */
export const isNear = (a: Shape, b: Shape, space: number): boolean =>
  !isApart(a, b, space) && reach(a, b) > tolerance - space && reach(b, a) > tolerance - space

export const overlaps = (a: Shape, b: Shape): boolean =>
  !isApart(a, b, 0) && Math.min(reach(a, b), reach(b, a), reach(a, b, 1), reach(b, a, 1)) > 0.3
