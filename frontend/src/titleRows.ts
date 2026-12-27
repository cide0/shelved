// The title on the spine of a book. All of it is always there: it gets as many rows as it needs to have big letters, and
// the letters only get as small as they have to. The rows are worked out here and not by the browser, so that they are
// the same on the shelf, on the enlarged book and in every drawing.

export interface TitleRoom {
  /** The normal size of the letters. */
  largest: number
  /** Long words are only divided if the letters would be smaller than this. */
  readable: number
  /** How long a row can be. */
  along: number
  /** The room for all rows next to each other. */
  across: number
  /** How far the rows are apart at a size of 1. */
  line: number
}

export interface TitleRows {
  size: number
  rows: string[]
  /** The length of the longest row at a size of 1. */
  longest: number
}

/** How far the rows are apart on the shelf. The letters just don't touch. */
export const rowHeight = 1.1

/** How much of a spine, on each side, stays free of the title, in the pixels of the shelf. Borrowed books have a border. */
export const spineEdge = (width: number, isBorrowed: boolean): number => (!isBorrowed ? 2 : width < 32 ? 4.5 : 6.5)

/** A part that stays together if possible: a word, or a part of one that ends with a hyphen. */
interface Piece {
  text: string
  width: number
  /** The width of the space before it. */
  space: number
}

/** The width of a text at a size of 1. */
type Width = (text: string) => number

/** At least this many letters of a divided word are together. */
const fewest = 3
/** Accents and the parts of an emoji stay together. */
const lettersOf = (text: string): string[] =>
  text.match(/\P{M}[\p{M}\p{Emoji_Modifier}]*(?:\u200d\P{M}[\p{M}\p{Emoji_Modifier}]*)*/gu) ?? [text]
/** Only scripts such as Latin divide words with a hyphen. */
const hasHyphen = (before: string, after: string) =>
  /[\p{Lu}\p{Ll}]\p{M}*$/u.test(before) && /^[\p{Lu}\p{Ll}]/u.test(after)

/** Rows that are not longer than `max`, except for a word that doesn't fit and must not be divided. */
function fill(pieces: Piece[], max: number, width: Width, divides: boolean): string[] {
  const rows: string[] = []
  let used = Infinity
  const start = (text: string, length: number) => {
    rows.push(text)
    used = length
  }
  const add = (text: string, length: number, space: number) => {
    rows[rows.length - 1] += (space ? ' ' : '') + text
    used += space + length
  }
  for (const { text, width: length, space } of pieces) {
    if (used + space + length <= max) {
      add(text, length, space)
      continue
    }
    if (!divides || length <= max) {
      start(text, length)
      continue
    }
    let rest = lettersOf(text)
    let gap = space
    while (rest.length) {
      let part = beginning(rest, max - used - gap, width)
      // The end of a row is only used if enough letters fit.
      const isNew = part.length < Math.min(fewest, rest.length)
      if (isNew) part = beginning(rest, max, width, 1)
      const end = part.join('')
      rest = rest.slice(part.length)
      const shown = rest.length && hasHyphen(end, rest[0]!) ? `${end}-` : end
      if (isNew) start(shown, width(shown))
      else add(shown, width(shown), gap)
      gap = 0
      if (rest.length) used = Infinity
    }
  }
  return rows
}

/** As many letters as fit together with a hyphen, but never so many that only one or two are left. */
function beginning(letters: string[], room: number, width: Width, atLeast = 0): string[] {
  if (width(letters.join('')) <= room) return letters
  let count = 0
  for (let used = width('-'); count < letters.length - fewest; count++) {
    used += width(letters[count]!)
    if (used > room) break
  }
  return letters.slice(0, Math.max(atLeast, count))
}

/** The biggest letters with up to `count` rows, which are about equally long. */
function layOut(pieces: Piece[], count: number, room: TitleRoom, width: Width, divides: boolean): TitleRows {
  let tooShort = 0
  let max = pieces.reduce((sum, piece) => sum + piece.space + piece.width, 0) + 0.01
  let rows = fill(pieces, max, width, divides)
  for (let i = 0; count > 1 && i < 14; i++) {
    const middle = (tooShort + max) / 2
    const next = fill(pieces, middle, width, divides)
    const isTooLong = next.length > count || (!divides && pieces.some((piece) => piece.width > middle))
    if (isTooLong) tooShort = middle
    else [max, rows] = [middle, next]
  }
  const longest = Math.max(...rows.map(width))
  return { size: Math.min(room.largest, room.across / (rows.length * room.line), room.along / longest), rows, longest }
}

function best(pieces: Piece[], room: TitleRoom, width: Width, divides: boolean): TitleRows {
  const all: TitleRows[] = []
  let size = 0
  // With more rows than this, the letters could only be smaller.
  for (let count = 1; count === 1 || (size < room.largest && room.across / (count * room.line) > size); count++) {
    const next = layOut(pieces, count, room, width, divides)
    all.push(next)
    size = Math.max(size, next.size)
    if (!divides && count >= pieces.length) break
  }
  // Another row has to be worth it.
  return all.find((next) => next.size >= size * 0.9)!
}

export function titleRows(title: string, room: TitleRoom, measure: Width): TitleRows {
  const widths = new Map<string, number>()
  const width = (text: string) => {
    let known = widths.get(text)
    if (known === undefined) widths.set(text, (known = measure(text)))
    return known
  }
  const words = title.split(/\s+/).filter(Boolean)
  const space = width(' ')
  const pieces = words.flatMap((word, i) =>
    // It can also go on in the next row after a hyphen or a slash.
    word.match(/[^-–—/]*[-–—/]+|[^-–—/]+/g)!.map((text, j) => ({ text, width: width(text), space: i && !j ? space : 0 })),
  )
  if (!pieces.length) return { size: room.largest, rows: [], longest: 0 }
  const whole = best(pieces, room, width, false)
  if (whole.size >= room.readable) return whole
  const divided = best(pieces, room, width, true)
  return divided.size > whole.size * 1.2 ? divided : whole
}
