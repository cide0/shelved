// The top 5 books on both shelves. Without animations, as if the user had asked for less motion.
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { Book } from '../../shared/books.ts'
import { plainShelf } from '../../shared/shelf.ts'
import { addDialogs } from './components/testDialog.ts'
import { createTestRouter } from './components/testRouter.ts'
import { user } from './session.ts'
import ShelfPage from './ShelfPage.vue'

enableAutoUnmount(afterEach)

const jonas = { id: 8, username: 'Jonas', picture: null }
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

let books: Book[]
let topBooks: number[]
let sent: number[][]
let answer: () => Response | Promise<Response>
/** The time for clicks. */
let now: number

beforeEach(() => {
  addDialogs()
  user.value = { id: 7, username: 'Mira', isAdmin: false, picture: null, bookLanguage: 'en' }
  topBooks = [3, 1]
  sent = []
  answer = () => new Response(null, { status: 204 })
  now = 0
  vi.spyOn(performance, 'now').mockImplementation(() => now)
  books = [1, 2, 3, 4, 5, 6].map((id) => book(id, id === 5 ? { rating: 4, author: 'Erich Kästner' } : {}))
  vi.stubGlobal('fetch', async (path: string, { method = 'GET', body }: RequestInit = {}) => {
    if (path === '/api/books/top') {
      sent.push(JSON.parse(body as string))
      return answer()
    }
    if (path === '/api/shelves/8') {
      const borrowing = { available: [], asked: [], isShelfFull: false }
      return Response.json({ owner: jonas, books, shelf: plainShelf, topBooks, borrowing })
    }
    if (path === '/api/books' && method === 'GET') {
      return Response.json({ books, topBooks, shelf: { ...plainShelf, owned: [] } })
    }
    if (path.endsWith('/entries')) return Response.json({ quotes: [], notes: [] })
    if (path.endsWith('/ratings')) return Response.json([])
    return method === 'GET' ? Response.json({ count: 0 }) : new Response(null, { status: 204 })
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
})
afterEach(() => {
  user.value = null
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const all = (selector: string) => [...document.querySelectorAll<HTMLElement>(selector)]
/** The one for a free place also has its number. */
const button = (label: string) =>
  all('button').find((button) => button.getAttribute('aria-label') === label || button.textContent!.endsWith(label))
async function click(label: string, detail = 0) {
  expect(button(label), label).toBeDefined()
  button(label)!.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail }))
  await flushPromises()
}
/** Without an id, it is the own shelf. */
async function open(id?: string) {
  mount(ShelfPage, { attachTo: document.body, props: { id }, global: { plugins: [createTestRouter()] } })
  await flushPromises()
  await click(id ? 'Jonas’s top 5 books' : 'Your top 5 books')
}
const titles = () => all('dialog [data-book] .text strong').map((title) => title.textContent)
const choices = () => all('dialog .choices button > strong').map((title) => title.textContent)

it('fills the places one after the other', async () => {
  await open()
  expect(titles()).toEqual(['Book 3', 'Book 1'])
  expect(all('dialog .number').map((number) => number.textContent)).toEqual(['1', '2', '3', '4', '5'])
  await click('Choose a book')
  expect(document.querySelector('dialog h2')!.textContent).toBe('Choose number 3')
  // The best rated one first, and none that is already there.
  expect(choices()).toEqual(['Book 5', 'Book 2', 'Book 4', 'Book 6'])
  const field = document.querySelector<HTMLInputElement>('dialog input')!
  expect(document.activeElement).toBe(field)
  field.value = 'kastner'
  field.dispatchEvent(new Event('input'))
  await flushPromises()
  expect(choices()).toEqual(['Book 5'])
  all('dialog .choices button')[0]!.click()
  await flushPromises()
  expect(sent).toEqual([[3, 1, 5]])
  expect(titles()).toEqual(['Book 3', 'Book 1', 'Book 5'])
  expect(document.activeElement).toBe(button('Choose a book'))
})

it('changes the order, and the focus stays with the book', async () => {
  topBooks = [3, 1, 2, 4, 5]
  await open()
  expect(button('Choose a book')).toBeUndefined()
  await click('Move “Book 1” up')
  expect(titles().slice(0, 3)).toEqual(['Book 1', 'Book 3', 'Book 2'])
  expect(document.activeElement).toBe(button('Move “Book 1” down'))
  expect(document.querySelector('dialog [role="status"]')!.textContent).toBe('“Book 1” is number 1 now.')
  await click('Move “Book 1” down')
  await click('Move “Book 1” down')
  expect(sent).toEqual([[1, 3, 2, 4, 5], [3, 1, 2, 4, 5], [3, 2, 1, 4, 5]])
  expect((button('Move “Book 3” up') as HTMLButtonElement).disabled).toBe(true)
  expect((button('Move “Book 5” down') as HTMLButtonElement).disabled).toBe(true)
})

it('removes a book, but not the next one with a double click', async () => {
  await open()
  now = 1000
  await click('Remove “Book 3” from your top 5', 1)
  now = 1100
  await click('Remove “Book 1” from your top 5', 2)
  expect(sent).toEqual([[1]])
  expect(document.activeElement).toBe(button('Remove “Book 1” from your top 5'))
})

it('saves only the last one of several quick changes, after the first one', async () => {
  topBooks = [1, 2, 3]
  await open()
  let finish = () => {}
  answer = () => new Promise((resolve) => (finish = () => resolve(new Response(null, { status: 204 }))))
  await click('Move “Book 3” up')
  await click('Move “Book 3” up')
  await click('Move “Book 2” up')
  expect(sent).toEqual([[1, 3, 2]])
  finish()
  await flushPromises()
  expect(sent).toEqual([[1, 3, 2], [3, 2, 1]])
  finish()
  await flushPromises()
  expect(titles()).toEqual(['Book 3', 'Book 2', 'Book 1'])
  expect(sent).toHaveLength(2)
})

it('says why a change can’t be saved, and takes it back', async () => {
  await open()
  answer = () => Response.json({ errors: { form: 'One of these books is no longer on your shelf.' } }, { status: 409 })
  await click('Move “Book 1” up')
  expect(titles()).toEqual(['Book 3', 'Book 1'])
  expect(document.querySelector('dialog [role="alert"]')!.textContent).toBe('One of these books is no longer on your shelf.')
})

it('can only be looked at on the shelf of a friend', async () => {
  await open('8')
  expect(titles()).toEqual(['Book 3', 'Book 1'])
  expect(all('dialog .number')).toHaveLength(2)
  const buttons = all('dialog button').map((button) => button.getAttribute('aria-label') ?? button.querySelector('strong')!.textContent)
  expect(buttons).toEqual(['Close', 'Book 3', 'Book 1'])
})

it('says so when a friend has chosen nothing', async () => {
  topBooks = []
  await open('8')
  expect(document.querySelector('dialog .empty')!.textContent).toBe('Jonas hasn’t chosen a top 5 yet.')
})

/** The book in the list, and not one of the buttons next to it. */
const inList = (title: string) => all('dialog [data-book] .book').find((book) => book.querySelector('strong')!.textContent === title)!
async function choose(title: string, detail = 0) {
  inList(title).dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail }))
  await flushPromises()
}
/** The places in the row on the shelf of the books that are taken out. */
const taken = () => all('[aria-label="Books"] li').flatMap((item, index) => (item.classList.contains('taken') ? [index + 1] : []))

it.each([undefined, '8'])('takes a book off the shelf, and the focus goes with it (shelf %s)', async (id) => {
  await open(id)
  await choose('Book 3')
  expect(document.querySelector('dialog .place')).toBeNull()
  expect(all('dialog')).toHaveLength(1)
  expect(taken()).toEqual([3])
  expect(document.querySelector('dialog')!.contains(document.activeElement)).toBe(true)
  // Back on the shelf, it is as if the book had been opened there.
  document.querySelector('dialog')!.dispatchEvent(new Event('cancel', { cancelable: true }))
  await flushPromises()
  expect(all('dialog')).toHaveLength(0)
  expect(taken()).toEqual([])
  expect(document.activeElement).toBe(all('[aria-label="Books"] li button')[2])
  expect(sent).toEqual([])
})

it('takes out a book that the search has not found', async () => {
  await open()
  const field = document.querySelector<HTMLInputElement>('[name="search"]')!
  field.value = 'kastner'
  field.dispatchEvent(new Event('input'))
  await flushPromises()
  await choose('Book 1', 1)
  expect(taken()).toEqual([1])
})

it('takes out no book with a double click that was meant for something else', async () => {
  await open()
  // The first click has opened the list.
  await choose('Book 3', 2)
  now = 1000
  await click('Move “Book 1” up', 1)
  now = 1100
  await choose('Book 3', 1)
  expect(taken()).toEqual([])
  expect(titles()).toEqual(['Book 1', 'Book 3'])
  now = 1700
  await choose('Book 3', 1)
  expect(taken()).toEqual([3])
})

it('says so when there is no room on the shelf for the book', async () => {
  books = Array.from({ length: 65 }, (_, index) => book(index + 1, { pages: 900, pose: null }))
  topBooks = [65]
  await open()
  await choose('Book 65')
  expect(all('dialog')).toHaveLength(0)
  expect(document.querySelector('.note')!.textContent).toBe('There is no place for “Book 65” on the shelf right now.')
})

// The places are 100 pixels high, one below the other.
function press(title: string, y: number, more: PointerEventInit = {}) {
  const row = inList(title)
  const places = all('dialog .place')
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    const index = places.indexOf(this.closest<HTMLElement>('.place')!)
    return index < 0 ? new DOMRect(0, 0, 300, 100 * places.length) : new DOMRect(0, 100 * index, 300, 100)
  })
  point('pointerdown', y, more, row)
}
function point(name: string, clientY: number, more: PointerEventInit = {}, target: EventTarget = window) {
  const all = { bubbles: true, cancelable: true, isPrimary: true, pointerId: 1, pointerType: 'mouse', buttons: 1, clientY, ...more }
  target.dispatchEvent(new PointerEvent(name, all))
}
const heldBook = () => document.querySelector('dialog .held strong')?.textContent
const shiftOf = (title: string) => inList(title).closest<HTMLElement>('.row')!.style.translate

it('sorts the books by dragging them, and saves once', async () => {
  topBooks = [1, 2, 3]
  await open()
  press('Book 1', 50)
  point('pointermove', 52)
  await flushPromises()
  expect(heldBook()).toBeUndefined()
  point('pointermove', 60)
  await flushPromises()
  expect(heldBook()).toBe('Book 1')
  // Far below the last book, where the free places are.
  point('pointerup', 480)
  await flushPromises()
  expect(titles()).toEqual(['Book 2', 'Book 3', 'Book 1'])
  expect(sent).toEqual([[2, 3, 1]])
  expect(heldBook()).toBeUndefined()
  expect(['Book 1', 'Book 2', 'Book 3'].map(shiftOf)).toEqual(['', '', ''])
  expect(document.querySelector('dialog [role="status"]')!.textContent).toBe('“Book 1” is number 3 now.')
  // The click that follows is not meant for the book, but the next one is.
  now = 1000
  await choose('Book 1', 1)
  expect(taken()).toEqual([])
  press('Book 1', 250)
  point('pointerup', 250)
  await choose('Book 1', 1)
  expect(taken()).toEqual([1])
})

it('makes room for the dragged book, and saves nothing when it goes back', async () => {
  topBooks = [1, 2, 3]
  await open()
  press('Book 3', 250)
  point('pointermove', 240)
  await vi.waitFor(() => expect(heldBook()).toBe('Book 3'))
  point('pointermove', 130)
  await vi.waitFor(() => expect(['Book 1', 'Book 2', 'Book 3'].map(shiftOf)).toEqual(['', '0px 100px', '0px -110px']))
  point('pointerup', 235)
  await flushPromises()
  expect(['Book 1', 'Book 2', 'Book 3'].map(shiftOf)).toEqual(['', '', ''])
  expect(sent).toEqual([])
})

it('puts the dragged book back with Esc, and the overlay stays open', async () => {
  await open()
  press('Book 3', 50)
  point('pointermove', 150)
  const pressEsc = (repeat: boolean) => {
    const event = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true, repeat })
    document.body.dispatchEvent(event)
    return event.defaultPrevented
  }
  expect(pressEsc(false)).toBe(true)
  expect(pressEsc(true)).toBe(true)
  document.body.dispatchEvent(new KeyboardEvent('keyup', { key: 'Escape', bubbles: true }))
  point('pointerup', 150)
  await flushPromises()
  expect(titles()).toEqual(['Book 3', 'Book 1'])
  expect(shiftOf('Book 3')).toBe('')
  expect(sent).toEqual([])
  // Without a dragged book, it closes the overlay as always.
  expect(pressEsc(false)).toBe(false)
})

it('lifts a book when a finger holds it, and scrolls when the finger moves at once', async () => {
  await open()
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  try {
    const finger = { pointerType: 'touch' }
    const touchMove = () => {
      const event = new Event('touchmove', { bubbles: true, cancelable: true })
      inList('Book 3').dispatchEvent(event)
      return event.defaultPrevented
    }
    press('Book 3', 50, finger)
    point('pointermove', 70, finger)
    vi.advanceTimersByTime(1000)
    expect(touchMove()).toBe(false)
    point('pointerup', 150, finger)
    expect(sent).toEqual([])
    press('Book 3', 50, finger)
    vi.advanceTimersByTime(1000)
    expect(touchMove()).toBe(true)
    point('pointermove', 150, finger)
    point('pointerup', 150, finger)
    expect(sent).toEqual([[1, 3]])
  } finally {
    vi.useRealTimers()
  }
})

it('ends the drag when the order changes in the meantime', async () => {
  topBooks = [1, 2, 3]
  await open()
  press('Book 1', 50)
  point('pointermove', 150)
  await click('Move “Book 3” up')
  expect(heldBook()).toBeUndefined()
  point('pointerup', 250)
  await flushPromises()
  expect(titles()).toEqual(['Book 1', 'Book 3', 'Book 2'])
  expect(['Book 1', 'Book 2', 'Book 3'].map(shiftOf)).toEqual(['', '', ''])
  expect(sent).toEqual([[1, 3, 2]])
})

it('drags nothing on the shelf of a friend', async () => {
  await open('8')
  press('Book 3', 50)
  point('pointermove', 150)
  await flushPromises()
  expect(heldBook()).toBeUndefined()
  point('pointerup', 150)
  expect(sent).toEqual([])
})
