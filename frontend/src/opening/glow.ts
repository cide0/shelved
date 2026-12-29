// The outline of a book that is off the shelf, as it is seen on the screen. The glow of a book that somebody is reading
// lies around it, flat behind the book, so that it can never be in front of a part of it.
import type { Point } from '../zoom.ts'
import { placingAt, type CloseUp } from './closeUp.ts'
import { coverSizeOf, foldShift, spineAngle, viewDistance, type Layout, type Placing } from './layout.ts'
import type { Rotation } from './rotation.ts'
import { coverStrip } from './sheet.ts'
import { bulgeOf } from './spineArc.ts'

export type Outline = Point[]

/** How far it can be seen around a book on the shelf, in the pixels of the shelf. ShelfBook draws the same. */
export const glowOnShelf = 16
type Corner = [x: number, y: number, z: number]

function turned([x, y, z]: Corner, [a, b, c, w]: Rotation): Corner {
  const [d, e, f] = [2 * (b * z - c * y), 2 * (c * x - a * z), 2 * (a * y - b * x)]
  return [x + w * d + b * f - c * e, y + w * e + c * d - a * f, z + w * f + a * e - b * d]
}

/** The outline around all of these points, always in the same direction. */
export function outlineAround(points: Point[]): Outline {
  const sorted = [...points].sort((a, b) => a.x - b.x || a.y - b.y)
  const half = (points: Point[]) => {
    const line: Point[] = []
    for (const point of points) {
      while (line.length > 1) {
        const [a, b] = [line.at(-2)!, line.at(-1)!]
        if ((b.x - a.x) * (point.y - a.y) - (b.y - a.y) * (point.x - a.x) > 0) break
        line.pop()
      }
      line.push(point)
    }
    return line.slice(0, -1)
  }
  return [...half(sorted), ...half(sorted.reverse())]
}

/** The same outline, but this far away from it, with round corners. */
export const widerOutline = (outline: Outline, distance: number): Outline =>
  outlineAround(
    outline.flatMap(({ x, y }) =>
      Array.from({ length: 12 }, (_, i) => ({
        x: x + distance * Math.cos((i * Math.PI) / 6),
        y: y + distance * Math.sin((i * Math.PI) / 6),
      })),
    ),
  )

/** Of the closed book, wherever it is and however it is turned. */
export function closedOutline(layout: Layout, thickness: number, placing: Placing, closeUp: CloseUp): Outline {
  const { x, y, size, depth, rotation } = placingAt(placing, closeUp)
  const [right, bottom, front] = [layout.width / 2, layout.height / 2, thickness / 2]
  const sides: [x: number, z: number][] = [
    [right, front],
    [right, -front],
    [-right, front],
    [-right, -front],
    // The spine bulges out.
    [-right - bulgeOf(thickness), 0],
  ]
  const corners = sides.flatMap(([x, z]): Corner[] => [[x, -bottom, z], [x, bottom, z]])
  const distance = viewDistance * closeUp.scale
  return outlineAround(
    corners.map((corner) => {
      const [across, down, near] = turned(corner, rotation)
      const seen = (size * distance) / (distance - size * (near + depth))
      return { x: layout.x + x + across * seen, y: layout.y + y + down * seen }
    }),
  )
}

/** Of the pages on the right, the cover that opens to the left, and the spine below them. `from` is where the eye is, from the middle. */
export function openOutlines(layout: Layout, thickness: number, cover: number, from: Point): Outline[] {
  const size = coverSizeOf(layout)
  const [width, bottom] = [layout.width * size, (layout.height * size) / 2]
  const fold = foldShift(layout, cover) - layout.width / 2
  const seen = (x: number, y: number, z: number): Point => {
    const larger = viewDistance / (viewDistance - z)
    return { x: layout.x + from.x + (x - from.x) * larger, y: layout.y + from.y + (y - from.y) * larger }
  }
  /** Everything of the same height, from the fold to these places. */
  const upright = (...places: [x: number, z: number][]) =>
    outlineAround([[0, 0] as const, ...places].flatMap(([x, z]) => [seen(fold + x, -bottom, z), seen(fold + x, bottom, z)]))
  // On phones, the cover fades away on the left, and its glow goes back to the page.
  const shown = layout.single ? Math.min(1, (1 - cover) / 0.3) : 1
  const angle = (-coverStrip(cover).angle * Math.PI) / 180
  const outlines = [upright([width, 0])]
  if (shown > 0) outlines.push(upright([width * shown * Math.cos(angle), width * shown * Math.sin(angle)]))
  // At the end, the cover lies on it, or the page on phones.
  if (cover < 1) {
    const radians = (spineAngle(layout, cover) * Math.PI) / 180
    const spine = [[-bulgeOf(thickness), -thickness / 2], [0, -thickness]] as const
    outlines.push(
      upright(
        ...spine.map(([x, z]): [number, number] => [
          size * (x * Math.cos(radians) + z * Math.sin(radians)),
          size * (z * Math.cos(radians) - x * Math.sin(radians)),
        ]),
      ),
    )
  }
  return outlines
}
