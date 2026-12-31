// The page of a book and its bookmark, on the shelf, in the list and in a book that was taken out.
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { OwnBookmarks } from '../../shared/bookmarks.ts'
import { bookHeights, type Book } from '../../shared/books.ts'
import { plainShelf, shelf } from '../../shared/shelf.ts'
import { bounds, corners } from './arrange/geometry.ts'
import { inBook } from './bookmarks.ts'
import { bookSwipes } from './bookSwipes.ts'
import PageStepper from './components/PageStepper.vue'
import { letTimePass } from './components/testClock.ts'
import { addDialogs } from './components/testDialog.ts'
import { createTestRouter } from './components/testRouter.ts'
import { user } from './session.ts'
import { markThickness, shelfBookmark } from './shelf.ts'
import ShelfPage from './ShelfPage.vue'

enableAutoUnmount(afterEach)

const book = (id: number, title: string, more: Partial<Book> = {}): Book => ({
  id,
  title,
  author: 'Michael Ende',
  isbn: '',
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
  pose: { x: 100 + 60 * id, y: 121, angle: 0 },
  ...more,
})
let books: Book[]
let bookmarks: OwnBookmarks
let sent: [path: string, body: any][]
let answer: ((body: any) => Response) | undefined
let isPhone: boolean
let isCalm: boolean

beforeEach(() => {
  addDialogs()
  letTimePass()
  user.value = { id: 7, username: 'mira', isAdmin: false, picture: null, bookLanguage: 'en' }
  books = [book(1, 'Momo', { reading: 'now', page: 46, bookmark: 'classic' }), book(2, 'Zorro')]
  bookmarks = { standard: 'classic', won: ['dragon'] }
  sent = []
  answer = undefined
  isPhone = false
  isCalm = true
  vi.stubGlobal('fetch', async (path: string, { method = 'GET', body }: RequestInit = {}) => {
    if (path === '/api/bookmarks') return Response.json(bookmarks)
    if (/books\/\d+\/(entries|ratings|google)$/.test(path)) return new Response('', { status: 503 })
    if (path === '/api/shelves/8') {
      const owner = { id: 8, username: 'Anna', picture: null }
      return Response.json({ owner, books, shelf: plainShelf, topBooks: [], borrowing: { available: [], asked: [], isShelfFull: false } })
    }
    if (path === '/api/books' && method === 'GET') return Response.json({ books, topBooks: [], shelf: { ...plainShelf, owned: [] } })
    if (method === 'GET') return Response.json({ count: 0 })
    const form = body && JSON.parse(body as string)
    delete form.zone
    sent.push([path, form])
    if (answer) return answer(form)
    const old = books.find(({ id }) => id === Number(path.split('/')[3]))!
    if (!path.endsWith('/progress')) return Response.json({ ...old, ...form, page: 0, bookmark: 'classic' })
    return Response.json({ page: old.page ?? 0, bookmark: old.bookmark ?? 'classic', ...form, ...(form.page && { page: Number(form.page) }) })
  })
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: (query.includes('reduced-motion') && isCalm) || (query.includes('hover: none') && isPhone) || (query.includes('coarse') && isPhone),
  }))
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(private callback: () => void) {}
      observe = () => this.callback()
      disconnect() {}
    },
  )
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      observe() {}
      disconnect() {}
    },
  )
  Element.prototype.scrollIntoView = vi.fn()
  Element.prototype.setPointerCapture = vi.fn()
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(1100)
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(664)
})
afterEach(() => {
  user.value = null
  Reflect.deleteProperty(Element.prototype, 'scrollIntoView')
  Reflect.deleteProperty(Element.prototype, 'setPointerCapture')
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const find = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector)
const all = (selector: string) => [...document.querySelectorAll<HTMLElement>(selector)]
const top = () => all('dialog').at(-1)!
const titles = () => all('dialog h2').map((title) => title.textContent)
async function click(element: HTMLElement) {
  element.focus()
  element.click()
  await flushPromises()
}
async function send(element: Element, type: string, more: PointerEventInit = {}) {
  element.dispatchEvent(
    new PointerEvent(type, { bubbles: true, isPrimary: true, pointerId: 1, pointerType: 'mouse', clientX: 0, clientY: 0, ...more }),
  )
  await flushPromises()
}
async function type(input: HTMLInputElement, text: string) {
  input.focus()
  input.value = text
  input.dispatchEvent(new Event('input'))
  await flushPromises()
}

/** Without an id, it is the own shelf. */
async function open(id?: string) {
  mount(ShelfPage, { attachTo: document.body, props: { id }, global: { plugins: [createTestRouter()] } })
  await flushPromises()
}
const onShelf = (index = 0) => all('[aria-label="Books"] li')[index]!
const point = async () => send(onShelf(), 'pointermove')
const stepper = () => find('.info [role="group"]')!
const shownPage = () => stepper().querySelector<HTMLInputElement>('input')!.value

/** Takes the first book off the shelf, with the keyboard. */
async function takeOut() {
  await click(onShelf().querySelector('button')!)
  await vi.waitFor(() => expect(find('dialog .book')).not.toBeNull())
  await flushPromises()
}

describe('the bookmark on the shelf', () => {
  it('sticks out of the books that somebody is reading', async () => {
    await open()
    expect(onShelf(0).querySelector('.mark')).not.toBeNull()
    expect(onShelf(1).querySelector('.mark')).toBeNull()
  })

  it('is further back in the book for a later page, and never beside it', () => {
    const at = (share: number, width = 40) => shelfBookmark(share, { width, height: 140 }).offset
    expect(at(0)).toBeGreaterThan(at(0.5))
    expect(at(0.5)).toBeCloseTo(0)
    expect(at(1)).toBeCloseTo(-at(0))
    expect(at(0) + markThickness / 2).toBeLessThan(20)
  })

  it('always fits below the next board, and is pushed into a book that stands on its head', () => {
    const { ceiling, board } = shelf.bays[0]!
    for (const height of [bookHeights.min, 130, bookHeights.max]) {
      const { out } = shelfBookmark(0.5, { width: 40, height })
      expect(height + out).toBeLessThan(board - ceiling)
      expect(out).toBeGreaterThan(5)
      expect(shelfBookmark(0.5, { width: 40, height }, 180).out).toBe(0)
      expect(shelfBookmark(0.5, { width: 40, height }, 90).out).toBe(shelfBookmark(0.5, { width: 40, height: 110 }).out)
    }
  })

  it('also fits there if the book leans', () => {
    const { ceiling, board } = shelf.bays[0]!
    const book = { width: 46, height: bookHeights.max }
    for (const angle of [-20, 10, 30]) {
      for (const at of [0, 1]) {
        const { offset, out } = shelfBookmark(at, book, angle)
        const radians = (angle * Math.PI) / 180
        const top = offset * Math.sin(radians) - (book.height / 2 + out) * Math.cos(radians)
        expect(bounds(corners(book, { x: 0, y: 0, angle })).bottom - top).toBeLessThan(board - ceiling)
      }
    }
  })

  it('needs a book that is being read', () => {
    expect(inBook(books[1]!)).toBeUndefined()
    expect(inBook({ ...books[0]!, reading: null })).toBeUndefined()
    expect(inBook(books[0]!)).toMatchObject({ bookmark: 'classic', page: 46 })
    expect(inBook({ ...books[0]!, page: undefined, progress: 0.25 })).toEqual({ bookmark: 'classic', at: 0.25, page: undefined })
  })
})

describe('the title of a book on the shelf', () => {
  it('has the page, which is shown at once and saved after a moment', async () => {
    await open()
    await point()
    expect(shownPage()).toBe('46')
    expect(stepper().textContent).toContain('of 200')
    vi.useFakeTimers()
    const on = stepper().querySelector<HTMLElement>('[aria-label="One page on"]')!
    await click(on)
    await click(on)
    expect(shownPage()).toBe('48')
    expect(sent).toEqual([])
    await vi.advanceTimersByTimeAsync(700)
    vi.useRealTimers()
    await flushPromises()
    expect(sent).toEqual([['/api/books/1/progress', { page: '48' }]])
    expect(shownPage()).toBe('48')
  })

  it('goes back to the saved page and says what is wrong', async () => {
    answer = () => Response.json({ errors: { form: 'Try again.' } }, { status: 500 })
    await open()
    await point()
    vi.useFakeTimers()
    await click(stepper().querySelector<HTMLElement>('[aria-label="One page on"]')!)
    await vi.advanceTimersByTimeAsync(700)
    vi.useRealTimers()
    await flushPromises()
    expect(shownPage()).toBe('46')
    expect(find('.info [role="alert"]')!.textContent).toContain('Try again.')
  })

  it('has nothing about the page on the shelf of a friend', async () => {
    books[0] = book(1, 'Momo', { reading: 'now', progress: 0.25, bookmark: 'dragon' })
    await open('8')
    expect(onShelf().querySelector('.mark')).not.toBeNull()
    await send(onShelf(), 'pointermove')
    expect(find('.info')!.textContent).toContain('Currently reading')
    expect(stepper()).toBeNull()
    expect(document.body.innerHTML).not.toMatch(/page \d/i)
  })
})

describe('the buttons beside the page', () => {
  const show = (page: number, pages: number | null = 200) => {
    const stepper = mount(PageStepper, { props: { page, pages }, attachTo: document.body })
    return { stepper, input: stepper.get('input'), last: () => stepper.emitted('change')?.at(-1) }
  }

  it('stop at both ends of the book', async () => {
    const { stepper, last } = show(200)
    await stepper.get('[aria-label="One page on"]').trigger('click')
    expect(last()).toBeUndefined()
    await stepper.setProps({ page: 0 })
    await stepper.get('[aria-label="One page back"]').trigger('click')
    expect(last()).toBeUndefined()
  })

  it('take a typed number, but no letters and nothing after the end', async () => {
    const { input, last } = show(46)
    await input.setValue('9x9')
    await input.trigger('keydown.enter')
    expect(last()).toEqual([99])
    await input.setValue('999')
    await input.trigger('blur')
    expect(last()).toEqual([200])
  })

  it('leave the page as it is if the field is empty', async () => {
    const { input, last } = show(46)
    await input.setValue('')
    await input.trigger('blur')
    expect(last()).toBeUndefined()
    expect(input.element.value).toBe('46')
  })

  it('go on while one of them is held', async () => {
    vi.useFakeTimers()
    const { stepper } = show(46)
    const on = stepper.get('[aria-label="One page on"]')
    await on.trigger('pointerdown', { button: 0 })
    await vi.advanceTimersByTimeAsync(450 + 90 * 3)
    await on.trigger('pointerup')
    const count = stepper.emitted('change')!.length
    expect(count).toBeGreaterThanOrEqual(3)
    // The click at its end is not one more.
    await on.trigger('click')
    await vi.advanceTimersByTimeAsync(1000)
    expect(stepper.emitted('change')).toHaveLength(count)
    vi.useRealTimers()
  })
})

describe('starting to read a book', () => {
  it('asks for the page after dragging it in the list', () => {
    const start = vi.fn()
    const { right } = bookSwipes(books[1]!, { canChange: () => true } as never, false, start)
    right!.run()
    expect(start).toHaveBeenCalledWith(books[1])
  })

  it.each([
    ['Save', '120', [['/api/books/2/progress', { page: '120', isStart: true }]]],
    ['Skip', '', []],
  ])('in the list opens the question, and "%s" ends it', async (text, page, saved) => {
    await open()
    await click(find('[aria-label="Your books as a list"]')!)
    await click(all('dialog .dots')[1]!)
    await click([...top().querySelectorAll('button')].find((button) => button.textContent!.trim() === 'Currently reading')!)
    expect(sent.shift()).toEqual(['/api/books/2', expect.objectContaining({ reading: 'now' })])
    expect(titles().at(-1)).toBe('What page are you on?')
    expect(document.activeElement).toBe(top().querySelector('.stepper input'))
    if (page) await type(top().querySelector('input')!, page)
    await new Promise((resolve) => setTimeout(resolve, 500))
    const button = [...top().querySelectorAll('button')].find((button) => button.textContent!.trim() === text)!
    await click(button)
    expect(sent).toEqual(saved)
    expect(titles()).not.toContain('What page are you on?')
  })
})

describe('the bookmark in a book that was taken out', () => {
  const mark = () => find('dialog .bookmark.pullable')!
  async function pull(way: number) {
    await send(mark(), 'pointerdown', { clientY: 300 })
    await send(mark(), 'pointermove', { clientY: 300 - way })
    await send(mark(), 'pointerup', { clientY: 300 - way })
  }

  it('can be pulled out by its reader, who then changes the page', async () => {
    await open()
    await takeOut()
    expect(mark().getAttribute('aria-label')).toBe('Bookmark on page 46. Change the page or the bookmark')
    await pull(120)
    expect(titles().at(-1)).toBe('Your bookmark')
    expect(top().textContent).toContain('Page 46 of 200 · 23%')
    const input = top().querySelector<HTMLInputElement>('.stepper input')!
    await type(input, '100')
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }))
    await flushPromises()
    expect(top().textContent).toContain('Page 100 of 200 · 50%')
    // Closing it saves without waiting.
    top().dispatchEvent(new Event('cancel', { cancelable: true }))
    await flushPromises()
    expect(sent).toEqual([['/api/books/1/progress', { page: '100' }]])
    expect(mark().getAttribute('aria-label')).toContain('page 100')
  })

  it('slides back after a short pull, and opens with a tap', async () => {
    await open()
    await takeOut()
    await pull(10)
    expect(titles()).not.toContain('Your bookmark')
    await pull(0)
    expect(titles()).toContain('Your bookmark')
  })

  it('gets another style just for this book, from those that the user has', async () => {
    await open()
    await takeOut()
    await pull(0)
    const choices = [...top().querySelectorAll<HTMLInputElement>('[type="radio"]')]
    expect(choices.map(({ value }) => value)).toEqual(['classic', 'dragon'])
    await click(choices[1]!)
    expect(sent).toEqual([['/api/books/1/progress', { bookmark: 'dragon' }]])
    expect(top().querySelector<HTMLInputElement>(':checked')!.value).toBe('dragon')
  })

  it('offers no choice if the user only has one', async () => {
    bookmarks = { standard: 'classic', won: [] }
    await open()
    await takeOut()
    await pull(0)
    expect(titles().at(-1)).toBe('Your bookmark')
    expect(top().querySelector('[type="radio"]')).toBeNull()
  })

  describe('that flies', () => {
    beforeEach(async () => {
      await open()
      await takeOut()
      isCalm = false
      vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance', 'setTimeout', 'clearTimeout'] })
    })
    afterEach(() => void vi.useRealTimers())
    const pass = async (time: number) => {
      await vi.advanceTimersByTimeAsync(time)
      await flushPromises()
    }
    const height = () => parseFloat(mark().style.height)
    const flight = () => top().classList.contains('flight')

    it('comes out of the pages, lands in the window, and goes back when that closes', async () => {
      const inBook = height()
      await pull(0)
      // The window is there from the start, so the focus is already in it.
      expect(titles()).toContain('Your bookmark')
      expect(top().contains(document.activeElement)).toBe(true)
      await pass(200)
      expect(height()).toBeGreaterThan(inBook)
      expect(mark().classList).not.toContain('away')
      await pass(300)
      expect(mark().classList).toContain('away')
      expect(flight()).toBe(true)
      await pass(700)
      expect(flight()).toBe(false)
      expect(top().querySelector('.scene .plate')).toBeNull()

      top().dispatchEvent(new Event('cancel', { cancelable: true }))
      // The way back takes just as long.
      await pass(900)
      expect(titles()).toContain('Your bookmark')
      expect(flight()).toBe(true)
      await pass(250)
      expect(titles()).not.toContain('Your bookmark')
      expect(mark().classList).not.toContain('away')
      expect(height()).toBeCloseTo(inBook)
    })

    it('turns around with Esc, and is back at once with a second one', async () => {
      const inBook = height()
      await pull(0)
      await pass(600)
      const escape = () => top().dispatchEvent(new Event('cancel', { cancelable: true }))
      escape()
      await pass(60)
      expect(titles()).toContain('Your bookmark')
      escape()
      await pass(20)
      expect(titles()).not.toContain('Your bookmark')
      expect(height()).toBeCloseTo(inBook)
      // It can be pulled out again.
      await pull(0)
      await pass(1200)
      expect(flight()).toBe(false)
    })

    it('also flies back if the browser closes the window by itself', async () => {
      await pull(0)
      await pass(1200)
      const window = top() as HTMLDialogElement
      window.dispatchEvent(new Event('cancel'))
      window.close()
      window.dispatchEvent(new Event('close'))
      await pass(100)
      expect(window.open).toBe(true)
      expect(flight()).toBe(true)
      await pass(1100)
      expect(titles()).not.toContain('Your bookmark')
    })

    it('follows the finger, and slides back if it was only pulled a little', async () => {
      const inBook = height()
      await send(mark(), 'pointerdown', { clientY: 300 })
      await send(mark(), 'pointermove', { clientY: 290 })
      const little = height()
      expect(little).toBeGreaterThan(inBook)
      await send(mark(), 'pointermove', { clientY: 260 })
      expect(height()).toBeGreaterThan(little)
      await send(mark(), 'pointermove', { clientY: 290 })
      await send(mark(), 'pointerup', { clientY: 290 })
      await pass(400)
      expect(titles()).not.toContain('Your bookmark')
      expect(height()).toBeCloseTo(inBook)
    })
  })

  it.each([bookHeights.min, bookHeights.max])('stays at its place while a book of the height %i flies off the shelf and back', async (height) => {
    books[0]!.height = height
    await open()
    isCalm = false
    vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance', 'setTimeout', 'clearTimeout'] })
    const place = () => {
      const { transform } = find('dialog .bookmark')!.style
      const [at, size] = /^(translate3d\(.+\)) scale\((.+)\)$/.exec(transform)!.slice(1)
      return { at, size: Number(size) }
    }
    const edge = () => find('dialog .book > .edge:not(.side)')
    /** Every step until the book is there. */
    const fly = async (time: number) => {
      const seen = []
      for (let now = 0; now < time; now += 40) {
        await vi.advanceTimersByTimeAsync(40)
        if (find('dialog')) seen.push(place())
      }
      return seen
    }

    await click(onShelf().querySelector('button')!)
    expect(edge()).not.toBeNull()
    const out = [place(), ...(await fly(1200))]
    expect(edge()).toBeNull()
    expect(out.at(-1)!.size).toBe(1)
    await click(find('dialog .close')!)
    const back = await fly(1000)
    expect(find('dialog')).toBeNull()

    expect(new Set([...out, ...back].map(({ at }) => at)).size).toBe(1)
    // There is less room for it on the shelf. It grows with the book, and never so fast that somebody would notice.
    for (const sizes of [out, back.reverse()].map((seen) => seen.map(({ size }) => size))) {
      expect(sizes).toEqual([...sizes].sort((a, b) => a - b))
      expect(Math.max(...sizes.slice(1).map((size, i) => size - sizes[i]!))).toBeLessThan(0.08)
    }
    vi.useRealTimers()
  })

  it('stays where it is for friends', async () => {
    books[0] = book(1, 'Momo', { reading: 'now', progress: 0.25, bookmark: 'dragon' })
    await open('8')
    await takeOut()
    const bookmark = find('dialog .bookmark')!
    expect(bookmark.tagName).toBe('DIV')
    expect(bookmark.textContent).toBe('')
    await send(bookmark, 'pointerdown', { clientY: 300 })
    await send(bookmark, 'pointermove', { clientY: 100 })
    await send(bookmark, 'pointerup', { clientY: 100 })
    expect(titles()).not.toContain('Your bookmark')
    expect(sent).toEqual([])
  })
})
