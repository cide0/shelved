// How a bookmark lies on the screen while it flies out of a book, which may be turned in any direction.
import type { Point } from '../zoom.ts'

/** From the upper left one, clockwise. */
export type Corners = [Point, Point, Point, Point]

export interface MarkLook {
  /** Its middle. */
  x: number
  y: number
  /** How far it is turned clockwise, in radians. */
  angle: number
  /** Negative if it is seen from behind. */
  width: number
  length: number
  /** How far each corner is away from where it would be without the perspective. */
  bent?: Corners
}

const mix = (from: number, to: number, part: number) => from + (to - from) * part
const middle = (a: Point, b: Point): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })

function straightCorners({ x, y, angle, width, length }: MarkLook): Corners {
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)]
  const corner = (across: number, down: number) => ({
    x: x + (across * width * cos - down * length * sin) / 2,
    y: y + (across * width * sin + down * length * cos) / 2,
  })
  return [corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)]
}

export function lookOf(corners: Corners): MarkLook {
  // Without a page around it, it is nowhere.
  if (!corners.length) return { x: 0, y: 0, angle: 0, width: 0, length: 0 }
  const [a, b, c, d] = corners
  const [top, bottom] = [middle(a, b), middle(d, c)]
  const [left, right] = [middle(a, d), middle(b, c)]
  const angle = Math.atan2(top.x - bottom.x, bottom.y - top.y)
  const look: MarkLook = {
    ...middle(top, bottom),
    angle,
    width: (right.x - left.x) * Math.cos(angle) + (right.y - left.y) * Math.sin(angle),
    length: Math.hypot(top.x - bottom.x, top.y - bottom.y),
  }
  const straight = straightCorners(look)
  return { ...look, bent: corners.map(({ x, y }, i) => ({ x: x - straight[i]!.x, y: y - straight[i]!.y })) as Corners }
}

/** Slow at both ends, but sooner there than it started. */
const settle = (part: number) => 1 - (1 - part) ** 3 * (1 + 3 * part)

/**
 * The way from the book to the window. It goes on in its own direction at first, by `push` if nothing slowed it down,
 * and then bends over to its place, where it comes to rest. On the way, it is closer to the user and swings a little.
 */
export function lookBetween(from: MarkLook, to: MarkLook, part: number, push: number): MarkLook {
  // It takes its time to settle down.
  const on = 1 - (1 - part) ** 1.4
  const onward = (on * (1 - on) ** 2 * push) / 1.4
  const arrived = on * on * (3 - 2 * on)
  const turned = settle(part)
  const swing = Math.sin(Math.PI * 1.5 * part) * (1 - part) ** 1.5
  const closer = 1 + 0.1 * Math.sin(Math.PI * part) ** 2
  return {
    x: mix(from.x, to.x, arrived) + Math.sin(from.angle) * onward,
    y: mix(from.y, to.y, arrived) - Math.cos(from.angle) * onward,
    angle: mix(from.angle, to.angle, turned) + swing * 0.2,
    width: mix(from.width, to.width, turned) * closer,
    length: mix(from.length, to.length, turned) * closer,
    bent: from.bent?.map(({ x, y }) => ({ x: x * (1 - turned), y: y * (1 - turned) })) as Corners | undefined,
  }
}

/** Puts an element with this size, whose upper left corner is at `origin`, where the bookmark is. */
export function flatten(look: MarkLook, origin: Point, { width, height }: { width: number; height: number }): string {
  const [a, b, c, d] = straightCorners(look).map(({ x, y }, i) => ({
    x: x + (look.bent?.[i]?.x ?? 0) - origin.x,
    y: y + (look.bent?.[i]?.y ?? 0) - origin.y,
  })) as Corners
  // The only projection that brings the four corners of a rectangle there.
  const [right, below] = [{ x: b.x - c.x, y: b.y - c.y }, { x: d.x - c.x, y: d.y - c.y }]
  const rest = { x: a.x - b.x + c.x - d.x, y: a.y - b.y + c.y - d.y }
  const area = right.x * below.y - below.x * right.y
  // Seen exactly from the side, there is nothing to see.
  if (Math.abs(area) < 0.01 || !width || !height) return 'scale(0)'
  const across = (rest.x * below.y - below.x * rest.y) / area
  const down = (right.x * rest.y - rest.x * right.y) / area
  const matrix = [
    [(b.x - a.x + across * b.x) / width, (b.y - a.y + across * b.y) / width, 0, across / width],
    [(d.x - a.x + down * d.x) / height, (d.y - a.y + down * d.y) / height, 0, down / height],
    [0, 0, 1, 0],
    [a.x, a.y, 0, 1],
  ]
  return `matrix3d(${matrix.flat().join(', ')})`
}
