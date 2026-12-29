import { expect, it } from 'vitest'
import { combine, turnAround, turnSideways } from './rotation.ts'
import { tiltOf, tiltOpen } from './tilt.ts'

it('starts with the foil as it is on the shelf, however the book lies there', () => {
  for (const angle of [0, 90, -35]) {
    const spine = combine(turnAround(0, 0, 1, angle), turnSideways(90))
    expect(tiltOf(spine)).toBeCloseTo(0)
  }
})

it('moves on without a jump when the cover opens', () => {
  expect(tiltOf(turnSideways(0))).toBeCloseTo(tiltOpen(0))
})

it('moves a little with each small turn in any direction', () => {
  for (let degrees = 0; degrees < 360; degrees += 5) {
    const before = combine(turnAround(1, 0, 0, degrees), turnSideways(degrees))
    const after = combine(turnAround(1, 0, 0, degrees + 1), turnSideways(degrees + 1))
    expect(Math.abs(tiltOf(after) - tiltOf(before))).toBeLessThan(0.06)
  }
})
