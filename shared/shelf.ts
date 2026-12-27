// The size of the shelf and where books can be on it, in its own pixels, and what it looks like. y grows downwards.
import type { Decoration } from './decorations.ts'
import type { Dog } from './dog.ts'

export const shelf = {
  /** The first part. Every section that the user buys makes the shelf longer at its right end. */
  width: 1100,
  sectionWidth: 550,
  /**
   * How far books can go in the first part. At the left, it is 2 from the post, as between two books. At the right, it is
   * 12, as the inner side of that post can be seen behind them.
   */
  left: 34,
  right: 1056,
  /** The compartments from top to bottom, each with its ceiling and the board that carries the books. */
  bays: [
    { ceiling: 28, board: 191 },
    { ceiling: 222, board: 385 },
    { ceiling: 416, board: 579 },
  ],
}

/** From the end of a compartment to the middle of the post there. Two parts next to each other share the post between them. */
const toPost = 24
/** From the middle of a post to the start of the compartment after it. */
const fromPost = 14
const firstPost = shelf.right + toPost
const rows = shelf.bays.length

export const shelfWidth = (sections: number): number => shelf.width + shelf.sectionWidth * sections

/** All compartments are numbered, first those of the first part from top to bottom, then those of the first section. */
export const countBays = (sections: number): number => rows * (sections + 1)
export const allBays = (sections: number): number[] => Array.from({ length: countBays(sections) }, (_, bay) => bay)
/** Those of one part. 0 is the first part of the shelf, and 1 the first section. */
export const baysOf = (part: number): number[] => allBays(0).map((bay) => part * rows + bay)

/** The row of a compartment, 0 is at the top. */
export const rowOf = (bay: number): number => bay % rows

/** Where a book is after it got another height. Its lower end stays where it is, however the book is turned. */
export function withHeight({ x, y, angle }: Pose, growth: number): Pose {
  const radians = (angle * Math.PI) / 180
  // Lying books grow on both sides.
  const lower = Math.abs(Math.cos(radians)) < 1e-3 ? 0 : Math.sign(Math.cos(radians))
  const way = (lower * growth) / 2
  return { x: x + way * Math.sin(radians), y: y - way * Math.cos(radians), angle }
}

/** A compartment, which no book can leave without being carried: how far it goes to both sides, its ceiling and its board. */
export interface Bay {
  left: number
  right: number
  ceiling: number
  board: number
}

export function bayWith(bay: number): Bay {
  const part = Math.floor(bay / rows)
  const post = firstPost + shelf.sectionWidth * part
  const left = part ? post - shelf.sectionWidth + fromPost : shelf.left
  return { left, right: post - toPost, ...shelf.bays[rowOf(bay)]! }
}

const middles = shelf.bays.map(({ ceiling, board }) => (ceiling + board) / 2)

/** The compartment at this place, or the closest one. Also counts sections that a shelf does not have, see `bayOnShelf`. */
export function bayAt({ x, y }: Pick<Pose, 'x' | 'y'>): number {
  let row = 0
  while (row < rows - 1 && y > (middles[row]! + middles[row + 1]!) / 2) row++
  return rows * Math.max(0, Math.ceil((x - firstPost) / shelf.sectionWidth)) + row
}

/** The same, but only the compartments that are there. */
export const bayOnShelf = (place: Pick<Pose, 'x' | 'y'>, sections: number): number => {
  const bay = bayAt(place)
  return bay < countBays(sections) ? bay : rows * sections + rowOf(bay)
}

/**
 * The middle of a book and its angle. At 0 it stands upright, at 90 and -90 it lies flat. At 90, the
 * title, which runs from bottom to top, reads from left to right.
 */
export interface Pose {
  x: number
  y: number
  /** From -180 to 180. */
  angle: number
}

/** Everybody has the oak shelf. The others are in the shop. */
export type ShelfType = 'oak' | 'dark' | 'plastic'
export const soldTypes = ['dark', 'plastic'] as const
export type SoldType = (typeof soldTypes)[number]

/** The ready colors for the plastic shelf. Any other one like these can be mixed. */
export const readyColors = [
  { name: 'White', color: '#FFFFFF' },
  { name: 'Black', color: '#2B2D33' },
  { name: 'Red', color: '#FF5C5C' },
  { name: 'Orange', color: '#FF9A3D' },
  { name: 'Yellow', color: '#FFD54A' },
  { name: 'Green', color: '#3FB68B' },
  { name: 'Blue', color: '#4FA3FF' },
  { name: 'Purple', color: '#B69CFF' },
]
export const firstColor = '#4FA3FF'

/** What everybody sees who sees a shelf. */
export interface ShelfLook {
  type: ShelfType
  /** The color of the plastic shelf. */
  color: string
  /** How many more sections the user has bought. */
  sections: number
}

/** The same with everything that stands on it apart from the books. */
export interface FurnishedShelf extends ShelfLook {
  /** In the order in which they were bought. */
  decorations: Decoration[]
  /** Null if there is none, or if it is put away, which only the owner gets to know. */
  dog: Dog | null
}

/** The same for the owner, also with the decorations and the dog if they are put away. */
export interface OwnShelf extends FurnishedShelf {
  /** The bought types. */
  owned: SoldType[]
}

/** How a new shelf looks, and every shelf until the backend has said how it looks. */
export const plainShelf: FurnishedShelf = { type: 'oak', color: firstColor, sections: 0, decorations: [], dog: null }
