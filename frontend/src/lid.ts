// The shape of the upper board of the shelf behind its front. No page code in here.
import { shelfDepth } from './shelf.ts'

const { left, top } = shelfDepth
export const lidHeight = 26
const length = Math.hypot(left, top)

/** Where a slanted edge touches the round corner at the upper right, in degrees. 0 is to the right and 90 down. */
const touch = (Math.atan2(-left, top) * 180) / Math.PI

/** A place in the box around the lid and its depth, as `[from the left, from the right, from the top]`. */
type Place = readonly [fromLeft: number | undefined, fromRight: number | undefined, y: number]

/**
 * The outline of the lid without its front, whose corners have this `radius`. The back has the same round corners. All
 * slanted edges are parallel and touch the corners at both ends, so there is no kink. The rest is hidden by the front.
 */
export function lidOutline(radius: number): Place[] {
  const arc = (x: number, y: number, from: number, to: number, isRight = false): Place[] =>
    Array.from({ length: 9 }, (_, step) => {
      const angle = ((from + ((to - from) * step) / 8) * Math.PI) / 180
      const [dx, dy] = [radius * Math.cos(angle), radius * Math.sin(angle)]
      return isRight ? [undefined, x - dx, y + dy] : [x + dx, undefined, y + dy]
    })
  return [
    ...arc(radius, radius, 180, 270),
    ...arc(left + radius, radius, -90, touch, true),
    ...arc(radius, top + radius, touch, touch, true).slice(0, 1),
    [undefined, radius, top + radius],
    [left + radius, undefined, top + lidHeight - radius],
    ...arc(left + radius, top + lidHeight - radius, touch + 180, touch + 180).slice(0, 1),
    ...arc(radius, lidHeight - radius, touch + 180, 180),
  ]
}

const px = (value: number) => `${Math.round(value * 1000) / 1000}px`

export const lidClip = (radius: number): string =>
  `polygon(${lidOutline(radius)
    .map(([x, right, y]) => `${x === undefined ? `calc(100% - ${px(right!)})` : px(x)} ${px(y)}`)
    .join(', ')})`

/** How wide the box of the left end is. */
export const lidEndWidth = left + 8

/** Shows the left end only below the slanted edge at the upper left, which is as round as the corners. */
export function lidEndMask(radius: number): string {
  // How far a place is from the upper right corner of the box, at a right angle to the slanted edges.
  const distance = (x: number, y: number) => ((lidEndWidth - x) * top + y * left) / length
  const angle = 180 + (Math.atan2(top, left) * 180) / Math.PI
  const [from, to] = [distance(left + radius, top), distance(left, top + radius)]
  return `linear-gradient(${angle.toFixed(3)}deg, transparent ${px(from)}, #000 ${px(to)})`
}
