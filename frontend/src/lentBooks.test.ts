// Lent and borrowed books on both shelves. Without animations, as if the user had asked for less motion.
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Book, Loan } from '../../shared/books.ts'
import type { Entries } from '../../shared/entries.ts'
import type { AppNotification } from '../../shared/friends.ts'
import { plainShelf } from '../../shared/shelf.ts'
import { answerBorrowRequest, loanNews } from './borrowing.ts'
import ShelfBooks from './components/ShelfBooks.vue'
import { letTimePass } from './components/testClock.ts'
import { addDialogs } from './components/testDialog.ts'
import { addEvents } from './components/testEvents.ts'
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
let entries: Entries
let sent: [method: string, path: string, body: any][]
let answer: () => Response
/** The answer with the books waits for this. */
let slow: Promise<void> | undefined

beforeEach(() => {
  addDialogs()
  letTimePass()
  user.value = { ...mira, isAdmin: false, bookLanguage: 'en' }
  books = [book(0), book(1)]
  entries = { quotes: [], notes: [] }
  sent = []
  slow = undefined
  news = arrival
  answer = () => new Response(null, { status: 204 })
  vi.stubGlobal('fetch', async (path: string, { method = 'GET', body }: RequestInit = {}) => {
    if (path.endsWith('/entries')) return Response.json(entries)
    if (path.endsWith('/ratings')) return Response.json([])
    if (path.endsWith('/google')) return new Response('', { status: 500 })
    if (path === '/api/notifications') return Response.json([news])
    if (path === '/api/shelves/8') {
      return Response.json({ owner: jonas, books, shelf: plainShelf, borrowing: { available: [], asked: [], isShelfFull: false } })
    }
    if (path === '/api/books' && method === 'GET') {
      const found = Response.json({ books, shelf: { ...plainShelf, owned: [] } })
      await slow
      return found
    }
    if (method === 'GET') return Response.json({ count: 0 })
    sent.push([method, path, body && JSON.parse(body as string)])
    return path.endsWith('/poses') ? new Response(null, { status: 204 }) : answer()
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
  const sizeOf = (element: HTMLElement) => (element.classList.contains('area') ? [1146, 698] : [1100, 664])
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

let news: AppNotification
const arrival: AppNotification = {
  id: 1,
  kind: 'borrow_accepted',
  person: jonas,
  bookTitle: 'Book 5',
  borrowRequest: null,
  quoteOff: null,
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
  it('a lent book is faded and a borrowed one looks like all others, both with the name of the other one', async () => {
    books = [book(0), book(1, { loan: lent }), book(2, { loan: borrowed })]
    const { items, hover } = await open()
    expect(items().map((item) => item.classes('lent'))).toEqual([false, true, false])
    const looks = items().map((item) => ['.spine', '.title'].map((part) => ['class', 'style'].map((name) => item.get(part).attributes(name))))
    expect(looks[2]).toEqual(looks[0])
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
    expect(labels()).toEqual(['I’m currently reading this book', 'I want to read this book', 'Times read', 'Your rating', ...Array(10).fill(''), 'Your comment'])
    expect(button('Delete book')).toBeUndefined()
    await click(named('One more time')!)
    await click(document.querySelector<HTMLElement>('[name="reading"]')!)
    const saved = { ...books[1], reading: 'now', timesRead: 1 }
    answer = () => Response.json(saved)
    document.querySelector('dialog form')!.dispatchEvent(new Event('submit'))
    await flushPromises()
    expect(sent).toEqual([['PUT', '/api/books/1/opinion', { reading: 'now', timesRead: 1, rating: null, comment: '', page: '', zone: expect.any(String) }]])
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

describe('when somebody else lends a book or gives it back', () => {
  /** The first book is back on the shelf of its owner. */
  async function openLent() {
    books = [book(0, { loan: lent }), book(1)]
    const events = addEvents()
    const shelf = await open()
    const comeBack = () => {
      books = [book(0), book(1)]
      return events.say('loans')
    }
    return { ...shelf, events, comeBack, isLent: () => shelf.items()[0]!.classes('lent') }
  }

  it('the shelf shows it by itself, and only loads again for that', async () => {
    const { events, comeBack, isLent } = await openLent()
    books = [book(0), book(1)]
    await events.say('news')
    expect(isLent()).toBe(true)
    await comeBack()
    expect(isLent()).toBe(false)
  })

  it.each([0, 1])('an open book stays as it is until the user puts it back: %s', async (index) => {
    const { takeOut, comeBack, isLent } = await openLent()
    await takeOut(index)
    await click(button('Edit')!)
    const stage = document.querySelector('dialog')
    await comeBack()
    expect(isLent()).toBe(true)
    expect(document.querySelector('dialog')).toBe(stage)
    expect(button('Save')).toBeDefined()
    await click(named('Close')!)
    await click(named('Close the book')!)
    await flushPromises()
    expect(document.querySelector('dialog')).toBeNull()
    expect(isLent()).toBe(false)
  })

  it('a book that is carried stays in the hand, also if the answer was already on its way', async () => {
    const { page, comeBack, isLent } = await openLent()
    let finish = () => {}
    slow = new Promise((resolve) => (finish = resolve))
    await comeBack()
    const shelf = page.findComponent(ShelfBooks).vm
    const press = (type: string, clientX: number) =>
      new PointerEvent(type, { bubbles: true, isPrimary: true, pointerId: 1, pointerType: 'mouse', clientX, clientY: 121 })
    expect(shelf.grab(press('pointerdown', 132), press('pointermove', 300), false)).toBe(true)
    await flushPromises()
    finish()
    slow = undefined
    await flushPromises()
    expect(shelf.held).toBe(true)
    expect(isLent()).toBe(true)
    window.dispatchEvent(press('pointerup', 300))
    await flushPromises()
    expect(shelf.held).toBe(false)
    expect(isLent()).toBe(false)
  })
})

describe('giving back', () => {
  const question = 'Keep it on your shelf as ‘read, but not owned’?'
  const returned = (more: Partial<Book> = {}) => book(9, { owned: false, returnedFrom: 1, pose: { x: 132, y: 121, angle: 0 }, ...more })
  const buttons = () => [...document.querySelectorAll('.below button')].map((button) => button.textContent!.trim())
  const quotes = (...texts: string[]) => texts.map((text, i) => ({ id: i + 1, page: 1, text, writer: mira, likes: [] }))
  const note = { id: 5, page: 1, text: 'My note' }

  /** Takes a borrowed book off the shelf and gives it back. */
  async function giveBack() {
    books[1] = book(1, { loan: borrowed })
    const shelf = await open()
    await shelf.takeOut(1)
    answer = () => Response.json((books[1] = returned()))
    await click(button('Given back')!)
    return shelf
  }

  it('is there for the owner and the borrower, but not on the shelf of somebody else', async () => {
    books = [book(0), book(1, { loan: lent })]
    const { takeOut, page } = await open()
    await takeOut(0)
    expect(buttons()).toEqual(['Edit', 'Change cover'])
    await click(named('Close the book')!)
    await takeOut(1)
    expect(buttons()).toEqual(['Edit', 'Change cover', 'Given back'])
    page.unmount()
    const visit = await open('8')
    await visit.takeOut(1)
    expect(buttons()).toEqual([])
  })

  it('brings the book of the owner back at once', async () => {
    books[1] = book(1, { loan: lent })
    const { items, takeOut } = await open()
    await takeOut(1)
    answer = () => Response.json(book(1))
    await click(button('Given back')!)
    expect(sent).toEqual([['POST', '/api/borrowing/books/1/return', { borrower: 8 }]])
    expect(items()[1]!.classes('lent')).toBe(false)
    expect(textOf('.below .loan')).toBeUndefined()
    expect(buttons()).toEqual(['Edit', 'Change cover'])
  })

  it('asks the borrower in the open big view, where nothing else changes', async () => {
    books[1] = book(1, { loan: borrowed })
    const { items, takeOut } = await open()
    await takeOut(1)
    const [stage, front] = [document.querySelector('dialog'), document.querySelector('dialog .book')]
    const [places, look] = [items().map((item) => item.attributes('style')), front!.getAttribute('style')]
    answer = () => Response.json(returned())
    await click(button('Given back')!)
    expect(sent[0]).toEqual(['POST', '/api/borrowing/books/1/return', { borrower: 7 }])
    expect(textOf('.question p')).toBe(question)
    expect(buttons()).toEqual(['Keep it', 'Remove it'])
    expect(document.querySelector('dialog')).toBe(stage)
    expect(document.querySelector('dialog .book')).toBe(front)
    expect(front!.getAttribute('style')).toBe(look)
    expect(items().map((item) => item.attributes('style'))).toEqual(places)
    expect(items().map((item) => item.classes('taken'))).toEqual([false, true])
  })

  it('keeps the last move, which may only be saved for the old number', async () => {
    books[1] = book(1, { loan: borrowed })
    const { page, takeOut } = await open()
    const pose = { x: 700, y: 121, angle: 0 }
    page.findComponent(ShelfBooks).vm.$emit('move', new Map([[1, pose]]))
    await flushPromises()
    await takeOut(1)
    answer = () => Response.json(returned())
    await click(button('Given back')!)
    expect(page.findComponent(ShelfBooks).props('books')[1]!.pose).toEqual(pose)
    expect(sent.filter(([, path]) => path.endsWith('/poses')).map(([, , body]) => body)).toEqual([[{ id: 1, ...pose }], [{ id: 9, ...pose }]])
  })

  it('shows what is in the copy, but nothing can be written until the user has decided', async () => {
    entries = { quotes: quotes('Of Jonas', 'Mine'), notes: [note] }
    books[1] = book(1, { loan: borrowed })
    const { takeOut } = await open()
    await takeOut(1)
    entries = { quotes: quotes('Mine'), notes: [] }
    answer = () => Response.json(returned())
    await click(button('Given back')!)
    await click(named('Open Book 9')!)
    await click(named('Next page')!)
    expect([...document.querySelectorAll('.half .entry p')].map((text) => text.textContent)).toEqual(['“Mine”'])
    expect(document.querySelector('.half [aria-label="Edit this quote"]')).toBeNull()
    expect(button('Add a quote')).toBeUndefined()
    expect(button('Add a note')).toBeUndefined()
  })

  it('“Keep it” makes it a normal book with its notes', async () => {
    const { page, items } = await giveBack()
    entries = { quotes: [], notes: [note] }
    const { returnedFrom, ...kept } = returned({ timesRead: 1 })
    answer = () => Response.json(kept)
    await click(button('Keep it')!)
    expect(sent.at(-1)!.slice(0, 2)).toEqual(['PUT', '/api/borrowing/returned/9'])
    expect(document.querySelector('.question')).toBeNull()
    expect(buttons()).toEqual(['Edit', 'Change cover'])
    await click(named('Open Book 9')!)
    expect(textOf('.half .marks')).toBe('ReadNot owned')
    await click(named('Next page')!)
    expect(textOf('.half .entry p')).toBe('My note')
    await click(named('Close the book')!)
    expect(items().some((item) => item.classes('taken'))).toBe(false)
    expect(page.findComponent(ShelfBooks).props('books')[1]).toEqual(kept)
  })

  it('“Remove it” closes it and takes it off the shelf', async () => {
    const { items } = await giveBack()
    answer = () => new Response(null, { status: 204 })
    await click(button('Remove it')!)
    expect(sent.at(-1)!.slice(0, 2)).toEqual(['DELETE', '/api/borrowing/returned/9'])
    expect(document.querySelector('dialog')).toBeNull()
    expect(items()).toHaveLength(1)
  })

  it('the question waits until it is answered', async () => {
    books[1] = returned()
    const { items, takeOut } = await open()
    await takeOut(1)
    expect(textOf('.question p')).toBe(question)
    await click(named('Close the book')!)
    await takeOut(1)
    expect(buttons()).toEqual(['Keep it', 'Remove it'])
  })

  it('a double click never answers the question, and never closes the book', async () => {
    await giveBack()
    const count = sent.length
    const second = () => new MouseEvent('click', { bubbles: true, cancelable: true, detail: 2 })
    button('Keep it')!.dispatchEvent(second())
    document.querySelector('.dark')!.dispatchEvent(second())
    await flushPromises()
    expect(sent).toHaveLength(count)
    expect(document.querySelector('.question')).not.toBeNull()
  })

  it('holding the Enter key on the button never answers the question', async () => {
    await giveBack()
    const press = (repeat: boolean) => {
      const event = new KeyboardEvent('keydown', { key: 'Enter', repeat, bubbles: true, cancelable: true })
      button('Keep it')!.dispatchEvent(event)
      return event.defaultPrevented
    }
    expect(press(true)).toBe(true)
    expect(press(false)).toBe(false)
  })

  it('by the owner is noticed when the borrower saves a note, whose text is not lost', async () => {
    books[1] = book(1, { loan: borrowed })
    const { takeOut } = await open()
    await takeOut(1)
    await click(named('Open Book 1')!)
    await click(named('Next page')!)
    const add = () => [...document.querySelectorAll<HTMLElement>('.half button')].find((found) => found.textContent!.trim() === 'Add a note')
    await click(add()!)
    const [text, page] = ['textarea', 'input'].map((tag) => document.querySelector<HTMLInputElement>(`dialog form ${tag}`)!)
    for (const [field, value] of [[text!, 'My thought'], [page!, '3']] as const) {
      field.value = value
      field.dispatchEvent(new Event('input'))
    }
    books[1] = returned()
    const form = 'This book was given back. Decide first if it stays on your shelf.'
    answer = () => Response.json({ errors: { form } }, { status: 409 })
    document.querySelector('dialog form')!.dispatchEvent(new Event('submit'))
    await flushPromises()
    expect(textOf('dialog form [role="alert"]')).toBe(form)
    expect(text!.value).toBe('My thought')
    await click(named('Close')!)
    expect(add()).toBeUndefined()
    expect(document.querySelector('.half')).not.toBeNull()
  })

  it('says what went wrong, and shows what has happened to the book since', async () => {
    books[1] = book(1, { loan: borrowed })
    const { items, takeOut } = await open()
    await takeOut(1)
    answer = () => new Response('', { status: 500 })
    await click(button('Given back')!)
    expect(textOf('.giving [role="alert"]')).toBe('Something went wrong. Try again in a moment.')
    expect(buttons()).toContain('Given back')
    // The owner has deleted their account.
    books = [book(0)]
    answer = () => Response.json({ errors: { form: 'This book is no longer on your shelf.' } }, { status: 404 })
    await click(button('Given back')!)
    expect(items()).toHaveLength(1)
    expect(document.querySelector('dialog')).toBeNull()
  })

  it('also counts if the book is back on the shelf before the answer is here', async () => {
    books[1] = book(1, { loan: borrowed })
    const { page, takeOut } = await open()
    await takeOut(1)
    let finish = () => {}
    const waiting = new Promise<void>((resolve) => (finish = resolve))
    answer = () => waiting.then(() => Response.json((books[1] = returned()))) as unknown as Response
    await click(button('Given back')!)
    await click(named('Close the book')!)
    finish()
    await flushPromises()
    expect(page.findComponent(ShelfBooks).props('books')[1]).toMatchObject({ id: 9, returnedFrom: 1 })
  })

  it.each(['book_returned', 'book_marked_returned', 'borrower_deleted', 'owner_deleted'] as const)(
    'by the other one arrives with the notification: %s',
    async (kind) => {
      books[1] = book(1, { loan: kind === 'book_marked_returned' ? borrowed : lent })
      const { page } = await open()
      const pose = { x: 700, y: 121, angle: 0 }
      page.findComponent(ShelfBooks).vm.$emit('move', new Map([[1, pose]]))
      books = kind === 'owner_deleted' ? [book(0)] : [book(0), kind === 'book_marked_returned' ? returned() : book(1)]
      news = { ...arrival, kind, person: kind.endsWith('deleted') ? null : jonas }
      await loadNotifications(() => {})
      await flushPromises()
      const shown = page.findComponent(ShelfBooks).props('books')
      expect(shown).toEqual(books.map((book) => (book.id ? { ...book, pose } : book)))
    },
  )

  it('by the owner is shown in the open big view too', async () => {
    books[1] = book(1, { loan: borrowed })
    const { takeOut } = await open()
    await takeOut(1)
    const front = document.querySelector('dialog .book')
    books[1] = returned()
    loanNews.value++
    await flushPromises()
    expect(document.querySelector('dialog .book')).toBe(front)
    expect(buttons()).toEqual(['Keep it', 'Remove it'])
  })
})
