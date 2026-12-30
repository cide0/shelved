// The list of all books on both shelves. Without animations, as if the user had asked for less motion.
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { Book } from '../../shared/books.ts'
import { plainShelf } from '../../shared/shelf.ts'
import { addDialogs } from './components/testDialog.ts'
import { createTestRouter } from './components/testRouter.ts'
import { user } from './session.ts'
import ShelfPage from './ShelfPage.vue'

enableAutoUnmount(afterEach)

const anna = { id: 8, username: 'Anna', picture: null }
const book = (id: number, title: string, author: string, more: Partial<Book> = {}): Book => ({
  id,
  title,
  author,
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
let isPhone: boolean
const scrollIntoView = vi.fn()
/** Tells everything on the page that the user can see it now. */
let reachEnd: () => Promise<void>

beforeEach(() => {
  addDialogs()
  Element.prototype.scrollIntoView = scrollIntoView
  user.value = { id: 7, username: 'Mira', isAdmin: false, picture: null, bookLanguage: 'en' }
  isPhone = false
  books = [
    book(1, 'momo', 'Michael Ende', { loan: { kind: 'lent', person: anna } }),
    book(2, 'Part 10', 'Jane Austen'),
    book(3, 'Emil', 'Erich Kästner', { loan: { kind: 'borrowed' } }),
    book(4, 'Part 2', 'Jane Austen'),
    book(5, 'Émile', 'Jean-Jacques Rousseau'),
    book(6, 'Zorro', 'Isabel Allende'),
  ]
  vi.stubGlobal('fetch', async (path: string, { method = 'GET' }: RequestInit = {}) => {
    if (path === '/api/shelves/8') {
      const borrowing = { available: [], asked: [], isShelfFull: false }
      return Response.json({ owner: anna, books, shelf: plainShelf, topBooks: [], borrowing })
    }
    if (path === '/api/books' && method === 'GET') {
      return Response.json({ books, topBooks: [], shelf: { ...plainShelf, owned: [] } })
    }
    if (path.endsWith('/entries')) return Response.json({ quotes: [], notes: [] })
    if (path.endsWith('/ratings')) return Response.json([])
    return method === 'GET' ? Response.json({ count: 0 }) : new Response(null, { status: 204 })
  })
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query.includes('reduced-motion') || (query.includes('coarse') && isPhone),
  }))
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(private callback: () => void) {}
      observe = () => this.callback()
      disconnect() {}
    },
  )
  const observers = new Map<object, (entries: { isIntersecting: boolean }[]) => void>()
  reachEnd = async () => {
    for (const tell of [...observers.values()]) tell([{ isIntersecting: true }])
    await flushPromises()
  }
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(private callback: (entries: { isIntersecting: boolean }[]) => void) {}
      observe = () => void observers.set(this, this.callback)
      disconnect = () => void observers.delete(this)
    },
  )
})
afterEach(() => {
  user.value = null
  Reflect.deleteProperty(Element.prototype, 'scrollIntoView')
  vi.unstubAllGlobals()
})

const all = (selector: string) => [...document.querySelectorAll<HTMLElement>(selector)]
const rows = () => all('dialog li button')
const titles = () => all('dialog li .text strong').map((title) => title.textContent)
const status = () => document.querySelector('dialog p[role="status"]')!.textContent
/** The number next to the title, and what a screen reader says instead. */
const count = () => all('dialog header .count > span').map((part) => part.textContent)
const field = () => document.querySelector<HTMLInputElement>('dialog input')
/** The places in the row on the shelf of the books that are taken out. */
const taken = () => all('[aria-label="Books"] li').flatMap((item, index) => (item.classList.contains('taken') ? [index + 1] : []))

/** Without an id, it is the own shelf. */
async function open(id?: string) {
  mount(ShelfPage, { attachTo: document.body, props: { id }, global: { plugins: [createTestRouter()] } })
  await flushPromises()
  await openList(id)
}
async function openList(id?: string) {
  document.querySelector<HTMLElement>(`[aria-label="${id ? 'Anna’s' : 'Your'} books as a list"]`)!.click()
  await flushPromises()
}
async function search(input: HTMLInputElement, text: string) {
  input.value = text
  input.dispatchEvent(new Event('input'))
  await flushPromises()
}
/** Without a detail, it is a click with the keyboard. */
async function choose(title: string, detail = 0) {
  const row = rows()[titles().indexOf(title)]!
  row.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail }))
  await flushPromises()
}

it.each([
  [undefined, 'Your books'],
  ['8', 'Anna’s books'],
])('shows all books sorted by title, whatever their capitals, accents and numbers are (shelf %s)', async (id, name) => {
  await open(id)
  expect(document.querySelector('dialog h2')!.textContent).toBe(name)
  expect(titles()).toEqual(['Emil', 'Émile', 'momo', 'Part 2', 'Part 10', 'Zorro'])
  expect(rows()[0]!.querySelector('.text')!.textContent).toBe('EmilErich KästnerBorrowed')
  expect(rows()[2]!.querySelector('.text')!.textContent).toContain('Lent to Anna')
})

it.each([undefined, '8'])('puts light on the covers of the books that its user is reading, also before their pictures are there (shelf %s)', async (id) => {
  books = [
    book(1, 'Emil', 'Erich Kästner', { reading: 'now' }),
    book(2, 'Momo', 'Michael Ende', { reading: 'wanted' }),
    book(3, 'Zorro', 'Isabel Allende', { reading: 'now', coverUrl: 'https://books.google.com/zorro' }),
  ]
  await open(id)
  expect(rows().map((row) => row.querySelectorAll('.cover .tint').length)).toEqual([1, 0, 1])
  expect(rows().map((row) => row.querySelector('.text .reading')?.textContent)).toEqual([
    'Currently reading',
    undefined,
    'Currently reading',
  ])
})

it.each([undefined, '8'])('grays out the books that are lent, borrowed or not owned (shelf %s)', async (id) => {
  books[1]!.owned = false
  await open(id)

  const muted = all('dialog li.muted .text strong').map((title) => title.textContent)
  expect(muted).toEqual(['Emil', 'momo', 'Part 10'])
})

it('finds the same books as the search of the shelf, and starts empty each time', async () => {
  await open()
  await search(field()!, 'KASTNER em')
  expect(titles()).toEqual(['Emil'])
  expect(scrollIntoView).toHaveBeenCalled()
  // The shelf itself is not searched.
  expect(document.querySelector<HTMLInputElement>('main [name="search"]')!.value).toBe('')
  await search(field()!, 'nothing like this')
  expect(titles()).toEqual([])
  expect(status()).toBe('No matching books')
  all('dialog [aria-label="Close"]')[0]!.click()
  await flushPromises()
  await openList()
  expect(field()!.value).toBe('')
  expect(titles()).toHaveLength(6)
})

it('shows the rows of a very full shelf bit by bit, but the search finds all books at once', async () => {
  books = Array.from({ length: 70 }, (_, index) => book(index + 1, `Book ${index + 1}`, 'Michael Ende'))
  await open()
  expect(titles()).toHaveLength(30)
  await reachEnd()
  expect(titles()).toHaveLength(60)
  await search(field()!, 'book 70')
  expect(titles()).toEqual(['Book 70'])
  await search(field()!, '')
  expect(titles()).toHaveLength(30)
  await reachEnd()
  await reachEnd()
  expect(titles()).toHaveLength(70)
  expect(titles().at(-1)).toBe('Book 70')
})

it.each([undefined, '8'])('counts the books of the list next to the title, also while searching (shelf %s)', async (id) => {
  await open(id)
  expect(count()).toEqual(['6', '6 books'])
  await search(field()!, 'austen')
  expect(count()).toEqual(['2', '2 books'])
  await search(field()!, 'momo')
  expect(count()).toEqual(['1', '1 book'])
  // Only the empty text is read out then.
  await search(field()!, 'nothing like this')
  expect(count()).toEqual(['0', ''])
})

it('counts all books of a very full shelf, also those whose rows are not there yet', async () => {
  books = Array.from({ length: 70 }, (_, index) => book(index + 1, `Book ${index + 1}`, 'Michael Ende'))
  await open()
  expect(titles()).toHaveLength(30)
  expect(count()).toEqual(['70', '70 books'])
})

const filter = (name: string) =>
  all('dialog [role="radiogroup"] label').find((label) => label.textContent.trim() === name)!.querySelector('input')!
const chosen = () => all('dialog [role="radiogroup"] label:has(:checked)').map((label) => label.textContent.trim())
async function show(name: string) {
  filter(name).click()
  await flushPromises()
}

it.each([undefined, '8'])('filters the books, also together with the search (shelf %s)', async (id) => {
  books = [
    book(1, 'A wanted', 'Jane Austen', { reading: 'wanted', owned: false }),
    book(2, 'B read', 'Jane Austen', { timesRead: 2, loan: { kind: 'lent' } }),
    book(3, 'C both', 'Michael Ende', { reading: 'wanted', timesRead: 1 }),
    book(4, 'D reading', 'Michael Ende', { reading: 'now' }),
    // Even if it was owned, it would be somebody else's book.
    book(5, 'E borrowed', 'Michael Ende', { timesRead: 1, loan: { kind: 'borrowed' } }),
  ]
  await open(id)
  expect(all('dialog [role="radiogroup"] label').map((label) => label.textContent.trim())).toEqual([
    'All',
    'Want to read',
    'Read',
    'Owned',
  ])
  expect(chosen()).toEqual(['All'])
  expect(titles()).toHaveLength(5)

  await show('Want to read')
  expect(chosen()).toEqual(['Want to read'])
  expect(titles()).toEqual(['A wanted', 'C both'])
  expect(scrollIntoView).toHaveBeenCalled()
  // Each one replaces the one before, and a second click changes nothing.
  await show('Read')
  await show('Read')
  expect(chosen()).toEqual(['Read'])
  expect(titles()).toEqual(['B read', 'C both', 'E borrowed'])
  await show('Owned')
  expect(chosen()).toEqual(['Owned'])
  expect(titles()).toEqual(['B read', 'C both', 'D reading'])
  expect(count()).toEqual(['3', '3 books'])

  await search(field()!, 'ende')
  expect(titles()).toEqual(['C both', 'D reading'])
  await search(field()!, 'borrowed')
  expect(status()).toBe('No matching books')
  expect(count()).toEqual(['0', ''])
  await show('All')
  expect(titles()).toEqual(['E borrowed'])
  await search(field()!, '')
  expect(titles()).toHaveLength(5)
  await show('Read')

  // It is not kept for the next time.
  all('dialog [aria-label="Close"]')[0]!.click()
  await flushPromises()
  await openList(id)
  expect(titles()).toHaveLength(5)
  expect(chosen()).toEqual(['All'])
})

it('shows the first rows again after a filter has changed', async () => {
  books = Array.from({ length: 70 }, (_, index) => book(index + 1, `Book ${index + 1}`, 'Michael Ende'))
  await open()
  await reachEnd()
  expect(titles()).toHaveLength(60)
  await show('Owned')
  expect(titles()).toHaveLength(30)
  expect(count()).toEqual(['70', '70 books'])
})

it('keeps the filter when Esc ends the search, also from one of the filters', async () => {
  await open()
  await search(field()!, 'momo')
  await show('Owned')
  const event = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
  filter('Owned').dispatchEvent(event)
  await flushPromises()
  expect(event.defaultPrevented).toBe(true)
  expect(field()!.value).toBe('')
  // All but the borrowed one.
  expect(titles()).toHaveLength(5)
})

it('ends the search with the first Esc', async () => {
  await open()
  await search(field()!, 'momo')
  const press = () => {
    const event = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
    field()!.dispatchEvent(event)
    return event
  }
  expect(press().defaultPrevented).toBe(true)
  await flushPromises()
  expect(titles()).toHaveLength(6)
  // The browser closes the overlay with the next one.
  expect(press().defaultPrevented).toBe(false)
})

it('starts in the search field, but not on a phone, where the keyboard would open', async () => {
  await open()
  expect(document.activeElement).toBe(field())
  all('dialog [aria-label="Close"]')[0]!.click()
  await flushPromises()
  isPhone = true
  await openList()
  expect(document.activeElement).not.toBe(field())
})

it.each([undefined, '8'])('takes a book off the shelf, also one that the search of the shelf has not found (shelf %s)', async (id) => {
  await open(id)
  all('dialog [aria-label="Close"]')[0]!.click()
  await flushPromises()
  await search(document.querySelector('main [name="search"]')!, 'zorro')
  await openList(id)
  expect(titles()).toHaveLength(6)
  await choose('momo')
  expect(all('dialog')).toHaveLength(1)
  expect(document.querySelector('dialog')!.getAttribute('aria-label')).toBe('momo by Michael Ende')
  expect(taken()).toEqual([1])
  // Back on the shelf, it is as if the book had been opened there.
  document.querySelector('dialog')!.dispatchEvent(new Event('cancel', { cancelable: true }))
  await flushPromises()
  expect(taken()).toEqual([])
  expect(document.activeElement).toBe(all('[aria-label="Books"] li button')[0])
})

it('takes out no book with the second click on the button that opened the list', async () => {
  await open()
  await choose('momo', 2)
  expect(taken()).toEqual([])
  await choose('momo', 1)
  expect(taken()).toEqual([1])
})

it.each([
  [undefined, 'Your shelf is still empty. Add a book with the plus button.'],
  ['8', 'Anna has no books here yet.'],
])('says so when the shelf is empty (shelf %s)', async (id, text) => {
  books = []
  await open(id)
  expect(status()).toBe(text)
  expect(field()).toBeNull()
  expect(all('dialog [role="radiogroup"]')).toEqual([])
  expect(count()).toEqual([])
})
