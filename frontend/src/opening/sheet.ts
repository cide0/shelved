// A sheet of paper or the cover while it turns. Paper is cut into strips that follow each other, so it bends.

const strips = 9
/** How much earlier the outer edge of a page starts than its inner one. */
const lead = 0.32

const limit = (value: number) => Math.min(1, Math.max(0, value))

export interface SheetStrip {
  /** Where the strip starts: from the fold to the right, and towards the user. */
  x: number
  z: number
  /** From 0 on the right to -180 degrees on the left. */
  angle: number
  /** How dark its left and right edge are, from 0 to 1. They run smoothly from strip to strip. */
  shade: [left: number, right: number]
}

/** The strips of a page of this width that has turned by `part`, from 0 to 1. */
export function pageStrips(width: number, part: number): SheetStrip[] {
  const angles = Array.from({ length: strips }, (_, i) => {
    const behind = lead * (1 - i / (strips - 1))
    return -180 * limit(part * (1 + lead) - behind)
  })
  const dark = angles.map((angle) => Math.sin((-angle * Math.PI) / 180))
  let x = 0
  let z = 0
  return angles.map((angle, i) => {
    const middle = (other: number) => (dark[i]! + (dark[other] ?? dark[i]!)) / 2
    const strip: SheetStrip = { x, z, angle, shade: [middle(i - 1), middle(i + 1)] }
    const radians = (angle * Math.PI) / 180
    x += (width / strips) * Math.cos(radians)
    z -= (width / strips) * Math.sin(radians)
    return strip
  })
}

/** The cover does not bend. */
export const coverStrip = (part: number): SheetStrip => ({ x: 0, z: 0, angle: -180 * part, shade: [0, 0] })

/** The shadow of a turning sheet on what lies to its left and right. */
export function shadows(part: number): { left: number; right: number } {
  const strength = Math.sin(Math.PI * part) * 0.5
  return { left: part > 0.45 ? strength : 0, right: part < 0.75 ? strength : 0 }
}
