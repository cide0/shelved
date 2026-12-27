// Where the title, the author and the summary go on an own cover, in drawing units. Whatever a book is called, all of it
// stays on the cover: long texts first get smaller letters, and what still doesn't fit ends with "…". Only the spine
// always shows the whole title.
import { fontById, coverFonts, designSvg, inkFor, type CoverFont, type Design } from '../../../shared/designs.ts'
import { coverHeight, coverWidth } from '../../../shared/patterns.ts'
import { titleColors } from '../spineColors.ts'
import { widthOf } from '../textWidth.ts'
import { titleRows } from '../titleRows.ts'
import './fonts.ts'

export interface Titled {
  title: string
  author: string
}

export interface Box {
  x: number
  y: number
  width: number
  height: number
}

export interface Line {
  text: string
  size: number
  weight: number
  x: number
  y: number
}

/** Everything that is needed to draw a text, with its label if it has one. */
export interface Lettering {
  viewBox: string
  /** The place of the text with some room around it. */
  box: Box
  /** The color of the label, which is as large as the box. Only the front has one. */
  ground?: string
  ink: string
  /** The color of a thin line around the letters. */
  outline?: string
  /** How wide it is at a letter size of 1, if not as on the spine. */
  outlineSize?: number
  family: string
  lines: Line[]
  /** The line around the label on the front. */
  frame?: Box & { stroke: number }
  /** The lines are centered at their place. */
  centered?: boolean
  /** The title on the spine starts here and runs from bottom to top. */
  start?: { x: number; y: number }
}

export const fontOf = (design: Design): CoverFont => fontById(design.font) ?? coverFonts[0]!

const round = (value: number) => Math.round(value * 100) / 100
const wordsOf = (text: string) => text.split(/\s+/).filter(Boolean)

/** Cuts a text until it fits together with "…". */
function cut(text: string, max: number, fits: (text: string) => number): string {
  const letters = [...text]
  let [fitting, tooLong] = [0, letters.length]
  while (tooLong - fitting > 1) {
    const middle = Math.floor((fitting + tooLong) / 2)
    if (fits(`${letters.slice(0, middle).join('')}…`) <= max) fitting = middle
    else tooLong = middle
  }
  return `${letters.slice(0, fitting).join('').replace(/[\s.,;:!?]+$/, '')}…`
}

/** Splits a text into lines. A word that is too long for one gets several. */
function wrap(text: string, max: number, width: (text: string) => number): string[] {
  const lines: string[] = []
  const space = width(' ')
  let used = Infinity
  for (const word of wordsOf(text)) {
    const length = width(word)
    if (used + space + length <= max) {
      lines[lines.length - 1] += ` ${word}`
      used += space + length
      continue
    }
    let rest = word
    if (length > max) {
      let part = ''
      for (const letter of word) {
        if (part && width(part + letter) > max) {
          // After a hyphen, if there is one.
          const end = part.lastIndexOf('-') + 1 || part.length
          lines.push(part.slice(0, end))
          part = part.slice(end)
        }
        part += letter
      }
      rest = part
    }
    lines.push(rest)
    used = width(rest)
  }
  return lines
}

interface Fitting {
  font: CoverFont
  weight: number
  max: number
  size: number
  smallest: number
  /** The letters get smaller before there are more lines than this. */
  lines: number
  /** And with the smallest letters, it ends after this many. */
  most: number
}

function fit(text: string, { font, weight, max, size, smallest, lines, most }: Fitting) {
  const width = (part: string) => widthOf(part, weight, font) * size
  const isTooLong = () => wordsOf(text).some((word) => width(word) > max) || wrap(text, max, width).length > lines
  while (size > smallest && isTooLong()) size = Math.max(smallest, size - 0.5)
  let all = wrap(text, max, width)
  if (all.length > most) all = [...all.slice(0, most - 1), cut(all.slice(most - 1).join(' '), max, width)]
  return { size, lines: all }
}

/** The label on the front, with its middle and its upper edge at 0. */
function labelLines(font: CoverFont, { title, author }: Titled) {
  const max = 92
  const lines: Line[] = []
  let y = 15
  const top = fit(title, { font, weight: font.bold, max, size: 15 * font.size, smallest: 6, lines: 6, most: 12 })
  for (const text of top.lines) {
    y += top.size * font.line
    lines.push({ text, size: top.size, weight: font.bold, x: 0, y: y - top.size * font.line * 0.2 })
  }
  y += 5
  const below = fit(author, { font, weight: font.plain, max, size: 8.2 * font.size, smallest: 6, lines: 2, most: 3 })
  for (const text of below.lines) {
    y += below.size * font.line * 1.18
    lines.push({ text, size: below.size, weight: font.plain, x: 0, y: y - below.size * font.line * 0.26 })
  }
  return { lines, height: y + 15 }
}

const labelWidth = 116
/** The label stays this far away from the edges. */
const margin = 2

/** The closest place and size at which all of the label is on the front, for any title. */
export function fitLabel({ x, y, s }: Design['label'], design: Design, book: Titled): Design['label'] {
  const { height } = labelLines(fontOf(design), book)
  const size = Math.max(0.5, Math.min(s, largestLabel(design, book)))
  const half = (labelWidth / 2) * size
  return {
    x: Math.min(coverWidth - margin - half, Math.max(margin + half, x)),
    y: Math.min(coverHeight - margin - height * size, Math.max(margin, y)),
    s: size,
  }
}

export const largestLabel = (design: Design, book: Titled): number =>
  Math.min((coverWidth - 2 * margin) / labelWidth, (coverHeight - 2 * margin) / labelLines(fontOf(design), book).height)

export function frontLettering(design: Design, book: Titled): Lettering {
  const font = fontOf(design)
  const { x, y, s } = fitLabel(design.label, design, book)
  const { lines, height } = labelLines(font, book)
  const half = labelWidth / 2
  return {
    viewBox: `0 0 ${coverWidth} ${coverHeight}`,
    box: { x: x - half * s, y, width: labelWidth * s, height: height * s },
    frame: { x: x - (half - 3.5) * s, y: y + 3.5 * s, width: (labelWidth - 7) * s, height: (height - 7) * s, stroke: 1.2 * s },
    ground: design.front.base,
    ink: inkFor(design.front.base),
    family: font.family,
    centered: true,
    lines: lines.map((line) => ({ ...line, size: round(line.size * s), x: round(x), y: round(y + line.y * s) })),
  }
}

/** The title has a color that can be read on the shapes behind it. */
function titleColorsOn(design: Design, spine: number, { x, y, width, height }: Box) {
  const { base, items } = design.spine
  const place = { x: x / spine, y: y / coverHeight, width: width / spine, height: height / coverHeight }
  return titleColors(
    {
      id: `${JSON.stringify(design.spine)} ${spine}`,
      svg: () => designSvg(design, 'spine', spine),
      colors: [base, ...items.flatMap(({ a, b }) => [a, b])],
    },
    place,
  )
}

/** `spine` is how thick the book is in drawing units, and `edge` is how much of it stays free on each side. */
export function spineLettering(design: Design, title: string, spine: number, edge = 4): Lettering {
  const font = fontOf(design)
  const max = coverHeight * 0.8
  const bottom = coverHeight * 0.93
  const width = (text: string) => widthOf(text, font.bold, font)
  const largest = Math.min(18, spine * 0.5) * font.size
  const room = { largest, readable: 12 * font.size, along: max, across: spine - 2 * edge, line: font.line }
  const { size, rows, longest } = titleRows(title, room, width)
  const row = size * font.line
  const length = longest * size + 14
  const across = Math.min(spine, size + (rows.length - 1) * row + 8)
  const box = { x: (spine - across) / 2, y: bottom - length, width: across, height: length }
  return {
    viewBox: `0 0 ${spine} ${coverHeight}`,
    box,
    ...titleColorsOn(design, spine, box),
    family: font.family,
    start: { x: round(spine / 2), y: round(bottom - 7) },
    lines: rows.map((text, i) => ({
      text,
      size: round(size),
      weight: font.bold,
      x: 0,
      y: round(size * 0.35 + (i - (rows.length - 1) / 2) * row),
    })),
  }
}

/** Thinner than on the spine, as the letters are small and close together. */
const backOutline = 0.12

/** Below the summary, there is always the logo of Google with a link. */
export const googleHeight = 24

/** The summary on the back of a cover that is being made. On the book, BookBack shows it, which can also be read out. */
export function backLettering(design: Design, summary: string): Lettering | undefined {
  const font = fontOf(design)
  const paragraphs = summary.split('\n').map((text) => text.trim())
  let size = 7.6 * font.size
  const row = () => size * font.line * 1.3
  const most = () => Math.floor(126 / row())
  const width = (text: string) => widthOf(text, font.plain, font) * size
  const lay = () => paragraphs.flatMap((text) => (text ? wrap(text, 108, width) : ['']))
  let lines = lay()
  if (!lines.some(Boolean)) return
  while (lines.length > most() && size > 5.6 * font.size) {
    size -= 0.2
    lines = lay()
  }
  if (lines.length > most()) lines = [...lines.slice(0, most() - 1), cut(`${lines[most() - 1]} ${lines[most()]}`, 108, width)]
  return {
    viewBox: `0 0 ${coverWidth} ${coverHeight}`,
    box: { x: 18, y: 18, width: 124, height: lines.length * row() + 15 + googleHeight },
    ink: inkFor(design.back.base),
    // For letters on a shape. On the color of the back, it can't be seen.
    outline: design.back.base,
    outlineSize: backOutline,
    family: font.family,
    lines: lines.map((text, i) => ({
      text,
      size: round(size),
      weight: font.plain,
      x: 26,
      y: round(25.5 + (i + 0.76) * row()),
    })),
  }
}
