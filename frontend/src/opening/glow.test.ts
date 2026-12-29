import { expect, it } from 'vitest'
import { wholeBook } from './closeUp.ts'
import { closedOutline, openOutlines, outlineAround, widerOutline, type Outline } from './glow.ts'
import { closedPlacing, coverSizeOf, frontPlacing, layoutFor } from './layout.ts'
import { turnSideways } from './rotation.ts'
import { bulgeOf } from './spineArc.ts'

const layout = layoutFor(1440, 900)
const phone = layoutFor(390, 844)
const thickness = 80
const round = (outlines: Outline[]) => {
  const points = outlines.flat()
  const of = (axis: 'x' | 'y') => points.map((point) => point[axis])
  return [Math.min(...of('x')), Math.max(...of('x')), Math.min(...of('y')), Math.max(...of('y'))].map(Math.round)
}

it('goes around the outermost points only, and gets wider on all sides', () => {
  const square = [{ x: 0, y: 0 }, { x: 10, y: 10 }, { x: 5, y: 5 }, { x: 10, y: 0 }, { x: 0, y: 10 }]
  expect(outlineAround(square)).toHaveLength(4)
  expect(round([widerOutline(square, 5)])).toEqual([-5, 15, -5, 15])
})

it('is as large as the front of a closed book that is seen straight on', () => {
  const size = coverSizeOf(layout)
  const width = (layout.width + bulgeOf(thickness)) * size
  const [left, right, top, bottom] = round([closedOutline(layout, thickness, frontPlacing(layout, thickness), wholeBook)])
  expect(Math.abs(right! - left! - width)).toBeLessThan(8)
  expect(Math.abs(bottom! - top! - layout.height * size)).toBeLessThan(4)
})

it('gets slim when the book is seen from its side, and larger when the user zooms in', () => {
  const widthAt = (degrees: number, scale = 1) => {
    const placing = closedPlacing(layout, thickness, turnSideways(degrees))
    const [left, right] = round([closedOutline(layout, thickness, placing, { ...wholeBook, scale })])
    return right! - left!
  }
  expect(widthAt(90)).toBeLessThan(thickness * 1.1)
  expect(widthAt(0)).toBeGreaterThan(widthAt(90) * 3)
  expect(Math.abs(widthAt(0, 2) - 2 * widthAt(0))).toBeLessThan(4)
})

it.each([['a computer', layout], ['a phone', phone]] as const)('goes on from the closed book to the open one on %s', (_, layout) => {
  const placing = frontPlacing(layout, thickness)
  const closed = round([closedOutline(layout, thickness, placing, wholeBook)])
  const opening = round(openOutlines(layout, thickness, 0, placing))
  for (const [i, side] of closed.entries()) expect(Math.abs(side - opening[i]!)).toBeLessThan(4)
})

it('covers both sides of the open book, but only the page on phones', () => {
  const sidesOf = (layout: ReturnType<typeof layoutFor>) =>
    round(openOutlines(layout, thickness, 1, frontPlacing(layout, thickness))).slice(0, 2)
  expect(sidesOf(layout)).toEqual([layout.x - layout.width - 8, layout.x + layout.width + 8])
  expect(sidesOf(phone)).toEqual([phone.x - phone.width / 2, phone.x + phone.width / 2 + 8])
})
