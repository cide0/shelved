// The dog on the page: buying it, moving its bed, putting it away and petting it. What it does by itself is in dog/.
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Book } from '../../shared/books.ts'
import type { Dog } from '../../shared/dog.ts'
import { plainShelf, type OwnShelf } from '../../shared/shelf.ts'
import { releaseBalance } from './coins.ts'
import { letTimePass } from './components/testClock.ts'
import { addDialogs } from './components/testDialog.ts'
import { createTestRouter } from './components/testRouter.ts'
import { user } from './session.ts'
import ShelfPage from './ShelfPage.vue'

enableAutoUnmount(afterEach)

const book: Book = {
  id: 1, title: 'Momo', author: 'Michael Ende', isbn: null, pages: 300, googleId: null, owned: true, timesRead: 0,
  rating: null, comment: '', coverUrl: null, coverSize: null, spineColor: '#7A5BD0', textColor: '#FFFFFF', height: 140, pose: null,
}
const jonas = { id: 8, username: 'Jonas', picture: null }
const unsaved = 'Your last changes aren’t saved yet. The app keeps trying.'

let state: { coins: number; shelf: OwnShelf; friendDog: Dog | null }
let sent: [method: string, body: any][]
let isDown: boolean
let isCalm: boolean
/** Lets the pictures of the dog arrive. */
let arrive: () => void

beforeEach(() => {
  addDialogs()
  letTimePass()
  state = { coins: 12_000, shelf: { ...plainShelf, owned: [], dog: { x: 850, away: false } }, friendDog: { x: 400, away: false } }
  sent = []
  isDown = false
  isCalm = false
  user.value = { id: 7, username: 'Mira', isAdmin: false, picture: null }
  const pictures = new Promise<void>((resolve) => (arrive = resolve))
  HTMLImageElement.prototype.decode = () => pictures
  vi.stubGlobal('fetch', async (path: string, { method = 'GET', body }: RequestInit = {}) => {
    if (path === '/api/shelf/dog') {
      if (isDown) return new Response('', { status: 503 })
      sent.push([method, body && JSON.parse(body as string)])
      if (method === 'PUT') return new Response(null, { status: 204 })
      if (state.coins < 10_000) return Response.json({ errors: { form: 'You don’t have enough coins.' } }, { status: 409 })
      state.coins -= 10_000
      state.shelf = { ...state.shelf, dog: { x: 850, away: false } }
      return Response.json({ coins: state.coins, shelf: state.shelf })
    }
    if (path === '/api/me/coins') return Response.json({ coins: state.coins })
    if (path.startsWith('/api/wheel?')) return Response.json({ wait: 9_000_000, respins: 0 })
    if (path === '/api/shelves/8') {
      const shelf = { ...plainShelf, dog: state.friendDog }
      return Response.json({ owner: jonas, books: [book], shelf, borrowing: { available: [], asked: [], isShelfFull: false } })
    }
    if (path === '/api/books') return Response.json({ books: [book], shelf: state.shelf })
    if (path === '/api/shelf') return Response.json(state.shelf)
    return Response.json(path === '/api/covers' ? [] : { count: 0 })
  })
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: isCalm && query.includes('reduced-motion') }))
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(private callback: () => void) {}
      observe = () => this.callback()
      disconnect() {}
    },
  )
  URL.createObjectURL = () => 'blob:drawing'
  Element.prototype.animate = vi.fn()
  // The shelf is drawn at its own size, 16 to the right and 8 down.
  const sizeOf = (element: HTMLElement) => (element.classList.contains('area') ? [1132, 768] : [1100, 752])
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

async function open(id?: string) {
  const page = mount(ShelfPage, { attachTo: document.body, props: { id }, global: { plugins: [createTestRouter()] } })
  await flushPromises()
  arrive()
  await flushPromises()
  return page
}
const find = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector)
const textOf = (element: Element | null | undefined) => element?.textContent!.replace(/\s+/g, ' ').trim()
const button = (text: string) =>
  [...document.querySelectorAll('button')].find((button) => textOf(button) === text || button.getAttribute('aria-label') === text)
const settle = async () => {
  await flushPromises()
  await import('../../shared/patterns.ts')
  await flushPromises()
}
const click = async (text: string) => {
  expect(button(text), text).toBeDefined()
  button(text)!.click()
  await settle()
}
const openShop = () => click(`Shop, you have ${state.coins.toLocaleString('en-US')} coins`)
const card = () => textOf([...document.querySelectorAll('dialog h3')].find((name) => textOf(name) === 'Wiener dog')?.closest('section'))
const note = () => textOf(find('.note'))
const box = () => find('[role="group"].decoration')
/** The middle of the bed. */
const bed = () => {
  const layer = find('.layer .bed')
  return layer && parseFloat(layer.style.transform.split('(')[1]!) + 210
}
const hearts = () => document.querySelectorAll('.heart').length
const isAwake = () => !find('.dog')!.classList.contains('sleeping')

async function send(type: string, target: Element | null | undefined, x: number, more: PointerEventInit = {}) {
  const init = { bubbles: true, isPrimary: true, pointerId: 1, pointerType: 'mouse', buttons: type === 'pointerup' ? 0 : 1, clientX: 16 + x, clientY: 700 }
  target!.dispatchEvent(new PointerEvent(type, { ...init, ...more }))
  await flushPromises()
}
/** From the press on something to letting it go. */
async function drag(target: Element | null | undefined, from: number, to: number) {
  await send('pointerdown', target, from)
  await send('pointermove', target, (from + to) / 2)
  await send('pointermove', target, to)
}
async function press(key: string) {
  document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }))
  await flushPromises()
}

describe('in the shop', () => {
  beforeEach(() => void (state.shelf = { ...state.shelf, dog: null }))

  it('it is bought with its bed, which the own shelf shows at once', async () => {
    await open()
    expect([bed(), find('.shelf')!.classList.contains('floored')]).toEqual([null, false])
    await openShop()
    expect(card()).toBe('Wiener dogWith its own bedWiener dog, 10,000 coins')
    await click('Wiener dog, 10,000 coins')
    expect(find('dialog')).toBeNull()
    expect(sent).toEqual([['POST', {}]])
    expect([bed(), find('.shelf')!.classList.contains('floored')]).toEqual([850, true])
    expect(note()).toBe('Click the dog to pet it.')
    await openShop()
    expect(card()).toBe('Wiener dogWith its own bed In use')
  })

  it('it leads from the shelf of a friend to the own one', async () => {
    const page = await open('8')
    await openShop()
    await click('Wiener dog, 10,000 coins')
    expect(page.vm.$router.currentRoute.value.path).toBe('/')
    page.unmount()
    await open()
    expect([bed(), note()]).toEqual([850, 'Click the dog to pet it.'])
    expect(sent).toHaveLength(1)
  })

  it('it is not there if it could not be paid', async () => {
    await open()
    state.coins = 9999
    await click('Shop, you have 12,000 coins')
    await click('Wiener dog, 10,000 coins')
    expect(textOf(find('dialog [role="alert"]'))).toBe('You don’t have enough coins.')
    expect(bed()).toBeNull()
  })

  it('it is placed again for free where it was', async () => {
    state.shelf = { ...state.shelf, dog: { x: 300, away: true } }
    await open()
    expect([bed(), find('.shelf')!.classList.contains('floored')]).toEqual([null, false])
    await openShop()
    await click('Place it, Wiener dog')
    expect(sent).toEqual([['PUT', { x: 300, away: false }]])
    expect(bed()).toBe(300)
  })
})

describe('the bed', () => {
  it('is dragged to the side, but not past the ends of the shelf', async () => {
    await open()
    await drag(button('Dog bed'), 800, 500)
    await send('pointerup', window as unknown as Element, 500)
    expect(sent).toEqual([['PUT', { x: 550, away: false }]])
    expect([bed(), box()]).toEqual([550, null])
    await drag(button('Dog bed'), 500, -800)
    await send('pointerup', window as unknown as Element, -800)
    expect(sent.at(-1)).toEqual(['PUT', { x: 210, away: false }])
  })

  it('goes back with the Esc key while it is dragged', async () => {
    await open()
    await drag(button('Dog bed'), 800, 500)
    await press('Escape')
    await send('pointerup', window as unknown as Element, 500)
    expect([bed(), sent]).toEqual([850, []])
  })

  it('has a box with its name, which puts it away', async () => {
    await open()
    await send('pointerdown', button('Dog bed'), 700)
    await send('pointerup', button('Dog bed'), 700)
    expect(box()?.getAttribute('aria-label')).toBe('Dog bed')
    await click('Put away')
    expect(sent).toEqual([['PUT', { x: 850, away: true }]])
    expect([bed(), box(), note()]).toEqual([null, null, 'You can place it again in the shop.'])
    expect(find('.shelf')!.classList.contains('floored')).toBe(false)
  })

  it('works with the keyboard', async () => {
    await open()
    button('Dog bed')!.focus()
    await press('ArrowRight')
    await press('ArrowRight')
    expect([bed(), sent.at(-1)]).toEqual([890, ['PUT', { x: 890, away: false }]])
    await press('ArrowLeft')
    expect(bed()).toBe(850)
    await click('Dog bed')
    expect(textOf(document.activeElement)).toBe('Put away')
    await press('Escape')
    expect([box(), document.activeElement]).toEqual([null, button('Dog bed')])
    await click('Dog bed')
    await click('Put away')
    expect(document.activeElement!.closest('[aria-label="Books"]')).not.toBeNull()
  })

  it('stays where the user has put it, and a text says so until it is saved', async () => {
    await open()
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    isDown = true
    button('Dog bed')!.focus()
    await press('ArrowLeft')
    expect([bed(), note()]).toEqual([810, unsaved])
    isDown = false
    await vi.advanceTimersByTimeAsync(5000)
    await flushPromises()
    expect(sent).toEqual([['PUT', { x: 810, away: false }]])
    expect(note()).not.toBe(unsaved)
  })
})

describe('the dog', () => {
  const fake = () =>
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame', 'performance'] })
  const outline = () => find('.dog .outline')

  it('is petted with a click or by stroking it, and the view stays', async () => {
    fake()
    await open()
    const view = find('.content')!.style.transform
    await send('pointerdown', outline(), 850)
    expect(hearts()).toBe(1)
    await send('pointermove', outline(), 900)
    await vi.advanceTimersByTimeAsync(8000)
    expect([isAwake(), hearts() > 5]).toEqual([true, true])
    await send('pointerup', outline(), 900)
    await vi.advanceTimersByTimeAsync(4000)
    expect(isAwake()).toBe(false)
    expect([find('.content')!.style.transform, box(), sent]).toEqual([view, null, []])
  })

  it('takes a heart away again when it has come up', async () => {
    await open()
    await click('Pet the dog')
    expect(hearts()).toBe(1)
    find('.heart')!.dispatchEvent(new Event('animationend'))
    await flushPromises()
    expect(hearts()).toBe(0)
  })

  it('is only there when its pictures are, but has its room before', async () => {
    mount(ShelfPage, { attachTo: document.body, global: { plugins: [createTestRouter()] } })
    await flushPromises()
    expect([bed(), find('.shelf')!.classList.contains('floored')]).toEqual([null, true])
    arrive()
    await flushPromises()
    expect(bed()).toBe(850)
  })

  it('needs no timers behind an overlay, in the background or when the page is closed', async () => {
    fake()
    const page = await open()
    const count = async () => {
      await vi.advanceTimersByTimeAsync(3000)
      return vi.getTimerCount()
    }
    expect(await count()).toBe(1)
    await click('Add a book')
    expect(await count()).toBe(0)
    find('dialog')!.dispatchEvent(new Event('cancel'))
    await flushPromises()
    expect(await count()).toBe(1)
    const hide = async (hidden: boolean) => {
      vi.spyOn(document, 'hidden', 'get').mockReturnValue(hidden)
      document.dispatchEvent(new Event('visibilitychange'))
      await flushPromises()
    }
    await hide(true)
    expect(await count()).toBe(0)
    await hide(false)
    expect(await count()).toBe(1)
    page.unmount()
    expect(await count()).toBe(0)
  })

  it('just sleeps if the user wants no movements, and still gets a heart', async () => {
    isCalm = true
    fake()
    await open()
    await send('pointerdown', outline(), 850)
    await send('pointerup', outline(), 850)
    await vi.advanceTimersByTimeAsync(20_000)
    expect([isAwake(), hearts(), vi.getTimerCount()]).toEqual([false, 1, 0])
  })

  it('gets darker in a search', async () => {
    const page = await open()
    await page.get('[name="search"]').setValue('Momo')
    expect(find('.layer')!.classList.contains('missed')).toBe(true)
  })
})

it('visitors can pet the dog, but not move its bed', async () => {
  await open('8')
  expect([bed(), button('Dog bed')]).toEqual([400, undefined])
  await click('Pet the dog')
  expect(hearts()).toBe(1)
  await drag(find('.layer .bed'), 400, 600)
  await send('pointerup', window as unknown as Element, 600)
  expect([bed(), box(), sent]).toEqual([400, null, []])
})
