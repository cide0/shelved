// How a book falls over: around its lowest corner, like a real one.
import type { Pose } from '../../shared/shelf.ts'
import { corners, lowestCorner, type Size } from './arrange/geometry.ts'

/** Returns the pose at each part of the way, from 0 to 1. */
export function tipping(size: Size, from: Pose, to: Pose): (part: number) => Pose {
  const around = (angle: number) => corners(size, { x: 0, y: 0, angle })
  const halfway = around((from.angle + to.angle) / 2)
  const index = halfway.indexOf(lowestCorner(halfway))
  const [startX, startY] = corners(size, from)[index]!
  const [endX, endY] = corners(size, to)[index]!
  return (part) => {
    if (part >= 1) return to
    const angle = from.angle + (to.angle - from.angle) * part
    const [x, y] = around(angle)[index]!
    return { x: startX + (endX - startX) * part - x, y: startY + (endY - startY) * part - y, angle }
  }
}

/** In milliseconds. */
export const tippingTime = (from: Pose, to: Pose): number =>
  160 + 3.2 * Math.min(90, Math.abs(from.angle - to.angle))
