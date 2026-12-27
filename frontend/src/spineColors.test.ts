import { describe, expect, it } from 'vitest'
import { colorways, contrast } from '../../shared/patterns.ts'
import { chooseColors, leastContrast, tonesOf } from './spineColors.ts'

const parts = (color: string) => [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16))
/** What is behind a title that stands on these colors, each with its part of the area in percent. */
const tones = (...areas: [color: string, percent: number][]) =>
  tonesOf(areas.flatMap(([color, percent]) => Array.from({ length: percent }, () => [...parts(color), 255]).flat()))
const choose = (behind: [string, number][], colors: string[]) => chooseColors(tones(...behind), tones(...behind), colors)

describe('the color of a title on a spine', () => {
  it('is the one of the cover that can be read best on a single color', () => {
    expect(choose([['#FFE3C7', 100]], ['#FFE3C7', '#E4572E', '#17405C'])).toEqual({ ink: '#17405C' })
    expect(choose([['#12344D', 100]], ['#12344D', '#F2E8CF', '#F26B4E'])).toEqual({ ink: '#F2E8CF' })
  })

  it('is white or almost black if the cover has none that can be read', () => {
    expect(choose([['#FFFFFF', 100]], ['#FFFFFF'])).toEqual({ ink: '#1B1720' })
    expect(choose([['#12344D', 100]], ['#12344D', '#0F5C55'])).toEqual({ ink: '#FFFFFF' })
  })

  it('needs no outline on a single color, whatever it is, although the spine is shaded', () => {
    for (const color of ['#E0607E', '#808080', '#8F8A9E', '#3FA796', '#F26B3A']) {
      const shaded = tones(['#404040', 30], [color, 40], ['#D0D0D0', 30])
      const { ink, outline } = chooseColors(tones([color, 100]), shaded, [color])
      expect(outline).toBeUndefined()
      expect(contrast(ink, color)).toBeGreaterThan(4)
    }
  })

  it('ignores a few dots of another color', () => {
    expect(choose([['#12344D', 98], ['#F2E8CF', 2]], ['#12344D', '#F2E8CF'])).toEqual({ ink: '#F2E8CF' })
  })

  it('comes with an outline on light and dark parts, in the color of the ground if possible', () => {
    const colors = ['#12344D', '#F2E8CF', '#F26B4E']
    expect(choose([['#12344D', 60], ['#F2E8CF', 40]], colors)).toEqual({ ink: '#F2E8CF', outline: '#12344D' })
  })

  it('can always be read next to its outline, with the colors of every pattern', () => {
    for (const { colors } of colorways) {
      const mixed = colors.map((color): [string, number] => [color, 20])
      const { ink, outline } = choose(mixed, colors)
      expect(outline).toBeDefined()
      expect(contrast(ink, outline!)).toBeGreaterThanOrEqual(5.9)
    }
  })
})

describe('the contrast on several colors', () => {
  it('is the lowest one', () => {
    const behind = tones(['#FFFFFF', 50], ['#808080', 50])
    expect(leastContrast('#000000', behind)).toBeCloseTo(contrast('#000000', '#808080'), 0)
    expect(leastContrast('#FFFFFF', behind)).toBe(1)
  })
})
