// The rounded spine of a book that is taken off the shelf. Seen from above, it is a circular arc:
//
//      front cover  ____________
//                 /                 depth of the bulge = roundness * thickness
//      spine     (     pages
//                 \____________
//      back cover
//
// It is cut into narrow strips that are bent along this arc, so that any color and title works on it.

const roundness = 0.24
const strips = 11

/** How far the spine bulges out in its middle. */
export const bulgeOf = (thickness: number): number => thickness * roundness

function radiusOf(thickness: number): number {
  const half = thickness / 2
  const bulge = bulgeOf(thickness)
  return (half * half + bulge * bulge) / (2 * bulge)
}

/** How far it bulges out at any place, which is measured from its middle. */
export function bulgeAt(place: number, thickness: number): number {
  const radius = radiusOf(thickness)
  return Math.sqrt(Math.max(0, radius * radius - place * place)) - (radius - bulgeOf(thickness))
}

/** Points along the arc: x goes across the spine, and z is how far it bulges out there. */
export function spineArc(thickness: number): { x: number; z: number }[] {
  const half = thickness / 2
  const bulge = bulgeOf(thickness)
  const radius = radiusOf(thickness)
  const end = Math.asin(half / radius)
  return Array.from({ length: strips + 1 }, (_, i) => {
    const angle = (end * (2 * i - strips)) / strips
    return { x: half + radius * Math.sin(angle), z: radius * Math.cos(angle) - (radius - bulge) }
  })
}

export interface SpineStrip {
  /** Where it starts on the flat spine, and its width there. */
  x: number
  z: number
  width: number
  /** Its real width, as it is tilted. */
  length: number
  /** In degrees. */
  angle: number
}

export function spineStrips(thickness: number): SpineStrip[] {
  const points = spineArc(thickness)
  return points.slice(1).map((end, i) => {
    const { x, z } = points[i]!
    const width = end.x - x
    const length = Math.hypot(width, end.z - z)
    return { x, z, width, length, angle: (Math.asin((z - end.z) / length) * 180) / Math.PI }
  })
}

/**
 * The outline of the pages seen from above or below, as a clip-path. The element reaches from the bulge to
 * the other end of the book and is as high as the book is thick.
 */
export function pagesOutline(thickness: number): string {
  const arc = spineArc(thickness).map(({ x, z }) => {
    const left = bulgeOf(thickness) - z
    return `${left.toFixed(2)}px ${((x / thickness) * 100).toFixed(2)}%`
  })
  return `polygon(${[...arc, '100% 100%', '100% 0'].join(', ')})`
}
