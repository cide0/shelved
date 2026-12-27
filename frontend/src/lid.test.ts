import { describe, expect, it } from 'vitest'
import { lidHeight, lidOutline } from './lid.ts'
import { shelfDepth } from './shelf.ts'

describe.each([2, 6])('the lid with corners of %i pixels', (radius) => {
  const width = 1114
  const points = lidOutline(radius).map(([x, right, y]) => ({ x: x ?? width - right!, y }))
  const { left, top } = shelfDepth

  it('has parallel slanted edges at both ends, as long as the shelf is deep', () => {
    const slanted = points.flatMap((from, i) => {
      const to = points[(i + 1) % points.length]!
      const [dx, dy] = [Math.abs(to.x - from.x), Math.abs(to.y - from.y)]
      return Math.abs(dx - left) < 1e-6 && Math.abs(dy - top) < 1e-6 ? [Math.sign((to.x - from.x) * (to.y - from.y))] : []
    })
    expect(slanted).toEqual([1, 1])
  })

  it('never sticks out behind the round corners of the front', () => {
    const [x, y] = [width - radius, top + radius]
    for (const point of points.filter((point) => point.x > x)) {
      expect(Math.hypot(point.x - x, point.y - y)).toBeCloseTo(radius)
    }
    const low = top + lidHeight - radius
    for (const point of points.filter((point) => point.y > low)) {
      expect(Math.hypot(point.x - left - radius, point.y - low)).toBeCloseTo(radius)
    }
  })
})
