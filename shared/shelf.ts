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
  /** From one row of small shelves on top to the next. The first one stands on the shelf itself. */
  topHeight: 198,
}

/** What the user has bought to make the shelf bigger. */
export interface ShelfSize {
  /** How many sections there are at the right end of the first part. */
  sections: number
  /**
   * How many small shelves are in each row on top, from bottom to top. Each one is as long as half of the first part, or
   * as a section. A row starts at the left, and the next one only when there is no more space in it. So none of them ever
   * moves, also when a new section makes space in a lower row.
   */
  tops: number[]
}

/** From the end of a compartment to the middle of the post there. Two parts next to each other share the post between them. */
const toPost = 24
/** From the middle of a post to the start of the compartment after it. */
const fromPost = 14
const firstPost = shelf.right + toPost
const rows = shelf.bays.length

export const shelfWidth = (sections: number): number => shelf.width + shelf.sectionWidth * sections

const count = (length: number): number[] => Array.from({ length }, (_, i) => i)

/** The first part has space for two small shelves in a row, and each section for one. */
const columns = ({ sections }: ShelfSize): number => 2 + sections

/** After buying one more small shelf. It goes to the lowest row with space for it. */
export function withTop(size: ShelfSize): number[] {
  const row = size.tops.findIndex((length) => length < columns(size))
  return row < 0 ? [...size.tops, 1] : size.tops.map((length, i) => (i === row ? length + 1 : length))
}

/** The two kinds of extensions: a section at the right end, and a small shelf on top. */
export type Extension = 'section' | 'top'

/** Why none of them can be put away right now, and what to do. */
export const inUse = {
  section: 'To put one away, first empty the one at the right end.',
  sectionBelowTop: 'To put one away, first put away the top extensions above the one at the right end.',
  top: 'To put one away, first empty the last one in a row. It can’t have another one on top.',
}
export const nonePlaced = 'There is no such extension on your shelf.'

/**
 * After putting an extension away, or a text that says why that is not possible. Only an empty one can go, so it needs
 * the numbers of all compartments with something in them. Nothing else moves or gets another number: a section only goes
 * from the right end if nothing stands above it, and a small shelf only from the end of its row if none stands on it.
 */
export function withoutExtension(kind: Extension, { sections, tops }: ShelfSize, used: ReadonlySet<number>): ShelfSize | string {
  if (kind === 'section') {
    if (!sections) return nonePlaced
    const left = { sections: sections - 1, tops }
    if (tops.some((length) => length > columns(left))) return inUse.sectionBelowTop
    return count(rows).some((row) => used.has(sections * rows + row)) ? inUse.section : left
  }
  if (!tops.length) return nonePlaced
  const canGo = (length: number, row: number) => length > (tops[row + 1] ?? 0) && !used.has(topBay(row, length - 1))
  const highest = tops.flatMap((length, row) => (canGo(length, row) ? [row] : [])).at(-1)
  if (highest === undefined) return inUse.top
  return { sections, tops: tops.map((length, i) => (i === highest ? length - 1 : length)).filter(Boolean) }
}

/** Nobody has this many rows on top. */
const maxTopRows = 1000

/**
 * All compartments are numbered, first those of the first part from top to bottom, then those of the first section. The
 * small shelves on top have negative numbers, which stay the same however many of them and of the sections there are.
 */
export const topBay = (row: number, column: number): number => -1 - row - maxTopRows * column

/** The place of a small shelf. Its row counts from bottom to top. */
const topOf = (bay: number) => ({ row: (-1 - bay) % maxTopRows, column: Math.floor((-1 - bay) / maxTopRows) })

/** The compartments of each part of the shelf, and then of each row on top, in the order in which books fill them. */
export const baysByPart = ({ sections, tops }: ShelfSize): number[][] => [
  ...count(sections + 1).map((part) => count(rows).map((row) => part * rows + row)),
  ...tops.map((length, row) => count(length).map((column) => topBay(row, column))),
]
export const allBays = (size: ShelfSize): number[] => baysByPart(size).flat()

export const isOnShelf = (bay: number, { sections, tops }: ShelfSize): boolean =>
  bay < 0 ? topOf(bay).column < (tops[topOf(bay).row] ?? 0) : bay < rows * (sections + 1)

/** The row of a compartment. 0 is the upper one of the shelf itself, and those of the small shelves are -1, -2 and so on. */
export const rowOf = (bay: number): number => (bay < 0 ? -1 - topOf(bay).row : bay % rows)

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

/** The middle of the post at the left end of a small shelf. The posts are above those of the shelf, and one is in between. */
export function topPost(column: number): number {
  const start = shelf.left - fromPost
  return column < 2 ? start + (column * (firstPost - start)) / 2 : firstPost + shelf.sectionWidth * (column - 2)
}

export function bayWith(bay: number): Bay {
  if (bay < 0) {
    const { row, column } = topOf(bay)
    const { ceiling, board } = shelf.bays[0]!
    const up = shelf.topHeight * (row + 1)
    return { left: topPost(column) + fromPost, right: topPost(column + 1) - toPost, ceiling: ceiling - up, board: board - up }
  }
  const part = Math.floor(bay / rows)
  const post = firstPost + shelf.sectionWidth * part
  const left = part ? post - shelf.sectionWidth + fromPost : shelf.left
  return { left, right: post - toPost, ...shelf.bays[rowOf(bay)]! }
}

const middles = shelf.bays.map(({ ceiling, board }) => (ceiling + board) / 2)

/** The small shelf that is above or below this place, also if there is none. */
const columnAt = (x: number): number =>
  x > firstPost ? 1 + Math.ceil((x - firstPost) / shelf.sectionWidth) : x > topPost(1) ? 1 : 0

/**
 * The compartment at this place, or the closest one. Also counts sections and small shelves that a shelf does not have,
 * see `bayOnShelf`.
 */
export function bayAt({ x, y }: Pick<Pose, 'x' | 'y'>): number {
  const up = Math.ceil((middles[0]! - shelf.topHeight / 2 - y) / shelf.topHeight)
  if (up > 0) return topBay(Math.min(up, maxTopRows) - 1, columnAt(x))
  let row = 0
  while (row < rows - 1 && y > (middles[row]! + middles[row + 1]!) / 2) row++
  return rows * Math.max(0, Math.ceil((x - firstPost) / shelf.sectionWidth)) + row
}

/** The same, but only the compartments that are there. In the air above them, it is the highest one below. */
export function bayOnShelf({ x, y }: Pick<Pose, 'x' | 'y'>, size: ShelfSize): number {
  const bay = bayAt({ x, y })
  if (bay < 0) {
    const column = Math.min(columnAt(x), columns(size) - 1)
    const height = size.tops.filter((length) => length > column).length
    if (height) return topBay(Math.min(topOf(bay).row, height - 1), column)
    return bayOnShelf({ x, y: middles[0]! }, size)
  }
  return isOnShelf(bay, size) ? bay : rows * size.sections + rowOf(bay)
}

/** The closest compartment to this side in a row, see `rowOf`. Nothing if there is no such row. */
export function bayInRow(row: number, x: number, size: ShelfSize): number | undefined {
  if (row >= 0) return shelf.bays[row] && bayOnShelf({ x, y: middles[row]! }, size)
  const length = size.tops[-1 - row]
  return length && topBay(-1 - row, Math.min(columnAt(x), length - 1))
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
export interface ShelfLook extends ShelfSize {
  type: ShelfType
  /** The color of the plastic shelf. */
  color: string
}

/** The same with everything that stands on it apart from the books. */
export interface FurnishedShelf extends ShelfLook {
  /** In the order in which they were bought. */
  decorations: Decoration[]
  /** Null if there is none, or if it is put away, which only the owner gets to know. */
  dog: Dog | null
}

/** The same for the owner, also with everything that is put away. */
export interface OwnShelf extends FurnishedShelf {
  /** The bought types. */
  owned: SoldType[]
  /** How many extensions of each kind are put away. */
  sectionsAway: number
  topsAway: number
}

/** How a new shelf looks, and every shelf until the backend has said how it looks. */
export const plainShelf: FurnishedShelf = { type: 'oak', color: firstColor, sections: 0, tops: [], decorations: [], dog: null }
