import { describe, expect, it } from 'vitest'
import { emptyDesign } from '../../../shared/designs.ts'
import { backLettering, frontLettering, spineLettering } from './text.ts'

// Without a browser, every letter is 0.55 as wide as it is high.
const widthOf = ({ text, size }: { text: string; size: number }) => text.length * 0.55 * size

const long = 'The Extraordinarily Long and Winding Title of a Book about Nearly Everything in the World and Beyond'
const word = 'Donaudampfschifffahrtselektrizitätenhauptbetriebswerkbauunterbeamtengesellschaft'

describe('the label on the front', () => {
  it.each([
    ['Dune', 'Frank Herbert'],
    [long, 'Bartholomew Featherstonehaugh-Cholmondeley the Third'],
    [word, word],
    [`${long} `.repeat(6), `${long} `.repeat(4)],
    ['', ''],
  ])('is completely on the cover with all of its text', (title, author) => {
    const design = { ...emptyDesign(), label: { x: 159, y: 239, s: 1.35 } }
    const { box, lines } = frontLettering(design, { title, author })
    expect(box.x).toBeGreaterThanOrEqual(0)
    expect(box.y).toBeGreaterThanOrEqual(0)
    expect(box.x + box.width).toBeLessThanOrEqual(160)
    expect(box.y + box.height).toBeLessThanOrEqual(240)
    for (const line of lines) {
      expect(widthOf(line)).toBeLessThanOrEqual(box.width)
      expect(line.y).toBeLessThan(box.y + box.height)
    }
  })

  it('breaks long names after a hyphen', () => {
    const { lines } = frontLettering(emptyDesign(), { title: 'A', author: 'Featherstonehaugh-Cholmondeley' })
    expect(lines.map(({ text }) => text)).toEqual(['A', 'Featherstonehaugh-', 'Cholmondeley'])
  })
})

describe('the title on the spine', () => {
  it.each([['Dune'], [long], [word]])('fits on thin and thick books', (title) => {
    for (const spine of [34, 51, 112]) {
      const { box, lines } = spineLettering(emptyDesign(), title, spine)
      expect(box.y).toBeGreaterThan(0)
      expect(box.width).toBeLessThanOrEqual(spine)
      expect(widthOf(lines[0]!)).toBeLessThanOrEqual(192.1)
    }
    const { text } = spineLettering(emptyDesign(), title, 40).lines[0]!
    expect(text.endsWith('…')).toBe(title !== 'Dune')
  })
})

describe('the summary on the back', () => {
  it('is not there without a text', () => {
    expect(backLettering(emptyDesign(), ' \n ')).toBeUndefined()
  })

  it('gets smaller letters, and ends with "…" when it is still too long', () => {
    const size = (text: string) => backLettering(emptyDesign(), text)!.lines[0]!.size
    expect(size(`${long} `.repeat(5))).toBeLessThan(size(long))
    const { box, lines } = backLettering(emptyDesign(), `${long} `.repeat(40))!
    expect(lines.at(-1)!.text.endsWith('…')).toBe(true)
    expect(box.y + box.height).toBeLessThan(240)
  })
})
