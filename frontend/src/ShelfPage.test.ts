import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Book, MovedBook } from '../../shared/books.ts'
import type { Borrowing } from '../../shared/friends.ts'
import type { OwnShelf } from '../../shared/shelf.ts'
import AddBookOverlay from './components/AddBookOverlay.vue'
import ShelfBooks from './components/ShelfBooks.vue'
import { letTimePass } from './components/testClock.ts'
import { addDialogs } from './components/testDialog.ts'
import { createTestRouter } from './components/testRouter.ts'
import ShelfPage from './ShelfPage.vue'

enableAutoUnmount(afterEach)

const book = { author: 'Michael Ende', pages: 9999, spineColor: '#7A5BD0', textColor: '#FFFFFF' }
// 21 of them fit on a board, so the last one is on the second board. None has a place yet.
const books = Array.from({ length: 22 }, (_, id) => ({
  ...book,
  id,
  title: `Book ${id}`,
  height: 110 + 2 * id,
  pose: null,
}))

const wish = { id: 3, title: 'Emma', author: 'Jane Austen', pages: 9, coverUrl: null, googleId: null, amazon: 'https://a.example', thalia: 'https://t.example' }

/** What the backend has. */
let stored: typeof books
let look: OwnShelf
let resize: () => void
/** The size of the part of the page with the shelf. */
let room: number[]
/** The places that were sent to the backend, and what it answers. */
let saved: MovedBook[][]
let answer: () => Promise<Response>
let isPhone: boolean
/** What can be borrowed from Anna, the requests that were sent to her, and what the backend answers. */
let borrowing: Borrowing
let requests: string[]
let requestAnswer: () => Response | Promise<Response>
/** New books take until this is over to arrive. */
let slow: Promise<void> | undefined

beforeEach(() => {
  addDialogs()
  saved = []
  stored = books
  look = { type: 'oak', color: '#4FA3FF', sections: 0, tops: [], decorations: [], dog: null, owned: [], sectionsAway: 0, topsAway: 0 }
  answer = async () => new Response(null, { status: 204 })
  isPhone = false
  room = [589, 357]
  slow = undefined
  borrowing = { available: [1, 2], asked: [], isShelfFull: false }
  requests = []
  requestAnswer = () => new Response(null, { status: 204 })
  vi.stubGlobal('fetch', async (path: string, options: RequestInit) => {
    if (path.endsWith('/entries')) return Response.json({ quotes: [], notes: [] })
    if (options?.method === 'POST') await slow
    if (path.startsWith('/api/borrowing/')) {
      requests.push(`${options.method} ${path.replace('/api/borrowing/books/', '')}`)
      return requestAnswer()
    }
    if (path === '/api/wishlist/3/shelf') return Response.json({ ...stored[0], id: 98 }, { status: 201 })
    if (path === '/api/wishlist/4/shelf') return Response.json({ ...stored[0], id: 97 }, { status: 201 })
    if (path.endsWith('/wishlist')) return Response.json([wish, { ...wish, id: 4, title: 'Faust' }])
    if (path === '/api/shelves/8') return Response.json({ owner: { id: 8, username: 'Anna', picture: null }, books: stored, shelf: look, borrowing })
    if (path === '/api/books' && options?.method === 'POST') return Response.json({ ...stored[0], id: 99 }, { status: 201 })
    if (path !== '/api/books/poses') return Response.json(path === '/api/books' ? { books: stored, shelf: look } : stored)
    saved.push(JSON.parse(options.body as string))
    return answer()
  })
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query.includes('reduced-motion') || (query.includes('coarse') && isPhone),
  }))
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(callback: () => void) {
        resize = callback
      }
      observe() {
        resize()
      }
      disconnect() {}
    },
  )
  // jsdom has no layout. With these sizes, the shelf is drawn at half its size, 10 to the right and 100 down.
  const sizeOf = (element: HTMLElement) => (element.classList.contains('area') ? room : [1100, 664])
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(function (this: HTMLElement) {
    return sizeOf(this)[0]!
  })
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (this: HTMLElement) {
    return sizeOf(this)[1]!
  })
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(
    { left: -13, top: 83, width: 589, height: 357, right: 576, bottom: 440 } as DOMRect,
  )
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

/** What is carried or tilted follows the pointer with the next picture on the screen. */
async function nextFrame() {
  await new Promise(requestAnimationFrame)
  await flushPromises()
}

/** Without an id, it is the own shelf. */
async function open(id?: string) {
  const router = createTestRouter()
  const page = mount(ShelfPage, { attachTo: document.body, props: { id }, global: { plugins: [router] } })
  await flushPromises()
  const items = () => page.findAll('[aria-label="Books"] li')
  const info = () => document.querySelector<HTMLElement>('.info')

  async function send(target: Element, type: string, x: number, y: number, more: PointerEventInit = {}) {
    const init = { bubbles: true, isPrimary: true, pointerId: 1, clientX: x, clientY: y, ...more }
    target.dispatchEvent(new PointerEvent(type, init))
    await flushPromises()
  }
  const mouse = (id: number, type: string, more: PointerEventInit = {}) =>
    send(items()[id]!.element, type, 0, 0, { pointerType: 'mouse', ...more })
  const finger = (type: string, x: number, y: number, more: PointerEventInit = {}) =>
    send(page.get('.view').element, type, x, y, {
      pointerType: 'touch',
      buttons: type === 'pointerup' ? 0 : 1,
      ...more,
    })
  return {
    page,
    info,
    mouse,
    finger,
    lit: () => items().flatMap((item, id) => (item.classes('lit') ? [id] : [])),
    height: () => info()!.style.getPropertyValue('--y'),
    tap: async (x: number, y: number) => {
      await finger('pointerdown', x, y)
      await finger('pointerup', x, y)
    },
  }
}

// In the middle of the first and the second book. They are 46 wide and 2 apart.
const first = [10 + (34 + 23) / 2, 180] as const
const second = [10 + (82 + 23) / 2, 180] as const

describe('the mouse over a book', () => {
  it('highlights it and shows its title and author until it leaves', async () => {
    const { mouse, lit, info } = await open()
    expect(info()).toBeNull()
    await mouse(1, 'pointermove')
    expect(lit()).toEqual([1])
    expect([...info()!.children].map((line) => line.textContent)).toEqual(['Book 1', 'Michael Ende'])
    expect(info()!.style.getPropertyValue('--x')).toBe(`${second[0]}px`)
    await mouse(1, 'pointerleave')
    expect(lit()).toEqual([])
    expect(info()).toBeNull()
  })

  it('opens a window for the page on phones, where the keyboard would cover it', async () => {
    isPhone = true
    stored = books.map((book) => (book.id === 1 ? { ...book, reading: 'now' as const, page: 46, bookmark: 'classic' as const } : book))
    const { tap, info } = await open()
    await tap(...second)
    const number = info()!.querySelector<HTMLElement>('button.number')!
    expect(number.textContent!.trim()).toBe('46')
    number.click()
    await flushPromises()
    expect(document.querySelector('dialog h2')!.textContent).toBe('What page are you on?')
    expect(document.querySelector<HTMLInputElement>('dialog input')!.value).toBe('46')
  })

  it('also says there if its owner is reading it', async () => {
    stored = books.map((book) => (book.id === 1 ? { ...book, reading: 'now' as const } : book))
    borrowing = { available: [], asked: [], isShelfFull: false }
    const { mouse, info } = await open('8')
    await mouse(1, 'pointermove')
    expect(info()!.textContent).toContain('Currently reading')
    await mouse(0, 'pointermove')
    expect(info()!.textContent).not.toContain('Currently reading')
  })

  it('also says there if the user has asked a friend for it, as soon as that changes', async () => {
    letTimePass()
    borrowing = { available: [1, 2], asked: [2], isShelfFull: true }
    stored = books.map((book) => (book.id === 2 ? { ...book, reading: 'now' as const } : book))
    const { page, mouse, info } = await open('8')
    const labels = () => [...info()!.querySelectorAll('.label:not(.gone)')].map((label) => label.textContent)
    const name = (id: number) => page.findAll('[aria-label="Books"] li')[id]!.text()
    const click = async () => {
      info()!.querySelector('button')!.click()
      await flushPromises()
    }
    await mouse(2, 'pointermove')
    expect(labels()).toEqual(['Currently reading', 'Requested'])
    expect(name(2)).toContain('Currently reading. Requested')
    await click()
    expect(labels()).toEqual(['Currently reading'])
    expect(name(2)).not.toContain('Requested')
  })

  it('shows the label of a request with the click that sends it', async () => {
    const { mouse, info } = await open('8')
    await mouse(1, 'pointermove')
    expect(info()!.textContent).not.toContain('Requested')
    info()!.querySelector('button')!.click()
    await flushPromises()
    expect(info()!.querySelector('.label:not(.gone)')!.textContent).toBe('Requested')
  })

  it('shows them at the same height for each board', async () => {
    const { mouse, height } = await open()
    const heights = []
    for (const id of [0, 9, 20, 21]) {
      await mouse(id, 'pointermove')
      heights.push(height())
    }
    expect(heights).toEqual(['207px', '207px', '207px', '304px'])
  })

  it('never misses between two books that stand side by side', async () => {
    const { page } = await open()
    const [one, two] = page.findAll<HTMLElement>('[aria-label="Books"] li').map(({ element }) => {
      const width = parseFloat(element.style.width)
      return { left: parseFloat(element.style.translate) - width / 2, width }
    })
    expect(one!.left + one!.width).toBe(two!.left)
  })

  it('does nothing while its button is pressed', async () => {
    const { mouse, lit } = await open()
    await mouse(1, 'pointermove', { buttons: 1 })
    expect(lit()).toEqual([])
  })

  it.each([
    ['zooming', () => document.querySelector('.view')!.dispatchEvent(new WheelEvent('wheel', { deltaY: -100 }))],
    ['a new window size', () => {
      room = [500, 348]
      resize()
    }],
  ])('is forgotten after %s, as the book is somewhere else then', async (_name, change) => {
    const { mouse, lit, info } = await open()
    await mouse(1, 'pointermove')
    change()
    await flushPromises()
    expect(lit()).toEqual([])
    expect(info()).toBeNull()
  })
})

describe('taking a book off the shelf', () => {
  const isTaken = () => document.querySelector('dialog') !== null
  const at = ([clientX, clientY]: readonly [number, number]) => ({ pointerType: 'mouse', clientX, clientY })

  it('needs one click with the mouse', async () => {
    const { finger } = await open()
    await finger('pointerdown', ...second, at(second))
    expect(isTaken()).toBe(false)
    await finger('pointerup', ...second, at(second))
    expect(document.querySelector('dialog')!.getAttribute('aria-label')).toBe('Book 1 by Michael Ende')
  })

  it('needs a second tap on the same book with a finger', async () => {
    const { tap } = await open()
    await tap(...first)
    await tap(...second)
    expect(isTaken()).toBe(false)
    await tap(...second)
    expect(isTaken()).toBe(true)
  })

  it('does not happen with the tap that lets a picked book go', async () => {
    isPhone = true
    const { finger, tap } = await open()
    await finger('pointerdown', ...first)
    await wait(400)
    await finger('pointerup', ...first)
    expect(document.querySelector('.handle')).not.toBeNull()
    // The view has come closer, but the finger is still on the same book.
    await tap(...first)
    expect(document.querySelector('.handle')).toBeNull()
    expect(isTaken()).toBe(false)
  })
})

describe('the title and author of a book', () => {
  const isTaken = () => document.querySelector('dialog') !== null
  const openWithBox = async (id?: string) => {
    const opened = await open(id)
    /** On the box, or something in it. */
    const send = async (type: string, x = 100, more: PointerEventInit = {}, target: Element = opened.info()!) => {
      const init = { bubbles: true, isPrimary: true, pointerId: 1, pointerType: 'touch', clientX: x, clientY: 300, ...more }
      target.dispatchEvent(new PointerEvent(type, init))
      await flushPromises()
    }
    const tapInfo = async (target?: Element) => {
      for (const type of ['pointerdown', 'pointerup', 'click']) await send(type, 100, {}, target)
    }
    return { ...opened, send, tapInfo }
  }

  it.each([undefined, '8'])('open exactly this book with a tap after a tap on the book', async (id) => {
    const { tap, tapInfo } = await openWithBox(id)
    await tap(...second)
    expect(isTaken()).toBe(false)
    await tapInfo()
    expect(document.querySelector('dialog')!.getAttribute('aria-label')).toBe('Book 1 by Michael Ende')
  })

  it('do not open it with the click of the tap that shows them', async () => {
    const { tap, send, lit } = await openWithBox()
    await tap(...second)
    await send('click')
    expect(isTaken()).toBe(false)
    expect(lit()).toEqual([1])
  })

  it('do not open it after a swipe or with two fingers', async () => {
    const { tap, send } = await openWithBox()
    await tap(...second)
    await send('pointerdown')
    await send('pointerup', 140)
    await send('click', 140)
    await send('pointerdown')
    await send('pointerdown', 120, { pointerId: 2, isPrimary: false })
    await send('click')
    expect(isTaken()).toBe(false)
  })

  it.each([false, true])('do not open it with the button in them, on a full shelf: %s', async (isShelfFull) => {
    borrowing = { ...borrowing, isShelfFull }
    const { tap, tapInfo, info } = await openWithBox('8')
    await tap(...second)
    await tapInfo(info()!.querySelector('button')!)
    expect(isTaken()).toBe(false)
    // Other than here, browsers don't send clicks to a disabled button at all.
    if (!isShelfFull) expect(requests).toEqual(['PUT 1'])
    if (isShelfFull) return
    // The new label has moved the button away from the second tap of a double tap.
    await tapInfo()
    expect(isTaken()).toBe(false)
  })

  it('are nothing for the mouse, also after a tap', async () => {
    const { mouse, tap, send, info, lit } = await openWithBox()
    await mouse(1, 'pointermove')
    expect(info()!.classList).not.toContain('reachable')
    await tap(...first)
    expect(info()!.classList).toContain('reachable')
    await send('pointerenter', 100, { pointerType: 'mouse' })
    expect(info()!.classList).not.toContain('reachable')
    await send('pointerleave', 100, { pointerType: 'mouse' })
    await wait(350)
    expect(lit()).toEqual([0])
  })
})

describe('two quick taps', () => {
  const empty = [500, 270] as const
  const isTaken = () => document.querySelector('dialog') !== null
  async function openOnPhone(id?: string) {
    isPhone = true
    const { page, tap, ...rest } = await open(id)
    const transform = () => page.get<HTMLElement>('.content').element.style.transform
    const tapTwice = async (x: number, y: number) => {
      await tap(x, y)
      await tap(x + 5, y - 5)
      await wait(50)
    }
    return { page, tap, ...rest, transform, tapTwice }
  }

  it.each([['a book', first], ['an empty place', empty]] as const)('on %s bring the shelf closer, and two more show all of it again', async (_, [x, y]) => {
    const { transform, tapTwice, lit } = await openOnPhone()
    const before = transform()
    await tapTwice(x, y)
    expect(transform()).toContain('scale(1)')
    expect(lit()).toEqual([])
    await wait(400)
    await tapTwice(x, y)
    expect(transform()).toBe(before)
    expect(isTaken()).toBe(false)
  })

  it('also work on the shelf of a friend', async () => {
    const { transform, tapTwice } = await openOnPhone('8')
    await tapTwice(...first)
    expect(transform()).toContain('scale(1)')
  })

  it('show all of the shelf again after a held book has brought it closer', async () => {
    const { finger, transform, tapTwice } = await openOnPhone()
    const before = transform()
    await finger('pointerdown', ...first)
    await wait(400)
    await finger('pointerup', ...first)
    expect(transform()).not.toBe(before)
    await wait(400)
    // The first of them already puts the handle away and lets the view go back.
    await tapTwice(...empty)
    expect(transform()).toBe(before)
  })

  it('zoom out too if the second one is on the title and author', async () => {
    const { tap, info, transform, tapTwice } = await openOnPhone()
    const before = transform()
    await tapTwice(...first)
    await wait(400)
    await tap(...first)
    const init = { bubbles: true, isPrimary: true, pointerId: 1, pointerType: 'touch', clientX: first[0], clientY: first[1] }
    const box = info()
    if (!box) throw new Error('No book is highlighted.')
    box.dispatchEvent(new PointerEvent('pointerdown', init))
    box.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1, clientX: first[0], clientY: first[1] }))
    await wait(50)
    expect(isTaken()).toBe(false)
    expect(transform()).toBe(before)
  })

  describe('without reduced motion', () => {
    beforeEach(() => {
      // Those of jsdom count the time from another start.
      vi.stubGlobal('requestAnimationFrame', (step: FrameRequestCallback) => setTimeout(() => step(performance.now()), 16))
      vi.stubGlobal('cancelAnimationFrame', clearTimeout)
    })

    async function openMoving() {
      const opened = await openOnPhone()
      vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('coarse') }))
      const mover = opened.page.get<HTMLElement>('.mover').element
      const drawings: string[] = []
      const observer = new MutationObserver(() => drawings.push(opened.transform()))
      observer.observe(opened.page.get('.content').element, { attributeFilter: ['style'] })
      return { ...opened, mover, drawings }
    }

    it('draw the shelf only once, before it gets bigger or after it has got smaller', async () => {
      const { tapTwice, transform, mover, drawings } = await openMoving()
      const before = transform()
      await tapTwice(...empty)
      expect(drawings).toEqual([expect.stringContaining('scale(1)')])
      expect(mover.style.transform).toContain('scale(0.')
      expect(mover.classList).toContain('flying')
      await wait(400)
      expect(mover.style.transform).toBe('')
      expect(mover.classList).not.toContain('flying')
      expect(drawings).toHaveLength(1)
      await tapTwice(...empty)
      expect(mover.style.transform).toContain('scale(0.')
      expect(drawings).toHaveLength(1)
      await wait(400)
      expect(mover.style.transform).toBe('')
      expect(drawings).toEqual([drawings[0], before])
    })

    it('stop where they are when a finger comes', async () => {
      const { tapTwice, finger, transform, mover } = await openMoving()
      await tapTwice(...empty)
      await finger('pointerdown', ...first)
      const { transform: there } = mover.style
      expect(there).toContain('scale(0.')
      await wait(50)
      expect(mover.style.transform).toBe(there)
      await finger('pointerup', ...first)
      await wait(200)
      expect(mover.style.transform).toBe('')
      expect(transform()).toContain('scale(0.')
    })
  })

  it('are two single ones if they are slow or far apart', async () => {
    const { tap, lit, transform } = await openOnPhone()
    const before = transform()
    await tap(...first)
    await tap(...empty)
    await tap(...first)
    expect(lit()).toEqual([0])
    await wait(400)
    await tap(...first)
    expect(isTaken()).toBe(true)
    expect(transform()).toBe(before)
  })

  it('do not zoom with the mouse', async () => {
    const { finger, transform } = await openOnPhone()
    const before = transform()
    for (const type of ['pointerdown', 'pointerup', 'pointerdown', 'pointerup']) {
      await finger(type, ...empty, { pointerType: 'mouse' })
    }
    await wait(50)
    expect(transform()).toBe(before)
  })
})

describe('a tap', () => {
  it('highlights a book, also when the finger leaves the screen', async () => {
    const { tap, finger, lit, info } = await open()
    await tap(...first)
    await finger('pointerleave', ...first)
    expect(lit()).toEqual([0])
    expect(info()!.textContent).toContain('Book 0')
    await tap(...second)
    expect(lit()).toEqual([1])
  })

  it('beside the books takes the highlight away', async () => {
    const { tap, lit } = await open()
    await tap(...first)
    await tap(500, 270)
    expect(lit()).toEqual([])
  })

  it.each(['header', 'h1', 'main', '.page'])('on %s takes the highlight away', async (place) => {
    const { page, tap, lit } = await open()
    await tap(...first)
    await page.get(place).trigger('pointerdown')
    expect(lit()).toEqual([])
  })

  it('may tremble a little', async () => {
    const { finger, lit } = await open()
    const [x, y] = first
    await finger('pointerdown', x, y)
    await finger('pointermove', x + 3, y - 3)
    await finger('pointerup', x + 3, y - 3)
    expect(lit()).toEqual([0])
  })

  it('counts where the finger went down', async () => {
    const { finger, lit } = await open()
    // Close to the right edge of the first book. It lifts over the second one.
    const [x, y] = [10 + 78 / 2, 180]
    await finger('pointerdown', x, y)
    await finger('pointermove', x + 6, y)
    await finger('pointerup', x + 6, y)
    expect(lit()).toEqual([0])
  })

  it('is none after a swipe, even if it ends where it started', async () => {
    const { tap, finger, lit } = await open()
    const [x, y] = first
    await tap(...second)
    await finger('pointerdown', x, y)
    await finger('pointermove', x + 40, y)
    expect(lit()).toEqual([])
    await finger('pointermove', x, y)
    await finger('pointerup', x, y)
    expect(lit()).toEqual([])
  })

  it('is none with two fingers or when the browser takes over', async () => {
    const { finger, lit } = await open()
    const other = { pointerId: 2, isPrimary: false }
    await finger('pointerdown', ...first)
    await finger('pointerdown', ...second, other)
    await finger('pointerup', ...second, other)
    await finger('pointerup', ...first)
    expect(lit()).toEqual([])
    await finger('pointerdown', ...first)
    await finger('pointercancel', ...first)
    expect(lit()).toEqual([])
  })
})

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

describe('the places of the books', () => {
  it('are found and saved if they have none yet', async () => {
    await open()
    expect(saved).toHaveLength(1)
    expect(saved[0]).toHaveLength(22)
    expect(saved[0]![21]).toMatchObject({ id: 21, x: 57, angle: 0 })
  })

  it('are saved one after the other, with the newest last', async () => {
    let finish = () => {}
    answer = () => new Promise((resolve) => (finish = () => resolve(new Response(null, { status: 204 }))))
    const { page } = await open()
    const book = page.findAll('[aria-label="Books"] button')[21]!
    await book.trigger('keydown', { key: 'ArrowRight' })
    await book.trigger('keydown', { key: 'ArrowRight' })
    expect(saved).toHaveLength(1)
    finish()
    await flushPromises()
    expect(saved).toHaveLength(2)
    expect(saved[1]).toEqual([expect.objectContaining({ id: 21, x: 81 })])
  })

  it('are saved again if it did not work, and a message says so until then', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout'] })
    answer = async () => new Response('{}', { status: 503 })
    const { page } = await open()
    expect(page.get('.note').text()).toContain('aren’t saved yet')
    answer = async () => new Response(null, { status: 204 })
    await vi.advanceTimersByTimeAsync(5000)
    vi.useRealTimers()
    await flushPromises()
    expect(saved).toHaveLength(2)
    expect(saved[1]).toEqual(saved[0])
    expect(page.get('.note').text()).toBe('')
  })
})

describe('moving a book', () => {
  const button = (name: string) =>
    [...document.querySelectorAll('button')].find((button) => button.textContent!.trim() === name)
  const handle = () => document.querySelector('.handle')
  // In the middle of the last book, and in the air above an empty place on the third board.
  const last = [10 + 57 / 2, 100 + 310 / 2] as const
  const target = [250, 100 + 480 / 2] as const

  async function openForMouse() {
    const { page, finger, ...rest } = await open()
    const mouse = (type: string, [x, y]: readonly [number, number]) => finger(type, x, y, { pointerType: 'mouse' })
    return { page, finger, ...rest, mouse, transform: () => page.get<HTMLElement>('.content').element.style.transform }
  }

  it('works with the mouse, and shows where it will land', async () => {
    const { page, mouse } = await openForMouse()
    await mouse('pointerdown', last)
    await mouse('pointermove', target)
    expect(page.find('.landing').exists()).toBe(true)
    expect(saved).toHaveLength(1)
    await mouse('pointerup', target)
    expect(page.find('.landing').exists()).toBe(false)
    expect(saved[1]).toEqual([{ id: 21, x: 480, y: 579 - 152 / 2, angle: 0 }])
    expect(handle()).not.toBeNull()
  })

  it('follows the pointer once per frame, and lands where the pointer was last', async () => {
    const { page, mouse } = await openForMouse()
    const translate = () => page.get<HTMLElement>('.carried').element.style.translate
    const landing = () => page.get<HTMLElement>('.landing').element.style.translate
    await mouse('pointerdown', last)
    await mouse('pointermove', [target[0] + 100, target[1]])
    const before = [translate(), landing()]
    await mouse('pointermove', [target[0] + 50, target[1]])
    await mouse('pointermove', [target[0] + 20, target[1]])
    expect([translate(), landing()]).toEqual(before)
    await nextFrame()
    expect(translate()).not.toBe(before[0])
    expect(landing()).not.toBe(before[1])
    await mouse('pointermove', target)
    await mouse('pointerup', target)
    expect(saved[1]).toEqual([{ id: 21, x: 480, y: 579 - 152 / 2, angle: 0 }])
  })

  it('is taken back with Esc, and a click beside the books puts the handle away', async () => {
    const { page, mouse } = await openForMouse()
    await mouse('pointerdown', last)
    await mouse('pointermove', target)
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    await mouse('pointerup', target)
    expect(page.find('.landing').exists()).toBe(false)
    expect(saved).toHaveLength(1)
    expect(handle()).not.toBeNull()
    await mouse('pointerdown', target)
    await mouse('pointerup', target)
    expect(handle()).toBeNull()
  })

  it('moves the view instead when the mouse is pressed beside the books', async () => {
    const { page, mouse, transform } = await openForMouse()
    page.get('.view').element.dispatchEvent(new WheelEvent('wheel', { deltaY: -200, clientX: 250, clientY: 340 }))
    await flushPromises()
    const before = transform()
    await mouse('pointerdown', target)
    await mouse('pointermove', [target[0] - 30, target[1]])
    await mouse('pointerup', [target[0] - 30, target[1]])
    expect(transform()).not.toBe(before)
    expect(saved).toHaveLength(1)
  })

  it('moves the drawing of the shelf on phones, and draws it again when it would get blurry and at the end', async () => {
    isPhone = true
    const { page, finger, transform } = await openForMouse()
    const moved = () => page.get<HTMLElement>('.mover').element.style.transform
    const scale = (text: string) => Number(/scale\((.+)\)/.exec(text)?.[1] ?? 1)
    const second = { pointerId: 2, isPrimary: false }
    await finger('pointerdown', 200, 340)
    await finger('pointerdown', 300, 340, second)
    await finger('pointermove', 310, 340, second)
    const drawn = transform()
    expect(moved()).toContain('scale(1)')
    await finger('pointermove', 340, 340, second)
    expect(transform()).toBe(drawn)
    expect(scale(moved())).toBeCloseTo(140 / 110)
    await finger('pointermove', 380, 340, second)
    expect(scale(moved())).toBe(1)
    expect(scale(transform()) / scale(drawn)).toBeCloseTo(180 / 110)
    await finger('pointermove', 400, 340, second)
    await wait(200)
    expect(moved()).toBe('')
    expect(scale(transform()) / scale(drawn)).toBeCloseTo(200 / 110)
  })

  it('needs a finger to hold the book, which brings the shelf closer until a tap beside it', async () => {
    isPhone = true
    const { page, finger, transform, tap } = await openForMouse()
    const before = transform()
    await finger('pointerdown', ...last)
    await wait(400)
    await flushPromises()
    expect(transform()).toContain('scale(0.8)')
    await finger('pointerup', ...last)
    expect(page.findAll('.picked')).toHaveLength(1)
    await tap(400, 330)
    await wait(50)
    expect(page.findAll('.picked')).toHaveLength(0)
    expect(transform()).toBe(before)
    expect(saved).toHaveLength(1)
  })

  it('lays a book down and stands it up with the button', async () => {
    const { mouse } = await openForMouse()
    await mouse('pointerdown', last)
    await mouse('pointermove', target)
    await mouse('pointerup', target)
    button('Lay down')!.click()
    await flushPromises()
    expect(saved[2]).toEqual([{ id: 21, x: 480, y: 579 - 23, angle: 90 }])
    button('Stand up')!.click()
    await flushPromises()
    expect(saved[3]).toEqual([{ id: 21, x: 480, y: 579 - 76, angle: 0 }])
  })

  it('tilts a book with the handle, and it falls after it is let go', async () => {
    const { mouse, page } = await openForMouse()
    await mouse('pointerdown', last)
    await mouse('pointermove', target)
    await mouse('pointerup', target)
    const { left, top } = (handle() as HTMLElement).style
    const [x, y] = [parseFloat(left), parseFloat(top)]
    const send = (type: string, dx: number) =>
      handle()!.dispatchEvent(new PointerEvent(type, { bubbles: true, isPrimary: true, clientX: x + dx, clientY: y }))
    send('pointerdown', 0)
    send('pointermove', 50)
    await nextFrame()
    const angle = parseFloat(page.get<HTMLElement>('.picked').element.style.rotate)
    expect(angle).toBeGreaterThan(20)
    expect(angle).toBeLessThan(60)
    expect(saved).toHaveLength(2)
    send('pointerup', 50)
    await flushPromises()
    expect(saved[2]).toEqual([expect.objectContaining({ id: 21, angle: 90 })])
  })
})

describe('the search', () => {
  const all = Array.from({ length: 22 }, (_, id) => id)

  async function openSearch() {
    const { page, ...rest } = await open()
    const input = page.get<HTMLInputElement>('input[name="search"]')
    const items = () => page.findAll('[aria-label="Books"] li')
    const having = (name: string) => items().flatMap((item, id) => (item.classes(name) ? [id] : []))
    return {
      page,
      ...rest,
      input,
      found: () => having('found'),
      missed: () => having('missed'),
      note: () => page.get('.note').text(),
      transform: () => page.get<HTMLElement>('.content').element.style.transform,
    }
  }

  it('highlights the books that match and darkens all others until the text is gone', async () => {
    const { input, found, missed } = await openSearch()
    expect([found(), missed()]).toEqual([[], []])
    await input.setValue('ENDE book 21')
    expect(found()).toEqual([21])
    expect(missed()).toEqual(all.slice(0, 21))
    await input.setValue(' ')
    expect([found(), missed()]).toEqual([[], []])
  })

  it('says when nothing matches', async () => {
    const { input, missed, note } = await openSearch()
    await input.setValue('Tolkien')
    expect(note()).toBe('No matching books')
    expect(missed()).toEqual(all)
    await input.setValue('')
    expect(note()).toBe('')
  })

  it('ends with Esc in the field', async () => {
    const { input, missed } = await openSearch()
    await input.setValue('21')
    await input.trigger('keydown', { key: 'Escape' })
    expect(input.element.value).toBe('')
    expect(missed()).toEqual([])
  })

  it('takes the highlight of a book away', async () => {
    const { input, tap, lit } = await openSearch()
    await tap(...first)
    expect(lit()).toEqual([0])
    await input.setValue('21')
    expect(lit()).toEqual([])
  })

  it('moves the view to a match only if none is visible', async () => {
    const { page, input, transform } = await openSearch()
    // Close to the first book, which stays visible.
    for (let i = 0; i < 8; i++) {
      page.get('.view').element.dispatchEvent(new WheelEvent('wheel', { deltaY: -200, clientX: first[0], clientY: 168 }))
    }
    await flushPromises()
    const before = transform()
    await input.setValue('ende')
    await wait(50)
    expect(transform()).toBe(before)
    await input.setValue('book 20')
    await wait(50)
    expect(transform()).not.toBe(before)
  })
})

describe('the title row', () => {
  it.each([
    [undefined, 'Your'],
    ['8', 'Anna’s'],
  ])('has the search field, then the list and then the top 5', async (id, whose) => {
    const { page } = await open(id)
    const order = page.findAll('.find input, .find button').map((element) => element.attributes('aria-label'))
    expect(order).toEqual(['Search title or author', `${whose} books as a list`, `${whose} top 5 books`])
  })
})

describe('the number of books', () => {
  const fill = (count: number) => {
    stored = Array.from({ length: count }, (_, id) => ({ ...books[0]!, id, pages: 1 }))
  }
  const plus = '[aria-label="Add a book"]'

  it('is next to the title', async () => {
    const { page } = await open()
    expect(page.get('.count').text()).toContain('22 / 50')
  })

  it('lets the user add a book as long as there is space', async () => {
    fill(49)
    const { page } = await open()
    await page.get(plus).trigger('click')
    expect(page.find('dialog').exists()).toBe(true)
    expect(page.find('.full').exists()).toBe(false)
  })

  it.each([50, 51])('still opens the window with %i books, as the wishlist has space', async (count) => {
    fill(count)
    const { page } = await open()
    expect(page.get('.count').text()).toContain(`${count} / 50`)
    await page.get(plus).trigger('click')
    const adding = page.getComponent(AddBookOverlay)
    expect(adding.props('isShelfFull')).toBe(true)
    adding.vm.$emit('wished', wish)
    await flushPromises()
    expect(titles(page)).toEqual(['Wishlist'])
  })
})

const titles = (page: Awaited<ReturnType<typeof open>>['page']) => page.findAll('dialog h2').map((title) => title.text())

/** The own one. */
async function openWishlist(page: Awaited<ReturnType<typeof open>>['page']) {
  await page.get('.menu > button').trigger('click')
  await page.findAll('.menu li button').find((button) => button.text() === 'Wishlist')!.trigger('click')
  await flushPromises()
}
async function shelve(page: Awaited<ReturnType<typeof open>>['page'], title: string) {
  await page.get(`[aria-label="More for “${title}”"]`).trigger('click')
  await page.findAll('dialog button').find((button) => button.text() === 'Add to shelf')!.trigger('click')
  await flushPromises()
}

describe('the wishlist', () => {
  it('stays open, and all books from it have a frame until the first click after it was closed', async () => {
    const { page, tap } = await open()
    await openWishlist(page)
    expect(titles(page)).toEqual(['Wishlist'])
    const framed = () => page.getComponent(ShelfBooks).props('added')
    const press = (place: string) => {
      const { element } = page.get(place)
      for (const type of ['pointerdown', 'pointerup']) {
        element.dispatchEvent(new PointerEvent(type, { bubbles: true, isPrimary: true }))
      }
      element.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }))
      return flushPromises()
    }
    await shelve(page, 'Emma')
    await press('dialog h2')
    await shelve(page, 'Faust')
    expect(titles(page)).toEqual(['Wishlist'])
    expect(page.get('.count').text()).toContain('24 / 50')
    await press('dialog [aria-label="Close"]')
    expect(titles(page)).toEqual([])
    expect(framed()).toEqual([98, 97])
    expect(page.findAll('.new')).toHaveLength(2)
    await tap(500, 270)
    expect(framed()).toEqual([])
    expect(page.findAll('.new')).toHaveLength(0)
  })

  it('of the user stays open on the shelf of a friend, and the own shelf shows the new books later', async () => {
    const { page } = await open('8')
    await page.get('[aria-label="Add a book"]').trigger('click')
    page.getComponent(AddBookOverlay).vm.$emit('wished', wish)
    await flushPromises()
    await shelve(page, 'Emma')
    await shelve(page, 'Faust')
    expect(titles(page)).toEqual(['Wishlist'])
    expect(page.findAll('[aria-label="Books"] li')).toHaveLength(22)
    page.unmount()
    stored = [...books, { ...books[0]!, id: 98 }, { ...books[0]!, id: 97 }]
    const own = await open()
    expect(own.page.getComponent(ShelfBooks).props('added')).toEqual([98, 97])
    own.page.unmount()
    expect((await open()).page.getComponent(ShelfBooks).props('added')).toEqual([])
  })

  it.each(['wishlist', 'plus'])('shows a book on the shelf even if the window (%s) was closed before it arrived', async (from) => {
    let arrive!: () => void
    slow = new Promise((resolve) => (arrive = resolve))
    const { page } = await open()
    if (from === 'wishlist') {
      await openWishlist(page)
      await shelve(page, 'Emma')
    } else {
      await page.get('[aria-label="Add a book"]').trigger('click')
      await page.findAll('dialog button').find((button) => button.text() === 'Type it in')!.trigger('click')
      await page.get('[name="title"]').setValue('Emma')
      await page.get('[name="author"]').setValue('Jane Austen')
      await page.get('form.book').trigger('submit')
    }
    await page.get('dialog [aria-label="Close"]').trigger('click')
    // Whatever the user does in the meantime stays as it is.
    await page.get('input[type="search"], .search input').setValue('book 1')
    arrive()
    await flushPromises()
    expect(titles(page)).toEqual([])
    expect(page.getComponent(ShelfBooks).props('added')).toEqual([from === 'wishlist' ? 98 : 99])
    expect(page.get('.count').text()).toContain('23 / 50')
    expect(page.get<HTMLInputElement>('.search input').element.value).toBe('book 1')
  })

  it('of a friend opens with the button next to their name, and the own one after adding a book', async () => {
    const { page } = await open('8')
    await page.get('[aria-label="Anna’s wishlist"]').trigger('click')
    await flushPromises()
    expect(titles(page)).toEqual(['Anna’s wishlist'])
    expect(page.findAll('li .dots')).toHaveLength(0)
    await page.get('[aria-label="Close"]').trigger('click')
    await page.get('[aria-label="Add a book"]').trigger('click')
    const adding = page.getComponent(AddBookOverlay)
    // Only the backend knows.
    expect(adding.props('isShelfFull')).toBe(false)
    adding.vm.$emit('wished', wish)
    await flushPromises()
    expect(titles(page)).toEqual(['Wishlist'])
    expect(page.findAll('li .dots')).toHaveLength(2)
  })
})

describe('the frame of a new book', () => {
  const added = { ...books[0]!, id: 99, title: 'Momo' } as unknown as Book
  async function openWithNew() {
    const shelf = await open()
    await shelf.page.get('[aria-label="Add a book"]').trigger('click')
    shelf.page.getComponent(AddBookOverlay).vm.$emit('added', added)
    await flushPromises()
    const framed = () => shelf.page.findAll('.new').length
    expect(framed()).toBe(1)
    const click = async (place: string) => {
      const { element } = shelf.page.get(place)
      element.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, isPrimary: true }))
      element.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, isPrimary: true }))
      await flushPromises()
    }
    return { ...shelf, framed, click }
  }

  it.each(['h1', 'header', '.search input', '.menu > button'])('goes away with a click on %s', async (place) => {
    const { page, framed, click } = await openWithNew()
    await click(place)
    expect(framed()).toBe(0)
    // Nothing is read out again.
    expect(page.get('main .hidden[role="status"]').text()).toBe('“Momo” is on your shelf now.')
  })

  it.each([['a book', first], ['an empty place', [500, 270]]] as const)('goes away with a tap on %s', async (_, [x, y]) => {
    const { tap, framed } = await openWithNew()
    await tap(x, y)
    expect(framed()).toBe(0)
  })

  it('goes away when a book is opened with the keyboard', async () => {
    const { page, framed } = await openWithNew()
    await page.get('[aria-label="Books"] button').trigger('click')
    expect(framed()).toBe(0)
  })

  it('goes away when a book is carried', async () => {
    const { finger, framed } = await openWithNew()
    await finger('pointerdown', ...first)
    await wait(400)
    expect(framed()).toBe(0)
  })

  it('stays while the user moves the view or zooms', async () => {
    const { page, finger, framed } = await openWithNew()
    const view = page.get('.view').element
    // The mouse also clicks at the end.
    await finger('pointerdown', 500, 270, { pointerType: 'mouse' })
    await finger('pointermove', 400, 270, { pointerType: 'mouse' })
    await finger('pointerup', 400, 270, { pointerType: 'mouse' })
    view.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }))
    await finger('pointerdown', 500, 270)
    await finger('pointerdown', 400, 270, { pointerId: 2, isPrimary: false })
    await finger('pointermove', 300, 270, { pointerId: 2, isPrimary: false })
    await finger('pointerup', 300, 270, { pointerId: 2, isPrimary: false })
    await finger('pointerup', 500, 270)
    view.dispatchEvent(new WheelEvent('wheel', { bubbles: true, deltaY: -100 }))
    await flushPromises()
    expect(framed()).toBe(1)
  })

  it('stays if the book has only appeared during the click', async () => {
    const { page, finger, tap } = await open()
    await page.get('[aria-label="Add a book"]').trigger('click')
    const addLate = page.getComponent(AddBookOverlay).props('addLate')!
    await page.get('dialog [aria-label="Close"]').trigger('click')
    await finger('pointerdown', 500, 270)
    addLate(added)
    await finger('pointerup', 500, 270)
    expect(page.findAll('.new')).toHaveLength(1)
    await tap(500, 270)
    expect(page.findAll('.new')).toHaveLength(0)
  })
})

describe('the shelf of a friend', () => {
  const items = () => [...document.querySelectorAll('[aria-label="Books"] li')]
  it('has their name, and shows books without a place without saving one', async () => {
    const { page } = await open('8')
    expect(page.get('h1').text()).toBe('Anna’s shelf')
    expect(page.get('.friend .picture').text()).toBe('A')
    expect(page.find('.count').exists()).toBe(false)
    expect(items()).toHaveLength(22)
    expect(saved).toEqual([])
  })

  it('can be searched, but not changed with the mouse, the fingers or the keyboard', async () => {
    const { page, finger } = await open('8')
    const places = () => items().map((item) => item.getAttribute('style'))
    const before = places()
    const book = [10 + 57 / 2, 100 + 310 / 2] as const
    for (const pointerType of ['mouse', 'touch']) {
      await finger('pointerdown', ...book, { pointerType })
      await wait(400)
      await finger('pointermove', 250, 340, { pointerType })
      await finger('pointerup', 250, 340, { pointerType })
    }
    for (const key of ['ArrowRight', 'ArrowDown']) items()[0]!.dispatchEvent(new KeyboardEvent('keydown', { key }))
    await flushPromises()
    expect(places()).toEqual(before)
    expect(page.find('.handle').exists()).toBe(false)
    expect(document.body.textContent).not.toContain('Lay down')
    expect(saved).toEqual([])

    await page.get('input').setValue('book 21')
    expect(items().filter((item) => item.classList.contains('found'))).toHaveLength(1)
  })
})

describe('borrowing a book of a friend', () => {
  beforeEach(letTimePass)
  const requestButton = () => document.querySelector<HTMLButtonElement>('.info button')
  const text = () => requestButton()?.textContent!.trim()
  const click = async () => {
    requestButton()!.click()
    await flushPromises()
  }

  it('is possible with a button next to the title, which only some books have', async () => {
    const { mouse, info } = await open('8')
    await mouse(0, 'pointermove')
    expect(info()!.textContent).toContain('Book 0')
    expect(requestButton()).toBeNull()
    await mouse(1, 'pointermove')
    expect(text()).toBe('Request to borrow')
    await click()
    expect(text()).toBe('Take back request')
    // The second click of a double click.
    await click()
    expect(requests).toEqual(['PUT 1'])
    await wait(520)
    await click()
    expect(text()).toBe('Request to borrow')
    expect(requests).toEqual(['PUT 1', 'DELETE 1'])
  })

  it('is not possible on the own shelf', async () => {
    const { mouse, info } = await open()
    await mouse(1, 'pointermove')
    expect(info()).not.toBeNull()
    expect(requestButton()).toBeNull()
  })

  it('leaves the mouse the time to get to the button, and the box stays while it is there', async () => {
    const { mouse, info, lit, page } = await open('8')
    const box = async (type: string) => {
      info()!.dispatchEvent(new PointerEvent(type, { pointerType: 'mouse' }))
      await page.vm.$nextTick()
    }
    await mouse(1, 'pointermove')
    await mouse(1, 'pointerleave')
    expect(lit()).toEqual([1])
    await box('pointerenter')
    await wait(350)
    expect(lit()).toEqual([1])
    await box('pointerleave')
    await wait(350)
    expect(lit()).toEqual([])
    // A book without a button has nothing to go to, and another book takes over at once.
    await mouse(0, 'pointermove')
    await mouse(0, 'pointerleave')
    expect(lit()).toEqual([])
    await mouse(1, 'pointermove')
    await mouse(1, 'pointerleave')
    await mouse(2, 'pointermove')
    await wait(350)
    expect(lit()).toEqual([2])
  })

  it('stays with its book when the mouse crosses another one on the way, unless it stops there', async () => {
    // Every box is at -6 to 576 and 92 to 440 here.
    const { mouse, lit } = await open('8')
    const at = (id: number, clientX: number, clientY: number) => mouse(id, 'pointermove', { clientX, clientY })
    await at(1, 100, 20)
    await mouse(1, 'pointerleave', { clientX: 100, clientY: 36 })
    await at(2, 104, 38)
    await at(2, 106, 60)
    expect(lit()).toEqual([1])
    await mouse(2, 'pointerleave', { clientX: 106, clientY: 80 })
    await wait(200)
    expect(lit()).toEqual([1])
    await wait(150)
    expect(lit()).toEqual([])
    await at(1, 100, 20)
    await mouse(1, 'pointerleave', { clientX: 100, clientY: 36 })
    await at(2, 104, 40)
    await wait(350)
    expect(lit()).toEqual([2])
    // Not on the way.
    await mouse(2, 'pointerleave', { clientX: 104, clientY: 38 })
    await at(1, 160, 20)
    expect(lit()).toEqual([1])
  })

  it('works with a finger, and the second tap still opens the book', async () => {
    const { tap, page } = await open('8')
    await tap(...second)
    await click()
    expect(requests).toEqual(['PUT 1'])
    expect(document.querySelector('dialog.stage')).toBeNull()
    await tap(...second)
    expect(document.querySelector('dialog.stage')).not.toBeNull()
    page.unmount()
  })

  it('works with the keyboard, where the button comes right after its book', async () => {
    const { info } = await open('8')
    const books = [...document.querySelectorAll<HTMLElement>('[aria-label="Books"] button')]
    const press = async (key: string, shiftKey = false) => {
      const event = new KeyboardEvent('keydown', { key, shiftKey, bubbles: true, cancelable: true })
      document.activeElement!.dispatchEvent(event)
      await flushPromises()
      return event.defaultPrevented
    }
    // jsdom does not know which focus comes from the keyboard.
    const { matches } = Element.prototype
    vi.spyOn(Element.prototype, 'matches').mockImplementation(function (this: Element, selector) {
      return selector === ':focus-visible' || matches.call(this, selector)
    })
    books[1]!.focus()
    await flushPromises()
    expect(await press('Tab')).toBe(true)
    expect(document.activeElement).toBe(requestButton())
    expect(info()).not.toBeNull()
    // Back to the book.
    expect(await press('Tab', true)).toBe(true)
    expect(document.activeElement).toBe(books[1])
    // On to the next one, which the browser does itself.
    await press('Tab')
    expect(await press('Tab')).toBe(false)
    expect(document.activeElement).toBe(books[1])
    await press('Tab')
    await press('Escape')
    expect(document.activeElement).toBe(books[1])
    // A book without a button.
    books[0]!.focus()
    await flushPromises()
    expect(await press('Tab')).toBe(false)
  })

  it('is blocked by a full shelf, but a request can still be taken back', async () => {
    borrowing = { available: [1, 2], asked: [2], isShelfFull: true }
    const { mouse, info } = await open('8')
    await mouse(1, 'pointermove')
    expect(requestButton()!.disabled).toBe(true)
    expect(info()!.querySelector('[role="alert"]')!.textContent).toBe('Your shelf is full.')
    await mouse(2, 'pointermove', { clientX: 100 })
    expect(text()).toBe('Take back request')
    expect(info()!.querySelector('[role="alert"]')).toBeNull()
    await click()
    expect(requests).toEqual(['DELETE 2'])
    expect(requestButton()!.disabled).toBe(true)
  })

  it('says what the backend knows better', async () => {
    const { mouse, info } = await open('8')
    const refuse = (form: string) => (requestAnswer = () => Response.json({ errors: { form } }, { status: 409 }))
    await mouse(1, 'pointermove')
    refuse('This book can’t be borrowed right now.')
    await click()
    expect(info()!.querySelector('[role="alert"]')!.textContent).toBe('This book can’t be borrowed right now.')
    expect(text()).toBe('Request to borrow')
    refuse('Your shelf is full.')
    await click()
    // From now on, this counts for all books.
    await mouse(2, 'pointermove')
    expect(requestButton()!.disabled).toBe(true)
    expect(info()!.textContent).toContain('Your shelf is full.')
  })

  it('also counts when the box is gone before the answer is here', async () => {
    let finish = (_response: Response) => {}
    requestAnswer = () => new Promise((resolve) => (finish = resolve))
    const { mouse } = await open('8')
    await mouse(1, 'pointermove')
    await click()
    await mouse(0, 'pointermove')
    finish(new Response(null, { status: 204 }))
    await flushPromises()
    await mouse(1, 'pointermove')
    expect(text()).toBe('Take back request')
  })
})
