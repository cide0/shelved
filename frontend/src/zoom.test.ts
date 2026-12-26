import { describe, expect, it } from 'vitest'
import { changeView, resizeView, startView, viewBetween, wholeView, type Point, type Sizes, type View } from './zoom.ts'

const content = { width: 1100, height: 664 }
const desktop: Sizes = { room: { width: 1424, height: 732 }, content }
const phone: Sizes = { room: { width: 374, height: 706 }, content }
const landscape: Sizes = { room: { width: 828, height: 278 }, content }
const wide: Sizes = { room: { width: 3824, height: 1992 }, content }

/** The place on the shelf that is seen at a point of the view. */
const placeAt = (view: View, { x, y }: Point) => ({
  x: (x - view.x) / view.scale,
  y: (y - view.y) / view.scale,
})
const zoom = (view: View, sizes: Sizes, at: Point, factor: number) =>
  changeView(view, sizes, at, at, factor)

function expectSamePlace(a: Point, b: Point) {
  expect(a.x).toBeCloseTo(b.x, 6)
  expect(a.y).toBeCloseTo(b.y, 6)
}

describe('the start', () => {
  it.each([
    ['a computer', desktop],
    ['a phone', phone],
    ['a turned phone', landscape],
    ['a very wide window', wide],
  ])('shows the whole shelf in the middle on %s', (_name, sizes) => {
    const { scale, x, y } = wholeView(sizes)
    const { room } = sizes
    expect(x).toBeGreaterThanOrEqual(0)
    expect(y).toBeGreaterThanOrEqual(0)
    expect(x + (content.width * scale) / 2).toBeCloseTo(room.width / 2)
    expect(y + (content.height * scale) / 2).toBeCloseTo(room.height / 2)
  })

  it('has the size of the pictures', () => {
    expect(wholeView(desktop)).toMatchObject({ scale: expect.closeTo(1.078, 3), y: expect.closeTo(8) })
    expect(wholeView(phone)).toMatchObject({ scale: expect.closeTo(342 / 1100, 6), x: expect.closeTo(16) })
  })
})

describe('zooming', () => {
  it.each([
    ['desktop', desktop, { x: 200, y: 100 }],
    ['desktop', desktop, { x: 1290, y: 700 }],
    ['phone', phone, { x: 30, y: 260 }],
    ['phone', phone, { x: 340, y: 440 }],
  ])('keeps the point under the pointer in place (%s, %o)', (_name, sizes, at) => {
    const start = wholeView(sizes)
    const view = zoom(start, sizes, at, 1.6)
    expect(view.scale).toBeCloseTo(start.scale * 1.6)
    expectSamePlace(placeAt(view, at), placeAt(start, at))
    expectSamePlace(placeAt(zoom(view, sizes, at, 0.8), at), placeAt(start, at))
  })

  it('moves and zooms at the same time between two fingers', () => {
    const start = zoom(wholeView(phone), phone, { x: 187, y: 353 }, 3)
    const view = changeView(start, phone, { x: 187, y: 353 }, { x: 170, y: 380 }, 1.2)
    expectSamePlace(placeAt(view, { x: 170, y: 380 }), placeAt(start, { x: 187, y: 353 }))
  })

  it('ends at the whole shelf in the middle, wherever it was before', () => {
    const near = zoom(wholeView(desktop), desktop, { x: 200, y: 100 }, 1.7)
    expect(zoom(near, desktop, { x: 1300, y: 600 }, 0.1)).toEqual(wholeView(desktop))
  })

  it('ends at twice the size, and comes closer in every window', () => {
    for (const sizes of [desktop, phone, landscape]) {
      expect(zoom(wholeView(sizes), sizes, { x: 100, y: 100 }, 50).scale).toBe(2)
    }
    const whole = wholeView(wide)
    expect(zoom(whole, wide, { x: 100, y: 100 }, 50).scale).toBe(whole.scale * 1.5)
  })
})

it('keeps the point under the finger in place all the way to a closer view', () => {
  const at = { x: 100, y: 300 }
  const start = wholeView(phone)
  const near = zoom(start, phone, at, 0.8 / start.scale)
  for (const part of [0, 0.3, 0.7, 1]) {
    expectSamePlace(placeAt(viewBetween(start, near, part), at), placeAt(start, at))
  }
})

describe('moving', () => {
  const drag = (view: View, sizes: Sizes, x: number, y: number) =>
    changeView(view, sizes, { x: 0, y: 0 }, { x, y })

  it('follows the pointer', () => {
    const view = zoom(wholeView(phone), phone, { x: 187, y: 353 }, 4)
    expect(drag(view, phone, -40, 25)).toEqual({ ...view, x: view.x - 40, y: view.y + 25 })
  })

  it('has nothing to move while the whole shelf is visible', () => {
    expect(drag(wholeView(phone), phone, -300, 200)).toEqual(wholeView(phone))
  })

  it.each([
    [1, 1],
    [-1, 1],
    [1, -1],
    [-1, -1],
  ])('never loses the shelf (%i, %i)', (x, y) => {
    for (const sizes of [desktop, phone, landscape, wide]) {
      const whole = wholeView(sizes)
      const view = drag(zoom(whole, sizes, { x: 50, y: 50 }, 1.5), sizes, x * 1e6, y * 1e6)
      const right = (view: View) => view.x + content.width * view.scale
      const bottom = (view: View) => view.y + content.height * view.scale
      expect(view.x).toBeLessThanOrEqual(whole.x)
      expect(view.y).toBeLessThanOrEqual(whole.y)
      expect(right(view)).toBeGreaterThanOrEqual(right(whole) - 1e-6)
      expect(bottom(view)).toBeGreaterThanOrEqual(bottom(whole) - 1e-6)
    }
  })
})

describe('a new window size', () => {
  it('shows the whole shelf again if it was visible before', () => {
    expect(resizeView(wholeView(phone), phone, landscape)).toEqual(wholeView(landscape))
  })

  it('keeps the size and the place in the middle otherwise', () => {
    const view = zoom(wholeView(phone), phone, { x: 187, y: 353 }, 4)
    const turned = resizeView(view, phone, landscape)
    expect(turned.scale).toBe(view.scale)
    expectSamePlace(placeAt(turned, { x: 414, y: 139 }), placeAt(view, { x: 187, y: 353 }))
  })

  it('is never smaller than the whole shelf in the new window', () => {
    const view = zoom(wholeView(phone), phone, { x: 187, y: 353 }, 1.5)
    expect(resizeView(view, phone, desktop)).toEqual(wholeView(desktop))
  })
})

describe('a shelf with more sections', () => {
  const long = (sizes: Sizes, sections: number): Sizes => ({
    room: sizes.room,
    content: { ...content, width: 1100 + 550 * sections },
    startWidth: 1100,
  })
  const drag = (view: View, sizes: Sizes, x: number, y = 0) => changeView(view, sizes, { x: 0, y: 0 }, { x, y })

  it.each([
    ['a computer', desktop],
    ['a phone', phone],
    ['a turned phone', landscape],
  ])('starts with the first part at the size without sections on %s', (_name, sizes) => {
    for (const sections of [1, 3, 20]) {
      const start = startView(long(sizes, sections))
      const { scale, y } = wholeView(sizes)
      expect(start).toMatchObject({ scale, y })
      expect(start.x).toBeGreaterThanOrEqual(16)
      if (sections > 1) expect(start.x).toBe(16)
    }
    expect(startView(long(sizes, 0))).toEqual(wholeView(sizes))
  })

  it('shows all of it in the middle if there is room', () => {
    const { x, scale } = startView(long(landscape, 1))
    expect(x * 2 + 1650 * scale).toBeCloseTo(828)
  })

  it('can be moved to its end, but not further', () => {
    const sizes = long(phone, 3)
    const end = drag(startView(sizes), sizes, -1e6, 50)
    expect(end.x + 2750 * end.scale).toBeCloseTo(374 - 16)
    expect(end.y).toBeCloseTo(startView(sizes).y)
    expect(drag(end, sizes, 1e6)).toEqual(startView(sizes))
  })

  it('is visible as a whole when it is zoomed out', () => {
    const sizes = long(phone, 3)
    const whole = zoom(startView(sizes), sizes, { x: 30, y: 300 }, 0.01)
    expect(whole).toEqual(wholeView(sizes))
    expect(whole.x).toBeCloseTo(16)
    expect(2 * whole.y + 664 * whole.scale).toBeCloseTo(706)
    // The point between the fingers stays where it is on the way back in, as far as the limits allow it.
    const near = zoom(whole, sizes, { x: 200, y: 353 }, 6)
    expectSamePlace(placeAt(near, { x: 200, y: 353 }), placeAt(whole, { x: 200, y: 353 }))
  })

  it('is at its start again in another window, or shows all of it, if it did before', () => {
    const [before, after] = [long(phone, 3), long(landscape, 3)]
    expect(resizeView(startView(before), before, after)).toEqual(startView(after))
    expect(resizeView(wholeView(before), before, after)).toEqual(wholeView(after))
    // A section was bought.
    expect(resizeView(startView(phone), phone, before)).toEqual(startView(before))
  })

  it('still shows the whole height in another window at another place, if it was not zoomed', () => {
    const before = long(desktop, 3)
    const after = long({ ...desktop, room: { width: 1424, height: 676 } }, 3)
    const view = drag(startView(before), before, -900)
    const lower = resizeView(view, before, after)
    expect(lower.scale).toBeCloseTo(startView(after).scale)
    expect(lower.y).toBeCloseTo(startView(after).y)
    expect(placeAt(lower, { x: 712, y: 0 }).x).toBeCloseTo(placeAt(view, { x: 712, y: 0 }).x)
  })
})
