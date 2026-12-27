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

/**
 * The cover that is just opening is always turned by at least this many degrees, as the closed book is right before.
 * Nobody can see it, but browsers move all texts to whole pixels as soon as something is not turned at all, and then the
 * title would jump.
 */
export const barelyTurned = 0.01

/** The cover does not bend. */
export const coverStrip = (part: number): SheetStrip => ({
  x: 0,
  z: 0,
  angle: Math.min(-barelyTurned, -180 * part),
  shade: [0, 0],
})

/** How far a sheet above the book throws its shadow to both sides, compared to its height. */
const spread = 0.7

export interface Shadow {
  /** How dark it is at the fold, from 0 to 1. */
  strength: number
  /** Where it ends, from the fold (0) to the edge of the page (1) and beyond. */
  reach: number
}

/**
 * The shadow of a turning sheet on what lies to its left and right. It follows the outer edge of the sheet from one
 * side to the other. At both ends there is none, as nothing may change when the sheet appears and disappears.
 */
export function shadows(part: number, stiff = false): { left: Shadow; right: Shadow } {
  const strips = stiff ? [coverStrip(part)] : pageStrips(1, part)
  const { x, z, angle } = strips.at(-1)!
  const radians = (angle * Math.PI) / 180
  const edge = x + Math.cos(radians) / strips.length
  const height = z - Math.sin(radians) / strips.length
  // It is dark soon after the sheet has left one side, and until it comes down close to the other one.
  const strength = 1 - (1 - Math.sin(Math.PI * limit(part))) ** 2
  const reach = (towards: number) => Math.max(0, towards + height * spread)
  return { left: { strength, reach: reach(-edge) }, right: { strength, reach: reach(edge) } }
}

/** How much of the left side the open cover is above, from 0 to 1. */
export const coveredByCover = (part: number): number => Math.max(0, -Math.cos(Math.PI * part))
