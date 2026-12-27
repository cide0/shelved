import { createHash } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import {
  coverColors,
  coverFonts,
  designSvg,
  emptyDesign,
  fittingColors,
  hasSecondColor,
  limits,
  plainSpine,
  readDesign,
  shapes,
  spineShift,
  type Design,
  type PlacedShape,
} from '../../shared/designs.ts'
import { coverHeight } from '../../shared/patterns.ts'

const daisy: PlacedShape = { id: 'daisy', a: '#F5E6B8', b: '#F26B4E', x: 80, y: 180, s: 1.6, r: 20 }
const design = (more: Partial<Design> = {}): Design => ({ ...emptyDesign(), ...more })
const withShape = (change: object, part: 'front' | 'spine' | 'back' = 'front') =>
  design({ [part]: { base: '#12344D', items: [{ ...daisy, ...change }] } })

/** Those that are not in the original file. */
const newer = ['love', 'butterfly', 'cat', 'cloud', 'bolt', 'book', 'feather', 'key', 'crown', 'cup']

describe('the shapes', () => {
  it('look exactly like those of the design', () => {
    // Made with the original file, design/cover-maker/parts.js, which is not in the container that runs the tests.
    const hash = createHash('sha256')
    for (const { id, draw } of shapes.filter(({ id }) => !newer.includes(id))) hash.update(id + draw('#111111', '#222222', '#333333'))
    expect(hash.digest('hex').slice(0, 16)).toBe('07bff96f08fe0eb2')
    expect(shapes).toHaveLength(50)
  })

  it('all have their own id and name', () => {
    expect(new Set(shapes.map(({ id }) => id)).size).toBe(shapes.length)
    expect(new Set(shapes.map(({ name }) => name)).size).toBe(shapes.length)
  })

  it('know if they have a second color', () => {
    expect(shapes.filter((shape) => !hasSecondColor(shape)).map(({ id }) => id)).toEqual([
      'love', 'fern', 'star', 'bolt', 'dot', 'dots', 'half', 'square', 'stripe', 'triangle', 'triangle-line', 'heart', 'squiggle', 'plus', 'brush',
    ])
  })

  it('come in colors that go with every base color', () => {
    for (const { color } of coverColors) {
      for (const turn of [0, 1, 4]) {
        const { a, b } = fittingColors(color, turn)
        expect(a).not.toBe(color)
        expect(a).not.toBe(b)
      }
    }
  })
})

it('has 14 fonts', () => {
  expect(coverFonts.map(({ id }) => id)).toEqual([
    'figtree', 'playfair-display', 'eb-garamond', 'abril-fatface', 'cinzel', 'josefin-sans', 'bebas-neue', 'righteous',
    'fredoka', 'special-elite', 'caveat', 'pacifico', 'bangers', 'grenze-gotisch',
  ])
})

describe('the drawing of a part', () => {
  const box = (svg: string) => /viewBox="([^"]+)"/.exec(svg)![1]!.split(' ').map(Number)

  it('keeps the shapes around the middle of the spine, however thick the book is', () => {
    const drawn = withShape({ x: 25, y: 100 }, 'spine')
    for (const spine of [32, plainSpine, 122]) {
      const svg = designSvg(drawn, 'spine', spine)
      expect(box(svg)).toEqual([0, 0, spine, coverHeight])
      expect(svg).toContain(`translate(${spine / 2 + 5} 100)`)
    }
  })

  it('never cuts off a front that has another shape', () => {
    expect(box(designSvg(design(), 'front', 40))).toEqual([0, 0, 160, 240])
    expect(box(designSvg(design(), 'front', 40, 1))).toEqual([-40, 0, 240, 240])
    expect(box(designSvg(design(), 'back', 40, 0.5))).toEqual([0, -40, 160, 320])
  })
})

describe('the check of a design', () => {
  it('takes the empty one, and one with everything', () => {
    expect(readDesign(emptyDesign())).toEqual(emptyDesign())
    const full = design({
      front: { base: '#12344D', items: Array(5).fill(daisy) },
      spine: { base: '#ffffff', items: [{ ...daisy, x: -20 }] },
      back: { base: '#F26B3A', items: shapes.slice(0, 5).map(({ id }) => ({ ...daisy, id })) },
      font: 'grenze-gotisch',
      label: { x: 58.5, y: 0, s: 1.345 },
    })
    expect(readDesign(JSON.parse(JSON.stringify(full)))).toEqual(full)
  })

  it('takes every shape on every part, and draws it', () => {
    for (const { id, draw } of shapes) {
      for (const part of ['front', 'spine', 'back'] as const) {
        const wanted = withShape({ id, x: 20 }, part)
        expect(readDesign(wanted)).toEqual(wanted)
        expect(designSvg(wanted, part, plainSpine)).toContain(draw(daisy.a, daisy.b, '#12344D'))
      }
    }
  })

  it('has room for shapes at both edges of the thickest and lowest book', () => {
    // 46 of 110 pixels, see bookWidth in the frontend and insertBook.
    const thickest = (46 / 110) * coverHeight
    expect(limits.spineX[0]).toBeLessThan(-spineShift(thickest))
    expect(limits.spineX[1]).toBeGreaterThan(thickest - spineShift(thickest))
  })

  it('leaves out everything that it does not know, and long numbers', () => {
    const sent = {
      ...withShape({ x: 1 / 3, onload: 'alert(1)', items: [daisy] }),
      title: 'Momo',
      label: { x: 80, y: 30, s: 1, text: '<script>' },
    }
    const read = readDesign(sent)!
    expect(read).toEqual({ ...withShape({ x: 0.333 }), label: { x: 80, y: 30, s: 1 } })
    expect(read).not.toBe(sent)
    expect(read.front).not.toBe(sent.front)
    expect(JSON.stringify(read)).not.toMatch(/alert|script|Momo/)
  })

  it.each<[string, unknown]>([
    ['nothing', undefined],
    ['null', null],
    ['a text', 'design'],
    ['a list', [emptyDesign()]],
    ['no parts', { font: 'figtree', label: { x: 80, y: 30, s: 1 } }],
    ['a missing part', { ...emptyDesign(), back: undefined }],
    ['a part that is a list', { ...emptyDesign(), back: [] }],
    ['shapes that are no list', { ...emptyDesign(), front: { base: '#FFFFFF', items: { length: 1, 0: daisy } } }],
    ['a missing shape', { ...emptyDesign(), front: { base: '#FFFFFF', items: [null] } }],
    ['6 shapes', design({ front: { base: '#FFFFFF', items: Array(6).fill(daisy) } })],
    ['another font', design({ font: 'comic-sans' })],
    ['a font with more in it', design({ font: "figtree';color:red" })],
    ['a base color with a name', design({ spine: { base: 'red', items: [] } })],
    ['a short base color', design({ spine: { base: '#FFF', items: [] } })],
    ['a base color with a line after it', design({ spine: { base: '#FFFFFF\n', items: [] } })],
    ['a base color that is a list', design({ spine: { base: ['#FFFFFF'] as never, items: [] } })],
    ['an unknown shape', withShape({ id: 'skull' })],
    ['a shape that every object has', withShape({ id: 'constructor' })],
    ['a drawing instead of a color', withShape({ a: '#FFFFFF"/><script>alert(1)</script>' })],
    ['a missing second color', withShape({ b: undefined })],
    ['a second color with 8 digits', withShape({ b: '#FFFFFF00' })],
    ['a place as a text', withShape({ x: '80' })],
    ['a place that is no number', withShape({ x: NaN })],
    ['an endless size', withShape({ s: Infinity })],
    ['a place beside the front', withShape({ x: 160.5 })],
    ['a place left of the front', withShape({ x: -1 })],
    ['a place below the back', withShape({ y: 241 }, 'back')],
    ['a place far beside the spine', withShape({ x: 83 }, 'spine')],
    ['a shape that is too large', withShape({ s: 5.1 })],
    ['a shape that is too small', withShape({ s: 0 })],
    ['too much turning', withShape({ r: 181 })],
    ['no label', { ...emptyDesign(), label: undefined }],
    ['a huge label', design({ label: { x: 80, y: 30, s: 2 } })],
    ['a label beside the cover', design({ label: { x: 80, y: 300, s: 1 } })],
  ])('refuses %s', (_name, value) => expect(readDesign(value)).toBeUndefined())
})
