// The decorations from the shop: buying and placing them, moving them, and putting them away again.
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Book } from '../../shared/books.ts'
import type { Decoration, DecorationPlace, MovedDecoration } from '../../shared/decorations.ts'
import { plainShelf, type OwnShelf } from '../../shared/shelf.ts'
import { releaseBalance } from './coins.ts'
import { letTimePass } from './components/testClock.ts'
import { addDialogs } from './components/testDialog.ts'
import { createTestRouter } from './components/testRouter.ts'
import { user } from './session.ts'
import AddBookOverlay from './components/AddBookOverlay.vue'
import ShelfPage from './ShelfPage.vue'

enableAutoUnmount(afterEach)

/** 21 of these fit on a board. */
const book = (id: number, more: Partial<Book> = {}): Book => ({
  id, title: `Book ${id}`, author: 'Michael Ende', isbn: null, pages: 9999, googleId: null, owned: true, reading: null, timesRead: 0,
  rating: null, comment: '', coverUrl: null, coverSize: null, spineColor: '#7A5BD0', textColor: '#FFFFFF', height: 140, pose: null, ...more,
})
const books = (count: number) => Array.from({ length: count }, (_, i) => book(i + 1))
const plant = (id: number, place: DecorationPlace | null): Decoration => ({ id, kind: 'plant', place })
const cactus = (id: number, place: DecorationPlace | null): Decoration => ({ id, kind: 'cactus', place })
const wish = { id: 3, title: 'Emma', author: 'Jane Austen', pages: 900, coverUrl: null, googleId: null, amazon: 'https://a.example', thalia: 'https://t.example' }
const jonas = { id: 8, username: 'Jonas', picture: null }
const makeRoom = 'Put away a decoration to make room.'
const unsaved = 'Your last changes aren’t saved yet. The app keeps trying.'

let state: { coins: number; books: Book[]; shelf: OwnShelf }
/** Everything that was sent but the places of books. */
let sent: [method: string, path: string, body: any][]
let placed: MovedDecoration[][]
let isDown: boolean

beforeEach(() => {
  addDialogs()
  letTimePass()
  state = { coins: 5000, books: [], shelf: { ...plainShelf, owned: [], sectionsAway: 0, topsAway: 0 } }
  sent = []
  placed = []
  isDown = false
  user.value = { id: 7, username: 'Mira', isAdmin: false, picture: null, bookLanguage: 'en' }
  vi.stubGlobal('fetch', async (path: string, { method = 'GET', body }: RequestInit = {}) => {
    const fields = body && JSON.parse(body as string)
    if (path.endsWith('/entries')) return Response.json({ quotes: [], notes: [] })
    if (path.endsWith('/ratings')) return Response.json([])
    if (path.endsWith('/google')) return new Response('', { status: 500 })
    if (path.endsWith('/poses')) return new Response(null, { status: 204 })
    if (path === '/api/me/coins') return Response.json({ coins: state.coins })
    if (path.startsWith('/api/wheel?')) return Response.json({ wait: 9_000_000, respins: 0 })
    if (path === '/api/shelves/8') {
      const shelf = { ...plainShelf, decorations: [plant(70, { bay: 0, x: 500 })] }
      return Response.json({ owner: jonas, books: [book(1)], shelf, borrowing: { available: [], asked: [], isShelfFull: false } })
    }
    if (method === 'GET') {
      if (path === '/api/books') return Response.json({ books: state.books, shelf: state.shelf })
      if (path === '/api/shelf') return Response.json(state.shelf)
      if (path.endsWith('/wishlist')) return Response.json([wish])
      return Response.json(path === '/api/covers' ? [] : { count: 0 })
    }
    if (path === '/api/shelf/decorations' && method === 'PUT') {
      if (isDown) return new Response('', { status: 503 })
      placed.push(fields)
      return new Response(null, { status: 204 })
    }
    sent.push([method, path, fields])
    if (path === '/api/shelf/decorations') {
      if (state.coins < 2000) return Response.json({ errors: { form: 'You don’t have enough coins.' } }, { status: 409 })
      state.coins -= 2000
      const decorations = [...state.shelf.decorations, { id: 50, kind: fields.kind, place: null }]
      state.shelf = { ...state.shelf, decorations }
      return Response.json({ coins: state.coins, shelf: state.shelf })
    }
    return Response.json(book(99, fields), { status: 201 })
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
  // The shelf is drawn at its own size, 16 to the right and 8 down.
  const sizeOf = (element: HTMLElement) =>
    element.classList.contains('area') ? [1146, 698] : [parseFloat(element.querySelector<HTMLElement>('.shelf')?.style.width ?? '1100'), 664]
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(function (this: HTMLElement) {
    return sizeOf(this)[0]!
  })
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (this: HTMLElement) {
    return sizeOf(this)[1]!
  })
})
afterEach(() => {
  releaseBalance()
  user.value = null
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

/** The code that draws the patterns is loaded in between. */
const settle = async () => {
  await flushPromises()
  await import('../../shared/patterns.ts')
  await flushPromises()
}
async function open(id?: string) {
  const page = mount(ShelfPage, { attachTo: document.body, props: { id }, global: { plugins: [createTestRouter()] } })
  await flushPromises()
  return page
}
const all = <T extends HTMLElement>(selector: string) => [...document.querySelectorAll<T>(selector)]
const textOf = (element: Element | null | undefined) => element?.textContent!.replace(/\s+/g, ' ').trim()
const button = (text: string) =>
  all<HTMLButtonElement>('button').find((button) => textOf(button) === text || button.getAttribute('aria-label') === text)
const click = async (text: string) => {
  expect(button(text), text).toBeDefined()
  button(text)!.click()
  await settle()
}
const openShop = () => click(`Shop, you have ${state.coins.toLocaleString('en-US')} coins`)
const note = () => textOf(document.querySelector('.note'))
const alerts = () => all('dialog [role="alert"]').map(textOf)
const shownBooks = () => all('[aria-label="Books"] li').length
const items = () => all('[aria-label="Decorations"] li')
/** The name of each decoration and the middle of where it is drawn. */
const shown = () =>
  items().map((item) => [item.querySelector('[aria-label]')!.getAttribute('aria-label'), parseFloat(item.style.translate)])
const box = () => document.querySelector('[role="group"].decoration')

async function send(type: string, x: number, y: number) {
  const init = { bubbles: true, isPrimary: true, pointerId: 1, pointerType: 'mouse', buttons: type === 'pointerup' ? 0 : 1, clientX: 16 + x, clientY: 8 + y }
  document.querySelector('.view')!.dispatchEvent(new PointerEvent(type, init))
  await flushPromises()
}
async function press(key: string) {
  document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }))
  await flushPromises()
}

describe('a plant pot from the shop', () => {
  it('stands in the widest gap at once, where the user can drag it away', async () => {
    state.books = books(3)
    await open()
    await openShop()
    await click('Plant pot, 2,000 coins')
    expect(document.querySelector('dialog')).toBeNull()
    expect(sent).toEqual([['POST', '/api/shelf/decorations', { kind: 'plant' }]])
    expect(shown()).toEqual([['Plant pot', 545]])
    expect(placed).toEqual([[{ id: 50, place: { bay: 1, x: 545 } }]])
    expect(note()).toBe('Drag it to where you want it.')
    expect(button('Shop, you have 3,000 coins')).toBeDefined()
  })

  it('leads from the shelf of a friend to the own one', async () => {
    const page = await open('8')
    await openShop()
    await click('Cactus, 2,000 coins')
    expect(page.vm.$router.currentRoute.value.path).toBe('/')
    expect(placed).toEqual([])
    page.unmount()
    await open()
    expect(shown()).toEqual([['Cactus', 545]])
  })

  it('waits in the shop if the shelf has no gap, and can be placed for free later', async () => {
    state.books = books(63)
    await open()
    await openShop()
    await click('Plant pot, 2,000 coins')
    expect(shown()).toEqual([])
    expect(note()).toBe('There is not enough space on your shelf right now. You can place it later in the shop.')
    await openShop()
    expect(textOf(button('Place it, Plant pot')!.closest('section'))).toContain('1 put away')
    await click('Place it, Plant pot')
    expect(sent).toHaveLength(1)
    expect(placed).toEqual([])
  })

  it('is not there if it could not be paid', async () => {
    await open()
    state.coins = 100
    await click('Shop, you have 5,000 coins')
    await click('Plant pot, 2,000 coins')
    expect(alerts()).toEqual(['You don’t have enough coins.'])
    expect(shown()).toEqual([])
  })
})

describe('putting away in the shop', () => {
  const card = () => textOf(all('dialog h4').find((name) => textOf(name) === 'Plant pot')!.closest('section'))
  const two = [plant(1, { bay: 0, x: 300 }), cactus(2, { bay: 0, x: 700 }), plant(3, { bay: 1, x: 300 })]
  beforeEach(() => void (state.shelf = { ...state.shelf, decorations: two }))

  it('takes one after the other from the shelf, the newest first, and the shop stays open', async () => {
    await open()
    await openShop()
    expect(card()).toBe('Plant pot2 placed Put away, Plant potPlant pot, 2,000 coins')
    button('Put away, Plant pot')!.focus()
    await click('Put away, Plant pot')
    expect(card()).toBe('Plant pot1 placed, 1 put away Place it, Plant pot Put away, Plant potPlant pot, 2,000 coins')
    expect(shown()).toEqual([['Plant pot', 300], ['Cactus', 700]])
    expect(document.activeElement).toBe(button('Put away, Plant pot'))
    await click('Put away, Plant pot')
    expect(card()).toBe('Plant pot2 put away Place it, Plant potPlant pot, 2,000 coins')
    expect(document.activeElement).toBe(button('Place it, Plant pot'))
    expect(placed).toEqual([[{ id: 3, place: null }], [{ id: 1, place: null }]])
    expect(shown()).toEqual([['Cactus', 700]])
  })

  it.each([
    ['the own shelf', undefined],
    ['the shelf of a friend', '8'],
  ])('works on %s, and the item goes back if it can’t be saved', async (_name, id) => {
    await open(id)
    await openShop()
    isDown = true
    button('Put away, Plant pot')!.focus()
    await click('Put away, Plant pot')
    expect(alerts()).toEqual(['Something went wrong. Try again in a moment.'])
    expect(card()).toContain('2 placed')
    expect(document.activeElement).toBe(button('Put away, Plant pot'))
    isDown = false
    await click('Put away, Plant pot')
    expect(alerts()).toEqual([])
    expect(card()).toContain('1 placed, 1 put away')
    expect(placed).toEqual([[{ id: 3, place: null }]])
  })

  it.each([
    ['on the same shelf', false],
    ['on the shelf of a friend, after the own one was closed', true],
  ])('comes after a move that is still on its way, %s', async (_name, isLeaving) => {
    const page = await open()
    const answers: (() => void)[] = []
    const { fetch } = window
    vi.stubGlobal('fetch', async (path: string, options?: RequestInit) => {
      if (path === '/api/shelf/decorations') await new Promise<void>((resolve) => answers.push(resolve))
      return fetch(path, options)
    })
    items()[2]!.querySelector('button')!.focus()
    await press('ArrowRight')
    await press('ArrowRight')
    if (isLeaving) {
      page.unmount()
      await open('8')
    }
    await openShop()
    await click('Put away, Plant pot')
    expect(card()).toContain('1 placed, 1 put away')
    expect(answers).toHaveLength(1)
    while (answers.length) {
      answers.shift()!()
      await settle()
    }
    const last = placed.flat().filter(({ id }) => id === 3).at(-1)
    expect(last).toEqual({ id: 3, place: null })
    expect(card()).toContain('1 placed, 1 put away')
    expect(alerts()).toEqual([])
  })
})

describe('on the own shelf', () => {
  beforeEach(() => {
    state.books = books(21)
    state.shelf = { ...state.shelf, decorations: [cactus(2, { bay: 2, x: 700 }), plant(1, { bay: 1, x: 300 })] }
  })

  it('it is dragged to the closest gap, which is shown before', async () => {
    await open()
    expect(shown().map(([name]) => name)).toEqual(['Plant pot', 'Cactus'])
    await send('pointerdown', 300, 330)
    await send('pointermove', 680, 500)
    const outline = document.querySelector<HTMLElement>('.landing')!
    expect(outline).not.toBeNull()
    await send('pointerup', 680, 500)
    // The cactus is 78 wide and starts at 661.
    const { bay, x } = placed[0]![0]!.place!
    expect(bay).toBe(2)
    expect(x + 57).toBeLessThanOrEqual(661)
    expect(x + 57).toBeGreaterThan(655)
    expect(box()).toBeNull()
  })

  it('it turns gray over a board without a gap, and goes back', async () => {
    await open()
    await send('pointerdown', 300, 330)
    await send('pointermove', 400, 120)
    expect(document.querySelector('.held.blocked')).not.toBeNull()
    expect(document.querySelector('.landing')).toBeNull()
    await send('pointerup', 400, 120)
    expect(note()).toBe('There is not enough space for it here.')
    expect(shown()[0]).toEqual(['Plant pot', 300])
    expect(placed).toEqual([])
  })

  it('a click opens its box, which puts it away', async () => {
    await open()
    await send('pointerdown', 700, 520)
    await send('pointerup', 700, 520)
    expect(box()?.getAttribute('aria-label')).toBe('Cactus')
    await click('Put away')
    expect(placed).toEqual([[{ id: 2, place: null }]])
    expect(note()).toBe('You can place it again in the shop.')
    expect(shown()).toEqual([['Plant pot', 300]])
    expect(box()).toBeNull()
  })

  it('it works with the keyboard', async () => {
    await open()
    const name = () => document.activeElement!.getAttribute('aria-label')
    items()[0]!.querySelector('button')!.focus()
    await press('ArrowDown')
    expect(placed).toEqual([[{ id: 1, place: { bay: 2, x: 300 } }]])
    await press('ArrowRight')
    expect(shown()[0]![1]).toBeGreaterThan(300)
    expect(name()).toBe('Plant pot')
    ;(document.activeElement as HTMLElement).click()
    await flushPromises()
    expect(textOf(document.activeElement)).toBe('Put away')
    await press('Escape')
    expect([box(), name()]).toEqual([null, 'Plant pot'])
    ;(document.activeElement as HTMLElement).click()
    await flushPromises()
    await click('Put away')
    expect(name()).toBe('Cactus')
  })

  it('it goes back if it can’t be saved, and a text says so until it works', async () => {
    await open()
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    isDown = true
    await send('pointerdown', 300, 330)
    await send('pointermove', 400, 520)
    await send('pointerup', 400, 520)
    expect(shown()[0]).toEqual(['Plant pot', 300])
    expect(note()).toBe(unsaved)
    isDown = false
    await vi.advanceTimersByTimeAsync(5000)
    await flushPromises()
    expect(placed).toEqual([[{ id: 1, place: { bay: 1, x: 300 } }]])
    expect(note()).not.toBe(unsaved)
  })

  it('it gets darker in a search', async () => {
    const page = await open()
    await page.get('[name="search"]').setValue('Book 1')
    expect(items().every((item) => item.classList.contains('missed'))).toBe(true)
  })
})

it('visitors only look at them', async () => {
  await open('8')
  expect(shown()).toEqual([['Plant pot', 500]])
  expect(items()[0]!.querySelector('button')).toBeNull()
  await send('pointerdown', 500, 130)
  await send('pointermove', 700, 330)
  await send('pointerup', 700, 330)
  expect([shown(), box(), placed]).toEqual([[['Plant pot', 500]], null, []])
})

// 49 of the widest books fit next to these: 16, 16 and 17. Without them, there would be room for 63.
describe('when only decorations leave no room for one more book', () => {
  const many = [
    ...[0, 1].flatMap((bay) => [plant(2 * bay + 1, { bay, x: 999 }), plant(2 * bay + 2, { bay, x: 883 })]),
    plant(5, { bay: 2, x: 919 }),
    cactus(6, { bay: 2, x: 1017 }),
  ]
  beforeEach(() => {
    state.books = books(49)
    state.shelf = { ...state.shelf, decorations: many }
  })
  const typeIn = async (author = 'Michael Ende') => {
    await click('Add a book')
    await click('Type it in')
    for (const [name, value] of [['title', 'Momo'], ['author', author], ['pages', '900']]) {
      const field = document.querySelector<HTMLInputElement>(`dialog [name="${name}"]`)!
      field.value = value!
      field.dispatchEvent(new Event('input'))
    }
    await flushPromises()
    await click('Add to shelf')
  }

  it('it is not added, and everything typed in stays', async () => {
    await open()
    expect(shownBooks()).toBe(49)
    await typeIn()
    expect(sent).toEqual([])
    expect(alerts()).toEqual([makeRoom])
    expect(document.querySelector<HTMLInputElement>('dialog [name="title"]')!.value).toBe('Momo')
  })

  it('what is missing in the form comes first', async () => {
    await open()
    await typeIn(' ')
    expect(sent.map(([method, path]) => [method, path])).toEqual([['POST', '/api/books']])
    expect(alerts()).not.toContain(makeRoom)
  })

  it('also not from the shelf of a friend', async () => {
    // The places are only known there after the own shelf was open once.
    const page = await open()
    state.books = state.books.map((book, i) => ({ ...book, pose: poses[i]! }))
    page.unmount()
    await open('8')
    await typeIn()
    expect(sent).toEqual([])
    expect(alerts()).toEqual([makeRoom])
  })
  const poses = Array.from({ length: 49 }, (_, i) => {
    const [bay, index] = i < 16 ? [0, i] : i < 32 ? [1, i - 16] : [2, i - 32]
    return { x: 57 + 48 * index, y: [191, 385, 579][bay]! - 70, angle: 0 }
  })

  it('also not from the wishlist, where the wish stays', async () => {
    const page = await open()
    await click('Add a book')
    page.getComponent(AddBookOverlay).vm.$emit('wished', wish)
    await flushPromises()
    await click('More for “Emma”')
    await click('Add to shelf')
    expect(sent).toEqual([])
    expect(alerts()).toEqual([makeRoom])
    expect(document.querySelector('dialog')!.textContent).toContain('Emma')
  })

  it('a book that came by itself has no place until one is put away', async () => {
    state.books = books(50)
    await open()
    expect(shownBooks()).toBe(49)
    expect(note()).toBe(makeRoom)
    await send('pointerdown', 999, 150)
    await send('pointerup', 999, 150)
    await click('Put away')
    expect(shownBooks()).toBe(50)
  })

  it('a full shelf still says that it is full', async () => {
    state.books = books(51)
    await open()
    expect(note()).toBe('')
  })
})
