import { describe, expect, it } from 'vitest'
import { changeView, drawingFor, followY, resizeView, shiftOf, viewBetween, wholeView, type Point, type Sizes, type View } from './zoom.ts'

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
  })
  const drag = (view: View, sizes: Sizes, x: number, y = 0) => changeView(view, sizes, { x: 0, y: 0 }, { x, y })
  const windows: [string, Sizes][] = [
    ['a computer', desktop],
    ['a phone', phone],
    ['a turned phone', landscape],
  ]

  it.each(windows)('is visible as a whole in the middle at the start on %s', (_name, sizes) => {
    const { room } = sizes
    for (const sections of [1, 3, 20]) {
      const { x, y, scale } = wholeView(long(sizes, sections))
      expect(x).toBeGreaterThan(15.9)
      expect(y).toBeGreaterThan(7.9)
      expect(2 * x + (1100 + 550 * sections) * scale).toBeCloseTo(room.width)
      expect(2 * y + 664 * scale).toBeCloseTo(room.height)
    }
  })

  it.each(windows)('can be moved to both ends from close by on %s, but not further', (_name, sizes) => {
    const all = long(sizes, 20)
    const { x } = wholeView(all)
    const near = zoom(wholeView(all), all, { x: 200, y: 140 }, 100)
    expect(near.scale).toBe(2)
    expect(drag(near, all, 1e6).x).toBeCloseTo(x)
    expect(drag(near, all, -1e6).x + 12100 * 2).toBeCloseTo(sizes.room.width - x)
  })

  it('keeps the point between the fingers in place on the way in', () => {
    const sizes = long(phone, 3)
    const whole = wholeView(sizes)
    for (const at of [{ x: 20, y: 353 }, { x: 200, y: 353 }, { x: 355, y: 353 }]) {
      for (const factor of [1.01, 2, 6]) {
        expectSamePlace(placeAt(zoom(whole, sizes, at, factor), at), placeAt(whole, at))
      }
    }
  })

  it('is still visible as a whole when it gets longer or higher, or in another window', () => {
    const before = long(phone, 3)
    const higher = { ...before, content: { ...before.content, height: 752 } }
    for (const after of [before, higher, long(landscape, 3)]) {
      expect(resizeView(wholeView(phone), phone, after)).toEqual(wholeView(after))
      expect(resizeView(wholeView(before), before, after)).toEqual(wholeView(after))
    }
  })
})

it('a shelf that gets shorter never leaves its place empty', () => {
  const long = { ...desktop, content: { ...content, width: 2200 } }
  expect(resizeView(wholeView(long), long, desktop)).toEqual(wholeView(desktop))
  const atTheEnd = changeView(zoom(wholeView(long), long, { x: 1400, y: 300 }, 4), long, { x: 0, y: 0 }, { x: -5000, y: 0 })
  const { x, scale } = resizeView(atTheEnd, long, desktop)
  const whole = wholeView(desktop)
  expect(x + content.width * scale).toBeGreaterThanOrEqual(whole.x + content.width * whole.scale - 1e-6)
})

describe('a shelf that is also drawn to the left of and above its box', () => {
  const overhang = { left: 14, top: 18 }
  const windows = [desktop, phone, landscape, wide].map((sizes) => ({ ...sizes, overhang }))
  /** The edges of everything that is drawn. */
  const edges = ({ x, y, scale }: View) => ({
    left: x - overhang.left * scale,
    top: y - overhang.top * scale,
    right: x + content.width * scale,
    bottom: y + content.height * scale,
  })

  it('is in the middle at the start with all that is drawn', () => {
    for (const sizes of windows) {
      const { left, top, right, bottom } = edges(wholeView(sizes))
      expect(left).toBeGreaterThan(15.9)
      expect(top).toBeGreaterThan(7.9)
      expect(left + right).toBeCloseTo(sizes.room.width)
      expect(top + bottom).toBeCloseTo(sizes.room.height)
    }
  })

  it('can be moved to all of its edges from close by, but not further', () => {
    for (const sizes of windows) {
      const start = edges(wholeView(sizes))
      const near = zoom(wholeView(sizes), sizes, { x: 100, y: 100 }, 50)
      const drag = (way: number) => edges(changeView(near, sizes, { x: 0, y: 0 }, { x: way, y: way }))
      expect(drag(1e6).left).toBeCloseTo(start.left)
      expect(drag(1e6).top).toBeCloseTo(start.top)
      expect(drag(-1e6).right).toBeCloseTo(start.right)
      expect(drag(-1e6).bottom).toBeCloseTo(start.bottom)
    }
  })
})

describe('a shelf that starts at the top', () => {
  const overhang = { left: 14, top: 216 }
  const upright: Sizes = { room: { width: 374, height: 620 }, content, overhang, atTop: true }
  const whole = wholeView(upright)
  const top = ({ y, scale }: View) => y - overhang.top * scale
  const bottom = ({ y, scale }: View) => y + content.height * scale
  const drag = (view: View, y: number) => changeView(view, upright, { x: 0, y: 0 }, { x: 0, y })

  it('has all of the free height below it, and is otherwise as in the middle', () => {
    expect(top(whole)).toBeCloseTo(8)
    expect(whole).toEqual({ ...wholeView({ ...upright, atTop: false }), y: whole.y })
  })

  it('starts at the same place where there is no free height', () => {
    const low = { ...upright, room: landscape.room }
    expect(wholeView(low).y).toBeCloseTo(wholeView({ ...low, atTop: false }).y)
  })

  it('keeps the point under the fingers in place on the way in', () => {
    for (const at of [{ x: 30, y: 10 }, { x: 187, y: 150 }, { x: 340, y: 270 }]) {
      for (const factor of [1.01, 1.5, 6]) {
        expectSamePlace(placeAt(zoom(whole, upright, at, factor), at), placeAt(whole, at))
      }
    }
  })

  it('goes back to the start without a jump, wherever it was moved to', () => {
    for (const way of [-1e6, 1e6]) {
      const near = drag(zoom(whole, upright, { x: 187, y: 100 }, 1.002), way)
      expect(Math.abs(near.y - whole.y)).toBeLessThan(2)
      expect(zoom(near, upright, { x: 187, y: 300 }, 0.5)).toEqual(whole)
    }
  })

  it('can be moved as far as from a start in the middle when it is closer', () => {
    const centered = { ...upright, atTop: false }
    const near = drag(zoom(whole, upright, { x: 187, y: 100 }, 3), 1e6)
    for (const y of [-1e6, 1e6]) {
      const before = changeView(near, centered, { x: 0, y: 0 }, { x: 0, y })
      expect(drag(near, y).y).toBeCloseTo(before.y)
    }
  })

  it('does not jump down with the first movement after zooming at the lower edge', () => {
    const near = zoom(whole, upright, { x: 187, y: 270 }, 3)
    expect(drag(near, 0)).toEqual(near)
    expect(drag(near, -50)).toEqual(near)
    expect(drag(near, 50).y).toBeCloseTo(near.y + 50)
  })

  it('moves along with something that is carried only until its edge is visible', () => {
    const near = drag(zoom(whole, upright, { x: 187, y: 100 }, 6), -300)
    expect(followY(near, upright, 5)).toBe(5)
    expect(top({ ...near, y: near.y + followY(near, upright, 1e6) })).toBeCloseTo(8)
    expect(bottom({ ...near, y: near.y + followY(near, upright, -1e6) })).toBeCloseTo(612)
    expect(followY(drag(near, 1e6), upright, 5)).toBe(0)
  })
})

describe('the drawing for a flight', () => {
  const whole = wholeView(phone)
  const near = zoom(whole, phone, { x: 187, y: 300 }, 0.8 / whole.scale)

  it('becomes each view on the way with its shift', () => {
    const view = viewBetween(whole, near, 0.3)
    const { scale, x, y } = shiftOf(view, near)
    expect(scale * near.scale).toBeCloseTo(view.scale)
    expect(near.x * scale + x).toBeCloseTo(view.x)
    expect(near.y * scale + y).toBeCloseTo(view.y)
  })

  it('is the one of the bigger view in both directions', () => {
    expect(drawingFor(whole, near, whole, phone, 3)).toEqual(near)
    expect(drawingFor(near, whole, near, phone, 3)).toBe(near)
  })

  it('stays if it is good enough', () => {
    const middle = viewBetween(whole, near, 0.5)
    expect(drawingFor(middle, whole, near, phone, 3)).toBe(near)
  })

  it('never gets too big for a phone', () => {
    const closest = zoom(whole, phone, { x: 187, y: 300 }, 100)
    const { scale } = drawingFor(closest, whole, closest, phone, 3)
    expect(scale).toBeLessThan(closest.scale)
    expect(content.width * content.height * (3 * scale) ** 2).toBeCloseTo(12_000_000)
  })
})
