import { createHash } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { coverHeight, coverSvg, patternById, patternCount, unbox } from '../../shared/patterns.ts'

const colorways = `
  apricot harbor forest plum mint cherry mustard lilac midnight terracotta sage bubblegum ocean cocoa lemonade ink
  charcoal peacock rosewood sky olive coral lagoon blueberry sand raspberry meadow violet espresso pine sunset
  denim pistachio copper peony ember`.trim().split(/\s+/)

/** Made with the original file, design/cover-patterns/patterns.js, which is not in the container that runs the tests. */
const drawings: [style: string, hash: string][] = [
  ['terrazzo', 'f397687e7f6ba476'],
  ['ripples', 'a62a51ee96b05a0d'],
  ['stripes', '2640dce8ceaa6061'],
  ['plaid', 'df75329aa394b9ef'],
  ['herringbone', 'b42ed4dad5255d74'],
  ['dots', 'd80bfd5badb7bde2'],
  ['confetti', '8c5dc219a2c235b9'],
  ['loops', '36b1b9f8ef59df6e'],
  ['blocks', '27a5fd25f2200b7e'],
  ['mountains', '2de57c6cb4c2c80b'],
  ['nightsky', '8ff5af6033a321ba'],
  ['sprigs', 'a9c62f38f4020f29'],
  ['daisies', 'e3458aae33d31043'],
  ['meadow', '8a672f5d7b6b5ce6'],
  ['arches', 'a28874bfecf8510e'],
  ['zigzag', '6f10f237011942f0'],
  ['argyle', '68a42c2ae9024483'],
  ['agate', '5d2e15e12e1622a6'],
  ['brush', '79485121ba0855cd'],
  ['party', 'aa32acf19f13adde'],
  ['tiles', 'a2286b433346cdff'],
  ['fans', 'dd7c887bfeeef361'],
  ['cubes', 'e49a1af931dc5be9'],
  ['knit', '116db145126466f2'],
  ['cutouts', '562f96ef346b826c'],
  ['citrus', '50e9ad5eae237d58'],
  ['mushrooms', '35a49962ee9eb933'],
  ['fish', 'a467b32ce638e687'],
]

describe('the patterns', () => {
  it.each(drawings)('of the style "%s" look exactly like those of the design', (style, expected) => {
    const first = drawings.findIndex(([id]) => id === style) * 6
    const hash = createHash('sha256')
    for (let variant = 1; variant <= 6; variant++) {
      const pattern = patternById(`${style}-${colorways[(first + variant) % 36]}-${variant}`)!
      for (const part of ['front', 'spine', 'back'] as const) hash.update(coverSvg(pattern, part, 30 + variant * 7))
    }
    expect(hash.digest('hex').slice(0, 16)).toBe(expected)
  })

  it('are 6,048, each with its own id and name', () => {
    const ids = drawings.flatMap(([style]) =>
      colorways.flatMap((colorway) => [1, 2, 3, 4, 5, 6].map((variant) => `${style}-${colorway}-${variant}`)),
    )
    expect(patternCount).toBe(6048)
    expect(new Set(ids).size).toBe(patternCount)
    expect(ids.every((id) => patternById(id)?.id === id)).toBe(true)
    expect(patternById('mushrooms-forest-3')).toMatchObject({ name: 'Forest mushrooms', label: '#173B2F', ink: '#E9DCC0' })
  })

  it.each(['', 'mushrooms', 'mushrooms-forest', 'mushrooms-forest-0', 'mushrooms-forest-7', 'mushrooms-forest-1.5', 'x-forest-1'])(
    'have none with the id "%s"',
    (id) => expect(patternById(id)).toBeUndefined(),
  )

  it('run on from the back over the spine to the front, however thick the book is', () => {
    const pattern = patternById('fish-ocean-2')!
    for (const spine of [20, 95.5]) {
      const [back, middle, front] = (['back', 'spine', 'front'] as const).map((part) => {
        const [, x, width, height] = /viewBox="(\S+) 0 (\S+) (\S+)"/.exec(coverSvg(pattern, part, spine))!.map(Number)
        expect(height).toBe(coverHeight)
        return { start: x!, end: x! + width! }
      })
      expect(back!.end).toBeCloseTo(middle!.start, 0)
      expect(middle!.end).toBeCloseTo(front!.start, 0)
    }
  })
})

describe('unboxing', () => {
  it('gives every pattern exactly once, until there are none left', () => {
    const owned = new Set<string>()
    for (let left = patternCount; left > patternCount - 40; left--) {
      const pattern = unbox(owned, Math.random)!
      expect(owned.has(pattern.id)).toBe(false)
      owned.add(pattern.id)
    }
    const all = drawings.flatMap(([style]) => colorways.flatMap((colorway) => [1, 2, 3, 4, 5, 6].map((n) => `${style}-${colorway}-${n}`)))
    const last = 'citrus-ember-6'
    expect(unbox(all.filter((id) => id !== last), () => 0.999)?.id).toBe(last)
    expect(unbox(all, () => 0)).toBeUndefined()
  })
})
