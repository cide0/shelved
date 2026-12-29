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
import { ownShelf } from './ownShelf.ts'
import { user } from './session.ts'
import ShelfPage from './ShelfPage.vue'

enableAutoUnmount(afterEach)

const book: Book = {
  id: 1, title: 'Momo', author: 'Michael Ende', isbn: null, pages: 300, googleId: null, owned: true, reading: null, timesRead: 0,
  rating: null, comment: '', coverUrl: null, coverSize: null, spineColor: '#7A5BD0', textColor: '#FFFFFF', height: 140, pose: null,
}
const jonas = { id: 8, username: 'Jonas', picture: null }
const unsaved = 'Your last changes aren’t saved yet. The app keeps trying.'

let state: { coins: number; shelf: OwnShelf; friendDog: Dog | null }
let sent: [method: string, body: any][]
let isDown: boolean
let isCalm: boolean
/** How wide the name of the dog is. */
let tagWidth: number
/** Lets the pictures of the dog arrive. */
let arrive: () => void

beforeEach(() => {
  addDialogs()
  letTimePass()
  state = { coins: 12_000, shelf: { ...plainShelf, owned: [], sectionsAway: 0, topsAway: 0, dog: { x: 850, away: false } }, friendDog: { x: 400, away: false } }
  sent = []
  isDown = false
  isCalm = false
  tagWidth = 80
  user.value = { id: 7, username: 'Mira', isAdmin: false, picture: null, bookLanguage: 'en' }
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
    if (path === '/api/shelf/dog/name') {
      if (isDown) return new Response('', { status: 503 })
      const { name } = JSON.parse(body as string)
      sent.push([method, { name }])
      // The place that is saved can be older than the one on the page.
      const { x, away } = state.shelf.dog!
      state.shelf = { ...state.shelf, dog: { x, away, ...(name.trim() && { name: name.trim() }) } }
      return Response.json(state.shelf)
    }
    if (path === '/api/shelf/sections') {
      const dog = { ...state.shelf.dog!, x: 890 }
      return Response.json((state.shelf = { ...state.shelf, sections: 0, sectionsAway: 1, dog }))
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
  // The shelf is drawn at its own size, 30 to the right and 26 down.
  const sizeOf = ({ classList }: HTMLElement) =>
    classList.contains('tag') ? [tagWidth, 40] : classList.contains('area') ? [1146, 786] : [1100, 752]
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
const card = () => textOf([...document.querySelectorAll('dialog h4')].find((name) => textOf(name) === 'Wiener dog')?.closest('section'))
const note = () => textOf(find('.note'))
const box = () => find('[role="group"].decoration')
/** The middle of the bed. */
const bed = () => {
  const layer = find('.layer .bed')
  return layer && parseFloat(layer.style.transform.split('(')[1]!) + 210
}
const hearts = () => document.querySelectorAll('.heart').length
const isAwake = () => !find('.dog')!.classList.contains('sleeping')
/** Out of its bed. */
const isUp = () => !find('.dog')!.matches('.sleeping, .awake')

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

it('its bed moves in front of what is left when a side extension is put away', async () => {
  state.shelf = { ...state.shelf, sections: 1, dog: { x: 1440, away: false } }
  await open()
  expect(bed()).toBe(1440)
  await openShop()
  await click('Put away, Shelf side extension')
  expect([bed(), ownShelf.value!.dog]).toEqual([890, { x: 890, away: false }])
})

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
    expect(note()).toBe('Click the dog to wake it.')
    await openShop()
    expect(card()).toBe('Wiener dogPlaced Put away, Wiener dog')
  })

  it('it leads from the shelf of a friend to the own one', async () => {
    const page = await open('8')
    await openShop()
    await click('Wiener dog, 10,000 coins')
    expect(page.vm.$router.currentRoute.value.path).toBe('/')
    page.unmount()
    await open()
    expect([bed(), note()]).toEqual([850, 'Click the dog to wake it.'])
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

  it('it is put away and placed again, and keeps its place and its name', async () => {
    state.shelf = { ...state.shelf, dog: { x: 300, away: false, name: 'Waldi' } }
    await open()
    await openShop()
    button('Put away, Wiener dog')!.focus()
    await click('Put away, Wiener dog')
    expect(sent).toEqual([['PUT', { x: 300, away: true }]])
    expect([bed(), card()]).toEqual([null, 'Wiener dogPut away Place it, Wiener dog'])
    expect(document.activeElement).toBe(button('Place it, Wiener dog'))
    await click('Place it, Wiener dog')
    expect([bed(), find('dialog')]).toEqual([300, null])
    expect(ownShelf.value!.dog).toEqual({ x: 300, away: false, name: 'Waldi' })
  })

  it.each([
    ['the own shelf', undefined],
    ['the shelf of a friend', '8'],
  ])('it stays if it can’t be put away on %s, with a short text', async (_name, id) => {
    state.shelf = { ...state.shelf, dog: { x: 300, away: false, name: 'Waldi' } }
    await open(id)
    await openShop()
    isDown = true
    button('Put away, Wiener dog')!.focus()
    await click('Put away, Wiener dog')
    expect(card()).toBe('Wiener dogPlaced Put away, Wiener dogSomething went wrong. Try again in a moment.')
    expect(document.activeElement).toBe(button('Put away, Wiener dog'))
    expect(ownShelf.value!.dog).toEqual({ x: 300, away: false, name: 'Waldi' })
    // It works right away, without waiting for the shelf that tries again by itself.
    isDown = false
    await click('Put away, Wiener dog')
    expect(sent).toEqual([['PUT', { x: 300, away: true }]])
    expect(card()).toBe('Wiener dogPut away Place it, Wiener dog')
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
    expect(document.activeElement).toBe(find('[name="dogName"]'))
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
    await vi.advanceTimersByTimeAsync(3500)
    expect(isUp()).toBe(true)
    await vi.advanceTimersByTimeAsync(80_000)
    expect(isAwake()).toBe(false)
    expect([find('.content')!.style.transform, box(), sent]).toEqual([view, null, []])
  })

  it('gets up after the Enter key, but not after a click on its bed', async () => {
    fake()
    await open()
    await send('pointerdown', button('Dog bed'), 700)
    await send('pointerup', button('Dog bed'), 700)
    await vi.advanceTimersByTimeAsync(60_000)
    expect([Boolean(box()), isAwake(), hearts()]).toEqual([true, false, 0])
    await press('Escape')
    button('Pet the dog')!.click()
    await vi.advanceTimersByTimeAsync(2000)
    expect([isAwake(), isUp()]).toEqual([true, false])
    await vi.advanceTimersByTimeAsync(2800)
    expect([isUp(), hearts() > 5]).toEqual([true, true])
  })

  it('only draws the big pictures that it needs soon, as phones have no memory for all of them', async () => {
    fake()
    await open()
    const drawn = () => ['.lying', '.dog .turn', '.dog .picture:not(.turn)'].map((picture) => Boolean(find(picture)))
    await vi.advanceTimersByTimeAsync(5000)
    expect(drawn()).toEqual([true, false, false])
    await send('pointerdown', outline(), 850)
    await send('pointerup', outline(), 850)
    const seen = new Set<string>()
    for (let i = 0; i < 1600; i++) {
      await vi.advanceTimersByTimeAsync(50)
      seen.add(String(drawn()))
    }
    // In its bed, awake in it, and out of it, or on its way there.
    expect(seen).toContain('true,false,true')
    expect(seen).toContain('false,true,true')
    expect(seen).not.toContain('true,true,true')
    expect(drawn()).toEqual([true, false, false])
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

describe('the name of the dog', () => {
  beforeEach(() => {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(-14, -18, 1146, 786))
  })

  const tag = () => textOf(find('.tag'))
  const field = () => find<HTMLInputElement>('[name="dogName"]')!
  const outline = () => find('.dog .outline')!
  const hover = async (type: 'pointerenter' | 'pointerleave', more: PointerEventInit = {}) => {
    outline().dispatchEvent(new PointerEvent(type, { pointerType: 'mouse', ...more }))
    await flushPromises()
  }
  async function write(name: string) {
    await click('Dog bed')
    field().value = name
    field().dispatchEvent(new Event('input'))
    await click('Save')
  }
  const rename = (name?: string) => (state.shelf = { ...state.shelf, dog: { x: 850, away: false, name } })

  it('is written in the box of the bed, can be changed, and is shown at once', async () => {
    await open()
    await write('Waldi')
    expect([sent, box(), tag()]).toEqual([[['PUT', { name: 'Waldi' }]], null, 'Waldi'])
    expect(button('Pet Waldi')).toBeDefined()
    await click('Dog bed')
    expect([field().value, tag()]).toEqual(['Waldi', undefined])
    await press('Escape')
    await write('')
    expect([sent.at(-1), Boolean(button('Pet the dog'))]).toEqual([['PUT', { name: '' }], true])
  })

  it('is not sent again without a change, or with a move of the bed, which keeps it', async () => {
    rename('Waldi')
    await open()
    await write('Waldi ')
    expect([sent, box()]).toEqual([[], null])
    button('Dog bed')!.focus()
    await press('ArrowRight')
    expect(sent).toEqual([['PUT', { x: 890, away: false }]])
    expect(button('Pet Waldi')).toBeDefined()
    await write('Rex')
    expect([bed(), Boolean(button('Pet Rex'))]).toEqual([890, true])
  })

  it('stays in the field if it could not be saved', async () => {
    await open()
    isDown = true
    await write('Waldi')
    expect(textOf(box()!.querySelector('[role="alert"]'))).toBe('Something went wrong. Try again in a moment.')
    expect(field().value).toBe('Waldi')
    isDown = false
    await click('Save')
    expect(tag()).toBe('Waldi')
  })

  it('is above the dog for the mouse, as plain text', async () => {
    rename('<b>Rex</b>')
    await open()
    await hover('pointerenter')
    expect([tag(), find('.tag b')]).toEqual(['<b>Rex</b>', null])
    await hover('pointerleave')
    expect(tag()).toBeUndefined()
    await hover('pointerenter', { buttons: 1 })
    expect(tag()).toBeUndefined()
  })

  it.each([
    ['is close above the middle of its back, also when it is petted', 80, 125 + 6],
    ['is above its head if it is too wide to be next to it', 200, 161 + 3],
  ])('%s', async (_, width, whenPetted) => {
    tagWidth = width
    rename('Waldi')
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame', 'performance'] })
    await open()
    await hover('pointerenter')
    // How far its middle is to the right, and its lower edge above the floor.
    const place = () => ['--x', '--y'].map((name) => parseFloat(find('.tag')!.style.getPropertyValue(name)))
    expect(place()).toEqual([16 + 850, 8 - 125 - 6])
    await send('pointerdown', outline(), 850)
    await vi.advanceTimersByTimeAsync(1000)
    expect(hearts()).toBeGreaterThan(0)
    expect(place()).toEqual([16 + 850, 8 - whenPetted])
  })

  it('is shown for a moment after a touch', async () => {
    rename('Waldi')
    await open()
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    await hover('pointerenter', { pointerType: 'touch' })
    expect(tag()).toBeUndefined()
    await send('pointerdown', outline(), 850, { pointerType: 'touch' })
    await send('pointerup', outline(), 850, { pointerType: 'touch' })
    expect(tag()).toBe('Waldi')
    await vi.advanceTimersByTimeAsync(2600)
    expect(tag()).toBeUndefined()
  })

  it('without one, only the owner reads how to give it one', async () => {
    const page = await open()
    await hover('pointerenter')
    expect(tag()).toBe('Click the bed to name your dog')
    page.unmount()
    await open('8')
    await hover('pointerenter')
    expect(tag()).toBeUndefined()
  })

  it('is there for visitors too', async () => {
    state.friendDog = { x: 400, away: false, name: 'Waldi' }
    await open('8')
    await hover('pointerenter')
    expect([tag(), Boolean(button('Pet Waldi'))]).toEqual(['Waldi', true])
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
