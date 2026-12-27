import sharp from 'sharp'
import { expect, it } from 'vitest'
import { coverColors, plainColors } from './colors.ts'
import { openCover } from './pictures.ts'

/** A picture of stripes, each with a color and its share of the height. */
async function cover(...stripes: [string, number][]) {
  let top = 0
  const parts = stripes.map(([background, height]) => {
    const part = { input: { create: { width: 200, height, channels: 3 as const, background } }, left: 0, top }
    top += height
    return part
  })
  const file = await sharp({ create: { width: 200, height: top, channels: 3, background: '#FFFFFF' } })
    .composite(parts)
    .png()
    .toBuffer()
  return coverColors((await openCover(file))!.pixels)
}

/** Whether two colors look the same. */
function expectColor(found: string, color: string) {
  const parts = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
  expect(found).toMatch(/^#[0-9A-F]{6}$/)
  parts(found).forEach((part, i) => expect(Math.abs(part - parts(color)[i]!)).toBeLessThan(10))
}

it('takes the strongest color of a cover', async () => {
  const { spineColor, textColor } = await cover(['#FFFFFF', 180], ['#A31C0E', 80], ['#101010', 40])
  expectColor(spineColor, '#A31C0E')
  expect(textColor).toBe('#FFFFFF')
})

it('does not take a strong color that is only a small sticker', async () => {
  expectColor((await cover(['#0F4C75', 280], ['#FF7000', 4])).spineColor, '#0F4C75')
})

it('does not take a strong color that covers much less than another one', async () => {
  // Like "Tress of the Emerald Sea": yellow letters on a dark green cover.
  const tress = await cover(['#2D4F2B', 200], ['#1B301B', 40], ['#0E1910', 20], ['#BDB80D', 14], ['#798314', 20])
  expectColor(tress.spineColor, '#2D4F2B')
})

it.each(['#FFFFFF', '#808080', '#16181C', '#000000'])('takes the color of a small object on %s', async (background) => {
  expectColor((await cover([background, 270], ['#8C1414', 14])).spineColor, '#8C1414')
})

it('does not take a dark gray with a touch of brown for a color', async () => {
  expectColor((await cover(['#DAD6CE', 200], ['#413927', 50])).spineColor, '#DAD6CE')
})

it('takes the most common color when there are only white, gray and black', async () => {
  const { spineColor, textColor } = await cover(['#F4F4F4', 200], ['#808080', 50], ['#000000', 50])
  expectColor(spineColor, '#F4F4F4')
  expect(textColor).toBe('#2A2530')
})

it('works with a single color', async () => {
  expectColor((await cover(['#000000', 300])).spineColor, '#000000')
})

it('has the text colors of the design for the plain colors', () => {
  const found = new Map(Array.from({ length: 500 }, () => plainColors()).map((c) => [c.spineColor, c.textColor]))
  expect(Object.fromEntries(found)).toEqual({
    '#F1EFF6': '#2A2530',
    '#7A5BD0': '#FFFFFF',
    '#CFCADB': '#2A2530',
    '#5A5568': '#FFFFFF',
    '#B69CFF': '#2A2530',
    '#8F8A9E': '#2A2530',
  })
})
