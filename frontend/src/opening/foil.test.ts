import { expect, it } from 'vitest'
import { flowed, tiltOf } from './foil.ts'
import { bands, light, placeIn } from './foilPicture.ts'
import { combine, turnAround, turnSideways } from './rotation.ts'

it('moves a little with each small turn in any direction', () => {
  for (let degrees = 0; degrees < 360; degrees += 5) {
    const before = combine(turnAround(1, 0, 0, degrees), turnSideways(degrees))
    const after = combine(turnAround(1, 0, 0, degrees + 1), turnSideways(degrees + 1))
    expect(Math.abs(tiltOf(after) - tiltOf(before))).toBeLessThan(0.06)
  }
})

it.each([bands, light])('flows to its end and back again', (layer) => {
  expect(flowed(layer, 0)).toBeCloseTo(0)
  expect(flowed(layer, layer.time)).toBeCloseTo(layer.way)
  expect(flowed(layer, 2 * layer.time)).toBeCloseTo(0)
})

it.each([bands, light])('looks the same again after a whole band', (layer) => {
  const place = placeIn(layer, 0.3, 0.4, 0.2)
  expect(placeIn(layer, 0.3, 0.4 + layer.period, 0.2)).toBeCloseTo(place)
  expect(placeIn(layer, 0.3, 0.4, 1.2)).toBeCloseTo(place)
  // It moves down with the layer.
  expect(placeIn(layer, 0.3, 0.4 + 0.1 * layer.period, 0.3)).toBeCloseTo(place)
})
