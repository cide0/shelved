// Opening a book from the shelf. Without animations, as if the user had asked for less motion.
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AtGoogle, Book, MovedBook } from '../../../shared/books.ts'
import type { Entries, Quote } from '../../../shared/entries.ts'
import type { Person, Rating } from '../../../shared/friends.ts'
import { plainShelf } from '../../../shared/shelf.ts'
import ShelfPage from '../ShelfPage.vue'
import { user } from '../session.ts'
import { letTimePass } from './testClock.ts'
import { addDialogs } from './testDialog.ts'
import { createTestRouter } from './testRouter.ts'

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
  // Side by side. Each of them is 30 wide.
  pose: { x: 100 + 32 * id, y: 121, angle: 0 },
  ...more,
})

const mira = { id: 7, username: 'Mira', picture: null }
const jonas = { id: 8, username: 'Jonas', picture: null }
const quote = (id: number, page: number, writer: Quote['writer'] = mira, likes: Person[] = []): Quote =>
  ({ id, page, text: `Quote ${id}`, writer, likes })

let books: Book[]
let entries: Entries | undefined
let ratings: Rating[] | undefined | Promise<Rating[]>
let atGoogle: AtGoogle | undefined
let moved: MovedBook[][]
let sent: [method: string, path: string, body: any][]
let answer: () => Response

beforeEach(() => {
  addDialogs()
  letTimePass()
  books = [book(0), book(1), book(2)]
  entries = { quotes: [], notes: [] }
  ratings = []
  atGoogle = undefined
  user.value = { ...mira, isAdmin: false, bookLanguage: 'en' }
  moved = []
  sent = []
  answer = () => new Response(null, { status: 204 })
  vi.stubGlobal('fetch', async (path: string, { method = 'GET', body }: RequestInit) => {
    if (path === '/api/books/1/entries') return entries ? Response.json(entries) : new Response('', { status: 503 })
    if (path === '/api/books/1/ratings') return ratings ? Response.json(await ratings) : new Response('', { status: 503 })
    if (path === '/api/books/1/google') return atGoogle ? Response.json(atGoogle) : new Response('', { status: 500 })
    const borrowing = { available: [1], asked: [], isShelfFull }
    if (path === '/api/shelves/8') return Response.json({ owner: jonas, books, shelf: plainShelf, borrowing })
    if (method === 'GET') return Response.json({ books, shelf: { ...plainShelf, owned: [] } })
    const fields = body && JSON.parse(body as string)
    if (path === '/api/books/poses') return moved.push(fields), new Response(null, { status: 204 })
    sent.push([method, path, fields])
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
  vi.stubGlobal('innerWidth', 1440)
  vi.stubGlobal('innerHeight', 900)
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

/** Whether the user's own shelf is full, while they visit Jonas. */
let isShelfFull = false

const dialog = () => document.querySelector('dialog')
const named = (label: string) => document.querySelector<HTMLElement>(`dialog [aria-label="${label}"]`)
const transform = () => document.querySelector<HTMLElement>('dialog .book')!.style.transform
const button = (text: string) =>
  [...document.querySelectorAll('button')].find((button) => button.textContent!.trim() === text)!
const press = async (key: string) => {
  ;(document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }))
  await flushPromises()
}
const click = async (element: HTMLElement) => {
  element.click()
  await flushPromises()
}
const field = async (name: string, value: string) => {
  const input = document.querySelector<HTMLInputElement>(`dialog [name="${name}"]`)!
  input.value = value
  input.dispatchEvent(new Event('input'))
  await flushPromises()
}

/** Opens a shelf and takes the second book off it with the keyboard. Without the id of a friend, it is the own one. */
async function takeOut(more: Partial<Book> = {}, id?: string) {
  books[1] = book(1, more)
  const page = mount(ShelfPage, { attachTo: document.body, props: { id }, global: { plugins: [createTestRouter()] } })
  await flushPromises()
  const onShelf = () => page.findAll<HTMLElement>('[aria-label="Books"] li')
  onShelf()[1]!.get('button').element.focus()
  await click(onShelf()[1]!.get('button').element)
  return { page, onShelf }
}

describe('a book that is taken off the shelf', () => {
  it('shows its cover, and is invisible on the shelf until it is back', async () => {
    const { onShelf } = await takeOut()
    expect(dialog()!.getAttribute('aria-label')).toBe('Book 1 by Michael Ende')
    expect(document.activeElement).toBe(named('Open Book 1'))
    expect(document.querySelector('dialog .front')!.textContent).toBe('Book 1Michael Ende')
    expect(onShelf().map((item) => item.classes('taken'))).toEqual([false, true, false])
    await press('Escape')
    expect(dialog()).toBeNull()
    expect(onShelf().some((item) => item.classes('taken'))).toBe(false)
    expect(document.activeElement).toBe(onShelf()[1]!.get('button').element)
    expect(moved).toEqual([])
  })

  it('gets the focus only from the keyboard, as its frame would be in the way of the mouse', async () => {
    const { onShelf } = await takeOut()
    window.dispatchEvent(new Event('pointerdown'))
    await click(named('Open Book 1')!)
    expect(document.activeElement).toBe(dialog())
    await press('ArrowRight')
    await press('ArrowLeft')
    await press('ArrowLeft')
    expect(document.activeElement).toBe(named('Open Book 1'))
    await press('Escape')
    expect(document.activeElement).toBe(onShelf()[1]!.get('button').element)
  })

  it('is turned with the arrow keys', async () => {
    await takeOut()
    const before = transform()
    await press('ArrowUp')
    expect(transform()).not.toBe(before)
  })

  it('has its title in the same size as on the shelf, enlarged as much as the book', async () => {
    const { onShelf } = await takeOut()
    const size = parseFloat(onShelf()[1]!.get<HTMLElement>('.title').element.style.fontSize)
    const enlarged = document.querySelector<HTMLElement>('dialog .title')!
    expect(parseFloat(enlarged.style.fontSize) / size).toBeCloseTo(730 / 140)
  })

  it('has the link to Google Books only if something comes from there', async () => {
    await takeOut({ googleId: 'abc' })
    expect(document.querySelector('dialog a')!.getAttribute('href')).toContain('abc')
    await press('Escape')
    document.body.innerHTML = ''
    await takeOut()
    expect(document.querySelector('dialog a')).toBeNull()
  })
})

describe('zooming in on the closed book', () => {
  const zoom = () => parseFloat(dialog()!.style.perspective) / 2400
  const turnWheel = async (deltaY: number, init: WheelEventInit = {}) => {
    dialog()!.dispatchEvent(new WheelEvent('wheel', { deltaY, clientX: 720, clientY: 422, bubbles: true, cancelable: true, ...init }))
    await flushPromises()
  }

  it('works with the wheel, up to four times and never smaller than at the start', async () => {
    await takeOut()
    const [before, origin] = [transform(), dialog()!.style.perspectiveOrigin]
    await turnWheel(-100, { clientX: 600 })
    expect(zoom()).toBeCloseTo(Math.exp(0.15))
    expect(dialog()!.style.perspectiveOrigin).not.toBe(origin)
    for (let i = 0; i < 20; i++) await turnWheel(-100)
    expect(zoom()).toBe(4)
    for (let i = 0; i < 20; i++) await turnWheel(100, { clientX: 900 })
    expect(zoom()).toBe(1)
    expect([transform(), dialog()!.style.perspectiveOrigin]).toEqual([before, origin])
  })

  it('works with the keyboard, and turning goes on', async () => {
    await takeOut()
    await press('+')
    await press('+')
    expect(zoom()).toBeCloseTo(2.25)
    const before = transform()
    await press('ArrowUp')
    expect(transform()).not.toBe(before)
    expect(zoom()).toBeCloseTo(2.25)
    await press('-')
    expect(zoom()).toBeCloseTo(1.5)
    await press('0')
    expect(zoom()).toBe(1)
  })

  it('ends when the book opens, changes, or the window gets another size', async () => {
    await takeOut()
    await press('+')
    vi.stubGlobal('innerWidth', 1000)
    window.dispatchEvent(new Event('resize'))
    await flushPromises()
    expect(zoom()).toBe(1)

    await press('+')
    await click(button('Edit'))
    answer = () => Response.json(book(1, { title: 'Momo' }))
    await click(button('Save'))
    expect(zoom()).toBe(1)

    await press('+')
    named('Open Momo')!.focus()
    await press('Enter')
    expect(named('Next page')).not.toBeNull()
    expect(zoom()).toBe(1)
    // The pages do not zoom.
    await press('+')
    await turnWheel(-100)
    expect(zoom()).toBe(1)
  })

  it('leaves nothing behind on the shelf', async () => {
    const { onShelf } = await takeOut()
    await press('+')
    await press('Escape')
    expect(dialog()).toBeNull()
    await click(onShelf()[1]!.get('button').element)
    expect(zoom()).toBe(1)
  })
})

describe('the picture of the cover', () => {
  let pictures: { src: string; onload: () => void; onerror: () => void }[]
  beforeEach(() => {
    pictures = []
    // For the drawing of the unboxed cover.
    URL.createObjectURL = () => 'blob:drawing'
    vi.stubGlobal('Image', class {
      src = ''
      onload = () => {}
      onerror = () => {}
      constructor() {
        pictures.push(this)
      }
    })
  })
  const coverUrl = 'https://covers.example/1.jpg'
  const front = () => document.querySelector<HTMLElement>('dialog .front')!
  const sizeOfBook = () => ['--width', '--height'].map((name) => parseFloat(dialog()!.style.getPropertyValue(name)))

  it('is announced on the book until it is there', async () => {
    await takeOut({ coverUrl })
    expect(front().textContent).toBe('Loading cover…')
    expect(front().querySelector('img')).toBeNull()
    pictures[0]!.onload()
    await flushPromises()
    expect(front().textContent).toBe('')
    expect(front().querySelector('img')!.getAttribute('src')).toBe(coverUrl)
  })

  it('leaves the title on the book if it can’t be loaded', async () => {
    await takeOut({ coverUrl })
    pictures[0]!.onerror()
    await flushPromises()
    expect(front().textContent).toBe('Book 1Michael Ende')
  })

  it('gives the book its shape, but not below an unboxed cover', async () => {
    await takeOut({ coverUrl, coverSize: { width: 500, height: 500 } })
    expect(sizeOfBook()).toEqual([500, 500])
    await press('Escape')
    document.body.innerHTML = ''
    await takeOut({ coverUrl, coverSize: { width: 500, height: 500 }, cover: { id: 1, pattern: 'plaid-cherry-1' } })
    expect(sizeOfBook()).toEqual([500, 730])
  })
})

describe('the summary and the excerpt', () => {
  const summary = [{ text: 'Time', bold: true }, { text: ' <i>flies</i>.' }]
  const back = () => document.querySelector<HTMLElement>('dialog .back')!
  const previewButton = () => document.querySelector<HTMLElement>('dialog button:has([alt="Google Preview"])')

  it('has the summary on the back, with the link to its own edition', async () => {
    atGoogle = { summary, summaryId: 'other', previewId: null }
    await takeOut({ googleId: 'abc' })
    expect(back().querySelector('p')!.textContent).toBe('Time <i>flies</i>.')
    expect(back().querySelector('.bold')!.textContent).toBe('Time')
    expect(back().querySelector('a')!.getAttribute('href')).toContain('other')
    expect(back().querySelector('img')!.alt).toBe('Powered by Google')
    expect(previewButton()).toBeNull()
  })

  it('is reached with the keyboard, which turns the book to its back', async () => {
    atGoogle = { summary, summaryId: 'other', previewId: null }
    await takeOut()
    // Nothing inside a button can be reached.
    expect(back().closest('[role="button"], [aria-hidden]')).toBeNull()
    const link = back().querySelector('a')!
    const before = transform()
    const isVisible = vi.spyOn(link, 'matches').mockReturnValue(false)
    link.dispatchEvent(new FocusEvent('focus'))
    await flushPromises()
    expect(transform()).toBe(before)
    isVisible.mockReturnValue(true)
    link.dispatchEvent(new FocusEvent('focus'))
    await flushPromises()
    expect(transform()).not.toBe(before)
    // The link does not open the book.
    link.addEventListener('click', (event) => event.preventDefault())
    await click(link)
    expect(named('Open Book 1')).not.toBeNull()
  })

  it.each([undefined, { summary: null, summaryId: null, previewId: null }])('leaves the back empty with %s', async (found) => {
    atGoogle = found
    await takeOut()
    expect(back().textContent).toBe('')
    expect(previewButton()).toBeNull()
    expect(document.querySelector('[role="alert"]')).toBeNull()
  })

  it('opens the viewer only after a click, in a frame that cannot reach the app', async () => {
    atGoogle = { summary: null, summaryId: null, previewId: 'preview_-123' }
    await takeOut()
    const frame = () => document.querySelector('iframe')!
    expect(frame()).toBeNull()
    await click(previewButton()!)
    expect(frame().srcdoc).toContain("'preview_-123'")
    expect(frame().getAttribute('sandbox')).not.toContain('allow-same-origin')

    const tell = async (data: string, source: Window | null = frame().contentWindow) => {
      window.dispatchEvent(new MessageEvent('message', { data, source }))
      await flushPromises()
    }
    await tell('failed', window)
    expect(document.querySelector('.viewer')!.textContent).toBe('Loading…')
    await tell('ready')
    expect(document.querySelector('.viewer')!.textContent).toBe('')
    // The arrow keys belong to the viewer now.
    const before = transform()
    await press('ArrowUp')
    expect(transform()).toBe(before)
    await tell('close')
    expect(frame()).toBeNull()
    expect(named('Open Book 1')).not.toBeNull()

    await click(previewButton()!)
    await tell('failed')
    expect(document.querySelector('.viewer [role="alert"]')!.textContent).toContain('can’t be loaded right now')
    expect(document.querySelector('.viewer a')!.getAttribute('href')).toContain('preview_-123')
  })
})

describe('an open book', () => {
  it('shows everything on its first page', async () => {
    await takeOut({ isbn: '9783522202107', rating: 4, timesRead: 3, owned: false, comment: 'Every year.' })
    await press('Enter')
    const page = document.querySelector('dialog .first')!
    expect(page.textContent).toContain('Book 1')
    expect(page.textContent).toContain('Michael Ende')
    expect(page.querySelector('[role="img"]')!.getAttribute('aria-label')).toBe('4 of 5 stars')
    expect(page.querySelectorAll('.full')).toHaveLength(4)
    expect(page.textContent).toContain('Every year.')
    expect([...page.querySelectorAll('.mark')].map((mark) => mark.textContent!.trim())).toEqual(['Read 3 times', 'Not owned'])
    expect(page.textContent).toContain('ISBN 978-3522202107')
  })

  it('leaves out what is not there', async () => {
    await takeOut({ timesRead: 1 })
    await press(' ')
    const page = document.querySelector('dialog .first')!
    expect(page.querySelector('.stars')).toBeNull()
    expect([...page.querySelectorAll('.mark')].map((mark) => mark.textContent!.trim())).toEqual(['Read', 'Owned'])
    expect(page.textContent).not.toContain('ISBN')
  })

  it('is leafed through with the edges of its pages and keys, and closed before the first page', async () => {
    await takeOut()
    await click(named('Open Book 1')!)
    expect(named('Previous page')).toBeNull()
    expect(document.activeElement).toBe(named('Next page'))
    await click(named('Next page')!)
    expect(document.querySelector('dialog .first')).toBeNull()
    // The quotes are on the left, and the notes on the right. The button that had the focus is gone.
    expect(named('Next page')).toBeNull()
    expect(document.activeElement).toBe(dialog())
    named('Previous page')!.focus()
    await click(named('Previous page')!)
    expect(document.querySelector('dialog .first')).not.toBeNull()
    expect(document.activeElement).toBe(dialog())
    await press('ArrowLeft')
    expect(document.activeElement).toBe(named('Open Book 1'))
    expect(named('Next page')).toBeNull()
  })

  describe('with the mouse', () => {
    const isFirstPage = () => Boolean(document.querySelector('dialog .half .first'))
    const send = async (type: string, element: Element, x: number, buttons = 1) => {
      const init = { bubbles: true, isPrimary: true, pointerId: 1, pointerType: 'mouse', buttons, clientX: x, clientY: 400 }
      element.dispatchEvent(new PointerEvent(type, init))
      await flushPromises()
    }
    /** Ends with the click that the browser sends after each press. */
    async function drag(element: Element, from: number, ...to: number[]) {
      await send('pointerdown', element, from)
      for (const x of to) await send('pointermove', dialog()!, x)
      await send('pointerup', dialog()!, to.at(-1) ?? from, 0)
      const target = element.isConnected ? element : dialog()!
      target.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 }))
      await flushPromises()
    }
    beforeEach(async () => {
      await takeOut()
      await press('Enter')
    })

    it('turns its pages by dragging them, also at their edges', async () => {
      await drag(document.querySelector('.half .first')!, 1100, 1080, 700)
      expect(isFirstPage()).toBe(false)
      await drag(named('Previous page')!, 300, 320, 700)
      expect(isFirstPage()).toBe(true)
      await drag(named('Next page')!, 1200, 1180, 800)
      expect(isFirstPage()).toBe(false)
    })

    it('follows the mouse, and the page falls back if it is let go early', async () => {
      const first = document.querySelector('.half .first')!
      await send('pointerdown', first, 1100)
      await send('pointermove', dialog()!, 1080)
      await send('pointermove', dialog()!, 1060)
      expect(document.querySelector('dialog .sheet')).not.toBeNull()
      expect(dialog()!.classList).toContain('holding')
      // It was let go outside of the window.
      await send('pointermove', dialog()!, 700, 0)
      expect(document.querySelector('dialog .sheet')).toBeNull()
      expect(dialog()!.classList).not.toContain('holding')
      expect(isFirstPage()).toBe(true)
    })

    it('turns once with a click on the edge, and never by dragging a button on a page', async () => {
      await drag(named('Next page')!, 1200)
      expect(isFirstPage()).toBe(false)
      const add = [...document.querySelectorAll('.half button')].find((button) => button.textContent!.trim() === 'Add a quote')!
      await drag(add, 300, 320, 700)
      expect(isFirstPage()).toBe(false)
    })
  })

  it('goes back to the shelf with the X', async () => {
    await takeOut()
    await press('Enter')
    await click(named('Close the book')!)
    expect(dialog()).toBeNull()
  })
})

describe('quotes and notes', () => {
  const half = (side: 'left' | 'right') => document.querySelector<HTMLElement>(`dialog .half.${side}`)!
  const texts = () => [...document.querySelectorAll('.half .entry p')].map((text) => text.textContent)
  const onPage = (text: string) =>
    [...document.querySelectorAll<HTMLElement>('.half button')].find((button) => button.textContent!.trim() === text)!
  const inEntry = (id: string, label: string) =>
    document.querySelector<HTMLElement>(`.half [data-entry="${id}"] [aria-label="${label}"]`)
  const textarea = () => document.querySelector<HTMLTextAreaElement>('textarea')

  async function openEntries(more?: Entries, id?: string) {
    if (more) entries = more
    await takeOut({}, id)
    await press('Enter')
    await press('ArrowRight')
  }

  /** As if each entry had this height. The page of a computer has room for 654. */
  function withHeight(height: number) {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      return { height: this.classList.contains('entry') ? height : 60 } as DOMRect
    })
  }

  it('have two sections that say when they are empty', async () => {
    await openEntries()
    expect(half('left').textContent).toContain('Favorite quotes')
    expect(half('left').textContent).toContain('No quotes yet.')
    expect(half('right').textContent).toContain('My notes')
    expect(half('right').textContent).toContain('Only you can see your notes.')
    expect(half('right').textContent).toContain('No notes yet.')
    expect(onPage('Add a quote')).toBeDefined()
    expect(onPage('Add a note')).toBeDefined()
  })

  it('show who wrote a quote, and only the writer can change it', async () => {
    await openEntries({ quotes: [quote(1, 5), quote(2, 6, jonas), quote(3, 7, null)], notes: [{ id: 1, page: 9, text: 'Note' }] })
    expect(texts()).toEqual(['“Quote 1”', '“Quote 2”', '“Quote 3”', 'Note'])
    const about = [...document.querySelectorAll('.half .from')].map((from) => from.textContent)
    expect(about).toEqual(['Mira · page 5', 'Jonas · page 6', 'Page 7', 'Page 9'])
    const canEdit = ['quote-1', 'quote-2', 'quote-3'].map((id) => Boolean(inEntry(id, 'Edit this quote')))
    expect(canEdit).toEqual([true, false, false])
    expect(document.querySelectorAll('.half [aria-label="Delete this quote"]')).toHaveLength(3)
    expect(inEntry('note-1', 'Edit this note')).not.toBeNull()
  })

  it('are written in a window, and the book turns to the page of the new one', async () => {
    withHeight(290)
    await openEntries({ quotes: [1, 2, 3, 4, 5, 6].map((id) => quote(id, id * 10)), notes: [] })
    expect(texts()).toEqual(['“Quote 1”', '“Quote 2”', '“Quote 3”', '“Quote 4”'])
    await press('ArrowRight')
    onPage('Add a quote').focus()
    await click(onPage('Add a quote'))
    expect(document.activeElement).toBe(textarea())
    // They belong to the text now.
    await press('ArrowLeft')
    expect(texts()).toEqual(['“Quote 5”', '“Quote 6”'])
    await click(button('Save'))
    expect(document.body.textContent).toContain('Write the quote first.')
    expect(document.body.textContent).toContain('Enter the page number, for example 42.')
    expect(sent).toEqual([])
    textarea()!.value = 'New'
    textarea()!.dispatchEvent(new Event('input'))
    await field('page', '15')
    answer = () => Response.json({ ...quote(5, 15), text: 'New' }, { status: 201 })
    await click(button('Save'))
    expect(sent).toEqual([['POST', '/api/books/1/quotes', { text: 'New', page: '15' }]])
    expect(textarea()).toBeNull()
    expect(texts()).toEqual(['“Quote 1”', '“New”', '“Quote 2”', '“Quote 3”'])
    expect(document.activeElement).toBe(inEntry('quote-5', 'Edit this quote'))
  })

  it('stay as they are when saving does not work, and are changed when it does', async () => {
    await openEntries({ quotes: [], notes: [{ id: 1, page: 9, text: 'Old' }, { id: 2, page: 10, text: 'Other' }] })
    await click(inEntry('note-1', 'Edit this note')!)
    expect(textarea()!.value).toBe('Old')
    await field('page', '11')
    answer = () => new Response('', { status: 503 })
    await click(button('Save'))
    expect(document.body.textContent).toContain('Something went wrong. Try again in a moment.')
    answer = () => Response.json({ id: 1, page: 11, text: 'Old' })
    await click(button('Save'))
    expect(sent.at(-1)).toEqual(['PUT', '/api/books/1/notes/1', { text: 'Old', page: '11' }])
    expect(texts()).toEqual(['Other', 'Old'])
  })

  it('don’t show the frame of the keyboard after a click with the mouse', async () => {
    await openEntries()
    window.dispatchEvent(new Event('pointerdown'))
    onPage('Add a note').focus()
    await click(onPage('Add a note'))
    await press('x')
    document.querySelectorAll('dialog')[1]!.dispatchEvent(new Event('cancel', { cancelable: true }))
    await flushPromises()
    expect(textarea()).toBeNull()
    expect(document.activeElement).toBe(dialog())
  })

  it('are deleted after a question, and the last page that is left is open', async () => {
    withHeight(230)
    await openEntries({ quotes: [], notes: [1, 2, 3].map((id) => ({ id, page: id, text: `Note ${id}` })) })
    await press('ArrowRight')
    expect(texts()).toEqual(['Note 3'])
    answer = () => new Response(null, { status: 204 })
    await click(inEntry('note-3', 'Delete this note')!)
    expect(document.activeElement).toBe(button('Cancel'))
    await click(button('Cancel'))
    expect(sent).toEqual([])
    expect(texts()).toEqual(['Note 3'])
    await click(inEntry('note-3', 'Delete this note')!)
    await click(button('Delete'))
    expect(sent).toEqual([['DELETE', '/api/books/1/notes/3', undefined]])
    expect(texts()).toEqual(['Note 1', 'Note 2'])
    expect(document.querySelectorAll('dialog')).toHaveLength(1)
  })

  it('can be loaded again if that did not work', async () => {
    entries = undefined
    await openEntries()
    expect(half('left').textContent).toContain('can’t be loaded right now')
    entries = { quotes: [quote(1, 1)], notes: [] }
    await click(onPage('Try again'))
    expect(texts()).toEqual(['“Quote 1”'])
  })

  it('stay open at the same entry when the window gets another size', async () => {
    withHeight(290)
    await openEntries({ quotes: [quote(1, 1), quote(2, 2), quote(3, 3), quote(4, 4), quote(5, 5)], notes: [] })
    await press('ArrowRight')
    expect(texts()).toEqual(['“Quote 5”'])
    vi.stubGlobal('innerWidth', 390)
    window.dispatchEvent(new Event('resize'))
    await flushPromises()
    expect(texts()).toEqual(['“Quote 5”'])
    vi.stubGlobal('innerWidth', 1440)
    window.dispatchEvent(new Event('resize'))
    await flushPromises()
    expect(texts()).toEqual(['“Quote 5”'])
  })
})

describe('likes', () => {
  const leni = { id: 9, username: 'Leni', picture: null }
  const inQuote = (id: number, selector: string) =>
    document.querySelector<HTMLElement>(`.half [data-entry="quote-${id}"] ${selector}`)!
  const number = (id: number) => inQuote(id, '.number').textContent
  const isLiked = (id: number) => inQuote(id, '.heart').getAttribute('aria-pressed')

  async function openQuotes(quotes: Quote[], id?: string) {
    entries = { quotes, notes: [] }
    await takeOut({}, id)
    await press('Enter')
    await press('ArrowRight')
  }

  it('are set and taken back, and the number says who they are from', async () => {
    await openQuotes([quote(1, 1, jonas, [leni])], '8')
    expect([number(1), isLiked(1)]).toEqual(['1', 'false'])
    await click(inQuote(1, '.heart'))
    expect([number(1), isLiked(1)]).toEqual(['2', 'true'])
    await click(inQuote(1, '.number'))
    const window = () => document.querySelectorAll('dialog')[1]
    expect(window()!.querySelector('h2')!.textContent).toBe('Liked by')
    expect([...window()!.querySelectorAll('li')].map((row) => row.lastElementChild!.textContent)).toEqual(['Leni', 'Mira'])
    window()!.dispatchEvent(new Event('cancel', { cancelable: true }))
    await flushPromises()
    expect(window()).toBeUndefined()
    await click(inQuote(1, '.heart'))
    expect([number(1), isLiked(1)]).toEqual(['1', 'false'])
    const path = '/api/books/1/quotes/1/like'
    expect(sent).toEqual([['PUT', path, undefined], ['DELETE', path, undefined]])
  })

  it('go back when saving does not work', async () => {
    await openQuotes([quote(1, 1, jonas)], '8')
    answer = () => new Response('', { status: 503 })
    await click(inQuote(1, '.heart'))
    expect(sent).toHaveLength(1)
    expect([number(1), isLiked(1)]).toEqual(['0', 'false'])
  })

  it('are saved one after the other, so that the last click counts', async () => {
    await openQuotes([quote(1, 1, jonas)], '8')
    const heart = () => inQuote(1, '.heart')
    heart().click()
    heart().click()
    heart().click()
    await flushPromises()
    expect(isLiked(1)).toBe('true')
    expect(sent.map(([method]) => method)).toEqual(['PUT'])
  })

  it('can be seen on own quotes, but not set there', async () => {
    await openQuotes([quote(1, 1, mira, [leni]), quote(2, 2)])
    expect(inQuote(1, '.heart').tagName).toBe('SPAN')
    expect(number(1)).toBe('1')
    await click(inQuote(1, '.heart'))
    expect(sent).toEqual([])
    await click(inQuote(2, '.number'))
    expect(document.querySelectorAll('dialog')[1]!.querySelector('h2')!.textContent).toBe('No likes yet')
  })

  describe('with two quick taps', () => {
    let isCalm: boolean
    beforeEach(() => {
      isCalm = false
      vi.stubGlobal('innerWidth', 390)
      vi.stubGlobal('innerHeight', 844)
      vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('reduced-motion') ? isCalm : query.includes('hover: none') }))
    })

    /** Opens it without animations, which only the popping heart does not need. */
    async function openOnPhone(quotes: Quote[], id?: string) {
      isCalm = true
      await openQuotes(quotes, id)
      isCalm = false
    }

    type Tap = { time: number; x?: number; moved?: number; more?: PointerEventInit }
    async function tap(element: Element, ...taps: Tap[]) {
      for (const { time, x = 100, moved = 0, more } of taps) {
        for (const [type, at, clientX] of [['pointerdown', time, x], ['pointerup', time + 60, x + moved]] as const) {
          const event = new PointerEvent(type, { bubbles: true, isPrimary: true, pointerId: 1, pointerType: 'touch', clientX, clientY: 400, ...more })
          Object.defineProperty(event, 'timeStamp', { value: at })
          element.dispatchEvent(event)
        }
        await flushPromises()
      }
    }
    const heart = (id: number) => inQuote(id, '.popped')
    const twice = [{ time: 1000 }, { time: 1200, x: 110 }]

    it('are set, but never taken back', async () => {
      await openOnPhone([quote(1, 1, jonas)], '8')
      await tap(inQuote(1, 'p'), twice[0]!)
      expect([number(1), heart(1)]).toEqual(['0', null])
      await tap(inQuote(1, 'p'), twice[1]!)
      expect([number(1), isLiked(1)]).toEqual(['1', 'true'])
      expect(heart(1)).not.toBeNull()
      heart(1).dispatchEvent(new Event('animationend'))
      await flushPromises()
      expect(heart(1)).toBeNull()
      await tap(inQuote(1, 'p'), { time: 3000 }, { time: 3200 })
      expect([number(1), isLiked(1)]).toEqual(['1', 'true'])
      expect(heart(1)).not.toBeNull()
      expect(sent).toEqual([['PUT', '/api/books/1/quotes/1/like', undefined]])
    })

    it('are set without the big heart if the user wants less motion', async () => {
      await openOnPhone([quote(1, 1, jonas)], '8')
      isCalm = true
      await tap(inQuote(1, 'p'), ...twice)
      expect([isLiked(1), heart(1)]).toEqual(['true', null])
    })

    it('do nothing on own quotes', async () => {
      await openOnPhone([quote(1, 1)])
      await tap(inQuote(1, 'p'), ...twice)
      expect([heart(1), sent]).toEqual([null, []])
    })

    it('do nothing on notes', async () => {
      isCalm = true
      entries!.notes = [{ id: 3, page: 1, text: 'Note' }]
      await takeOut()
      for (const key of ['Enter', 'ArrowRight', 'ArrowRight']) await press(key)
      isCalm = false
      await tap(document.querySelector('.half [data-entry="note-3"] p')!, ...twice)
      expect([document.querySelector('.popped'), sent]).toEqual([null, []])
    })

    it.each<[string, Tap[]]>([
      ['too slow', [{ time: 1000 }, { time: 1400 }]],
      ['too far apart', [{ time: 1000 }, { time: 1200, x: 140 }]],
      ['a tap and a swipe', [{ time: 1000 }, { time: 1200, moved: 30 }]],
      ['of the mouse', twice.map((tap) => ({ ...tap, more: { pointerType: 'mouse' } }))],
      ['of a second finger', twice.map((tap) => ({ ...tap, more: { isPrimary: false } }))],
    ])('are not set if they are %s', async (_, taps) => {
      await openOnPhone([quote(1, 1, jonas)], '8')
      await tap(inQuote(1, 'p'), ...taps)
      expect([isLiked(1), heart(1), sent]).toEqual(['false', null, []])
    })

    it('are not set if they are on two quotes or on a button', async () => {
      await openOnPhone([quote(1, 1, jonas), quote(2, 2, jonas)], '8')
      await tap(inQuote(1, 'p'), twice[0]!)
      await tap(inQuote(2, 'p'), twice[1]!)
      await tap(inQuote(1, '.number'), ...twice)
      expect(sent).toEqual([])
    })
  })
})

describe('the ratings of friends', () => {
  const line = () => document.querySelector<HTMLElement>('.half .average')
  const ownStars = () => document.querySelector('.half .first > .stars')?.getAttribute('aria-label')
  const give = (...stars: number[]) =>
    stars.map((stars, i): Rating => ({ person: [mira, jonas][i] ?? { ...jonas, id: 10 + i }, stars }))

  it.each([
    [[5], '5.0 from 1 rating'],
    [[5, 5, 4, 4, 4, 3], '4.2 from 6 ratings'],
    [[4.5, 4], '4.3 from 2 ratings'],
    [[0.5], '0.5 from 1 rating'],
    // Exactly 4.35, which a computer can't store exactly.
    [[...Array(13).fill(4), ...Array(7).fill(5)], '4.4 from 20 ratings'],
    [[], undefined],
  ])('are summed up on the first page: %j', async (stars, text) => {
    ratings = give(...stars)
    await takeOut()
    await press('Enter')
    expect(line()?.textContent.trim()).toBe(text)
    // The stars show the same number as the text.
    expect(line()?.querySelector('[role="img"]')!.getAttribute('aria-label')).toBe(text && `${Number(text.slice(0, 3))} of 5 stars`)
  })

  it.each([
    ['only the own one', 3, [3], '3 of 5 stars', undefined],
    ['only half a star', 0.5, [0.5], '0.5 of 5 stars', undefined],
    ['the own one and others', 3, [3, 5], undefined, '4.0 from 2 ratings'],
    ['only one of somebody else', null, [5], undefined, '5.0 from 1 rating'],
    ['none', null, [], undefined, undefined],
  ])('replace the stars of the book as soon as there are others: %s', async (_, rating, stars, own, total) => {
    ratings = give(...stars)
    await takeOut({ rating })
    await press('Enter')
    expect(ownStars()).toBe(own)
    expect(line()?.textContent.trim()).toBe(total)
  })

  it('count in the book of a friend too, also the one of the user', async () => {
    ratings = give(2, 5)
    await takeOut({ rating: 5 }, '8')
    await press('Enter')
    expect(ownStars()).toBeUndefined()
    expect(line()!.textContent.trim()).toBe('3.5 from 2 ratings')
  })

  it('are shown in a window, which does not turn the page', async () => {
    ratings = give(5, 3)
    await takeOut({ rating: 3 }, '8')
    await press('Enter')
    line()!.focus()
    await click(line()!)
    const window = () => document.querySelectorAll('dialog')[1]
    expect(window()!.querySelector('h2')!.textContent).toBe('Ratings')
    const rows = [...window()!.querySelectorAll('li')]
    expect(rows.map((row) => [row.querySelector('.rating')!.textContent.trim(), row.querySelector('.stars')!.getAttribute('aria-label')])).toEqual([
      ['Mira', '5 of 5 stars'],
      ['Jonas', '3 of 5 stars'],
    ])
    // The keys belong to the window.
    await press('ArrowRight')
    window()!.dispatchEvent(new Event('cancel', { cancelable: true }))
    await flushPromises()
    expect(window()).toBeUndefined()
    expect(line()).not.toBeNull()
  })

  it('are left out when they can’t be loaded', async () => {
    ratings = undefined
    await takeOut({ rating: 3 })
    await press('Enter')
    expect(line()).toBeNull()
    expect(ownStars()).toBe('3 of 5 stars')
  })

  it('never move the first page while it is read', async () => {
    let arrive!: (ratings: Rating[]) => void
    ratings = new Promise((resolve) => (arrive = resolve))
    await takeOut({ rating: 3 })
    await press('Enter')
    arrive(give(3, 5))
    await flushPromises()
    expect(line()).toBeNull()
    expect(ownStars()).toBe('3 of 5 stars')
    await press('ArrowRight')
    await press('ArrowLeft')
    expect(line()!.textContent.trim()).toBe('4.0 from 2 ratings')
    expect(ownStars()).toBeUndefined()
  })

  it('are loaded anew after the book was edited', async () => {
    ratings = give(2, 4)
    await takeOut({ rating: 2 })
    answer = () => Response.json(book(1, { rating: 5 }))
    await click(button('Edit'))
    ratings = give(5, 4)
    await click(button('Save'))
    named('Open Book 1')!.focus()
    await press('Enter')
    expect(line()!.textContent.trim()).toBe('4.5 from 2 ratings')
    expect(ownStars()).toBeUndefined()
  })
})

describe('a comment that is too long for the first page', () => {
  const comment = 'Every year again. '.repeat(27).trim()
  const first = () => document.querySelector<HTMLElement>('.half .first')!
  const isCut = () => first().classList.contains('cut')
  const window = () => document.querySelectorAll('dialog')[1]

  /** There is only room for five lines of it. */
  beforeEach(() => {
    vi.spyOn(HTMLElement.prototype, 'offsetTop', 'get').mockImplementation(function (this: HTMLElement) {
      if (!this.matches('.first > .end') || !this.parentElement!.textContent.includes(comment)) return 0
      const lines = Number(this.parentElement!.style.getPropertyValue('--comment-lines'))
      return lines <= 5 ? 0 : 1000
    })
    vi.spyOn(Element.prototype, 'scrollHeight', 'get').mockImplementation(function (this: Element) {
      return this.matches('.comment') ? 600 : 0
    })
  })

  it.each([
    [undefined, 'Your comment'],
    ['8', 'Comment'],
  ])('is cut off, and a button shows all of it (shelf %s)', async (friend, title) => {
    await takeOut({ comment }, friend)
    await press('Enter')
    expect(isCut()).toBe(true)
    expect(first().style.getPropertyValue('--comment-lines')).toBe('5')
    await click(button('Read more'))
    expect(window()!.querySelector('h2')!.textContent).toBe(title)
    expect(window()!.querySelector('.content')!.textContent).toBe(comment)
    // The keys belong to the window.
    await press('ArrowRight')
    window()!.dispatchEvent(new Event('cancel', { cancelable: true }))
    await flushPromises()
    expect(window()).toBeUndefined()
    expect(isCut()).toBe(true)
  })

  it('leaves every other page as it is', async () => {
    await takeOut({ comment: 'Lovely.' })
    await press('Enter')
    expect(isCut()).toBe(false)
    expect(first().style.getPropertyValue('--size')).toBe('1')
  })
})

describe('the book of a friend', () => {
  it('can only be read: without editing, notes and anything to write', async () => {
    entries = { quotes: [quote(1, 1, jonas), quote(2, 2)], notes: [] }
    atGoogle = { summary: null, summaryId: null, previewId: 'preview' }
    await takeOut({ comment: 'Lovely.', rating: 4 }, '8')
    expect(button('Edit')).toBeUndefined()
    expect(document.querySelector('dialog [alt="Google Preview"]')).not.toBeNull()
    await press('Enter')
    expect(dialog()!.textContent).toContain('Lovely.')
    await press('ArrowRight')
    expect(document.querySelectorAll('.half .entry')).toHaveLength(2)
    expect(dialog()!.textContent).not.toMatch(/My notes|Add a/)
    expect(dialog()!.querySelector('[aria-label^="Edit"], [aria-label^="Delete"]')).toBeNull()
    await press('Escape')
    expect(dialog()).toBeNull()
    expect(moved).toEqual([])
  })

  it('can be requested below the closed book, which the shelf knows too', async () => {
    const { page } = await takeOut({}, '8')
    await click(button('Request to borrow'))
    expect(sent).toEqual([['PUT', '/api/borrowing/books/1', undefined]])
    expect(button('Take back request')).toBeDefined()
    await press('Escape')
    await flushPromises()
    page.findAll('[aria-label="Books"] li')[1]!.element.dispatchEvent(
      new PointerEvent('pointermove', { bubbles: true, pointerType: 'mouse' }),
    )
    await flushPromises()
    expect(document.querySelector('.info')!.textContent).toContain('Take back request')
  })

  it('can’t be requested while the own shelf is full', async () => {
    isShelfFull = true
    await takeOut({}, '8')
    isShelfFull = false
    expect((button('Request to borrow') as HTMLButtonElement).disabled).toBe(true)
    expect(dialog()!.querySelector('.below [role="alert"]')!.textContent).toBe('Your shelf is full.')
  })

  it('says when it has no quotes', async () => {
    await takeOut({}, '8')
    await press('Enter')
    await press('ArrowRight')
    expect(dialog()!.textContent).toContain('No quotes yet.')
  })
})

describe('a book that somebody is reading', () => {
  const glows = () => Boolean(document.querySelector('dialog .tint'))
  const onShelfGlow = (item: { find: (selector: string) => { exists: () => boolean } }) => item.find('.tint').exists()

  it.each([undefined, '8'])('glows on the shelf, closed and open (shelf %s)', async (id) => {
    const { onShelf } = await takeOut({ reading: 'now' }, id)
    expect(onShelf().map(onShelfGlow)).toEqual([false, true, false])
    expect(onShelf().map((item) => item.text().includes('Currently reading'))).toEqual([false, true, false])
    // Its front, its back and its spine.
    for (const side of ['.side.front', '.side.back', '.round .whole']) {
      expect(document.querySelector(`dialog ${side} .tint`), side).not.toBeNull()
    }
    expect(document.querySelector('dialog .spread')).toBeNull()
    await click(named('Open Book 1')!)
    // The cover around the pages does, but not what somebody reads on them.
    expect(document.querySelector('dialog .spread .rim')).not.toBeNull()
    expect(document.querySelector('dialog .spread .page .tint')).toBeNull()
  })

  it('is marked in the form, and glows right after that', async () => {
    const { onShelf } = await takeOut()
    expect(glows()).toBe(false)
    await click(button('Edit'))
    const box = document.querySelector<HTMLInputElement>('dialog [name="reading"]')!
    expect(box.checked).toBe(false)
    await click(box)
    answer = () => Response.json({ ...books[1], reading: 'now' })
    await click(button('Save'))
    expect(sent.at(-1)).toMatchObject(['PUT', '/api/books/1', { reading: 'now', timesRead: 0 }])
    expect([glows(), onShelfGlow(onShelf()[1]!)]).toEqual([true, true])
    await click(button('Edit'))
    const again = document.querySelector<HTMLInputElement>('dialog [name="reading"]')!
    expect(again.checked).toBe(true)
    await click(again)
    answer = () => Response.json(books[1])
    await click(button('Save'))
    expect(sent.at(-1)).toMatchObject(['PUT', '/api/books/1', { reading: null }])
    expect([glows(), onShelfGlow(onShelf()[1]!)]).toEqual([false, false])
  })
})

describe('a book that somebody wants to read', () => {
  const marks = () => [...document.querySelectorAll('dialog .mark')].map((mark) => mark.textContent!.trim())

  it.each([undefined, '8'])('says so on the first page, and doesn’t glow (shelf %s)', async (id) => {
    const { page, onShelf } = await takeOut({ reading: 'wanted' }, id)
    await click(named('Open Book 1')!)
    expect(marks()).toEqual(['Want to read', 'Owned'])
    expect(document.querySelector('dialog .tint')).toBeNull()
    expect(onShelf().some((item) => item.find('.tint').exists())).toBe(false)
    expect(page.text()).not.toContain('Currently reading')
  })

  it('is marked in the form', async () => {
    await takeOut({ reading: 'now' })
    await click(button('Edit'))
    await click(document.querySelector<HTMLElement>('dialog [name="wanted"]')!)
    answer = () => Response.json({ ...books[1], reading: 'wanted' })
    await click(button('Save'))
    expect(sent.at(-1)).toMatchObject(['PUT', '/api/books/1', { reading: 'wanted' }])
    expect(document.querySelector('dialog .tint')).toBeNull()
    await click(named('Open Book 1')!)
    expect(marks()).toEqual(['Want to read', 'Owned'])
  })
})

describe('editing a book', () => {
  const thicknessOf = () =>
    parseFloat(document.querySelector<HTMLElement>('dialog .book')!.style.getPropertyValue('--thickness'))

  it('changes it, and a thicker one pushes the others aside', async () => {
    const { page, onShelf } = await takeOut({ comment: 'Old.', rating: 2 })
    button('Edit').focus()
    await click(button('Edit'))
    expect(document.querySelector<HTMLTextAreaElement>('[name="comment"]')!.value).toBe('Old.')
    await field('title', 'Momo')
    await field('pages', '700')
    // The backend may not know the last place yet.
    answer = () => Response.json({ ...books[1], title: 'Momo', pages: 700, pose: null })
    await click(button('Save'))
    expect(sent).toEqual([
      ['PUT', '/api/books/1', { title: 'Momo', author: 'Michael Ende', isbn: '', pages: '700', googleId: null, owned: true, reading: null, timesRead: 0, rating: 2, comment: 'Old.', page: '', zone: expect.any(String) }],
    ])
    // It stays in the middle and shows what is new.
    expect(document.querySelectorAll('dialog')).toHaveLength(1)
    expect(dialog()!.getAttribute('aria-label')).toBe('Momo by Michael Ende')
    expect(document.querySelector('dialog .front')!.textContent).toBe('MomoMichael Ende')
    expect(document.activeElement).toBe(button('Edit'))
    await press('Escape')
    expect(dialog()).toBeNull()
    expect(onShelf()[1]!.text()).toContain('Momo')
    expect(moved).toEqual([[expect.objectContaining({ id: 0, x: 94.5 }), expect.objectContaining({ id: 2, x: 169.5 })]])
    expect(page.findAll('.taken')).toHaveLength(0)
  })

  it('leaves the book as it was turned, only thicker', async () => {
    await takeOut()
    await press('ArrowRight')
    const [before, thickness] = [transform(), thicknessOf()]
    const rotation = (css: string) => css.slice(css.indexOf('translateZ')).replace(/translateZ\(.*?\)/, '')
    const depth = (css: string) => parseFloat(/translateZ\((.*?)px/.exec(css)![1]!)
    await click(button('Edit'))
    answer = () => Response.json(book(1, { pages: 700 }))
    await click(button('Save'))
    expect(thicknessOf()).toBeGreaterThan(thickness)
    expect(rotation(transform())).toBe(rotation(before))
    expect(depth(transform())).toBeLessThan(depth(before))
  })

  it('looks for the summary again only if it is another book now', async () => {
    const summary = () => document.querySelector('dialog .back p')?.textContent
    atGoogle = { summary: [{ text: 'Old.' }], summaryId: 'old', previewId: null }
    await takeOut()
    atGoogle = undefined
    answer = () => Response.json(book(1, { rating: 5 }))
    await click(button('Edit'))
    await click(button('Save'))
    expect(summary()).toBe('Old.')
    answer = () => Response.json(book(1, { title: 'Momo' }))
    await click(button('Edit'))
    await click(button('Save'))
    expect(summary()).toBeUndefined()
  })

  it('shows what is wrong and stays open', async () => {
    await takeOut()
    await click(button('Edit'))
    answer = () => Response.json({ errors: { title: 'Enter a title.' } }, { status: 400 })
    await field('title', '')
    await click(button('Save'))
    expect(document.querySelectorAll('dialog')).toHaveLength(2)
    expect(document.body.textContent).toContain('Enter a title.')
    // Esc and the arrow keys belong to the form now.
    const before = transform()
    await press('ArrowUp')
    expect(transform()).toBe(before)
  })

  it('has no link to the old book at Google with another ISBN', async () => {
    await takeOut({ isbn: '9783522202107', googleId: 'abc' })
    await click(button('Edit'))
    const form = () => document.querySelector('form.edit')!
    expect(form().querySelector('a')).not.toBeNull()
    await field('isbn', '9783551551672')
    expect(form().querySelector('a')).toBeNull()
  })

  it('deletes it after a question, and what lay on it falls down', async () => {
    books[0] = book(0, { pose: { x: 132, y: 191 - 25 - 12.5, angle: 90 } })
    books[2] = book(2, { pose: { x: 600, y: 121, angle: 0 } })
    const { onShelf } = await takeOut({ pose: { x: 132, y: 191 - 12.5, angle: 90 } })
    await click(button('Edit'))
    await click(button('Delete book'))
    expect(sent).toEqual([])
    await click(button('Cancel'))
    await click(button('Delete book'))
    await click(button('Delete'))
    expect(sent).toEqual([['DELETE', '/api/books/1', undefined]])
    expect(dialog()).toBeNull()
    expect(onShelf()).toHaveLength(2)
    expect(moved).toEqual([[{ id: 0, x: 132, y: 191 - 12.5, angle: 90 }]])
  })

  it('stays when deleting did not work', async () => {
    const { onShelf } = await takeOut()
    await click(button('Edit'))
    await click(button('Delete book'))
    answer = () => Response.json({ errors: { form: 'This book is no longer on your shelf.' } }, { status: 404 })
    await click(button('Delete'))
    expect(document.querySelector('form.edit [role="alert"]')!.textContent).toContain('no longer on your shelf')
    expect(onShelf()).toHaveLength(3)
  })
})
