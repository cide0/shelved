// The free rotation of a book. As a quaternion, it can turn in every direction without getting stuck.

export type Rotation = readonly [x: number, y: number, z: number, w: number]

/** A turn by some degrees around an axis. */
export function turnAround(x: number, y: number, z: number, degrees: number): Rotation {
  const length = Math.hypot(x, y, z) || 1
  const half = (degrees * Math.PI) / 360
  const sin = Math.sin(half) / length
  return [x * sin, y * sin, z * sin, Math.cos(half)]
}

/** Around the upright axis, like a door. */
export const turnSideways = (degrees: number): Rotation => turnAround(0, 1, 0, degrees)

/** First turns by `first` and then by `then`. */
export function combine(then: Rotation, first: Rotation): Rotation {
  const [a, b, c, d] = then
  const [e, f, g, h] = first
  const product = [
    d * e + a * h + b * g - c * f,
    d * f - a * g + b * h + c * e,
    d * g + a * f - b * e + c * h,
    d * h - a * e - b * f - c * g,
  ] as const
  // Without this, tiny errors would add up while a book spins.
  const length = Math.hypot(...product)
  const [x, y, z, w] = product
  return [x / length, y / length, z / length, w / length]
}

const compare = (a: Rotation, b: Rotation) => a.reduce((sum, value, i) => sum + value * b[i]!, 0)

/** On the shortest way from one rotation to another, from 0 to 1. */
export function between(from: Rotation, to: Rotation, part: number): Rotation {
  const same = compare(from, to)
  const angle = Math.acos(Math.min(1, Math.abs(same)))
  if (angle < 1e-4) return to
  const a = Math.sin((1 - part) * angle) / Math.sin(angle)
  const b = ((same < 0 ? -1 : 1) * Math.sin(part * angle)) / Math.sin(angle)
  const mix = (i: 0 | 1 | 2 | 3) => from[i] * a + to[i] * b
  return [mix(0), mix(1), mix(2), mix(3)]
}

/** How many degrees are between two rotations. */
export const degreesBetween = (a: Rotation, b: Rotation): number =>
  (2 * Math.acos(Math.min(1, Math.abs(compare(a, b)))) * 180) / Math.PI

export function toCss([x, y, z, w]: Rotation): string {
  const length = Math.hypot(x, y, z)
  if (length < 1e-6) return 'rotate3d(0, 1, 0, 0deg)'
  return `rotate3d(${x / length}, ${y / length}, ${z / length}, ${2 * Math.atan2(length, w)}rad)`
}
