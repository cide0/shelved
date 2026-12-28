// Pinching in the page with Google's viewer. A small stand-in for the viewer has the same structure and sizes.
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import excerptPage from './excerpt.html?raw'

type Finger = [x: number, y: number]

const sizes = [309, 410, 495, 575, 685, 800, 910, 1025, 1280]
const room = { width: 311, height: 610 }
/** Between two pages. It is the same at every size. */
const gap = 10
const pageCount = 100
const heightOf = (width: number) => width * 1.4

let frame: HTMLIFrameElement
let page: Document
let zooms: string[]
let size: number

const scroller = () => page.querySelector<HTMLElement>('.overflow-scrolling')!
const content = () => scroller().firstElementChild as HTMLElement
const pages = () => [...page.querySelectorAll<HTMLElement>('.pageImageDisplay')]
const width = () => sizes[size]!

/** Draws all pages anew, as Google does with every zoom. */
function draw() {
  const box = (left: number, top: number, width: number, height: number) => new DOMRect(left, top, width, height)
  const height = heightOf(width())
  const left = () => Math.max(0, (room.width - width()) / 2) - scroller().scrollLeft
  content().replaceChildren(
    ...Array.from({ length: pageCount }, (_, index) => {
      const element = page.createElement('div')
      element.className = 'pageImageDisplay'
      element.getBoundingClientRect = () => box(left(), index * (height + gap) - scroller().scrollTop, width(), height)
      return element
    }),
  )
  Object.defineProperty(scroller(), 'scrollHeight', { value: pageCount * (height + gap), configurable: true })
  scroller().getBoundingClientRect = () => box(0, 0, room.width, room.height)
  content().getBoundingClientRect = () => box(-scroller().scrollLeft, -scroller().scrollTop, room.width, 0)
}

function zoom(name: string, by: number) {
  zooms.push(name)
  const next = size + by
  if (!sizes[next]) return
  // The middle stays roughly in place.
  const factor = sizes[next]! / width()
  scroller().scrollTop = (scroller().scrollTop + room.height / 2) * factor - room.height / 2
  size = next
  draw()
}

class DefaultViewer {
  constructor(element: HTMLElement) {
    element.innerHTML = '<div class="toolbar"></div><div class="overflow-scrolling"><div></div></div>'
  }
  load(_id: string, _failed: () => void, ready: () => void) {
    draw()
    ready()
  }
  zoomIn = () => zoom('in', 1)
  zoomOut = () => zoom('out', -1)
  resize() {}
}

beforeEach(() => {
  zooms = []
  size = 0
  frame = document.body.appendChild(document.createElement('iframe'))
  const google = { books: { load() {}, setOnLoadCallback: (then: () => void) => then(), DefaultViewer } }
  page = frame.contentDocument!
  Object.assign(frame.contentWindow!, { google })
  page.open()
  page.write(excerptPage)
  page.close()
})
afterEach(() => frame.remove())

function touch(type: string, fingers: Finger[], target: Element = pages()[0]!) {
  const event = new (frame.contentWindow as unknown as typeof globalThis).Event(type, { bubbles: true, cancelable: true })
  Object.assign(event, { touches: fingers.map(([clientX, clientY]) => ({ clientX, clientY })) })
  target.dispatchEvent(event)
  return event
}

/** Which page is at a height of the screen, and which part of it. */
function placeAt(y: number) {
  const index = pages().findIndex((element) => element.getBoundingClientRect().bottom >= y)
  const { top, height } = pages()[index]!.getBoundingClientRect()
  return { index, part: (y - top) / height }
}

/** Moves two fingers that are above each other. */
function pinch(from: [number, number], to: [number, number], x = 150) {
  touch('touchstart', [[x, from[0]]])
  touch('touchstart', [[x, from[0]], [x, from[1]]])
  touch('touchmove', [[x, to[0]], [x, to[1]]])
  touch('touchend', [[x, to[0]]])
}

it('zooms smoothly with two fingers and leaves the rest to the browser', () => {
  touch('touchstart', [[150, 200]])
  expect(touch('touchmove', [[150, 220]]).defaultPrevented).toBe(false)
  touch('touchstart', [[150, 200], [150, 300]])
  expect(touch('touchmove', [[150, 190], [150, 310]]).defaultPrevented).toBe(true)
  expect(content().style.transform).toContain('scale(1.2)')
  // Google draws the pages anew, which would take them away from the fingers.
  expect(zooms).toEqual([])
  touch('touchend', [[150, 190]])
  expect(content().style.transform).toBe('')
})

it.each([
  { to: 100 * 1.3, size: 410 },
  { to: 100 * 1.9, size: 575 },
  { to: 100 * 2.1, size: 685 },
  { to: 100 * 9, size: 1280 },
])('settles on the nearest size of Google after spreading the fingers to $to', ({ to, size }) => {
  pinch([200, 300], [250 - to / 2, 250 + to / 2])
  expect(width()).toBe(size)
})

it('zooms out again, but not beyond the smallest size', () => {
  size = 4
  draw()
  pinch([150, 350], [205, 295])
  expect(width()).toBe(309)
  pinch([150, 350], [205, 295])
  expect(width()).toBe(309)
})

it.each([
  { place: 'near the top', y: 150 },
  { place: 'near the bottom', y: 500 },
])('keeps the place between the fingers $place, also deep in the book', ({ y }) => {
  scroller().scrollTop = 30_000
  const before = placeAt(y)
  pinch([y - 50, y + 50], [y - 130, y + 130])
  expect(width()).toBe(800)
  const after = placeAt(y)
  expect(after.index).toBe(before.index)
  expect(after.part).toBeCloseTo(before.part, 2)
  // Sideways too: the place was at 149 of 309 pixels.
  expect(scroller().scrollLeft).toBeCloseTo((149 / 309) * 800 - 150, 0)
})

it('moves the place along when both fingers move', () => {
  scroller().scrollTop = 30_000
  const before = placeAt(200)
  pinch([150, 250], [240, 400])
  const after = placeAt(320)
  expect(after.index).toBe(before.index)
  expect(after.part).toBeCloseTo(before.part, 2)
})

it('does not zoom for two resting fingers', () => {
  pinch([200, 300], [199, 301])
  expect(zooms).toEqual([])
})

it('does nothing beside the pages', () => {
  const toolbar = page.querySelector('.toolbar')!
  touch('touchstart', [[150, 5], [250, 5]], toolbar)
  expect(touch('touchmove', [[100, 5], [300, 5]], toolbar).defaultPrevented).toBe(false)
  touch('touchend', [], toolbar)
  expect(zooms).toEqual([])
})

it('keeps the viewer usable if Google builds it differently one day', () => {
  scroller().className = ''
  const failed = vi.fn()
  frame.contentWindow!.addEventListener('error', failed)
  pinch([200, 300], [100, 400])
  expect(failed).not.toHaveBeenCalled()
  expect(zooms).toEqual([])
})
