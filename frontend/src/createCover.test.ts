// The page on which users make a cover, the ways to it and back, and the covers on the books. Without animations, as if
// the user had asked for less motion.
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, RouterView } from 'vue-router'
import type { Book } from '../../shared/books.ts'
import { emptyDesign, type Design } from '../../shared/designs.ts'
import { plainShelf } from '../../shared/shelf.ts'
import type { OwnCover } from '../../shared/shop.ts'
import { letTimePass } from './components/testClock.ts'
import { addDialogs } from './components/testDialog.ts'
import { collection } from './covers.ts'
import type { MakingEvents } from './making/making.ts'
import { waitingBook } from './makingCovers.ts'
import { createAppRouter } from './router.ts'
import { user } from './session.ts'

enableAutoUnmount(afterEach)

/** The animation, which needs a graphics card. Without `plays`, it fails like in a browser without WebGL. */
const animation = vi.hoisted(() => ({
  plays: false,
  made: [] as { design: unknown; book: unknown }[],
  events: undefined as MakingEvents | undefined,
  calls: [] as string[],
}))
vi.mock('./making/making.ts', () => ({
  async makeBook(_canvas: HTMLCanvasElement, design: unknown, book: unknown, events: MakingEvents) {
    if (!animation.plays) throw new Error('No WebGL')
    animation.made.push(JSON.parse(JSON.stringify({ design, book })))
    animation.events = events
    events.step('Cutting the boards')
    events.ready(false)
    return {
      skip: () => (animation.calls.push('skip'), events.step(''), events.ready(true)),
      again: () => (animation.calls.push('again'), events.ready(false)),
      stop: () => void animation.calls.push('stop'),
    }
  },
}))

const book = (id: number, more: Partial<Book> = {}): Book => ({
  id,
  title: `Book ${id}`,
  author: 'Michael Ende',
  isbn: null,
  pages: 200,
  googleId: null,
  owned: true,
  reading: null,
  timesRead: 0,
  rating: null,
  comment: '',
  coverUrl: null,
  coverSize: null,
  spineColor: '#7A5BD0',
  textColor: '#FFFFFF',
  height: 140,
  pose: { x: 100 + 32 * id, y: 121, angle: 0 },
  ...more,
})
const red: Design = {
  ...emptyDesign(),
  front: { base: '#112233', items: [{ id: 'fish', a: '#445566', b: '#FFFFFF', x: 80, y: 180, s: 1, r: 0 }] },
  spine: { base: '#AA0000', items: [] },
  font: 'bangers',
}
const draftKey = 'shelved-cover-7'
const draft = (id = 7): Design | null => JSON.parse(localStorage.getItem(`shelved-cover-${id}`) ?? 'null')

let state: { coins: number; books: Book[]; covers: OwnCover[] }
let sent: [method: string, path: string, body: any][]
/** Takes the place of the next answer to something that is sent. */
let instead: (() => Response | Promise<Response>) | undefined

/** What the backend does. */
function answer(method: string, path: string, body: any): Response {
  if (path === '/api/covers/designs') {
    const cover = { id: 10 + state.covers.length, design: body.design, book: null }
    state.covers.unshift(cover)
    state.coins -= 2500
    return Response.json({ cover, coins: state.coins }, { status: 201 })
  }
  const own = state.covers.find(({ id }) => id === body?.cover)
  const cover = own && { ...own, book: undefined }
  const id = Number(/^\/api\/books\/(\d+)\/cover$/.exec(path)?.[1])
  if (!id) return new Response(null, { status: 204 })
  const changed = { ...state.books.find((book) => book.id === id)!, cover }
  state.books = state.books.map((book) => (book.id === id ? changed : book))
  return Response.json(changed)
}

beforeEach(() => {
  addDialogs()
  letTimePass()
  // It says why there is no animation.
  vi.spyOn(console, 'error').mockImplementation(() => {})
  localStorage.clear()
  state = { coins: 12_500, books: [book(1), book(2)], covers: [] }
  sent = []
  instead = undefined
  Object.assign(animation, { plays: false, made: [], events: undefined, calls: [] })
  user.value = { id: 7, username: 'Mira', isAdmin: false, picture: null, bookLanguage: 'en' }
  vi.stubGlobal('fetch', async (path: string, { method = 'GET', body }: RequestInit = {}) => {
    if (path.endsWith('/entries')) return Response.json({ quotes: [], notes: [] })
    if (path.endsWith('/ratings')) return Response.json([])
    if (path === '/api/books/1/google') {
      const summary = [{ text: 'About <b>' }, { text: 'time', bold: true }]
      return Response.json({ googleId: 'abc', summary, summaryId: 'edition' })
    }
    if (path.endsWith('/google')) return new Response('', { status: 500 })
    if (path === '/api/me/coins') return Response.json({ coins: state.coins })
    if (path.startsWith('/api/wheel?')) return Response.json({ wait: 9_000_000, respins: 0 })
    if (method === 'GET') {
      if (path === '/api/books') return Response.json({ books: state.books, shelf: { ...plainShelf, owned: [] } })
      return Response.json(path === '/api/covers' ? state.covers : { count: 0 })
    }
    const fields = body && JSON.parse(body as string)
    if (path.endsWith('/poses')) return new Response(null, { status: 204 })
    sent.push([method, path, fields])
    const other = instead
    instead = undefined
    return other ? other() : answer(method, path, fields)
  })
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('reduced-motion') }))
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(private callback: () => void) {}
      observe = () => this.callback()
      disconnect() {}
    },
  )
  URL.createObjectURL = () => 'blob:drawing'
  // jsdom has no pointers that stay with an element.
  Element.prototype.setPointerCapture = () => {}
  const sizeOf = (element: HTMLElement) => (element.classList.contains('area') ? [1146, 698] : [1100, 664])
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(function (this: HTMLElement) {
    return sizeOf(this)[0]!
  })
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (this: HTMLElement) {
    return sizeOf(this)[1]!
  })
})
afterEach(() => {
  user.value = null
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

/** The page and the code that draws the covers are loaded in between. */
const settle = async () => {
  await flushPromises()
  await Promise.all([import('./CreateCoverPage.vue'), import('./designs/drawing.ts'), import('./making/making.ts')])
  await flushPromises()
}
async function open(address = '/create-cover') {
  const router = createAppRouter(createMemoryHistory())
  await router.push(address)
  mount(RouterView, { attachTo: document.body, global: { plugins: [router] } })
  await settle()
  return router
}
const all = <T extends Element = HTMLElement>(selector: string) => [...document.querySelectorAll<T>(selector)]
const one = <T extends Element = HTMLElement>(selector: string) => document.querySelector<T>(selector)
const textOf = (element: Element | null | undefined) => element?.textContent!.replace(/\s+/g, ' ').trim()
const button = (text: string) =>
  all<HTMLButtonElement>('button')
    .reverse()
    .find((button) => textOf(button) === text || button.getAttribute('aria-label') === text)
const click = async (text: string) => {
  expect(button(text), text).toBeDefined()
  button(text)!.click()
  await settle()
}
/** With an empty cover, of which the front is picked. */
const openFront = async () => {
  await open()
  await click('Front 0/5')
}
const makeIt = 'Make this cover 2,500 coins'
const createIt = 'Create cover 2,500 coins'
const press = async (key: string, more: KeyboardEventInit = {}) => {
  one('.flat')!.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...more }))
  await flushPromises()
}
const release = async () => {
  one('.flat')!.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true }))
  await flushPromises()
}
/** Without the outlines, which are the same texts below the letters. */
const labelOn = (part: string) =>
  all(`[data-part="${part}"] text`).filter((text) => !text.closest('g[stroke]')).map(textOf).join(' ')

describe('the page', () => {
  it('starts with an empty cover, also without a book', async () => {
    await open()
    expect(textOf(one('h1'))).toBe('Create a cover')
    expect(draft()).toBeNull()
    expect(all('.tabs button').map(textOf)).toEqual(['Back 0/5', 'Spine 0/5', 'Front 0/5'])
    expect(labelOn('front')).toBe('Title Author')
    expect(button('Undo')!.disabled).toBe(true)
    expect(all('.shapes button')).toHaveLength(50)
    expect(textOf(one('.balance'))).toBe('You have 12,500 coins')
  })

  it('begins with the back, the part on the left', async () => {
    localStorage.setItem(draftKey, JSON.stringify(red))
    await open()
    expect(all('.tabs [aria-pressed="true"]').map(textOf)).toEqual(['Back 0/5'])
    expect(all('[data-part]').map(({ dataset }) => dataset.part)).toEqual(['back', 'spine', 'front'])
    expect(one('.current')!.closest<HTMLElement>('[data-part]')!.dataset.part).toBe('back')
    await click('Add fish')
    expect(draft()!.back.items).toHaveLength(1)
    expect(draft()!.front).toEqual(red.front)
  })

  it('is only there with a login', async () => {
    user.value = null
    const fetched = fetch
    vi.stubGlobal('fetch', async (path: string, options?: RequestInit) =>
      path === '/api/me' ? new Response(null, { status: 401 }) : fetched(path, options),
    )
    const router = await open()
    expect(router.currentRoute.value.path).toBe('/login')
  })

  it('shows the title, the author and the summary of the book, none of it as HTML', async () => {
    state.books = [book(1, { title: '<img src=x>' })]
    await open('/create-cover?book=1')
    expect(labelOn('front')).toBe('<img src=x> Michael Ende')
    expect(labelOn('spine')).toBe('<img src=x>')
    expect(labelOn('back')).toBe('About <b>time Google Books')
    expect(one('.flat img, .flat b')).toBeNull()
    expect(one('.flat a')!.getAttribute('href')).toBe('https://books.google.com/books?id=edition')
    expect(one('.flat image')!.getAttribute('href')).toBe('/powered-by-google.png')
  })

  it('says when the book is gone, and works without it', async () => {
    await open('/create-cover?book=5')
    expect(textOf(one('.problem'))).toContain('no longer on your shelf')
    await click(makeIt)
    expect(button('Put it on the book')).toBeUndefined()
    expect(textOf(one('dialog'))).toContain('choose “Change cover”')
    await click('Done')
    expect(textOf(one('h1'))).toContain('Your shelf')
  })

  it('has room for five shapes on each part', async () => {
    await openFront()
    for (let i = 0; i < 5; i++) {
      await click('Add mushroom')
      await click('Done')
    }
    expect(textOf(one('[role="status"]'))).toBe('5 of 5 on the front')
    expect(all<HTMLButtonElement>('.shapes button').every(({ disabled }) => disabled)).toBe(true)
    await click('Spine 0/5')
    expect(button('Add mushroom')!.disabled).toBe(false)
    expect(draft()!.front.items).toHaveLength(5)
  })

  it('takes every change back, one after the other', async () => {
    await openFront()
    await click('Add fish')
    await press('ArrowRight')
    await press('ArrowRight', { repeat: true })
    await release()
    const [fish] = draft()!.front.items
    expect(fish!.x).toBe(84)
    await click('Remove')
    expect(draft()!.front.items).toEqual([])
    await click('Undo')
    expect(draft()!.front.items).toEqual([fish])
    // Both steps of the held key together.
    await click('Undo')
    expect(draft()!.front.items[0]!.x).toBe(80)
    await click('Undo')
    expect(draft()).toEqual(emptyDesign())
    expect(button('Undo')!.disabled).toBe(true)
  })

  it('brings back what was taken back, until something else is changed', async () => {
    await openFront()
    expect(button('Redo')!.disabled).toBe(true)
    await click('Add fish')
    await click('Done')
    const first = draft()
    await click('Add leaf')
    const second = draft()
    expect(button('Redo')!.disabled).toBe(true)
    await click('Undo')
    await click('Undo')
    expect(draft()).toEqual(emptyDesign())
    await click('Redo')
    expect(draft()).toEqual(first)
    await click('Redo')
    expect(draft()).toEqual(second)
    expect(button('Redo')!.disabled).toBe(true)
    // Both ways again, as redo is a step for undo too.
    await click('Undo')
    expect(draft()).toEqual(first)
    await click('Add sun')
    expect(button('Redo')!.disabled).toBe(true)
    await click('Undo')
    expect(draft()).toEqual(first)
  })

  it('has nothing to redo after a drag, but still after one that changes nothing', async () => {
    localStorage.setItem(draftKey, JSON.stringify(red))
    await open()
    await click('Start empty')
    await click('Undo')
    const drag = async (type: string, target: string, clientX: number) => {
      one(target)!.dispatchEvent(new PointerEvent(type, { clientX, clientY: 0, pointerId: 1, bubbles: true }))
      await flushPromises()
    }
    await drag('pointerdown', '[data-item="0"]', 0)
    await drag('pointerup', '.flat', 0)
    expect(button('Redo')!.disabled).toBe(false)
    await click('Redo')
    expect(draft()).toEqual(emptyDesign())
    await click('Undo')
    await drag('pointerdown', '[data-item="0"]', 0)
    await drag('pointermove', '.flat', 9)
    expect(button('Redo')!.disabled).toBe(true)
    await drag('pointerup', '.flat', 9)
    expect(button('Redo')!.disabled).toBe(true)
    await click('Undo')
    expect(draft()).toEqual(red)
    // Now the drag itself comes back.
    await click('Redo')
    expect(draft()!.front.items[0]!.x).toBe(160)
  })

  it('takes back a whole drag, also of a shape that was not picked before', async () => {
    localStorage.setItem(draftKey, JSON.stringify(red))
    await open()
    const drag = async (type: string, target: string, clientX: number) => {
      one(target)!.dispatchEvent(new PointerEvent(type, { clientX, clientY: 0, pointerId: 1, bubbles: true }))
      await flushPromises()
    }
    await drag('pointerdown', '[data-item="0"]', 0)
    expect(button('Undo')!.disabled).toBe(true)
    await drag('pointermove', '.flat', 5)
    await drag('pointermove', '.flat', 9)
    await drag('pointerup', '.flat', 9)
    expect(draft()!.front.items[0]!.x).toBe(160)
    await click('Undo')
    expect(draft()).toEqual(red)
    expect(button('Undo')!.disabled).toBe(true)
  })

  it('can be used with the keyboard', async () => {
    await openFront()
    await click('Add fish')
    expect(document.activeElement).toBe(one('.flat'))
    await press('Escape')
    expect(textOf(one('.panel h2'))).toBe('Base color')
    await press('Enter')
    expect(textOf(one('.panel h2'))).toBe('Fish')
    await press('Enter')
    expect(textOf(one('.panel h2'))).toBe('Title')
    await press('ArrowDown', { shiftKey: true })
    expect(draft()!.label.y).toBe(40)
    await press('Enter')
    await press('Enter')
    await press('Delete')
    expect(draft()!.front.items).toEqual([])
  })

  it('goes on with the keyboard after a shape was brought to the front', async () => {
    await openFront()
    await click('Add fish')
    await click('Done')
    await click('Add leaf')
    // The title, nothing, and then the fish.
    for (let i = 0; i < 3; i++) await press('Enter')
    button('To the front')!.focus()
    await click('To the front')
    expect(document.activeElement).toBe(one('.flat'))
    const [first] = draft()!.front.items
    await press('Delete')
    expect(draft()!.front.items).toEqual([first])
  })

  it('shows the top of the panel after a shape was added', async () => {
    await openFront()
    one('.panel')!.scrollTop = 300
    await click('Add fish')
    expect(one('.panel')!.scrollTop).toBe(0)
  })

  it('never lets the title or a shape leave the cover', async () => {
    await openFront()
    await press('Enter')
    for (let i = 0; i < 40; i++) await press('ArrowDown', { shiftKey: true, repeat: i > 0 })
    const box = one('[data-item="label"] rect')!
    expect(Number(box.getAttribute('y')) + Number(box.getAttribute('height'))).toBeCloseTo(238, 0)
    await click('Spine 0/5')
    await click('Add fish')
    for (let i = 0; i < 40; i++) await press('ArrowRight', { shiftKey: true, repeat: i > 0 })
    // The book is thicker or thinner than 40, but the place is saved for one that is.
    const spine = Number(one('[data-part="spine"] > g > rect')!.getAttribute('width'))
    expect(draft()!.spine.items[0]!.x).toBeCloseTo(20 + spine / 2, 1)
  })

  it('changes the colors and the font', async () => {
    await openFront()
    const [, second] = all('.colors button')
    second!.click()
    await settle()
    expect(draft()!.front.base).not.toBe('#FFFFFF')
    expect(draft()!.back.base).toBe('#FFFFFF')
    await click('Any other color')
    await click('Any other color')
    await click('Font: Figtree')
    await click('Bangers')
    expect(draft()!.font).toBe('bangers')
    await click('Undo')
    expect(draft()!.font).toBe('figtree')
  })

  it('mixes any other color in one step', async () => {
    await openFront()
    await click('Any other color')
    const hue = one<HTMLInputElement>('.panel input[aria-label="Color"]')!
    for (const value of ['100', '200']) {
      hue.value = value
      hue.dispatchEvent(new Event('input'))
      await flushPromises()
    }
    expect(draft()!.front.base).toMatch(/^#[\dA-F]{6}$/)
    await click('Undo')
    expect(draft()!.front.base).toBe('#FFFFFF')
    expect(button('Undo')!.disabled).toBe(true)
  })

  it('takes back a mixed color and what comes after it one by one', async () => {
    await openFront()
    await click('Add dot')
    const [dot] = draft()!.front.items
    await click('Any other color')
    const slide = async (selector: string, value: string, type: string) => {
      const slider = one<HTMLInputElement>(selector)!
      slider.value = value
      slider.dispatchEvent(new Event(type))
      await flushPromises()
    }
    await slide('.panel input[aria-label="Color"]', '100', 'input')
    const { a } = draft()!.front.items[0]!
    expect(a).not.toBe(dot!.a)
    // The color field is still open.
    await slide('.panel label input', '3', 'input')
    await slide('.panel label input', '3', 'change')
    expect(draft()!.front.items).toEqual([{ ...dot, a, s: 3 }])
    await click('Undo')
    expect(draft()!.front.items).toEqual([{ ...dot, a }])
    await click('Undo')
    expect(draft()!.front.items).toEqual([dot])
  })

  it('starts again from nothing, which can be taken back', async () => {
    localStorage.setItem(draftKey, JSON.stringify(red))
    await open()
    await click('Start empty')
    expect(draft()).toEqual(emptyDesign())
    await click('Undo')
    expect(draft()).toEqual(red)
  })

  it('keeps the design in the browser, for each user', async () => {
    localStorage.setItem(draftKey, JSON.stringify(red))
    localStorage.setItem('shelved-cover-8', '{"front":"broken"}')
    await open()
    expect(textOf(button('Front 1/5'))).toBeDefined()
    user.value = { id: 8, username: 'Jonas', isAdmin: false, picture: null, bookLanguage: 'en' }
    document.body.replaceChildren()
    await open()
    await click('Front 0/5')
    await click('Add sun')
    expect(draft(8)!.front.items).toHaveLength(1)
    expect(draft()).toEqual(red)
  })
})

describe('zooming in with two fingers', () => {
  const viewOf = () => one('.flat')!.getAttribute('viewBox')!.split(' ').map(Number) as [number, number, number, number]
  /** The place on the drawing that is seen at a point of the screen. */
  const placeAt = (x: number, y: number) => {
    const [left, top, width] = viewOf()
    return [left + ((x - 10) * width) / 360, top + ((y - 100) * width) / 360] as const
  }
  const finger = async (type: string, pointerId: number, clientX: number, clientY: number, target = '.flat') => {
    const event = { clientX, clientY, pointerId, isPrimary: pointerId === 1, pointerType: 'touch', bubbles: true }
    one(target)!.dispatchEvent(new PointerEvent(`pointer${type}`, event))
    await flushPromises()
  }
  /** Three times as close, around the middle of the element or another place. */
  const zoomIn = async (first = '.flat', x = 190, y = 250) => {
    await finger('down', 1, x - 20, y, first)
    await finger('down', 2, x + 20, y)
    await finger('move', 1, x - 60, y)
    await finger('move', 2, x + 60, y)
    await finger('up', 1, x - 60, y)
    await finger('up', 2, x + 60, y)
  }
  const tabs = () => all('.tabs [aria-pressed="true"]').map(textOf)

  beforeEach(() => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: /reduced-motion|max-width: 860px/.test(query) }))
    vi.spyOn(SVGElement.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(10, 100, 360, 300))
    localStorage.setItem(draftKey, JSON.stringify(red))
  })

  it.each(['Back 0/5', 'Spine 0/5', 'Front 1/5'])('works on each part: %s', async (tab) => {
    await open()
    await click(tab)
    const whole = viewOf()
    const place = placeAt(190, 250)
    await zoomIn()
    expect(viewOf()[2]).toBeCloseTo(whole[2] / 3)
    placeAt(190, 250).forEach((value, i) => expect(value).toBeCloseTo(place[i]!))
    // Together again, further than they began.
    await finger('down', 1, 100, 250)
    await finger('down', 2, 280, 250)
    await finger('move', 1, 185, 250)
    expect(viewOf()).not.toEqual(whole)
    await finger('move', 2, 195, 250)
    expect(viewOf()).toEqual(whole)
    expect(tabs()).toEqual([tab])
    expect(draft()).toEqual(red)
  })

  it('never picks, moves or removes what the first finger landed on', async () => {
    await open()
    await click('Front 1/5')
    await zoomIn('[data-item="0"]')
    expect(one('.picked')).toBeNull()
    // The first finger has already dragged it a little.
    await finger('down', 1, 190, 250, '[data-item="0"]')
    await finger('move', 1, 200, 250)
    await finger('move', 1, 210, 250)
    expect(draft()).not.toEqual(red)
    await finger('down', 2, 300, 250)
    await finger('move', 2, 310, 250)
    await finger('up', 2, 310, 250)
    await finger('up', 1, 210, 250)
    expect(draft()).toEqual(red)
    expect(one('.picked')).toBeNull()
    expect(button('Undo')!.disabled).toBe(true)
    await finger('down', 1, 190, 250, '[data-item="0"]')
    await finger('up', 1, 190, 250)
    expect(one('.picked')).not.toBeNull()
    await zoomIn('.kill')
    await zoomIn('.handle')
    expect(draft()).toEqual(red)
    // Nor does it go to another part.
    await zoomIn('[data-part="spine"]')
    expect(tabs()).toEqual(['Front 1/5'])
  })

  it('moves the cover with one finger where nothing is, without letting go of the shape', async () => {
    await open()
    await click('Front 1/5')
    await press('Enter')
    const whole = viewOf()
    await finger('down', 1, 190, 250, '[data-part="front"]')
    await finger('move', 1, 230, 250)
    expect(viewOf()).toEqual(whole)
    await finger('up', 1, 230, 250)
    expect(one('.picked')).toBeNull()
    await press('Enter')
    await zoomIn()
    const place = placeAt(190, 250)
    await finger('down', 1, 190, 250, '[data-part="front"]')
    await finger('move', 1, 220, 230)
    await finger('up', 1, 220, 230)
    placeAt(220, 230).forEach((value, i) => expect(value).toBeCloseTo(place[i]!))
    expect(one('.picked')).not.toBeNull()
    await finger('down', 1, 190, 250, '[data-part="front"]')
    await finger('up', 1, 190, 250)
    expect(one('.picked')).toBeNull()
    expect(draft()).toEqual(red)
  })

  it('drags a shape exactly below the finger, as one step back', async () => {
    await open()
    await click('Front 1/5')
    await zoomIn()
    const [fromX, fromY] = placeAt(190, 250)
    const [toX, toY] = placeAt(250, 220)
    await finger('down', 1, 190, 250, '[data-item="0"]')
    await finger('move', 1, 200, 250)
    await finger('move', 1, 250, 220)
    await finger('up', 1, 250, 220)
    const [fish] = draft()!.front.items
    expect(fish!.x).toBeCloseTo(80 + toX - fromX, 0)
    expect(fish!.y).toBeCloseTo(180 + toY - fromY, 0)
    await click('Undo')
    expect(draft()).toEqual(red)
    expect(button('Undo')!.disabled).toBe(true)
  })

  it('shows the whole part again after a change to another one, and for a new shape that is outside', async () => {
    await open()
    const back = viewOf()
    // The new shape is further down.
    await zoomIn('.flat', 190, 130)
    await click('Add fish')
    expect(viewOf()).toEqual(back)
    await click('Front 1/5')
    const front = viewOf()
    await click('Back 1/5')
    await zoomIn()
    await click('Front 1/5')
    expect(viewOf()).toEqual(front)
  })
})

describe('making the cover', () => {
  beforeEach(() => localStorage.setItem(draftKey, JSON.stringify(red)))

  it('is not possible with too few coins', async () => {
    state.coins = 2499
    await open()
    expect(button(makeIt)!.disabled).toBe(true)
    expect(button(makeIt)!.title).toBe('Not enough coins')
  })

  it('pays only once for two clicks, and forgets the design', async () => {
    await open()
    const make = button(makeIt)!
    make.click()
    make.click()
    await settle()
    expect(sent).toEqual([['POST', '/api/covers/designs', { design: red }]])
    expect(textOf(one('dialog h2'))).toBe('Your new cover')
    expect(textOf(one('.balance'))).toBe('You have 10,000 coins')
    expect(draft()).toBeNull()
    expect(collection.value).toMatchObject([{ id: 10, design: red, book: null }])
  })

  it.each<[string, () => Response, string, boolean]>([
    ['too few coins', () => Response.json({ errors: { form: 'You don’t have enough coins.' } }, { status: 409 }), 'You don’t have enough coins.', false],
    ['no connection', () => { throw new TypeError('offline') }, '', true],
  ])('says when it did not work because of %s, and keeps the design', async (_name, fail, text, isUnsure) => {
    await open()
    instead = fail
    await click(makeIt)
    const problem = textOf(one('.make [role="alert"]'))!
    expect(problem).toContain(text)
    expect(problem.includes('already among your covers')).toBe(isUnsure)
    expect(draft()).toEqual(red)
    expect(one('dialog')).toBeNull()
    await click(makeIt)
    expect(one('dialog')).not.toBeNull()
  })
})

describe('the animation', () => {
  const caption = () => textOf(one('dialog [role="status"]'))
  const escape = async () => {
    one('dialog')!.dispatchEvent(new Event('cancel', { cancelable: true }))
    await settle()
  }
  beforeEach(() => {
    localStorage.setItem(draftKey, JSON.stringify(red))
    animation.plays = true
  })

  it('shows the book of the page being made, and then what to do with it', async () => {
    const router = await open('/create-cover?book=1')
    await click(makeIt)
    expect(animation.made).toEqual([
      {
        design: red,
        book: { title: 'Book 1', author: 'Michael Ende', spine: expect.any(Number), summary: { text: 'About <b>time', googleId: 'edition' } },
      },
    ])
    expect(caption()).toBe('Cutting the boards')
    expect(document.activeElement).toBe(button('Skip'))
    expect(button('Put it on the book')).toBeUndefined()
    await click('Skip')
    expect(caption()).toBe('')
    expect(button('Skip')).toBeUndefined()
    expect(all('dialog button').map(textOf)).toEqual(['Put it on the book', 'Keep for later', 'Watch again'])
    expect(document.activeElement).toBe(button('Put it on the book'))
    await click('Put it on the book')
    expect(sent.map(([method, path]) => `${method} ${path}`)).toEqual(['POST /api/covers/designs', 'PUT /api/books/1/cover'])
    expect(router.currentRoute.value.path).toBe('/shelf/7')
    expect(animation.calls).toEqual(['skip', 'stop'])
  })

  it('only starts once the cover is paid for, and not a second time', async () => {
    await open()
    let respond = () => {}
    instead = () => new Promise((resolve) => (respond = () => resolve(answer('POST', '/api/covers/designs', { design: red }))))
    await click(makeIt)
    expect(one('dialog')).toBeNull()
    await click(makeIt)
    respond()
    await settle()
    expect(one('dialog')).not.toBeNull()
    button(makeIt)!.click()
    await settle()
    expect(sent).toHaveLength(1)
    expect(animation.made).toHaveLength(1)
  })

  it('does not start when the cover could not be made', async () => {
    await open()
    instead = () => Response.json({ errors: { form: 'You don’t have enough coins.' } }, { status: 409 })
    await click(makeIt)
    expect(textOf(one('.make [role="alert"]'))).toBe('You don’t have enough coins.')
    expect(one('dialog')).toBeNull()
    expect(animation.made).toEqual([])
  })

  it('is skipped with Esc, which keeps the cover for later at the end', async () => {
    const router = await open('/create-cover?book=1')
    await click(makeIt)
    await escape()
    expect(animation.calls).toEqual(['skip'])
    expect(button('Keep for later')).toBeDefined()
    await escape()
    expect(sent).toHaveLength(1)
    expect(router.currentRoute.value.path).toBe('/shelf/7')
    expect(collection.value).toHaveLength(1)
  })

  it('can be watched again, without making another cover', async () => {
    await open()
    await click(makeIt)
    await click('Skip')
    expect(textOf(one('dialog'))).toContain('choose “Change cover”')
    await click('Watch again')
    expect(document.activeElement).toBe(button('Skip'))
    await click('Skip')
    await click('Done')
    expect(sent).toHaveLength(1)
    expect(textOf(one('h1'))).toContain('Your shelf')
  })

  it('says when the cover could not be put on the book, and stays open', async () => {
    await open('/create-cover?book=1')
    await click(makeIt)
    await click('Skip')
    instead = () => Response.json({ errors: { form: 'This book or cover is no longer there.' } }, { status: 404 })
    await click('Put it on the book')
    expect(textOf(one('dialog [role="alert"]'))).toBe('This book or cover is no longer there.')
    await click('Put it on the book')
    expect(one('dialog [role="alert"]')).toBeNull()
  })

  it.each([
    ['at the start', false],
    ['at the end', true],
  ])('gives way to a window with the cover when it breaks %s', async (_name, isFinished) => {
    await open('/create-cover?book=1')
    await click(makeIt)
    if (isFinished) await click('Skip')
    animation.events!.failed()
    await settle()
    expect(all('dialog')).toHaveLength(1)
    expect(textOf(one('dialog h2'))).toBe('Your new cover')
    await click('Put it on the book')
    expect(sent.at(-1)).toEqual(['PUT', '/api/books/1/cover', { cover: 10 }])
    expect(sent).toHaveLength(2)
  })
})

describe('the way from "Change cover"', () => {
  const openPage = async () => {
    localStorage.setItem(draftKey, JSON.stringify(red))
    const router = await open('/')
    all('[aria-label="Books"] li button')[0]!.click()
    await settle()
    await click('Change cover')
    await click(createIt)
    expect(router.currentRoute.value.fullPath).toBe('/create-cover?book=1')
    return router
  }

  it('is closed with too few coins', async () => {
    state.coins = 2499
    await open('/')
    all('[aria-label="Books"] li button')[0]!.click()
    await settle()
    await click('Change cover')
    expect(button(createIt)!.disabled).toBe(true)
    expect(button(createIt)!.title).toBe('Not enough coins')
  })

  it('puts the new cover on the book, which is in the hand again', async () => {
    const router = await openPage()
    await click(makeIt)
    await click('Put it on the book')
    expect(sent.at(-1)).toEqual(['PUT', '/api/books/1/cover', { cover: 10 }])
    expect(router.currentRoute.value.path).toBe('/shelf/7')
    expect(button('Change cover')).toBeDefined()
    expect(waitingBook.value).toBeUndefined()
  })

  it('can keep it for later, or make none', async () => {
    await openPage()
    await click(makeIt)
    await click('Keep for later')
    expect(sent).toHaveLength(1)
    await click('Change cover')
    expect(all('dialog li button .name').map(textOf)).toEqual(['Original', 'Own cover'])
    await click(createIt)
    await click('Back without making a cover')
    expect(sent).toHaveLength(1)
    expect(button('Change cover')).toBeDefined()
  })

  it('stays open when the cover could not be put on the book', async () => {
    await openPage()
    await click(makeIt)
    instead = () => Response.json({ errors: { form: 'This book or cover is no longer there.' } }, { status: 404 })
    await click('Put it on the book')
    expect(textOf(one('dialog [role="alert"]'))).toBe('This book or cover is no longer there.')
  })
})

describe('own covers on the books', () => {
  it('are not put on by the second click of a double click on "Change cover"', async () => {
    state.covers = [{ id: 3, design: red, book: null }]
    await open('/')
    all('[aria-label="Books"] li button')[0]!.click()
    await settle()
    await click('Change cover')
    const choose = async (detail: number) => {
      all('dialog li button').at(-1)!.dispatchEvent(new MouseEvent('click', { detail, bubbles: true }))
      await settle()
    }
    await choose(2)
    expect(sent).toEqual([])
    await choose(1)
    expect(sent).toEqual([['PUT', '/api/books/1/cover', { cover: 3 }]])
  })

  it('show their colors, the title in their font, and what is on them', async () => {
    state.covers = [{ id: 3, design: red, book: { id: 1, title: 'Book 1' } }]
    state.books = [book(1, { cover: { id: 3, design: red } }), book(2)]
    await open('/')
    const [spine, other] = all('[aria-label="Books"] .spine')
    expect(spine!.style.getPropertyValue('--drawing')).toBe('url("blob:drawing")')
    expect(textOf(spine!.querySelector('svg text'))).toBe('Book 1')
    expect(spine!.querySelector('svg g')!.getAttribute('font-family')).toContain('Bangers')
    expect(other!.querySelector('svg [font-family]')).toBeNull()

    all('[aria-label="Books"] li button')[0]!.click()
    await settle()
    expect(all('dialog svg text').map(textOf)).toEqual(expect.arrayContaining(['Book 1', 'Michael Ende']))
    await click('Change cover')
    expect(all('dialog li button').map((button) => button.getAttribute('aria-pressed'))).toEqual(['false'])
    await click('Close')
    await click('Close the book')
    // They are not unboxed.
    all('[data-balance]')[0]!.click()
    await settle()
    expect(textOf(one('dialog .covers p'))).toBe('0 of 6,048 unboxed')
    expect(textOf(one('dialog'))).not.toContain('Create cover')
  })
})
