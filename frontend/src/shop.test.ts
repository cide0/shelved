// The shop, the box with a random cover, and the covers on the books. Without animations, as if the user had asked for
// less motion.
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Book } from '../../shared/books.ts'
import { inUse, plainShelf, withoutExtension, type OwnShelf, type ShelfLook, type ShelfSize, withTop } from '../../shared/shelf.ts'
import type { OwnCover } from '../../shared/shop.ts'
import { coins, holdBalance, landCoins, loadCoins, releaseBalance } from './coins.ts'
import BoxedBook from './components/BoxedBook.vue'
import { letTimePass } from './components/testClock.ts'
import { addDialogs } from './components/testDialog.ts'
import { createTestRouter } from './components/testRouter.ts'
import { collection } from './covers.ts'
import { ownShelf } from './ownShelf.ts'
import { user } from './session.ts'
import ShelfPage from './ShelfPage.vue'
import { spinsLeft } from './spins.ts'

enableAutoUnmount(afterEach)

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
const jonas = { id: 8, username: 'Jonas', picture: null }
const mushrooms = { id: 1, pattern: 'mushrooms-forest-3' }
const plaid = { id: 2, pattern: 'plaid-cherry-1' }

let state: { coins: number; wait: number; respins: number; books: Book[]; covers: OwnCover[]; shelf: OwnShelf; friendShelf: ShelfLook }
let sent: [method: string, path: string, body: any][]
/** Takes the place of the next answer to something that is sent. */
let instead: (() => Response | Promise<Response>) | undefined
/** Says that the size of the shelf has changed. */
let resize: () => void

/** What the backend does. */
function answer(method: string, path: string, body: any): Response {
  if (path === '/api/covers') {
    if (state.coins < 1000) return Response.json({ errors: { form: 'You don’t have enough coins.' } }, { status: 409 })
    const cover = { id: 10 + state.covers.length, pattern: 'mountains-sunset-1', book: null }
    state.covers.unshift(cover)
    state.coins -= 1000
    return Response.json({ cover, coins: state.coins }, { status: 201 })
  }
  if (path === '/api/wheel/spins') {
    state.coins -= 3000
    state.respins++
    return Response.json({ coins: state.coins, wait: 9_000_000, respins: state.respins })
  }
  if (method === 'PUT' && /(sections|tops)$/.test(path)) {
    const { sections, sectionsAway, topsAway } = state.shelf
    const change = body.away ? 1 : -1
    const isSection = path.endsWith('/sections')
    const size = body.away
      ? (withoutExtension(isSection ? 'section' : 'top', state.shelf, new Set()) as ShelfSize)
      : isSection ? { sections: sections + 1 } : { tops: withTop(state.shelf) }
    const away = isSection ? { sectionsAway: sectionsAway + change } : { topsAway: topsAway + change }
    state.shelf = { ...state.shelf, ...size, ...away }
    return Response.json(state.shelf)
  }
  if (path.startsWith('/api/shelf/')) {
    if (path.endsWith('/sections')) {
      state.coins -= 3000
      state.shelf = { ...state.shelf, sections: state.shelf.sections + 1 }
    } else if (path.endsWith('/tops')) {
      state.coins -= 1500
      state.shelf = { ...state.shelf, tops: withTop(state.shelf) }
    } else if (method === 'POST') {
      state.coins -= body.type === 'dark' ? 2000 : 3000
      state.shelf = { ...state.shelf, type: body.type, owned: [...state.shelf.owned, body.type] }
    } else {
      state.shelf = { ...state.shelf, ...body }
      return Response.json(state.shelf)
    }
    return Response.json({ coins: state.coins, shelf: state.shelf })
  }
  const unboxed = state.covers.find(({ id }) => id === body.cover)
  const cover = unboxed && { ...unboxed, book: undefined }
  const id = Number(/^\/api\/books\/(\d+)\/cover$/.exec(path)?.[1])
  if (id) return Response.json({ ...state.books.find((book) => book.id === id)!, cover })
  return new Response(null, { status: 204 })
}

beforeEach(() => {
  addDialogs()
  letTimePass()
  state = { coins: 12_500, wait: 9_000_000, respins: 0, books: [book(1), book(2)], covers: [], shelf: { ...plainShelf, owned: [], sectionsAway: 0, topsAway: 0 }, friendShelf: plainShelf }
  sent = []
  instead = undefined
  user.value = { id: 7, username: 'Mira', isAdmin: false, picture: null, bookLanguage: 'en' }
  vi.stubGlobal('fetch', async (path: string, { method = 'GET', body }: RequestInit = {}) => {
    if (path.endsWith('/entries')) return Response.json({ quotes: [], notes: [] })
    if (path.endsWith('/ratings')) return Response.json([])
    if (path.endsWith('/google')) return new Response('', { status: 500 })
    if (path === '/api/me/coins') return Response.json({ coins: state.coins })
    if (path.startsWith('/api/wheel?')) return Response.json({ wait: state.wait, respins: state.respins })
    if (path === '/api/shelves/8') {
      return Response.json({ owner: jonas, books: state.books, shelf: state.friendShelf, borrowing: { available: [], asked: [], isShelfFull: false } })
    }
    if (method === 'GET') {
      if (path === '/api/books') return Response.json({ books: state.books, shelf: state.shelf })
      if (path === '/api/shelf') return Response.json(state.shelf)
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
      constructor(private callback: () => void) {
        resize = callback
      }
      observe = () => this.callback()
      disconnect() {}
    },
  )
  URL.createObjectURL = () => 'blob:drawing'
  // The shelf is drawn at its own size, 16 to the right.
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
  await settle()
  return page
}
const all = <T extends HTMLElement>(selector: string) => [...document.querySelectorAll<T>(selector)]
const one = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector)
const textOf = (element: Element | null | undefined) => element?.textContent!.replace(/\s+/g, ' ').trim()
const button = (text: string) =>
  all<HTMLButtonElement>('button').find((button) => textOf(button) === text || button.getAttribute('aria-label') === text)
const click = async (text: string) => {
  expect(button(text), text).toBeDefined()
  button(text)!.click()
  await settle()
}
const title = () => textOf(all('dialog h2').at(-1))
const balances = () => all('[data-balance], dialog .coins').map((element) => textOf(element)!.replace(/^Shop, you have |, a spin is waiting$/g, ''))
/** The titles of the cards in each category of the shop, by the name that is read out for the category. */
const categories = () =>
  Object.fromEntries(
    all('dialog section[aria-labelledby]').map((category) => [
      textOf(document.getElementById(category.getAttribute('aria-labelledby')!)),
      [...category.querySelectorAll('section h4')].map(textOf),
    ]),
  )
const openShop = () => click(textOf(one('[data-balance]'))!)
const takeOut = async (index: number) => {
  all('[aria-label="Books"] li button')[index]!.click()
  await settle()
}
/** Whether the spines on the shelf show a drawing. */
const drawn = () =>
  all('[aria-label="Books"] .spine').map((spine) => spine.style.getPropertyValue('--drawing') !== '')

describe('the shop', () => {
  it('opens with the balance, and sells a random cover and a spin', async () => {
    state.covers = [{ ...mushrooms, book: null }]
    await open()
    await openShop()
    expect(title()).toBe('Shop')
    expect(balances()).toEqual(['12,500 coins', '12,500 coins'])
    expect(textOf(one('dialog .covers p'))).toBe('1 of 6,048 unboxed')
    expect(button('Random cover, 1,000 coins')!.disabled).toBe(false)
    expect(button('Wheel spin, 3,000 coins')!.disabled).toBe(false)
  })

  it('has the wheel at the very top, then the random cover, and the categories below', async () => {
    await open()
    await openShop()
    expect(all('dialog h3').map(textOf)).toEqual(['Wheel of Fortune', 'Random cover', 'Extras', 'Shelves', 'Decorations'])
    expect(categories()).toEqual({
      Extras: ['Shelf top extension', 'Shelf side extension'],
      Shelves: ['Dark wooden shelf', 'Plastic shelf'],
      Decorations: [
        'Candle', 'Hourglass', 'Plant pot', 'Cactus', 'Table clock', 'Lava lamp', 'Globe', 'Gramophone', 'R.I.P.', 'Wiener dog',
      ],
    })
  })

  it('starts each category with the lowest price', async () => {
    await open()
    await openShop()
    for (const category of all('dialog section[aria-labelledby]')) {
      const costs = [...category.querySelectorAll('button')].flatMap((button) => /([\d,]+) coins/.exec(textOf(button)!)?.[1]!.replace(',', '') ?? []).map(Number)
      expect(costs).toHaveLength(category.querySelectorAll('h4').length)
      expect(costs).toEqual([...costs].sort((a, b) => a - b))
    }
  })

  it.each([
    [2999, false, true],
    [999, true, true],
  ])('has gray buttons for what %i coins are not enough for', async (coins, isCoverGray, isSpinGray) => {
    state.coins = coins
    await open()
    await openShop()
    expect(button('Random cover, 1,000 coins')!.disabled).toBe(isCoverGray)
    expect(button('Wheel spin, 3,000 coins')!.disabled).toBe(isSpinGray)
    expect(button('Wheel spin, 3,000 coins')!.title).toBe('Not enough coins')
  })

  it('also opens on the shelf of a friend', async () => {
    await open('8')
    await openShop()
    expect(title()).toBe('Shop')
  })

  it.each([
    ['a free spin', 0, 0, 'Your free spin is ready'],
    ['a won spin', 9_000_000, 1, 'A spin is waiting'],
    ['several spins', 0, 3, '4 spins are waiting'],
  ])('opens the wheel for %s without buying one', async (_name, wait, respins, text) => {
    state = { ...state, wait, respins }
    await open()
    one('[data-balance]')!.focus()
    await openShop()
    expect(textOf(one('dialog .spin p'))).toBe(text)
    expect(button('Wheel spin, 3,000 coins')).toBeUndefined()
    await click('Spin, Wheel of Fortune')
    await vi.waitFor(() => expect(title()).toBe('Wheel of Fortune'))
    expect(all('dialog')).toHaveLength(1)
    expect(sent).toEqual([])
    expect(spinsLeft.value).toBe(respins + (wait ? 0 : 1))
    expect(balances()).toEqual(['12,500 coins'])
    // The button of the wheel is hidden on phones.
    all('dialog button').find((close) => close.getAttribute('aria-label') === 'Close')!.click()
    await settle()
    expect(document.activeElement).toBe(one('[data-balance]'))
  })

  it('shows the countdown and sells a spin only when none is left', async () => {
    await open()
    await openShop()
    expect(textOf(one('dialog .spin p'))).toMatch(/^Next free spin in 2h (30m 00|29m 5\d)s$/)
    expect(one('dialog .spin [aria-live]')).toBeNull()
    expect(button('Spin, Wheel of Fortune')).toBeUndefined()
    expect(all('dialog .spin button').map(textOf)).toEqual(['Wheel spin, 3,000 coins'])
  })

  it('sells no spin while it is not known whether one is left', async () => {
    const answers = fetch
    vi.stubGlobal('fetch', (path: string, options?: RequestInit) =>
      path.startsWith('/api/wheel?') ? Promise.reject(new Error()) : answers(path, options),
    )
    await open()
    await openShop()
    expect(textOf(one('dialog .spin p'))).toBe('')
    expect(button('Wheel spin, 3,000 coins')).toBeUndefined()
    expect(button('Spin, Wheel of Fortune')!.disabled).toBe(true)
  })

  it('opens the wheel with the bought spin', async () => {
    await open()
    await openShop()
    await click('Wheel spin, 3,000 coins')
    await vi.waitFor(() => expect(title()).toBe('Wheel of Fortune'))
    expect(all('dialog')).toHaveLength(1)
    expect(sent.map(([, path]) => path)).toEqual(['/api/wheel/spins'])
    expect(spinsLeft.value).toBe(1)
    expect(balances()).toEqual(['9,500 coins'])
  })

  it('says when a spin could not be bought', async () => {
    await open()
    await openShop()
    instead = () => Response.json({ errors: { form: 'You don’t have enough coins.' } }, { status: 409 })
    await click('Wheel spin, 3,000 coins')
    expect(textOf(one('dialog [role="alert"]'))).toBe('You don’t have enough coins.')
    expect(title()).toBe('Shop')
  })
})

describe('the box', () => {
  const openBox = async () => {
    await open()
    await openShop()
    await click('Random cover, 1,000 coins')
  }

  it('costs nothing until it is opened', async () => {
    await openBox()
    expect(textOf(one('dialog .result p'))).toBe('Click the box to open it')
    expect(document.activeElement).toBe(button('Open the box'))
    await click('Close')
    expect(all('dialog')).toHaveLength(0)
    expect(sent).toEqual([])
    expect(balances()).toEqual(['12,500 coins'])
  })

  it('shows the new cover, and takes the coins at once', async () => {
    await openBox()
    await click('Open the box')
    expect(title()).toBe('Sunset mountains')
    expect(textOf(one('dialog .result p'))).toBe('1 of 6,048 unboxed')
    expect(balances()).toEqual(['11,500 coins'])
    expect(document.activeElement).toBe(button('Done'))

    await click('Unbox another 1,000 coins')
    expect(button('Open the box')).toBeDefined()
    expect(sent).toHaveLength(1)
    await click('Open the box')
    expect(balances()).toEqual(['10,500 coins'])
    await click('Done')
    expect(all('dialog')).toHaveLength(0)
  })

  it('is gray while the coins for it are spent somewhere else', async () => {
    await openBox()
    state.coins = 999
    await loadCoins()
    await settle()
    expect(button('Open the box')!.disabled).toBe(true)
    expect(textOf(one('dialog .result'))).toBe('Random coverYou don’t have enough coins.')
    state.coins = 1000
    await loadCoins()
    await settle()
    await click('Open the box')
    expect(title()).toBe('Sunset mountains')
  })

  it('pays only once for two clicks', async () => {
    await openBox()
    const box = button('Open the box')!
    box.click()
    box.click()
    await settle()
    expect(sent).toHaveLength(1)
  })

  it('stays closed when it could not be paid, and says that the cover may be there already', async () => {
    await openBox()
    instead = () => {
      // The backend has done it, only its answer is lost.
      answer('POST', '/api/covers', undefined)
      throw new TypeError('offline')
    }
    await click('Open the box')
    expect(textOf(one('dialog [role="alert"]'))).toContain('the new cover is already among your covers')
    expect(button('Open the box')!.disabled).toBe(false)
    expect(balances()).toEqual(['11,500 coins'])
  })

  it('can’t be closed while the answer is on its way', async () => {
    await openBox()
    let send = (_response: Response) => {}
    instead = () => new Promise<Response>((resolve) => (send = resolve))
    await click('Open the box')
    expect(button('Close')!.disabled).toBe(true)
    one('dialog')!.dispatchEvent(new Event('cancel', { cancelable: true }))
    await settle()
    expect(all('dialog')).toHaveLength(1)
    send(answer('POST', '/api/covers', undefined))
    await settle()
    expect(title()).toBe('Sunset mountains')
  })
})

it('takes coins from the right balance while the wheel hides a win', async () => {
  await open()
  holdBalance()
  await openShop()
  await click('Random cover, 1,000 coins')
  await click('Open the box')
  expect(coins.value).toBe(11_500)
  state.coins += 500
  releaseBalance({ coins: state.coins, win: 500 })
  await flushPromises()
  expect(balances()).toEqual(['11,500 coins'])
  landCoins(500)
  await flushPromises()
  expect(balances()).toEqual(['12,000 coins'])
})

describe('changing a cover', () => {
  beforeEach(() => {
    state.covers = [
      { ...plaid, book: { id: 2, title: 'Book 2' } },
      { ...mushrooms, book: { id: 1, title: 'Book 1' } },
      { id: 3, pattern: 'fish-ocean-2', book: null },
    ]
    state.books = [book(1, { cover: mushrooms }), book(2, { cover: plaid })]
  })
  const choices = () => all('dialog li button .name').map(textOf)
  const pressed = () => all('dialog li button').map((button) => button.getAttribute('aria-pressed'))
  const emptyText = 'Your covers that are on no book show up here.'

  it('shows the original one and those that are on no book', async () => {
    await open()
    expect(drawn()).toEqual([true, true])
    await takeOut(0)
    await click('Change cover')
    expect(choices()).toEqual(['Original', 'Ocean school of fish'])
    expect(pressed()).toEqual(['false', 'false'])
    expect(textOf(one('dialog ul'))).not.toContain(emptyText)
  })

  it('says why there is only the original one', async () => {
    state.books = [book(1), book(2, { cover: plaid }), book(3, { cover: mushrooms, loan: { kind: 'lent', person: jonas } })]
    state.covers = [
      { ...plaid, book: { id: 2, title: 'Book 2' } },
      { ...mushrooms, book: { id: 3, title: 'Book 3' } },
    ]
    await open()
    await takeOut(0)
    await click('Change cover')
    expect(choices()).toEqual(['Original'])
    expect(pressed()).toEqual(['true'])
    expect(textOf(one('dialog ul'))).toContain(emptyText)
  })

  it('swaps the cover with one that is on no book', async () => {
    await open()
    await takeOut(0)
    await click('Change cover')
    all('dialog li button')[1]!.click()
    await settle()
    expect(sent).toEqual([['PUT', '/api/books/1/cover', { cover: 3 }]])
    expect(all('dialog')).toHaveLength(1)
    // At once, and not only when the list is loaded again.
    expect(collection.value!.map(({ id, book }) => [id, book?.id])).toEqual([[plaid.id, 2], [mushrooms.id, undefined], [3, 1]])
    await click('Close the book')
    expect(drawn()).toEqual([true, true])
  })

  it('goes back to the original one for free', async () => {
    await open()
    await takeOut(0)
    await click('Change cover')
    all('dialog li button')[0]!.click()
    await settle()
    expect(sent).toEqual([['PUT', '/api/books/1/cover', { cover: null }]])
    expect(balances()).toEqual(['12,500 coins'])
    await click('Close the book')
    expect(drawn()).toEqual([false, true])
  })

  it('unboxes a new one for the book, which can also wait', async () => {
    const page = await open()
    await takeOut(0)
    await click('Change cover')
    await click('Unbox cover 1,000 coins')
    await click('Open the box')
    // Not the one that it still has.
    expect(page.findComponent(BoxedBook).props()).toMatchObject({ title: 'Book 1', cover: { pattern: 'mountains-sunset-1' } })
    expect(textOf(one('dialog .result .buttons'))).toBe('Put it on the bookKeep for later')
    await click('Keep for later')
    expect(choices()).toEqual(['Original', 'Sunset mountains', 'Ocean school of fish'])
    await click('Unbox cover 1,000 coins')
    await click('Open the box')
    await click('Put it on the book')
    expect(sent.at(-1)).toEqual(['PUT', '/api/books/1/cover', { cover: 14 }])
    expect(all('dialog')).toHaveLength(1)
  })

  it('says when it did not work', async () => {
    await open()
    await takeOut(0)
    await click('Change cover')
    instead = () => Response.json({ errors: { form: 'This book or cover is no longer there.' } }, { status: 404 })
    all('dialog li button')[1]!.click()
    await settle()
    expect(textOf(one('dialog [role="alert"]'))).toBe('This book or cover is no longer there.')
  })

  it.each<[string, Partial<Book>, string | undefined]>([
    ['a borrowed book', { owned: false, loan: { kind: 'borrowed', person: jonas } }, undefined],
    ['a book that was just given back', { returnedFrom: 5 }, undefined],
    ['the book of a friend', {}, '8'],
  ])('is not possible for %s, but its cover can be seen', async (_name, more, id) => {
    state.books = [book(1, { cover: mushrooms, ...more })]
    await open(id)
    expect(drawn()).toEqual([true])
    await takeOut(0)
    expect(button('Change cover')).toBeUndefined()
    expect(all('dialog .label strong').map(textOf)).toContain('Book 1')
  })
})

/** What the shelf on the page looks like: its type, its color, and how many compartments stand side by side. */
const shown = () => {
  const { classList, style } = one('.view .shelf')!
  const type = ['oak', 'dark', 'plastic'].find((type) => classList.contains(type))
  return [type, style.getPropertyValue('--plastic'), all('.view .compartments').length]
}
const card = (name: string) => textOf(all('dialog h4').find((heading) => textOf(heading) === name)!.closest('section'))
const count = () => textOf(one('.count [aria-hidden]'))
const note = () => textOf(one('.note'))
/** Where the shelf is in its area, and how big it is. */
const view = () => one('.view .content')!.style.transform.match(/[\d.]+/g)!.map(Number)
/** The whole shelf in the middle, after a flight. */
const expectWhole = (width: number) =>
  vi.waitFor(() => {
    const [x, y, scale] = view()
    // Everything runs 14 to the left and 18 up on its way to the back.
    expect(scale).toBeCloseTo(1114 / (width + 14))
    expect(x).toBeCloseTo(16 + 14 * scale!)
    expect(y).toBeCloseTo((698 - 682 * scale!) / 2 + 18 * scale!)
  })

describe('more shelf space', () => {
  it('makes the shelf longer, closes the shop and shows all of it', async () => {
    await open()
    expect([count(), shown()[2], view()]).toEqual(['2 / 50', 1, [30, 26, 1]])
    await openShop()
    await click('Shelf side extension, 3,000 coins')
    expect(one('dialog')).toBeNull()
    expect(sent).toEqual([['POST', '/api/shelf/sections', {}]])
    expect([count(), shown()[2]]).toEqual(['2 / 75', 2])
    expect(note()).toBe('Your shelf now has room for 75 books.')
    expect(balances()).toEqual(['9,500 coins'])
    await expectWhole(1650)
    one('.view')!.dispatchEvent(new WheelEvent('wheel', { deltaY: -200, clientX: 300, clientY: 300 }))
    await settle()
    expect(view()[2]).toBeGreaterThan(0.7)
    one('header a')!.click()
    await settle()
    await expectWhole(1650)
  })

  it('has places for books that had none', async () => {
    // 63 of the widest ones fill the first part.
    state.books = Array.from({ length: 65 }, (_, id) => book(id + 1, { pages: 9999, pose: null }))
    await open()
    expect(all('[aria-label="Books"] li')).toHaveLength(63)
    await openShop()
    await click('Shelf side extension, 3,000 coins')
    expect(all('[aria-label="Books"] li')).toHaveLength(65)
  })

  it('is visible as a whole at the start', async () => {
    state.shelf = { ...state.shelf, sections: 20 }
    await open()
    expect(shown()[2]).toBe(21)
    // It was first measured before the backend has said how long it is.
    expect(view()).toEqual([30, 26, 1])
    resize()
    await settle()
    await expectWhole(12100)
    expect(count()).toBe('2 / 550')
    // All 550 books would get new styles with every step of the zoom.
    expect(one('.view .content')!.style.getPropertyValue('--scale')).toBe('')
  })

  it('leads from the shelf of a friend to the own one, which shows it', async () => {
    state.friendShelf = { type: 'plastic', color: '#112233', sections: 2, tops: [] }
    const page = await open('8')
    expect(shown()).toEqual(['plastic', '#112233', 3])
    await openShop()
    await click('Shelf side extension, 3,000 coins')
    expect(one('dialog')).toBeNull()
    expect(page.vm.$router.currentRoute.value.path).toBe('/')
    page.unmount()
    await open()
    expect(shown()).toEqual(['oak', '#4FA3FF', 2])
    expect(note()).toBe('Your shelf now has room for 75 books.')
    await expectWhole(1650)
  })
})

describe('a small shelf on top', () => {
  it('is added above the shelf, which stays where it is in its box, and all of it is shown', async () => {
    state.books = [book(1), book(2)]
    await open()
    const places = () => all('[aria-label="Books"] li').map((element) => element.style.cssText)
    const before = places()
    await openShop()
    expect(card('Shelf top extension')).toContain('Room for 10 more books')
    await click('Shelf top extension, 1,500 coins')
    expect(one('dialog')).toBeNull()
    expect(sent).toEqual([['POST', '/api/shelf/tops', {}]])
    expect([count(), shown()[2], note()]).toEqual(['2 / 60', 2, 'Your shelf now has room for 60 books.'])
    expect(places()).toEqual(before)
    await vi.waitFor(() => {
      const [x, y, scale] = view()
      expect(scale).toBeCloseTo(682 / (682 + 198))
      expect(y).toBeCloseTo(8 + (18 + 198) * scale!)
      expect(x).toBeCloseTo((1146 - 1114 * scale!) / 2 + 14 * scale!)
    })
  })

  it('goes next to the last one, and then on top of the first one', async () => {
    await open()
    const boxes = () => all('.view .small').map((row) => [row.style.top, row.querySelectorAll('.compartments').length])
    for (const rows of [[['-172px', 1]], [['-172px', 2]], [['-172px', 2], ['-370px', 1]]]) {
      await openShop()
      await click('Shelf top extension, 1,500 coins')
      expect(boxes()).toEqual(rows)
    }
    expect(balances()).toEqual(['8,000 coins'])
  })
})

describe('putting extensions away', () => {
  const side = 'Shelf side extension'
  const top = 'Shelf top extension'
  const alert = () => textOf(one('dialog [role="alert"]'))
  const requests = () => sent.map(([method, path, body]) => [method, path, body.away])
  const plant = (bay: number, x: number) => [{ id: 1, kind: 'plant' as const, place: { bay, x } }]

  it('makes the shelf shorter at once, and the shop stays open', async () => {
    state.shelf = { ...state.shelf, sections: 2 }
    await open()
    await openShop()
    expect(card(side)).toBe('Shelf side extensionRoom for 25 more books2 placed Put away, Shelf side extensionShelf side extension, 3,000 coins')
    button(`Put away, ${side}`)!.focus()
    await click(`Put away, ${side}`)
    expect(card(side)).toContain('1 placed, 1 put away Place it')
    expect([count(), shown()[2]]).toEqual(['2 / 75', 2])
    expect(document.activeElement).toBe(button(`Put away, ${side}`))
    await click(`Put away, ${side}`)
    expect(button(`Put away, ${side}`)).toBeUndefined()
    expect(document.activeElement).toBe(button(`Place it, ${side}`))
    expect([count(), shown()[2], title()]).toEqual(['2 / 50', 1, 'Shop'])
    resize()
    await settle()
    expect(view()).toEqual([30, 26, 1])
    expect(requests()).toEqual([['PUT', '/api/shelf/sections', true], ['PUT', '/api/shelf/sections', true]])
    expect(balances()).toEqual(['12,500 coins', '12,500 coins'])
  })

  it('can be undone for free, and only the new one arrives', async () => {
    const arriving = () => all('.view .compartments').map((element) => element.classList.contains('arriving'))
    state.coins = 0
    state.shelf = { ...state.shelf, sections: 1, sectionsAway: 1, topsAway: 1 }
    await open()
    await openShop()
    await click(`Place it, ${side}`)
    expect(one('dialog')).toBeNull()
    expect([count(), note()]).toEqual(['2 / 100', 'Your shelf now has room for 100 books.'])
    expect(arriving()).toEqual([false, false, true])
    await openShop()
    await click(`Put away, ${side}`)
    expect(arriving()).toEqual([false, false])
    await click(`Place it, ${top}`)
    expect([one('dialog'), count()]).toEqual([null, '2 / 85'])
    expect(all('.view .small')).toHaveLength(1)
    expect(requests().at(-1)).toEqual(['PUT', '/api/shelf/tops', false])
    expect(balances()).toEqual(['0 coins'])
  })

  it('is gray while something is in it, and says why', async () => {
    state.shelf = { ...state.shelf, sections: 1, tops: [1], decorations: plant(-1, 300) }
    state.books = [book(1, { pose: { x: 1300, y: 121, angle: 0 } })]
    await open()
    await openShop()
    for (const [name, text] of [[side, inUse.section], [top, inUse.top]] as const) {
      expect(button(`Put away, ${name}`)!.disabled).toBe(true)
      expect(card(name)).toContain(text)
    }
  })

  it('is gray for a side extension below a top extension', async () => {
    state.shelf = { ...state.shelf, sections: 1, tops: [3] }
    await open()
    await openShop()
    expect(card(side)).toContain(inUse.sectionBelowTop)
    await click(`Put away, ${top}`)
    expect(card(side)).not.toContain(inUse.sectionBelowTop)
    expect(button(`Put away, ${side}`)!.disabled).toBe(false)
  })

  it('leaves it to the backend on the shelf of a friend, where the own books are not known', async () => {
    state.shelf = { ...state.shelf, sections: 1, tops: [1], decorations: plant(-1, 300) }
    state.books = [book(1, { pose: { x: 1300, y: 121, angle: 0 } })]
    await open('8')
    await openShop()
    expect(button(`Put away, ${top}`)!.disabled).toBe(true)
    instead = () => Response.json({ errors: { form: inUse.section } }, { status: 409 })
    button(`Put away, ${side}`)!.focus()
    await click(`Put away, ${side}`)
    expect(alert()).toBe(inUse.section)
    expect(card(side)).toContain('1 placed')
    expect(document.activeElement).toBe(button(`Put away, ${side}`))
    await click(`Put away, ${side}`)
    expect([alert(), title()]).toEqual([undefined, 'Shop'])
    expect(card(side)).toContain('1 put away')
  })

  /** Lets moves of books only arrive with this. */
  const holdMoves = () => {
    const answers: ((response?: Response) => void)[] = []
    const moved: any[] = []
    const { fetch } = window
    vi.stubGlobal('fetch', async (path: string, options?: RequestInit) => {
      if (!path.endsWith('/poses')) return fetch(path, options)
      moved.push(JSON.parse(options!.body as string))
      return (await new Promise<Response | undefined>((resolve) => answers.push(resolve))) ?? fetch(path, options)
    })
    return { answers, moved }
  }
  const press = async (key: string) => {
    all('[aria-label="Books"] li')[0]!.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }))
    await settle()
  }

  it.each([
    ['works', undefined, 1],
    ['fails', new Response('', { status: 503 }), 0],
  ])('waits for a move that is on its way, which %s', async (_name, response, requested) => {
    state.shelf = { ...state.shelf, sections: 1 }
    state.books = [book(1, { pose: { x: 1106.5, y: 121, angle: 0 } })]
    await open()
    const { answers } = holdMoves()
    await openShop()
    expect(button(`Put away, ${side}`)!.disabled).toBe(true)
    await press('ArrowLeft')
    expect(answers).toHaveLength(1)
    await click(`Put away, ${side}`)
    expect(sent).toEqual([])
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    answers.shift()!(response)
    await vi.advanceTimersByTimeAsync(5000)
    if (response) answers.shift()!(new Response('', { status: 503 }))
    await vi.advanceTimersByTimeAsync(10)
    vi.useRealTimers()
    await settle()
    expect(sent).toHaveLength(requested)
    expect(alert()).toBe(requested ? undefined : 'Something went wrong. Try again in a moment.')
  })

  it('brings a book back that was moved there while it was put away in another window', async () => {
    state.shelf = { ...state.shelf, sections: 1 }
    state.books = [book(1, { pose: { x: 1043.5, y: 121, angle: 0 } })]
    await open()
    const { answers, moved } = holdMoves()
    await press('ArrowRight')
    expect(moved[0][0].x).toBeGreaterThan(1094)
    state.shelf = { ...state.shelf, sections: 0, sectionsAway: 1 }
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    answers.shift()!(new Response('{"errors":{"form":"This request is not valid."}}', { status: 400 }))
    await vi.advanceTimersByTimeAsync(5000)
    vi.useRealTimers()
    await settle()
    expect(shown()[2]).toBe(1)
    expect(moved).toHaveLength(2)
    expect(moved[1][0].x).toBeLessThan(1056)
  })
})

describe('the types of the shelf', () => {
  it('are in use at once after buying one, and can be switched for free', async () => {
    await open()
    await openShop()
    await click('Dark wooden shelf, 2,000 coins')
    expect(one('dialog')).toBeNull()
    expect(shown()[0]).toBe('dark')
    await openShop()
    expect(categories().Shelves).toEqual(['Oak shelf', 'Dark wooden shelf', 'Plastic shelf'])
    expect(card('Dark wooden shelf')).toBe('Dark wooden shelf In use')
    await click('Use, Oak shelf')
    expect(shown()[0]).toBe('oak')
    expect(one('dialog')).toBeNull()
    expect(sent).toEqual([
      ['POST', '/api/shelf/types', { type: 'dark' }],
      ['PUT', '/api/shelf/type', { type: 'oak' }],
    ])
    expect(balances()).toEqual(['10,500 coins'])
  })

  it('stay as they are after a failed request, with a short text in the shop', async () => {
    state.shelf = { ...state.shelf, owned: ['dark'] }
    await open()
    await openShop()
    instead = () => new Response('', { status: 503 })
    await click('Use, Dark wooden shelf')
    expect(card('Dark wooden shelf')).toContain('Something went wrong. Try again in a moment.')
    expect(shown()[0]).toBe('oak')
  })

  it('are gray without enough coins, but not those that the user has', async () => {
    state.coins = 2499
    state.shelf = { ...state.shelf, owned: ['dark'] }
    await open()
    await openShop()
    expect(button('Shelf side extension, 3,000 coins')!.disabled).toBe(true)
    expect(button('Plastic shelf, 3,000 coins')!.disabled).toBe(true)
    expect(button('Use, Dark wooden shelf')!.disabled).toBe(false)
  })
})

describe('the color of the plastic shelf', () => {
  const panel = () => one('[role="dialog"]')
  const slider = () => one<HTMLInputElement>('input[type="range"]')!
  const turnTo = async (hue: number) => {
    slider().value = String(hue)
    slider().dispatchEvent(new Event('input'))
    await settle()
  }
  const press = async (key: string, target: Element = one('[aria-label="Shade"]')!) => {
    target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }))
    await settle()
  }
  beforeEach(() => {
    state.shelf = { type: 'plastic', color: '#4FA3FF', sections: 0, tops: [], decorations: [], dog: null, owned: ['plastic'], sectionsAway: 0, topsAway: 0 }
  })
  const openPanel = async () => {
    await open()
    await openShop()
    await click('Change color, Plastic shelf')
    expect(panel()).not.toBeNull()
  }

  it('can be chosen right after the shelf was bought', async () => {
    state.shelf = { ...plainShelf, owned: [], sectionsAway: 0, topsAway: 0 }
    await open()
    await openShop()
    await click('Plastic shelf, 3,000 coins')
    expect(shown()).toEqual(['plastic', '#4FA3FF', 1])
    expect(document.activeElement).toBe(panel())
    await click('Green')
    expect(shown()[1]).toBe('#3FB68B')
    expect(sent).toHaveLength(1)
    await click('Done')
    expect(panel()).toBeNull()
    expect(sent.at(-1)).toEqual(['PUT', '/api/shelf/color', { color: '#3FB68B' }])
    expect(shown()[1]).toBe('#3FB68B')
  })

  it('is mixed with the slider and the arrow keys, and only sent with "Done"', async () => {
    await openPanel()
    await turnTo(0)
    expect(shown()[1]).toBe('#FF4F4F')
    await press('ArrowDown')
    await press('ArrowRight')
    expect(shown()[1]).toBe('#F23F3F')
    expect(one('[aria-label="Shade"]')!.getAttribute('aria-valuetext')).toBe('74% strong, 95% bright')
    expect(sent).toEqual([])
    await click('Done')
    expect(sent).toEqual([['PUT', '/api/shelf/color', { color: '#F23F3F' }]])
  })

  it('shows a color when a white, gray or black shelf is turned', async () => {
    await openPanel()
    await click('White')
    await turnTo(120)
    expect(shown()[1]).toBe('#4DFF4D')
  })

  it.each([
    ['the X', () => click('Close')],
    ['Esc', () => press('Escape', document.body)],
  ])('is the old one again after %s', async (_name, close) => {
    await openPanel()
    await click('Red')
    await close()
    expect(panel()).toBeNull()
    expect(shown()[1]).toBe('#4FA3FF')
    expect(sent).toEqual([])
    expect(document.activeElement).toBe(one('[data-balance]'))
  })

  it('stays the old one after leaving the page', async () => {
    const page = await open()
    await openShop()
    await click('Change color, Plastic shelf')
    await click('Red')
    page.unmount()
    expect(ownShelf.value!.color).toBe('#4FA3FF')
    expect(sent).toEqual([])
  })

  it('is the old one again if it can’t be saved, and says so', async () => {
    await openPanel()
    await click('Red')
    let refuse!: (response: Response) => void
    instead = () => new Promise<Response>((resolve) => (refuse = resolve))
    await click('Done')
    expect(shown()[1]).toBe('#FF5C5C')
    refuse(new Response('', { status: 503 }))
    await settle()
    expect(shown()[1]).toBe('#4FA3FF')
    expect(note()).toBe('Something went wrong. Try again in a moment.')
  })
})
