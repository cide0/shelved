// The color of the spine and the color of the title on it.
import { randomInt } from 'node:crypto'
// The part of node-vibrant that finds the main colors. The whole package would open pictures itself, in
// many more formats than pictures.ts allows.
import { MMCQ } from '@vibrant/quantizer-mmcq'

export interface SpineColors {
  spineColor: string
  textColor: string
}

// Books without a cover get one of these.
const plain = ['#F1EFF6', '#7A5BD0', '#CFCADB', '#5A5568', '#B69CFF', '#8F8A9E']

/** For books that are not on a shelf, and look the same each time. */
export const quietColors: SpineColors = { spineColor: '#5A5568', textColor: '#FFFFFF' }

export const plainColors = (): SpineColors => withText(plain[randomInt(plain.length)]!)

/** Expects the pixels of a cover from openCover. */
export function coverColors(pixels: Uint8ClampedArray): SpineColors {
  // Only the colored pixels, as white, gray and black ones would be mixed into a small colored object.
  const colored: number[] = []
  let strength = 0
  for (let i = 0; i < pixels.length; i += 4) {
    const rgb = pixels.slice(i, i + 3)
    if (!isColored(rgb)) continue
    colored.push(...rgb, 255)
    strength += strengthOf(rgb)
  }
  // At least as much color as when 2 percent of the cover have the strongest one there is.
  const isColorful = strength >= 0.02 * 255 * (pixels.length / 4)
  const colors = MMCQ(isColorful ? new Uint8ClampedArray(colored) : pixels, { colorCount: 16 })
  // The area counts as much as the strength, so the letters of a title do not win over the whole cover.
  const weight = ({ rgb, population }: (typeof colors)[0]) => population * (isColorful ? strengthOf(rgb) : 1)
  const { rgb } = colors.toSorted((a, b) => weight(b) - weight(a))[0]!
  const hex = rgb.map((part) => Math.round(part).toString(16).padStart(2, '0')).join('')
  return withText(`#${hex.toUpperCase()}`)
}

/** How far a color is from gray, from 0 to 255. */
const strengthOf = (rgb: Iterable<number>) => Math.max(...rgb) - Math.min(...rgb)

function isColored(rgb: Uint8ClampedArray): boolean {
  const brightest = Math.max(...rgb)
  // Dark colors never reach high numbers, but the darkest ones just look black.
  return strengthOf(rgb) >= (brightest >= 64 && brightest < 100 ? 30 : 40)
}

const light = '#FFFFFF'
const dark = '#2A2530'

/** White or dark text, whichever stands out more. */
function withText(spineColor: string): SpineColors {
  const contrast = (color: string) => {
    const [bright, dim] = [brightness(color), brightness(spineColor)].sort((a, b) => b - a)
    return (bright! + 0.05) / (dim! + 0.05)
  }
  return { spineColor, textColor: contrast(light) > contrast(dark) ? light : dark }
}

/** As defined for the contrast of texts: https://www.w3.org/TR/WCAG22/#dfn-relative-luminance */
function brightness(color: string): number {
  const [red, green, blue] = [1, 3, 5].map((start) => {
    const part = parseInt(color.slice(start, start + 2), 16) / 255
    return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * red! + 0.7152 * green! + 0.0722 * blue!
}
