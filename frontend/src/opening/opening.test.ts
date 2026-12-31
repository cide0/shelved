import { describe, expect, it, vi } from 'vitest'
import type { Entry } from '../../../shared/entries.ts'
import { changeCloseUp, placingAt, roomOf, wholeBook } from './closeUp.ts'
import { useGestures } from './gestures.ts'
import { backRotation, closedPlacing, coverLift, coverSizeOf, ease, flightAt, flightFrom, frontPlacing, layoutFor, placingToCss, spotOf, widened } from './layout.ts'
import {
  bookmarkAt,
  fillPages,
  lastSpread,
  leftPage,
  pagesOf,
  rightPage,
  sameSpread,
  spreadWith,
  type Page,
} from './pages.ts'
import { between, combine, degreesBetween, toCss, turnAround, turnSideways, type Rotation } from './rotation.ts'
import { coveredByCover, coverStrip, pageStrips, shadows } from './sheet.ts'
import { cutText, lengthOf } from './summary.ts'
import { bulgeOf, pagesOutline, spineArc, spineStrips } from './spineArc.ts'

const expectClose = (a: Rotation, b: Rotation) => expect(degreesBetween(a, b)).toBeLessThan(0.001)

describe('the rotation', () => {
  it('adds up turns, in any direction', () => {
    expectClose(combine(turnSideways(30), turnSideways(40)), turnSideways(70))
    expectClose(combine(turnSideways(200), turnSideways(200)), turnSideways(40))
    const [first, then] = [turnSideways(90), turnAround(1, 0, 0, 90)]
    expect(degreesBetween(combine(then, first), combine(first, then))).toBeGreaterThan(80)
  })

  it('stays exact after many small turns', () => {
    let rotation = turnSideways(0)
    for (let i = 0; i < 3600; i++) rotation = combine(turnAround(1, 2, 0, 0.5), rotation)
    expect(Math.hypot(...rotation)).toBeCloseTo(1, 10)
    expectClose(rotation, turnSideways(0))
  })

  it('goes back the shortest way', () => {
    const [from, to] = [turnSideways(350), turnSideways(28)]
    expect(degreesBetween(from, to)).toBeCloseTo(38)
    expectClose(between(from, to, 0), from)
    expectClose(between(from, to, 0.5), turnSideways(9))
    expectClose(between(from, to, 1), to)
    expectClose(between(to, to, 0.3), to)
  })

  it('is written for the browser', () => {
    expect(toCss(turnSideways(0))).toBe('rotate3d(0, 1, 0, 0deg)')
    expect(toCss(turnSideways(90))).toBe(`rotate3d(0, 1, 0, ${Math.PI / 2}rad)`)
  })
})

describe('the rounded spine', () => {
  it('starts and ends at the covers and bulges out by 24% of the thickness', () => {
    const arc = spineArc(100)
    expect(arc).toHaveLength(12)
    expect(arc[0]!.x).toBeCloseTo(0)
    expect(arc[0]!.z).toBeCloseTo(0)
    expect(arc[11]!.x).toBeCloseTo(100)
    expect(arc[11]!.z).toBeCloseTo(0)
    expect(bulgeOf(100)).toBe(24)
    expect(Math.max(...arc.map(({ z }) => z))).toBeLessThanOrEqual(24)
    expect(arc[5]!.z).toBeGreaterThan(23.5)
  })

  it('has strips that follow the arc without gaps', () => {
    const strips = spineStrips(60)
    const arc = spineArc(60)
    expect(strips.reduce((sum, { width }) => sum + width, 0)).toBeCloseTo(60)
    strips.forEach(({ x, z, length, angle }, i) => {
      const radians = (angle * Math.PI) / 180
      expect(x + length * Math.cos(radians)).toBeCloseTo(arc[i + 1]!.x)
      expect(z - length * Math.sin(radians)).toBeCloseTo(arc[i + 1]!.z)
    })
  })

  it('is also the outline of the pages', () => {
    const outline = pagesOutline(50)
    expect(outline).toMatch(/^polygon\(12\.00px 0\.00%, /)
    expect(outline).toMatch(/12\.00px 100\.00%, 100% 100%, 100% 0\)$/)
  })
})

describe('a turning page', () => {
  it('lies flat at both ends', () => {
    const start = pageStrips(450, 0)
    expect(start.map(({ x }) => x)).toEqual([0, 50, 100, 150, 200, 250, 300, 350, 400])
    expect(start.every(({ z, angle, shade }) => !z && !angle && shade.every((dark) => !dark))).toBe(true)
    const end = pageStrips(450, 1)
    expect(end.every(({ z, angle }) => Math.abs(z) < 1e-9 && angle === -180)).toBe(true)
    expect(end[8]!.x).toBeCloseTo(-400)
  })

  it('bends on the way, with the outer edge ahead and above the book', () => {
    const strips = pageStrips(450, 0.5)
    strips.slice(1).forEach(({ z, angle, shade }, i) => {
      expect(angle).toBeLessThan(strips[i]!.angle)
      expect(z).toBeGreaterThan(0)
      // Two strips have the same shade where they meet.
      expect(shade[0]).toBe(strips[i]!.shade[1])
    })
  })

  it('takes its shadow along from the right to the left', () => {
    const [start, middle, end] = [shadows(0.1), shadows(0.5, true), shadows(0.95)]
    expect(start.left.reach).toBe(0)
    expect(start.right.reach).toBeGreaterThan(0.9)
    expect(coverStrip(0.5).angle).toBe(-90)
    expect(middle.left.reach).toBeCloseTo(middle.right.reach)
    expect(middle.left.strength).toBe(1)
    expect(end.left.reach).toBeGreaterThan(0.9)
    expect(end.right.reach).toBe(0)
  })

  it.each([false, true])('has a shadow that never jumps, and none when it lies still (the cover: %s)', (stiff) => {
    const steps = Array.from({ length: 1001 }, (_, i) => shadows(i / 1000, stiff))
    for (const { left, right } of [steps[0]!, steps[1000]!]) {
      expect(left.strength).toBeCloseTo(0)
      expect(right.strength).toBeCloseTo(0)
    }
    steps.slice(1).forEach((step, i) => {
      for (const side of ['left', 'right'] as const) {
        expect(Math.abs(step[side].strength - steps[i]![side].strength)).toBeLessThan(0.01)
        expect(Math.abs(step[side].reach - steps[i]![side].reach)).toBeLessThan(0.01)
      }
    })
  })

  it('has a cover that is above the left side from the middle on', () => {
    expect([0, 0.5, 1].map(coveredByCover).map((part) => Math.round(part * 100) / 100)).toEqual([0, 0, 1])
  })
})

describe('the pages', () => {
  const pages = pagesOf('loading')

  it('start with the inside of the cover next to the first page', () => {
    expect([leftPage(pages, 0, false), rightPage(pages, 0, false)]).toEqual(['cover', 'first'])
    expect([leftPage(pages, 0, true), rightPage(pages, 0, true)]).toEqual(['empty', 'first'])
  })

  it('have one that waits for the quotes and notes', () => {
    for (const single of [true, false]) expect(lastSpread(pages, single)).toBe(1)
    expect([leftPage(pages, 1, false), rightPage(pages, 1, false)]).toEqual(['loading', 'empty'])
    expect(rightPage(pages, 1, true)).toBe('loading')
  })

  it('go on for as long as there are more', () => {
    const many = Array<Page>(6).fill('empty')
    expect([lastSpread(many, true), lastSpread(many, false)]).toEqual([5, 3])
    expect(lastSpread(many.slice(1), false)).toBe(2)
  })

  it('stay open when the phone is turned', () => {
    expect([0, 1, 2, 3, 4].map((spread) => sameSpread(spread, true, false))).toEqual([0, 1, 1, 2, 2])
    expect([0, 1, 2].map((spread) => sameSpread(spread, false, true))).toEqual([0, 2, 4])
    expect(sameSpread(3, true, true)).toBe(3)
  })
})

describe('filling pages', () => {
  const entry = (id: number): Entry => ({ id, page: id, text: 'x' })
  /** Fills pages of 500 with entries of these heights. With smaller letters, they need up to a third less. */
  function fill(...heights: number[]) {
    const shrink = (index: number, room: number) => {
      const height = Math.max((heights[index]! * 2) / 3, Math.min(heights[index]!, room))
      return { size: height / heights[index]!, height }
    }
    const entries = heights.map((_, i) => entry(i + 1))
    return fillPages('quote', entries, { heading: 40, entries: heights, end: 60, shrink }, 500)
  }
  const ids = (pages: ReturnType<typeof fill>) => pages.map(({ entries }) => entries.map(({ entry }) => entry.id))
  const sizes = (pages: ReturnType<typeof fill>) => pages.flatMap(({ entries }) => entries.map(({ size }) => size))

  it('puts as many on each as fit, with the button after the last one', () => {
    expect(fill()).toEqual([{ kind: 'quote', entries: [], starts: true, ends: true }])
    const pages = fill(200, 200, 100, 400, 100, 340)
    expect(ids(pages)).toEqual([[1, 2], [3, 4], [5, 6]])
    expect(pages.map(({ starts, ends }) => [starts, ends])).toEqual([[true, false], [false, false], [false, true]])
    expect(sizes(pages)).toEqual([1, 1, 1, 1, 1, 1])
  })

  it('gives the button a page of its own if there is no room below the last one', () => {
    expect(ids(fill(200, 200))).toEqual([[1, 2]])
    const pages = fill(200, 201)
    expect(ids(pages)).toEqual([[1, 2], []])
    expect(pages[1]).toMatchObject({ starts: false, ends: true })
  })

  it('makes the letters of a single one smaller if it would be higher than its page', () => {
    const pages = fill(480, 100, 600, 10)
    expect(ids(pages)).toEqual([[1], [2], [3], [4]])
    expect(sizes(pages)).toEqual([460 / 480, 1, 500 / 600, 1])
  })

  it('never leaves the heading alone, even if the page has to scroll', () => {
    expect(ids(fill(720, 10))).toEqual([[1], [2]])
    expect(sizes(fill(900))[0]).toBeCloseTo(2 / 3)
  })

  it('finds the same entry again on other pages', () => {
    const pages = pagesOf(fill(400, 400, 400, 400, 400))
    expect(bookmarkAt(pages, 0, false)).toBeUndefined()
    expect(bookmarkAt(pages, 2, false)).toEqual({ kind: 'quote', id: 3 })
    expect(bookmarkAt(pages, 2, true)).toEqual({ kind: 'quote', id: 2 })
    expect(spreadWith(pages, { kind: 'quote', id: 4 }, true)).toBe(4)
    expect(spreadWith(pages, { kind: 'quote', id: 4 }, false)).toBe(2)
    expect(spreadWith(pages, { kind: 'quote' }, true)).toBe(5)
    expect(spreadWith(pages, { kind: 'note', id: 4 }, true)).toBeUndefined()
  })
})

describe('the size of the book', () => {
  it.each([
    ['a computer', 1440, 900, { single: false, low: false, width: 500, height: 730, titleLines: 9 }],
    ['a phone', 390, 844, { single: true, low: false, width: 358, height: 580, titleLines: 10 }],
    ['a phone held sideways', 844, 390, { single: true, low: true, width: 480, height: 362, titleLines: 4 }],
  ])('fits on %s', (_name, width, height, expected) => {
    const layout = layoutFor(width, height)
    expect(layout).toMatchObject(expected)
    expect(layout.y - layout.height / 2).toBeGreaterThan(0)
    expect(layout.y + layout.height / 2).toBeLessThan(height)
    // The buttons are below the closed book, and still on the screen.
    expect(layout.below).toBeGreaterThan(layout.y + layout.lift + (layout.height * layout.closedSize) / 2)
    expect(layout.below + 48).toBeLessThan(height)
  })
})

describe('the open book', () => {
  it.each([[760, 1000], [1024, 768], [568, 320], [667, 375]])('stays beside the X with %s x %s pixels', (width, height) => {
    const { x, pageWidth, single } = layoutFor(width, height)
    // The cover is a little wider than the pages, and the X is 48 wide with 16 next to it.
    expect(x + (single ? pageWidth / 2 : pageWidth) + 8).toBeLessThan(width - 64)
  })
})

describe('the size of a book with a cover', () => {
  const screens = [[1440, 900], [1920, 1080], [390, 844], [320, 568], [844, 390]] as const

  it.each([[575, 863], [326, 500], [128, 197], [500, 500], [300, 545]])('has the shape of one with %s x %s pixels', (width, height) => {
    for (const [x, y] of screens) {
      const layout = layoutFor(x, y, { width, height })
      expect(layout.width / layout.height).toBeCloseTo(width / height, 1)
      expect(layout.y - layout.height / 2).toBeGreaterThan(0)
      expect(layout.y + layout.height / 2).toBeLessThan(y)
      expect(layout.below + 48).toBeLessThan(y)
      // The closed book is never much larger than the picture.
      expect(layout.width * layout.closedSize).toBeLessThanOrEqual(Math.max(200, width * 1.25) + 0.01)
    }
  })

  it('has pages that are wide enough for quotes, also with a slim cover on a phone', () => {
    const slim = { width: 128, height: 218 }
    for (const [x, y] of screens) expect(layoutFor(x, y, slim).pageWidth).toBeGreaterThanOrEqual(288)
    const sideways = layoutFor(844, 390, slim)
    expect(sideways).toMatchObject({ width: 213, pageWidth: 480 })
    expect([0, 0.5, 1].map((part) => widened(sideways, part).width)).toEqual([213, 346.5, 480])
    const large = layoutFor(1440, 900, slim)
    expect(large.pageWidth).toBe(large.width)
  })

  it('stays readable with a very wide or slim one', () => {
    expect(layoutFor(1440, 900, { width: 900, height: 300 })).toMatchObject({ width: 500, height: 500 })
    const slim = layoutFor(1440, 900, { width: 100, height: 900 })
    expect(slim.width / slim.height).toBeCloseTo(0.55, 1)
  })
})

describe('a book with more rows below it', () => {
  it.each([[1366, 650, 138], [1280, 720, 101], [412, 732, 159], [390, 700, 196], [320, 568, 159]])(
    'leaves room for them with %s x %s pixels, and only changes while it is closed',
    (width, height, rows) => {
      for (const cover of [undefined, { width: 500, height: 750 }, { width: 600, height: 1100 }, { width: 900, height: 600 }]) {
        const layout = layoutFor(width, height, cover, rows)
        const half = (layout.height * layout.closedSize) / 2
        expect(layout.below + rows).toBeLessThanOrEqual(height - 7)
        expect(layout.below).toBeGreaterThan(layout.y + layout.lift + half)
        expect(layout.y + layout.lift - half).toBeGreaterThan(39)
        const { lift, closedSize, below } = layout
        expect({ ...layoutFor(width, height, cover), lift, closedSize, below }).toEqual(layout)
      }
    },
  )
})

describe('the way to the middle', () => {
  const layout = layoutFor(1440, 900)
  const spot = spotOf({ x: 100, y: 200, angle: -13 }, 140, { left: 20, top: 100, scale: 1.1 })
  const thickness = 150

  it('starts exactly where the spine is on the shelf', () => {
    expect(spot).toEqual({ x: 20 + 110, y: 100 + 220, height: 154, angle: -13 })
    const start = flightAt(0, spot, layout, thickness)
    expect(start).toMatchObject({ out: 0, arrived: 0, x: 130 - layout.x, y: 320 - layout.y })
    expect(start.size * layout.height).toBeCloseTo(154)
    expectClose(start.rotation, combine(turnAround(0, 0, 1, -13), turnSideways(90)))
    // The top of the bulge is at the front, so that the perspective doesn't enlarge it.
    expect(start.depth).toBeCloseTo(-(layout.width / 2 + bulgeOf(thickness)))
  })

  it('pulls the book out in its own angle first', () => {
    const { rotation, x, y, arrived } = flightAt(0.22, spot, layout, thickness)
    expect(arrived).toBe(0)
    expectClose(rotation, flightAt(0, spot, layout, thickness).rotation)
    const [dx, dy] = [x + layout.x - spot.x, y + layout.y - spot.y]
    expect((Math.atan2(dx, -dy) * 180) / Math.PI).toBeCloseTo(-13)
  })

  it('ends as the closed book in the middle', () => {
    const end = flightAt(1, spot, layout, thickness)
    const { rotation, ...closed } = closedPlacing(layout, thickness)
    expect(end).toMatchObject({ ...closed, out: 1, arrived: 1 })
    expectClose(end.rotation, rotation)
  })

  it('starts as the picture itself when it comes from a list, seen from the front', () => {
    const picture = { left: 300, top: 160, width: 100, height: 150 }
    const start = flightFrom(0, picture, layout, thickness)
    expect(start).toMatchObject({ out: 1, arrived: 0, x: 350 - layout.x, y: 235 - layout.y })
    // Exactly as large as the picture, whatever shape the book has.
    expect(start.size * start.stretch!.x * layout.width).toBeCloseTo(100)
    expect(start.size * start.stretch!.y * layout.height).toBeCloseTo(150)
    expect(placingToCss(start)).toContain(`scale3d(${start.size * start.stretch!.x}, ${start.size * start.stretch!.y}, ${start.size})`)
    // While it glides, it brings its own perspective along, at the place where it is.
    expect(placingToCss(start, 2400)).toBe(placingToCss(start).replace(' scale3d', ' perspective(2400px) scale3d'))
    expectClose(start.rotation, turnSideways(0))
    const end = flightFrom(1, picture, layout, thickness)
    expect(end).toMatchObject({ x: 0, y: layout.lift, arrived: 1 })
    expect(end.size).toBeCloseTo(layout.closedSize)
    expect(end.stretch).toEqual({ x: 1, y: 1 })
    expectClose(end.rotation, closedPlacing(layout, thickness).rotation)
  })

  it('has its front exactly where the cover of the open book is', () => {
    const { x, y, size, depth, rotation } = frontPlacing(layout, thickness)
    // Never quite straight, neither the closed book nor the cover, as browsers would move their texts then.
    expect(degreesBetween(rotation, turnSideways(0))).toBeCloseTo(0.01)
    expect(coverStrip(0).angle).toBe(-0.01)
    expect(size).toBe(coverSizeOf(layout))
    // It begins at the same fold as the pages, and stands out beside them and as much above as below.
    expect(x - (layout.width * size) / 2).toBeCloseTo(-layout.width / 2)
    expect(x + (layout.width * size) / 2).toBeCloseTo(layout.width / 2 + 8)
    expect(y).toBe(0)
    expect((depth + thickness / 2) * size).toBeCloseTo(coverLift)
  })

  it('is slow at both ends', () => {
    expect([ease(0), ease(0.5), ease(1)]).toEqual([0, 0.5, 1])
    expect(ease(0.1)).toBeLessThan(0.01)
  })
})

describe('zooming in on the closed book', () => {
  const room = { width: 400, height: 600 }
  const at = (x: number, y: number) => ({ x, y })
  const zoom = (view: typeof wholeBook, x: number, y: number, factor: number) =>
    changeCloseUp(view, room, at(x, y), at(x, y), factor)

  it('keeps the point under the pointer in place', () => {
    const near = zoom(wholeBook, 100, -200, 2)
    expect(near).toEqual({ scale: 2, x: -100, y: 200 })
    expect(zoom(near, 100, -200, 1.5)).toEqual({ scale: 3, x: -200, y: 400 })
    // Beside the book, it goes to its edge.
    expect(zoom(wholeBook, 700, 0, 2)).toMatchObject({ x: -200, y: 0 })
  })

  it('stays between the whole book in the middle and four times its size', () => {
    expect(zoom(wholeBook, 100, 100, 0.5)).toEqual(wholeBook)
    const closest = zoom(wholeBook, 100, 100, 50)
    expect(closest.scale).toBe(4)
    expect(zoom(closest, -150, 20, 0.01)).toEqual(wholeBook)
  })

  it('is moved with two fingers, but never off the screen', () => {
    const near = zoom(wholeBook, 0, 0, 2)
    expect(changeCloseUp(near, room, at(0, 0), at(50, -30))).toEqual({ scale: 2, x: 50, y: -30 })
    expect(changeCloseUp(near, room, at(0, 0), at(5000, -5000))).toEqual({ scale: 2, x: 200, y: -300 })
    expect(changeCloseUp(wholeBook, room, at(0, 0), at(50, 50))).toEqual(wholeBook)
  })

  it('knows that the book is slim from the side', () => {
    const layout = layoutFor(1440, 900)
    const width = (degrees: number) => roomOf(layout, 100, closedPlacing(layout, 100, turnSideways(degrees))).width
    expect(width(0)).toBeCloseTo(548 * 0.86)
    expect(width(90)).toBeCloseTo(100 * 0.86)
    expect(roomOf(layout, 100, closedPlacing(layout, 100, backRotation)).height).toBeCloseTo(730 * 0.86)
  })

  it('changes nothing about the book but its size and place', () => {
    const placing = closedPlacing(layoutFor(1440, 900), 100)
    expect(placingAt(placing, wholeBook)).toEqual(placing)
    expect(placingAt(placing, { scale: 2, x: 5, y: 8 })).toEqual({ ...placing, size: 1.72, x: 5, y: -20 })
  })
})

describe('the mouse and the fingers', () => {
  function use(mode: 'spin' | 'turn' | undefined = 'spin') {
    const book = {
      mode: () => mode, hold: vi.fn(), spin: vi.fn(), throwAway: vi.fn(), zoom: vi.fn(),
      startTurn: vi.fn(() => false), turn: vi.fn(), endTurn: vi.fn(), width: () => 300,
    }
    const { listeners, filterClick } = useGestures(book)
    const send = (type: 'pointerdown' | 'pointermove' | 'pointerup' | 'pointercancel', pointerId: number, x: number, y = 0, target = document.body) => {
      const event = new PointerEvent(type, { pointerId, isPrimary: pointerId === 1, pointerType: 'touch', clientX: x, clientY: y })
      Object.defineProperty(event, 'target', { value: target })
      listeners[type](event)
    }
    const turnWheel = (init: WheelEventInit) => {
      const event = new WheelEvent('wheel', { cancelable: true, ...init })
      listeners.wheel(event)
      return event.defaultPrevented
    }
    /** Whether a click of the browser gets through. */
    const click = () => {
      const event = new MouseEvent('click', { cancelable: true, detail: 1 })
      filterClick(event)
      return !event.defaultPrevented
    }
    return { book, send, turnWheel, click }
  }

  it('zoom with the wheel, towards the pointer', () => {
    const { book, turnWheel } = use()
    expect(turnWheel({ deltaY: -100, clientX: 30, clientY: 40 })).toBe(true)
    const point = { x: 30, y: 40 }
    expect(book.zoom).toHaveBeenCalledWith(point, point, expect.closeTo(Math.exp(0.15)))
    // A pinch on a trackpad.
    turnWheel({ deltaY: 10, ctrlKey: true })
    expect(book.zoom.mock.lastCall![2]).toBeCloseTo(Math.exp(-0.1))
  })

  it('never zoom the page itself, and leave the wheel to the open book', () => {
    const { book, turnWheel } = use('turn')
    expect(turnWheel({ deltaY: 100 })).toBe(false)
    expect(turnWheel({ deltaY: 100, ctrlKey: true })).toBe(true)
    expect(book.zoom).not.toHaveBeenCalled()
  })

  it('zoom and move with two fingers, towards the middle between them', () => {
    const { book, send } = use()
    send('pointerdown', 1, 100)
    send('pointerdown', 2, 200)
    send('pointermove', 2, 300, 40)
    expect(book.zoom).toHaveBeenCalledExactlyOnceWith({ x: 150, y: 0 }, { x: 200, y: 20 }, expect.closeTo(Math.hypot(200, 40) / 100))
  })

  it('take a pinch for no tap, no click and no spin, also when one finger stays', () => {
    const { book, send, click } = use()
    send('pointerdown', 1, 100)
    send('pointerdown', 2, 200)
    send('pointermove', 2, 230)
    send('pointerup', 2, 230)
    send('pointermove', 1, 160)
    send('pointermove', 1, 220)
    send('pointerup', 1, 220)
    expect(book.spin).not.toHaveBeenCalled()
    expect(book.throwAway).not.toHaveBeenCalled()
    expect(click()).toBe(false)
    // Two fingers that did not move are no tap either.
    send('pointerdown', 1, 100)
    send('pointerdown', 2, 200)
    send('pointerup', 1, 100)
    send('pointerup', 2, 200)
    expect(click()).toBe(false)
    expect(book.zoom).toHaveBeenCalledOnce()
    // The next ones count again.
    send('pointerdown', 1, 100)
    send('pointerup', 1, 100)
    expect(click()).toBe(true)
    send('pointerdown', 1, 100)
    send('pointermove', 1, 130)
    expect(book.spin).toHaveBeenCalledOnce()
  })
})

describe('a summary that is too long', () => {
  const pieces = [{ text: 'A classic.', bold: true }, { text: ' Read it now,' }, { text: ' or later', italic: true }]
  const cut = (length: number) => cutText(pieces, length).map(({ text }) => text).join('')

  it('stays as it is if there is enough space', () => {
    expect(lengthOf(pieces)).toBe(32)
    expect(cutText(pieces, 32)).toBe(pieces)
  })

  it('ends after a whole word, without a comma or a dot before the "…"', () => {
    expect(cut(31)).toBe('A classic. Read it now, or …')
    expect(cut(24)).toBe('A classic. Read it now …')
    expect(cut(12)).toBe('A classic …')
    expect(cutText(pieces, 17)).toEqual([pieces[0], { text: ' Read …' }])
    expect(cut(0)).toBe('…')
  })
})
