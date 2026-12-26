// Lent and borrowed books on both shelves. Without animations, as if the user had asked for less motion.
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Book, Loan } from '../../shared/books.ts'
import type { Entries } from '../../shared/entries.ts'
import type { AppNotification } from '../../shared/friends.ts'
import { answerBorrowRequest } from './borrowing.ts'
import ShelfBooks from './components/ShelfBooks.vue'
import { letTimePass } from './components/testClock.ts'
import { addDialogs } from './components/testDialog.ts'
import { createTestRouter } from './components/testRouter.ts'
import { loadNotifications } from './notifications.ts'
import { user } from './session.ts'
import ShelfPage from './ShelfPage.vue'

enableAutoUnmount(afterEach)

const mira = { id: 7, username: 'Mira', picture: null }
const jonas = { id: 8, username: 'Jonas', picture: null }
const lent: Loan = { kind: 'lent', person: jonas }
const borrowed: Loan = { kind: 'borrowed', person: jonas }

const book = (id: number, more: Partial<Book> = {}): Book => ({
  id,
  title: `Book ${id}`,
  author: 'Michael Ende',
  isbn: null,
  pages: 200,
  googleId: null,
  owned: more.loan?.kind !== 'borrowed',
  timesRead: 0,
  rating: null,
  comment: '',
  coverUrl: null,
  spineColor: '#7A5BD0',
  textColor: '#FFFFFF',
  height: 140,
  pose: { x: 100 + 32 * id, y: 121, angle: 0 },
  ...more,
})

let books: Book[]
let entries: Entries
let sent: [method: string, path: string, body: any][]
let answer: () => Response
/** The answer with the books waits for this. */
let slow: Promise<void> | undefined

beforeEach(() => {
  addDialogs()
  letTimePass()
  user.value = { ...mira, isAdmin: false }
  books = [book(0), book(1)]
  entries = { quotes: [], notes: [] }
  sent = []
  slow = undefined
  answer = () => new Response(null, { status: 204 })
  vi.stubGlobal('fetch', async (path: string, { method = 'GET', body }: RequestInit = {}) => {
    if (path.endsWith('/entries')) return Response.json(entries)
    if (path.endsWith('/ratings')) return Response.json([])
    if (path.endsWith('/google')) return new Response('', { status: 500 })
    if (path === '/api/notifications') return Response.json([news])
    if (path === '/api/shelves/8') {
      return Response.json({ owner: jonas, books, borrowing: { available: [], asked: [], isShelfFull: false } })
    }
    if (path === '/api/books' && method === 'GET') {
      const found = Response.json(books)
      await slow
      return found
    }
    if (method === 'GET') return Response.json({ count: 0 })
    sent.push([method, path, body && JSON.parse(body as string)])
    return answer()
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
  const sizeOf = (element: HTMLElement) => (element.classList.contains('area') ? [1132, 680] : [1100, 664])
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(function (this: HTMLElement) {
    return sizeOf(this)[0]!
  })
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (this: HTMLElement) {
    return sizeOf(this)[1]!
  })
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const news: AppNotification = {
  id: 1,
  kind: 'borrow_accepted',
  person: jonas,
  bookTitle: 'Book 5',
  borrowRequest: null,
  isNew: false,
}

/** Without an id, it is the own shelf. */
async function open(id?: string) {
  const page = mount(ShelfPage, { attachTo: document.body, props: { id }, global: { plugins: [createTestRouter()] } })
  await flushPromises()
  const items = () => page.findAll<HTMLElement>('[aria-label="Books"] li')
  return {
    page,
    items,
    /** Shows the title with everything next to it. */
    hover: async (index: number) => {
      items()[index]!.element.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerType: 'mouse' }))
      await flushPromises()
      return document.querySelector('.info')!.textContent
    },
    takeOut: async (index: number) => click(items()[index]!.get('button').element),
  }
}
const click = async (element: HTMLElement) => {
  element.click()
  await flushPromises()
}
const button = (text: string) =>
  [...document.querySelectorAll('button')].find((button) => button.textContent!.trim() === text)
const named = (label: string) => document.querySelector<HTMLElement>(`dialog [aria-label="${label}"]`)
const labels = () => [...document.querySelectorAll('dialog label, dialog .label')].map((label) => label.textContent!.trim())
const textOf = (selector: string) => document.querySelector(selector)?.textContent!.trim()

describe('on the shelf', () => {
  it('a lent book is faded and a borrowed one has a border, both with the name of the other one', async () => {
    books = [book(0), book(1, { loan: lent }), book(2, { loan: borrowed })]
    const { items, hover } = await open()
    expect(items().map((item) => item.classes('lent'))).toEqual([false, true, false])
    expect(items().map((item) => item.get('.spine').classes('borrowed'))).toEqual([false, false, true])
    expect(await hover(0)).toBe('Book 0Michael Ende')
    expect(await hover(1)).toBe('Book 1Michael EndeJLent to Jonas')
    expect(await hover(2)).toBe('Book 2Michael EndeJBorrowed from Jonas')
    // For screen readers.
    expect(items()[1]!.text()).toContain('by Michael Ende. Lent to Jonas')
  })

  it('others only see that it is lent or borrowed, and can’t ask for it', async () => {
    books = [book(0, { loan: { kind: 'lent' } }), book(1, { loan: { kind: 'borrowed' } })]
    const { hover, takeOut } = await open('8')
    expect(await hover(0)).toBe('Book 0Michael EndeLent out')
    expect(await hover(1)).toBe('Book 1Michael EndeBorrowed')
    await takeOut(1)
    expect(textOf('.below .loan')).toBe('Borrowed')
    expect(document.querySelector('.below button')).toBeNull()
  })

  it('borrowed books count, also above the limit', async () => {
    books = [...Array.from({ length: 50 }, (_, id) => book(id, { pose: null })), book(50, { pose: null, loan: borrowed })]
    const { page, items } = await open()
    expect(page.get('.count').text()).toContain('51 / 50')
    expect(items()).toHaveLength(51)
    await click(page.get('[aria-label="Add a book"]').element as HTMLElement)
    expect(page.findComponent({ name: 'AddBookOverlay' }).props('isShelfFull')).toBe(true)
  })
})

describe('opened', () => {
  it('a borrowed book can only get the opinion of the borrower', async () => {
    books[1] = book(1, { loan: borrowed })
    const { page, takeOut } = await open()
    await takeOut(1)
    expect(textOf('.below .loan')).toBe('JBorrowed from Jonas')
    await click(button('Edit')!)
    expect(labels()).toEqual(['Times read', 'Your rating', '', '', '', '', '', 'Your comment'])
    expect(button('Delete book')).toBeUndefined()
    await click(named('One more time')!)
    const saved = { ...books[1], timesRead: 1 }
    answer = () => Response.json(saved)
    document.querySelector('dialog form')!.dispatchEvent(new Event('submit'))
    await flushPromises()
    expect(sent).toEqual([['PUT', '/api/books/1/opinion', { timesRead: 1, rating: null, comment: '' }]])
    expect(page.findComponent(ShelfBooks).props('books')[1]).toEqual(saved)
  })

  it('it says so on the first page, and the borrower can only delete their own quotes', async () => {
    books[1] = book(1, { loan: borrowed })
    const quote = (id: number, writer: typeof mira | null) => ({ id, page: id, text: `Quote ${id}`, writer, likes: [] })
    entries = { quotes: [quote(1, jonas), quote(2, mira), quote(3, null)], notes: [] }
    const { takeOut } = await open()
    await takeOut(1)
    await click(named('Open Book 1')!)
    expect(textOf('.half .marks')).toBe('JBorrowed from Jonas')
    await click(named('Next page')!)
    const deletable = (id: number) => document.querySelector(`.half [data-entry="quote-${id}"] [aria-label="Delete this quote"]`)
    expect([1, 2, 3].map((id) => Boolean(deletable(id)))).toEqual([false, true, false])
    expect(button('Add a quote')).toBeDefined()
    expect(button('Add a note')).toBeDefined()
  })

  it('a lent book can’t be deleted or given away, but the owner can delete all quotes', async () => {
    books[1] = book(1, { loan: lent })
    entries = { quotes: [{ id: 1, page: 1, text: 'Quote', writer: jonas, likes: [] }], notes: [] }
    const { takeOut } = await open()
    await takeOut(1)
    await click(button('Edit')!)
    expect(textOf('dialog .lent')).toBe('This book is lent to Jonas. You can delete it after it has been given back.')
    expect(button('Delete book')).toBeUndefined()
    const owned = 'This book is lent to Jonas. You can change this after it has been given back.'
    answer = () => Response.json({ errors: { owned } }, { status: 409 })
    document.querySelector('dialog form')!.dispatchEvent(new Event('submit'))
    await flushPromises()
    expect(textOf('dialog form [role="alert"]')).toBe(owned)
    expect(document.querySelector('[name="owned"]')!.getAttribute('aria-invalid')).toBe('true')
    await click(named('Close')!)
    await click(named('Open Book 1')!)
    expect(textOf('.half .marks')).toBe('JLent to Jonas')
    await click(named('Next page')!)
    expect(document.querySelector('.half [aria-label="Delete this quote"]')).not.toBeNull()
  })
})

describe('without reloading the page', () => {
  it('a book fades as soon as it is lent, but not when a request is declined', async () => {
    const { items } = await open()
    books = [book(0, { loan: lent }), book(1)]
    await answerBorrowRequest(4, false)
    await flushPromises()
    expect(items()[0]!.classes('lent')).toBe(false)
    await answerBorrowRequest(4, true)
    await flushPromises()
    expect(items()[0]!.classes('lent')).toBe(true)
  })

  it('a borrowed book arrives with its notification and gets a place, while the others keep theirs', async () => {
    const { page, items } = await open()
    const pose = { x: 700, y: 315, angle: 0 }
    page.findComponent(ShelfBooks).vm.$emit('move', new Map([[1, pose]]))
    // The backend doesn't know the last move yet.
    books = [book(0), book(1), book(5, { pose: null, loan: borrowed })]
    await loadNotifications(() => {})
    await flushPromises()
    expect(items()).toHaveLength(3)
    const shown = page.findComponent(ShelfBooks).props('books')
    expect(shown[1]!.pose).toEqual(pose)
    expect(shown[2]!.pose).not.toBeNull()
    expect(sent.at(-1)).toEqual(['PUT', '/api/books/poses', [{ id: 5, ...shown[2]!.pose }]])
  })

  it('never shows an answer that is older than what the user has done since', async () => {
    const { page, items } = await open()
    let finish = () => {}
    slow = new Promise((resolve) => (finish = resolve))
    void loadNotifications(() => {})
    await flushPromises()
    page.findComponent(ShelfBooks).vm.$emit('deleted', 0)
    books = [book(1)]
    finish()
    await flushPromises()
    expect(items().map((item) => item.get('.title').text())).toEqual(['Book 1'])
  })
})
