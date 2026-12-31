// The menu with the three dots in the list of all books, and dragging its rows on phones. Without animations, as if the user had asked for less motion.
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Book, Loan } from '../../shared/books.ts'
import type { Borrowing } from '../../shared/friends.ts'
import { plainShelf } from '../../shared/shelf.ts'
import ShelfBooks from './components/ShelfBooks.vue'
import { letTimePass } from './components/testClock.ts'
import { addDialogs } from './components/testDialog.ts'
import { createTestRouter } from './components/testRouter.ts'
import { user } from './session.ts'
import ShelfPage from './ShelfPage.vue'

enableAutoUnmount(afterEach)

const mira = { id: 7, username: 'Mira', picture: null }
const anna = { id: 8, username: 'Anna', picture: null }
const lent: Loan = { kind: 'lent', person: anna }
const borrowed: Loan = { kind: 'borrowed', person: anna }

const book = (id: number, title: string, more: Partial<Book> = {}): Book => ({
  id,
  title,
  author: 'Michael Ende',
  isbn: '9783522202558',
  pages: 200,
  googleId: 'g1',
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
const details = { title: 'Momo', author: 'Michael Ende', isbn: '9783522202558', pages: '200', googleId: 'g1' }

let books: Book[]
let borrowing: Borrowing
let sent: [method: string, path: string, body: any][]
/** Answers what is sent. Without it, a book is saved as it is in the form. */
let answer: ((body: any) => Response | Promise<Response>) | undefined
let isNarrow: boolean
let isPhone: boolean

beforeEach(() => {
  addDialogs()
  letTimePass()
  Element.prototype.scrollIntoView = vi.fn()
  Element.prototype.setPointerCapture = vi.fn()
  user.value = { ...mira, isAdmin: false, bookLanguage: 'en' }
  books = [book(1, 'Momo'), book(2, 'Zorro')]
  borrowing = { available: [], asked: [], isShelfFull: false }
  sent = []
  answer = undefined
  isNarrow = false
  isPhone = false
  vi.stubGlobal('fetch', async (path: string, { method = 'GET', body }: RequestInit = {}) => {
    if (path === '/api/shelves/8') {
      return Response.json({ owner: anna, books, shelf: plainShelf, topBooks: [], borrowing })
    }
    if (path === '/api/books' && method === 'GET') {
      return Response.json({ books, topBooks: [], shelf: { ...plainShelf, owned: [] } })
    }
    if (method === 'GET') return Response.json({ count: 0 })
    if (path.endsWith('/poses')) return new Response(null, { status: 204 })
    const form = body && JSON.parse(body as string)
    sent.push([method, path, form])
    if (answer) return answer(form)
    if (method !== 'PUT' || !form) return new Response(null, { status: 204 })
    const { owned = false, reading, timesRead, rating, comment } = form
    const old = books.find(({ id }) => id === Number(path.split('/')[3]))!
    return Response.json({ ...old, owned, reading, timesRead, rating, comment })
  })
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query.includes('reduced-motion') || (query.includes('max-width: 759px') && isNarrow) ||
      (query.startsWith('(hover: none)') && isPhone),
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
})
afterEach(() => {
  user.value = null
  Reflect.deleteProperty(Element.prototype, 'scrollIntoView')
  Reflect.deleteProperty(Element.prototype, 'setPointerCapture')
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const all = (selector: string) => [...document.querySelectorAll<HTMLElement>(selector)]
const windows = () => all('dialog h2').map((title) => title.textContent)
const menu = () => all('dialog').at(-1)!
const entries = () => [...menu().querySelectorAll<HTMLElement>('button:not([aria-label])')]
const texts = () => entries().map((entry) => entry.textContent.trim())
const entry = (text: string) => entries().find((entry) => entry.textContent.trim().startsWith(text))!
const checked = () => entries().flatMap((entry) => entry.ariaChecked === 'true' ? [entry.textContent.trim()] : [])
/** What the menu asks before a book is deleted. */
const question = () => menu().querySelector('[role="group"] strong')?.textContent
const times = () => menu().querySelector('output')?.textContent
const errorText = () => menu().querySelector('[role="alert"]')?.textContent.trim()
const dots = (title: string) => all('dialog li .dots').find((button) => button.ariaLabel === `More for “${title}”`)!
const titles = () => all('dialog li .text strong').map((title) => title.textContent)
const row = (title: string) => all('dialog li')[titles().indexOf(title)]!

async function click(element: HTMLElement) {
  element.focus()
  element.click()
  await flushPromises()
}
/** Starts to read the book, says on which page, and opens the menu again. */
async function start(page = '') {
  await click(entry('Currently reading'))
  const input = menu().querySelector('input')!
  input.value = page
  input.dispatchEvent(new Event('input'))
  input.closest('form')!.dispatchEvent(new Event('submit', { cancelable: true }))
  await flushPromises()
  await click(dots('Momo'))
}
const plus = () => click(menu().querySelector<HTMLElement>('[aria-label="One more time"]')!)
const press = (key: string) =>
  menu().dispatchEvent(key === 'Escape' ? new Event('cancel', { cancelable: true }) : new KeyboardEvent('keydown', { key }))

/** Without an id, it is the own shelf. */
async function open(title: string, id?: string) {
  const page = mount(ShelfPage, { attachTo: document.body, props: { id }, global: { plugins: [createTestRouter()] } })
  await flushPromises()
  await click(document.querySelector<HTMLElement>(`[aria-label="${id ? 'Anna’s' : 'Your'} books as a list"]`)!)
  await click(dots(title))
  return { page, onShelf: () => page.findComponent(ShelfBooks).props('books') as Book[] }
}
const waiting = () => {
  const answers: (() => void)[] = []
  answer = (body) =>
    new Promise((resolve) => answers.push(() => resolve(Response.json({ ...books[0], ...body, pages: 200, zone: undefined }))))
  return answers
}

describe('on the own shelf', () => {
  it('has the focus, and Esc only closes the menu', async () => {
    await open('Momo')
    expect(texts()).toEqual(['I own this book', 'Currently reading', 'Want to read', 'Edit book', 'Delete book'])
    expect(document.activeElement).toBe(entry('I own'))
    expect(dots('Momo').ariaExpanded).toBe('true')
    press('Escape')
    await flushPromises()
    expect(windows()).toEqual(['Your books'])
    expect(document.activeElement).toBe(dots('Momo'))
  })

  it('comes from the bottom on phones, with its title and an X', async () => {
    isNarrow = true
    await open('Momo')
    expect(menu().classList.contains('sheet')).toBe(true)
    await click(menu().querySelector<HTMLElement>('[aria-label="Close"]')!)
    expect(windows()).toEqual(['Your books'])
  })

  it('saves each change at once, and shows it in the list and on the shelf', async () => {
    const { onShelf } = await open('Momo')
    await start('46')
    expect(sent).toEqual([
      [
        'PUT',
        '/api/books/1',
        { ...details, owned: true, reading: 'now', timesRead: 0, rating: null, comment: '', zone: expect.any(String) },
      ],
      ['PUT', '/api/books/1/progress', { page: '46', isStart: true, zone: expect.any(String) }],
    ])
    expect(row('Momo').textContent).toContain('Currently reading')
    expect(onShelf()[0]).toMatchObject({ reading: 'now', pose: books[0]!.pose })
    await click(entry('Want to read'))
    expect(checked()).toEqual(['I own this book', 'Want to read'])
    await click(entry('Want to read'))
    await click(entry('I own this book'))
    expect(checked()).toEqual([])
    expect(onShelf()[0]).toMatchObject({ reading: null, owned: false })
  })

  it('a book that was read once more is no longer being read, and can’t be wanted', async () => {
    books[0] = book(1, 'Momo', { timesRead: 1, reading: 'now' })
    await open('Momo')
    expect(entry('Want to read').ariaDisabled).toBe('true')
    await click(entry('Want to read'))
    expect(sent).toEqual([])
    await plus()
    expect(checked()).toEqual(['I own this book'])
    // One time less changes nothing else.
    await start()
    await click(menu().querySelector<HTMLElement>('[aria-label="One time less"]')!)
    expect(checked()).toEqual(['I own this book', 'Currently reading'])
  })

  it('never loses quick taps, and sends one request at a time', async () => {
    books[0] = book(1, 'Momo', { timesRead: 1 })
    const answers = waiting()
    const { onShelf } = await open('Momo')
    await plus()
    await plus()
    await plus()
    expect(times()).toBe('4')
    expect(sent.map(([, , body]) => body.timesRead)).toEqual([2])
    answers.shift()!()
    await flushPromises()
    // The answer to the first one doesn't take the others away.
    expect(times()).toBe('4')
    expect(sent.map(([, , body]) => body.timesRead)).toEqual([2, 4])
    answers.shift()!()
    await flushPromises()
    expect(sent).toHaveLength(2)
    expect(onShelf()[0]!.timesRead).toBe(4)
    expect(windows()).toEqual(['Your books', 'Momo'])
  })

  it('shows the old state again when something goes wrong, also after the menu is closed', async () => {
    answer = () => Response.json({ errors: { form: 'Not now.' } }, { status: 500 })
    const { onShelf } = await open('Momo')
    await click(entry('Currently reading'))
    expect(errorText()).toBe('Not now.')
    expect(checked()).toEqual(['I own this book'])
    expect(onShelf()[0]!.reading).toBeNull()
    press('Escape')
    await flushPromises()
    expect(row('Momo').querySelector('[role="alert"]')!.textContent.trim()).toBe('Not now.')
    await click(dots('Momo'))
    expect(errorText()).toBeUndefined()
  })

  it('what is still being saved when the list is closed also arrives on the shelf', async () => {
    const answers = waiting()
    const { onShelf } = await open('Momo')
    await click(entry('Currently reading'))
    await click(entry('I own this book'))
    press('Escape')
    await flushPromises()
    await click(menu().querySelector<HTMLElement>('[aria-label="Close"]')!)
    expect(windows()).toEqual([])
    answers.shift()!()
    await flushPromises()
    answers.shift()!()
    await flushPromises()
    expect(sent.map(([, , { reading, owned }]) => [reading, owned])).toEqual([['now', true], ['now', false]])
    expect(onShelf()[0]).toMatchObject({ reading: 'now', owned: false })
  })

  it('a book that no longer fits the filter stays until the menu is closed, and the focus goes on', async () => {
    await open('Momo')
    press('Escape')
    await flushPromises()
    all('dialog [role="radiogroup"] input').at(-1)!.click()
    await flushPromises()
    await click(dots('Momo'))
    await click(entry('I own this book'))
    expect(titles()).toEqual(['Momo', 'Zorro'])
    press('Escape')
    await flushPromises()
    expect(titles()).toEqual(['Zorro'])
    expect(document.activeElement).toBe(dots('Zorro'))
  })

  it('asks how the book was after the first time, with what is already there', async () => {
    books[0] = book(1, 'Momo', { rating: 3, comment: 'Nice' })
    const { onShelf } = await open('Momo')
    await plus()
    expect(windows()).toEqual(['Your books', 'How was it?'])
    expect(menu().querySelector<HTMLInputElement>('input:checked')!.value).toBe('3')
    expect(menu().querySelector('textarea')!.value).toBe('Nice')
    letTimePass()
    menu().querySelector<HTMLInputElement>('input[value="5"]')!.click()
    menu().querySelector('form')!.dispatchEvent(new Event('submit'))
    await flushPromises()
    expect(sent.at(-1)![2]).toMatchObject({ timesRead: 1, rating: 5, comment: 'Nice' })
    expect(onShelf()[0]).toMatchObject({ timesRead: 1, rating: 5 })
    expect(windows()).toEqual(['Your books'])
    expect(document.activeElement).toBe(dots('Momo'))
  })

  it('skipping saves nothing, and later times are not asked about', async () => {
    await open('Momo')
    await plus()
    await new Promise((resolve) => setTimeout(resolve))
    await click(entry('Skip'))
    expect(windows()).toEqual(['Your books'])
    expect(sent).toHaveLength(1)
    await click(dots('Momo'))
    await plus()
    expect(windows()).toEqual(['Your books', 'Momo'])
  })

  it('the normal form saves and deletes from here, and leads back to the list', async () => {
    const { onShelf } = await open('Momo')
    await click(entry('Edit book'))
    expect(windows()).toEqual(['Your books', 'Edit book'])
    answer = () => Response.json({ ...books[0], title: 'Amomo' })
    menu().querySelector('form')!.dispatchEvent(new Event('submit'))
    await flushPromises()
    expect(windows()).toEqual(['Your books'])
    expect(titles()).toEqual(['Amomo', 'Zorro'])
    await click(dots('Amomo'))
    await click(entry('Edit book'))
    answer = () => new Response(null, { status: 204 })
    await click(entry('Delete book'))
    await click(entry('Delete'))
    expect(sent.at(-1)).toEqual(['DELETE', '/api/books/1', undefined])
    expect(titles()).toEqual(['Zorro'])
    expect(onShelf().map(({ id }) => id)).toEqual([2])
    expect(document.activeElement).toBe(dots('Zorro'))
  })

  it('a borrowed book only has what its borrower says, and a lent one stays owned', async () => {
    books = [book(1, 'Momo', { loan: borrowed }), book(2, 'Zorro', { loan: lent })]
    await open('Momo')
    expect(texts()).toEqual(['Currently reading', 'Want to read', 'Edit book'])
    await click(entry('Want to read'))
    expect(sent).toEqual([
      ['PUT', '/api/books/1/opinion', { reading: 'wanted', timesRead: 0, rating: null, comment: '', zone: expect.any(String) }],
    ])
    press('Escape')
    await flushPromises()
    await click(dots('Zorro'))
    expect(entry('I own this book').ariaDisabled).toBe('true')
    await click(entry('I own this book'))
    // It can't be deleted either, until it is back.
    expect(entry('Delete book').ariaDisabled).toBe('true')
    expect(entry('Delete book').textContent).toContain('You can delete it after it has been given back.')
    await click(entry('Delete book'))
    expect(windows()).toEqual(['Your books', 'Zorro'])
    expect(question()).toBeUndefined()
    expect(sent).toHaveLength(1)
  })

  it('deletes a book, but only after asking once more', async () => {
    const { onShelf } = await open('Momo')
    expect(entry('Delete book').classList.contains('danger')).toBe(true)
    await click(entry('Delete book'))
    expect(question()).toBe('Delete this book?')
    expect(texts()).toEqual(['Delete', 'Cancel'])
    expect(document.activeElement).toBe(entry('Cancel'))
    await click(entry('Cancel'))
    expect(question()).toBeUndefined()
    expect(document.activeElement).toBe(entry('Delete book'))
    expect(sent).toEqual([])
    await click(entry('Delete book'))
    await click(entry('Delete'))
    expect(sent).toEqual([['DELETE', '/api/books/1', undefined]])
    expect(windows()).toEqual(['Your books'])
    expect(titles()).toEqual(['Zorro'])
    expect(onShelf().map(({ id }) => id)).toEqual([2])
    expect(document.activeElement).toBe(dots('Zorro'))
  })

  it('does not delete with a double click, and asks anew each time the menu opens', async () => {
    await open('Momo')
    entry('Delete book').dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }))
    await flushPromises()
    entry('Delete').dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 2 }))
    await flushPromises()
    expect(sent).toEqual([])
    expect(question()).toBe('Delete this book?')
    press('Escape')
    await flushPromises()
    expect(titles()).toEqual(['Momo', 'Zorro'])
    await click(dots('Momo'))
    expect(question()).toBeUndefined()
  })

  it('says why a book can’t be deleted, also in the list after the menu is closed', async () => {
    answer = () => Response.json({ errors: { form: 'It is lent.' } }, { status: 409 })
    await open('Momo')
    await click(entry('Delete book'))
    await click(entry('Delete'))
    expect(errorText()).toBe('It is lent.')
    expect(titles()).toEqual(['Momo', 'Zorro'])
    press('Escape')
    await flushPromises()
    expect(row('Momo').querySelector('[role="alert"]')!.textContent.trim()).toBe('It is lent.')
    // Cancel leaves nothing of it in the menu.
    await click(dots('Momo'))
    await click(entry('Delete book'))
    await click(entry('Delete'))
    await click(entry('Cancel'))
    expect(errorText()).toBeUndefined()
  })

  it('a book is also gone when the menu was closed before the answer', async () => {
    let done!: () => void
    answer = () => new Promise((resolve) => (done = () => resolve(new Response(null, { status: 204 }))))
    const { onShelf } = await open('Momo')
    await click(entry('Delete book'))
    await click(entry('Delete'))
    press('Escape')
    await flushPromises()
    expect(titles()).toEqual(['Momo', 'Zorro'])
    done()
    await flushPromises()
    expect(titles()).toEqual(['Zorro'])
    expect(onShelf().map(({ id }) => id)).toEqual([2])
  })

  it('first saves what was changed before, and the question about a read book does not replace this one', async () => {
    const answers = waiting()
    await open('Momo')
    await plus()
    await click(entry('Delete book'))
    await click(entry('Delete'))
    expect(sent.map(([method]) => method)).toEqual(['PUT'])
    answer = () => new Response(null, { status: 204 })
    answers.shift()!()
    await flushPromises()
    expect(sent.map(([method]) => method)).toEqual(['PUT', 'DELETE'])
    expect(windows()).toEqual(['Your books'])
    expect(titles()).toEqual(['Zorro'])
  })

  it.each(['Keep it', 'Remove it'])('a book that was given back only has the question about it (%s)', async (choice) => {
    books[0] = book(1, 'Momo', { owned: false, returnedFrom: 90 })
    await open('Momo')
    expect(texts()).toEqual(['Keep it', 'Remove it'])
    answer = () =>
      choice === 'Keep it'
        ? Response.json(book(1, 'Momo', { owned: false, timesRead: 1 }))
        : new Response(null, { status: 204 })
    await click(entry(choice))
    expect(windows()).toEqual(['Your books'])
    expect(titles()).toEqual(choice === 'Keep it' ? ['Momo', 'Zorro'] : ['Zorro'])
    if (choice === 'Remove it') return
    await click(dots('Momo'))
    expect(texts()).toHaveLength(5)
  })
})

describe('on the shelf of a friend', () => {
  it('asks for a book and takes that back', async () => {
    borrowing.available = [1]
    await open('Momo', '8')
    expect(texts()).toEqual(['Request to borrow'])
    await click(entry('Request to borrow'))
    expect(texts()).toEqual(['Take back request'])
    const label = () => document.querySelector('li .labels')?.textContent
    expect(label()).toBe('Requested')
    await click(entry('Take back request'))
    expect(texts()).toEqual(['Request to borrow'])
    expect(label()).toBeUndefined()
    expect(sent.map(([method, path]) => [method, path])).toEqual([
      ['PUT', '/api/borrowing/books/1'],
      ['DELETE', '/api/borrowing/books/1'],
    ])
  })

  it('says why a request can’t be sent', async () => {
    borrowing.available = [1]
    await open('Momo', '8')
    answer = () => Response.json({ errors: { form: 'This book is no longer there.' } }, { status: 404 })
    await click(entry('Request to borrow'))
    expect(errorText()).toBe('This book is no longer there.')
    answer = () => Response.json({ errors: { form: 'Your shelf is full.' } }, { status: 409 })
    await click(entry('Request to borrow'))
    expect(menu().querySelector('.error')!.textContent).toBe('Your shelf is full.')
    await click(entry('Request to borrow'))
    expect(sent).toHaveLength(2)
  })

  it.each([
    [{ loan: { kind: 'lent' } } as Partial<Book>, 'Lent out'],
    [{ loan: { kind: 'borrowed' } } as Partial<Book>, 'Not available to borrow'],
    [{ owned: false }, 'Not available to borrow'],
  ])('says when nothing can be done (%o)', async (more, text) => {
    books[0] = book(1, 'Momo', more)
    await open('Momo', '8')
    expect(texts()).toEqual([])
    expect(menu().querySelector('p')!.textContent).toBe(text)
  })

  it('gives back a book that the user has, and then asks whether they keep it', async () => {
    books[0] = book(1, 'Momo', { loan: { kind: 'lent', person: mira } })
    await open('Momo', '8')
    expect(texts()).toEqual(['Given back'])
    answer = () => {
      books[0] = book(1, 'Momo')
      borrowing.available = [1]
      return Response.json(book(50, 'Momo', { owned: false, returnedFrom: 1 }))
    }
    await click(entry('Given back'))
    expect(sent).toEqual([['POST', '/api/borrowing/books/1/return', { borrower: 7 }]])
    expect(row('Momo').textContent).not.toContain('Lent')
    expect(texts()).toEqual(['Keep it', 'Remove it'])
    answer = undefined
    await new Promise((resolve) => setTimeout(resolve))
    await click(entry('Remove it'))
    expect(sent.at(-1)!.slice(0, 2)).toEqual(['DELETE', '/api/borrowing/returned/50'])
    expect(windows()).toEqual(['Anna’s books'])
    await click(dots('Momo'))
    expect(texts()).toEqual(['Request to borrow'])
  })

  it('the owner can mark their own book there as given back', async () => {
    books[0] = book(1, 'Momo', { loan: { kind: 'borrowed', person: mira } })
    await open('Momo', '8')
    answer = () => {
      books = [book(60, 'Momo', { owned: false }), book(2, 'Zorro')]
      return Response.json(book(1, 'Momo'))
    }
    await click(entry('Given back'))
    expect(sent).toEqual([['POST', '/api/borrowing/books/1/return', { borrower: 8 }]])
    expect(windows()).toEqual(['Anna’s books'])
    expect(titles()).toEqual(['Momo', 'Zorro'])
  })
})

describe('dragging a row on a phone', () => {
  /** Opens the list without a menu. */
  async function openList(id?: string) {
    isPhone = true
    const opened = await open('Momo', id)
    press('Escape')
    await flushPromises()
    return opened
  }
  /** Returns what the row has said. */
  async function drag(direction: 'left' | 'right') {
    const way = direction === 'right' ? 1 : -1
    const point = (name: string, clientX: number) =>
      row('Momo')
        .querySelector('.open')!
        .dispatchEvent(new PointerEvent(name, { bubbles: true, pointerId: 1, pointerType: 'touch', isPrimary: true, clientX }))
    point('pointerdown', 0)
    point('pointermove', 10 * way)
    point('pointermove', 130 * way)
    await flushPromises()
    const said = row('Momo').querySelector('.field')?.textContent.trim()
    point('pointerup', 130 * way)
    await flushPromises()
    return said
  }
  const rowError = () => row('Momo').querySelector('[role="alert"]')?.textContent.trim()

  it('marks a book as currently being read, and takes that back', async () => {
    const { onShelf } = await openList()
    expect(await drag('left')).toBeUndefined()
    expect(sent).toEqual([])
    expect(await drag('right')).toBe('Reading')
    expect(row('Momo').textContent).toContain('Currently reading')
    expect(await drag('right')).toBeUndefined()
    expect(await drag('left')).toBe('Not reading')
    expect(sent.map(([, path, { reading }]) => [path, reading])).toEqual([
      ['/api/books/1', 'now'],
      ['/api/books/1', null],
    ])
    expect(onShelf()[0]!.reading).toBeNull()
  })

  it('shows what went wrong in the row, and the old state again', async () => {
    await openList()
    answer = () => Response.json({ errors: { form: 'This book is no longer there.' } }, { status: 404 })
    await drag('right')
    expect(rowError()).toBe('This book is no longer there.')
    expect(row('Momo').textContent).not.toContain('Currently reading')
  })

  it('does nothing with a returned book that waits for its decision', async () => {
    books[0] = book(1, 'Momo', { owned: false, returnedFrom: 90, reading: 'now' })
    await openList()
    expect([await drag('right'), await drag('left')]).toEqual([undefined, undefined])
    expect(sent).toEqual([])
  })

  it('asks a friend for a book, and takes that back', async () => {
    borrowing.available = [1]
    await openList('8')
    expect(await drag('left')).toBeUndefined()
    expect(await drag('right')).toBe('Request')
    expect(await drag('right')).toBeUndefined()
    expect(await drag('left')).toBe('Take back')
    expect(sent.map(([method, path]) => [method, path])).toEqual([
      ['PUT', '/api/borrowing/books/1'],
      ['DELETE', '/api/borrowing/books/1'],
    ])
  })

  it('says when the own shelf has become full, and asks for nothing more then', async () => {
    borrowing.available = [1]
    await openList('8')
    answer = () => Response.json({ errors: { form: 'Your shelf is full.' } }, { status: 409 })
    await drag('right')
    expect(rowError()).toBe('Your shelf is full.')
    expect(await drag('right')).toBeUndefined()
    expect(sent).toHaveLength(1)
  })

  it.each<Partial<Book>>([{ loan: lent }, { loan: { kind: 'borrowed', person: mira } }, { owned: false }])(
    'does nothing when a book can’t be borrowed (%o)',
    async (more) => {
      books[0] = book(1, 'Momo', more)
      await openList('8')
      expect([await drag('right'), await drag('left')]).toEqual([undefined, undefined])
      expect(sent).toEqual([])
    },
  )

  it('gives a book back, and then asks whether the user keeps it', async () => {
    books[0] = book(1, 'Momo', { loan: { kind: 'lent', person: mira } })
    await openList('8')
    expect(await drag('right')).toBeUndefined()
    answer = () => {
      books[0] = book(1, 'Momo')
      return Response.json(book(50, 'Momo', { owned: false, returnedFrom: 1 }))
    }
    expect(await drag('left')).toBe('Given back')
    expect(sent).toEqual([['POST', '/api/borrowing/books/1/return', { borrower: 7 }]])
    expect(texts()).toEqual(['Keep it', 'Remove it'])
  })
})
