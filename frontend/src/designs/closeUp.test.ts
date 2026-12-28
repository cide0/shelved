import { describe, expect, it } from 'vitest'
import { closeUp, type CoverView } from './closeUp.ts'

const whole: CoverView = [-16, -16, 360, 270]
/** The element is 720 pixels wide and 540 high. */
const zoom = (view: CoverView, x: number, y: number, factor: number) => closeUp(view, whole, 720, { x, y }, { x, y }, factor)

describe('closeUp', () => {
  it('keeps the place between the fingers where it is', () => {
    const [x, y, width, height] = zoom(whole, 180, 270, 3)
    expect([width, height]).toEqual([120, 90])
    expect(x + 180 / 6).toBeCloseTo(-16 + 180 / 2)
    expect(y + 270 / 6).toBeCloseTo(-16 + 270 / 2)
  })

  it('has limits, and ends exactly at the whole view', () => {
    const close = zoom(whole, 100, 100, 50)
    expect(close[2]).toBe(60)
    expect(zoom(close, 600, 500, 0.01)).toBe(whole)
  })

  it('moves what is seen as far as the finger, but nothing beyond the whole view gets visible', () => {
    const close = zoom(whole, 360, 270, 2)
    const moved = closeUp(close, whole, 720, { x: 360, y: 270 }, { x: 400, y: 250 })
    expect(moved[0]).toBeCloseTo(close[0] - 10)
    expect(moved[1]).toBeCloseTo(close[1] + 5)
    expect(closeUp(close, whole, 720, { x: 0, y: 0 }, { x: 5000, y: -5000 })).toEqual([-16, 119, 180, 135])
  })
})
