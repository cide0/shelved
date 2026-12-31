// The way of a bookmark from a book, however that is turned, to its window.
import { describe, expect, it } from 'vitest'
import { flatten, lookBetween, lookOf, type Corners } from './markWay.ts'

/** Where a projection brings a point. */
function project(css: string, x: number, y: number) {
  const m = css.slice('matrix3d('.length, -1).split(',').map(Number) as number[]
  const w = m[3]! * x + m[7]! * y + m[15]!
  return { x: (m[0]! * x + m[4]! * y + m[12]!) / w, y: (m[1]! * x + m[5]! * y + m[13]!) / w }
}
const size = { width: 120, height: 520 }
const cornersOf = (css: string) =>
  [[0, 0], [size.width, 0], [size.width, size.height], [0, size.height]].map(([x, y]) => project(css, x!, y!))

// Turned, and its upper end is closer to the user.
const tilted: Corners = [{ x: 200, y: 40 }, { x: 262, y: 66 }, { x: 170, y: 300 }, { x: 112, y: 280 }]
const place = { x: 500, y: 400, angle: 0, width: size.width, length: size.height }

describe('the flight of a bookmark', () => {
  it('starts exactly where the bookmark is in the book, also in 3D', () => {
    const css = flatten(lookBetween(lookOf(tilted), place, 0, 300), { x: 10, y: 20 }, size)
    cornersOf(css).forEach(({ x, y }, i) => {
      expect(x + 10).toBeCloseTo(tilted[i]!.x)
      expect(y + 20).toBeCloseTo(tilted[i]!.y)
    })
  })

  it('ends exactly at its place in the window', () => {
    const css = flatten(lookBetween(lookOf(tilted), place, 1, 300), { x: 440, y: 140 }, size)
    const [upper, , lower] = cornersOf(css)
    expect(upper!.x).toBeCloseTo(0)
    expect(upper!.y).toBeCloseTo(0)
    expect(lower!.x).toBeCloseTo(size.width)
    expect(lower!.y).toBeCloseTo(size.height)
  })

  it('goes on in the direction of the book at first', () => {
    const lying: Corners = [{ x: 100, y: 230 }, { x: 100, y: 200 }, { x: 230, y: 200 }, { x: 230, y: 230 }]
    const from = lookOf(lying)
    const next = lookBetween(from, place, 0.02, 400)
    expect(next.x).toBeLessThan(from.x)
    expect(next.y).toBeCloseTo(from.y, 0)
  })

  it('turns around if the book is seen from behind, and shows nothing from the side', () => {
    const [a, b, c, d] = tilted
    expect(lookOf([b, a, d, c]).width).toBeCloseTo(-lookOf(tilted).width)
    expect(flatten({ ...place, width: 0 }, { x: 0, y: 0 }, size)).toBe('scale(0)')
  })
})
