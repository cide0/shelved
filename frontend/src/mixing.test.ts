import { expect, it } from 'vitest'
import { firstColor, readyColors } from '../../shared/shelf.ts'
import { mix, partsOf } from './mixing.ts'

it.each([...readyColors.map(({ color }) => color), '#000000', '#010203', '#808080'])('%s stays the same when it is mixed again', (color) => {
  expect(mix(partsOf(color))).toBe(color)
})

it('knows the color wheel', () => {
  expect([0, 60, 120, 180, 240, 300, 360].map((hue) => mix({ hue, saturation: 1, brightness: 1 }))).toEqual([
    '#FF0000', '#FFFF00', '#00FF00', '#00FFFF', '#0000FF', '#FF00FF', '#FF0000',
  ])
  expect(partsOf('#800000')).toEqual({ hue: 0, saturation: 1, brightness: 128 / 255 })
  expect(partsOf('#000000')).toEqual({ hue: 0, saturation: 0, brightness: 0 })
})

it('starts with a ready color', () => {
  expect(readyColors.map(({ color }) => color)).toContain(firstColor)
})
