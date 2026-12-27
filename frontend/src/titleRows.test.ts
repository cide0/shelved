import { describe, expect, it } from 'vitest'
import { bookHeights, maxText } from '../../shared/books.ts'
import { rowHeight, spineEdge, titleRows } from './titleRows.ts'

// Every letter is 0.55 as wide as it is high.
const width = (text: string) => text.length * 0.55
const roomOn = (thickness: number, height: number, isBorrowed = false) => ({
  largest: 14,
  readable: 7,
  along: height - 17,
  across: thickness - 2 * spineEdge(thickness, isBorrowed),
  line: rowHeight,
})

const long = 'Alexander and the Terrible, Horrible, No Good, Very Bad Day and Many More Days'
const word = 'Donaudampfschifffahrtsgesellschaftskapitän'

describe('the title on a spine', () => {
  const titles = [
    'It', 'Harry Potter und der Gefangene von Askaban', long, word, `${word} ${long}`,
    `${long} `.repeat(4).slice(0, maxText), 'x'.repeat(maxText), '長い題名'.repeat(75), 'a '.repeat(150), '-'.repeat(maxText),
  ]
  it.each(titles)('is completely there on every book: %s', (title) => {
    for (const thickness of [20, 31, 32, 56])
      for (const height of [bookHeights.min, bookHeights.max])
        for (const isBorrowed of [false, true]) {
          const room = roomOn(thickness, height, isBorrowed)
          const { size, rows } = titleRows(title, room, width)
          expect(size).toBeGreaterThan(1)
          expect(rows.length * size * rowHeight).toBeLessThanOrEqual(room.across + 1e-9)
          for (const row of rows) expect(width(row) * size).toBeLessThanOrEqual(room.along + 1e-9)
          // Only hyphens may be added.
          const plain = (text: string) => text.replace(/[\s-]/g, '')
          expect(plain(rows.join(''))).toBe(plain(title))
        }
  })

  it('stays in one row of the normal size if it fits', () => {
    expect(titleRows('The Hobbit', roomOn(20, 110), width)).toMatchObject({ size: 14, rows: ['The Hobbit'] })
  })

  it('gets several rows on a thick book', () => {
    const { size, rows } = titleRows('The Curious Incident of the Dog', roomOn(56, 150), width)
    expect(size).toBeGreaterThan(12.5)
    expect(rows).toEqual(['The Curious', 'Incident of the Dog'])
  })

  it('stays in one row if another one would hardly make it bigger', () => {
    // It is 13.6 pixels high in one.
    expect(titleRows('Eighteen letters!!', roomOn(56, 151), width).rows).toHaveLength(1)
  })

  it('goes on in the next row after a hyphen', () => {
    expect(titleRows('Featherstonehaugh-Cholmondeley', roomOn(56, 150), width).rows).toEqual(['Featherstonehaugh-', 'Cholmondeley'])
  })

  it('only divides a word if it could hardly be read otherwise', () => {
    expect(titleRows('Verwandlungskünstlerin', roomOn(56, 120), width).rows).toHaveLength(1)
    const { size, rows } = titleRows(word, roomOn(56, 120), width)
    expect(size).toBeGreaterThan(10)
    expect(rows.slice(0, -1).every((row) => row.endsWith('-'))).toBe(true)
    // Without a hyphen where the script has none.
    expect(titleRows('長い題名'.repeat(10), roomOn(56, 120), width).rows.join('')).toBe('長い題名'.repeat(10))
  })
})
