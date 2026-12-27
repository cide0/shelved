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
  it.each([['Dune'], [long], [word], [`${long} `.repeat(3).slice(0, 300)]])('is completely on thin and thick books', (title) => {
    for (const spine of [31.6, 51, 122]) {
      const { box, lines } = spineLettering(emptyDesign(), title, spine)
      expect(box.x).toBeGreaterThanOrEqual(0)
      expect(box.y).toBeGreaterThan(0)
      expect(box.width).toBeLessThanOrEqual(spine)
      for (const line of lines) {
        expect(widthOf(line)).toBeLessThanOrEqual(192.5)
        // `y` is the lower end of the letters, seen from the middle of the spine.
        expect(line.y).toBeLessThan(spine / 2)
        expect(line.y - line.size * 0.7).toBeGreaterThan(-spine / 2)
      }
      const all = lines.map(({ text }) => text).join('')
      expect(all.replace(/[\s-]/g, '')).toBe(title.replace(/[\s-]/g, ''))
    }
  })

  it('has no label, but the front has one', () => {
    const design = { ...emptyDesign(), spine: { base: '#12344D', items: [] } }
    const lettering = spineLettering(design, 'Dune', 40)
    expect(lettering.ground).toBeUndefined()
    expect(lettering.ink).toBe('#FFFFFF')
    expect(frontLettering(design, { title: 'Dune', author: '' }).ground).toBe('#FFFFFF')
  })
})

describe('the summary on the back', () => {
  it('is not there without a text', () => {
    expect(backLettering(emptyDesign(), ' \n ')).toBeUndefined()
  })

  it('has no label, only an outline in the color of the back', () => {
    const lettering = backLettering({ ...emptyDesign(), back: { base: '#12344D', items: [] } }, long)!
    expect(lettering.ground).toBeUndefined()
    expect(lettering.outline).toBe('#12344D')
    expect(lettering.ink).toBe('#FFFFFF')
  })

  it('gets smaller letters, and ends with "…" when it is still too long', () => {
    const size = (text: string) => backLettering(emptyDesign(), text)!.lines[0]!.size
    expect(size(`${long} `.repeat(5))).toBeLessThan(size(long))
    const { box, lines } = backLettering(emptyDesign(), `${long} `.repeat(40))!
    expect(lines.at(-1)!.text.endsWith('…')).toBe(true)
    expect(box.y + box.height).toBeLessThan(240)
  })
})
