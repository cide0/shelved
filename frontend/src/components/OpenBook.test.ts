// Opening a book from the shelf. Without animations, as if the user had asked for less motion.
import { enableAutoUnmount, flushPromises, mount, RouterLinkStub } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Book, MovedBook } from '../../../shared/books.ts'
import ShelfPage from '../ShelfPage.vue'
import { addDialogs } from './testDialog.ts'

enableAutoUnmount(afterEach)

const book = (id: number, more: Partial<Book> = {}): Book => ({
  id,
  title: `Book ${id}`,
  author: 'Michael Ende',
  isbn: null,
  pages: 200,
  googleId: null,
  owned: true,
  timesRead: 0,
  rating: null,
  comment: '',
  coverUrl: null,
  spineColor: '#7A5BD0',
  textColor: '#FFFFFF',
  height: 140,
  // Side by side. Each of them is 30 wide.
  pose: { x: 100 + 32 * id, y: 121, angle: 0 },
  ...more,
})

let books: Book[]
let moved: MovedBook[][]
let sent: [method: string, path: string, body: any][]
let answer: () => Response

beforeEach(() => {
  addDialogs()
  books = [book(0), book(1), book(2)]
  moved = []
  sent = []
  answer = () => new Response(null, { status: 204 })
  vi.stubGlobal('fetch', async (path: string, { method = 'GET', body }: RequestInit) => {
    if (method === 'GET') return Response.json(books)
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

const dialog = () => document.querySelector('dialog')
const named = (label: string) => document.querySelector<HTMLElement>(`dialog [aria-label="${label}"]`)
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

/** Opens a shelf and takes the second book off it with the keyboard. */
async function takeOut(more: Partial<Book> = {}) {
  books[1] = book(1, more)
  const page = mount(ShelfPage, { attachTo: document.body, global: { stubs: { RouterLink: RouterLinkStub } } })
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
    const before = named('Open Book 1')!.style.transform
    await press('ArrowUp')
    expect(named('Open Book 1')!.style.transform).not.toBe(before)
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
    expect(page.querySelector('.mark')!.textContent!.trim()).toBe('Read')
    expect(page.textContent).not.toContain('ISBN')
  })

  it('is leafed through with the buttons and keys, and closed before the first page', async () => {
    await takeOut()
    await click(named('Open Book 1')!)
    expect(document.activeElement).toBe(named('Next page'))
    await click(named('Next page')!)
    expect(document.querySelector('dialog .first')).toBeNull()
    expect(named('Next page')!.getAttribute('aria-disabled')).toBe('true')
    await click(named('Next page')!)
    await press('ArrowLeft')
    expect(document.querySelector('dialog .first')).not.toBeNull()
    await click(named('Previous page')!)
    expect(document.activeElement).toBe(named('Open Book 1'))
    expect(named('Next page')).toBeNull()
  })

  it('goes back to the shelf with the X', async () => {
    await takeOut()
    await press('Enter')
    await click(named('Close the book')!)
    expect(dialog()).toBeNull()
  })
})

describe('editing a book', () => {
  it('changes it, and a thicker one pushes the others aside', async () => {
    const { page, onShelf } = await takeOut({ comment: 'Old.', rating: 2 })
    await click(button('Edit'))
    expect(document.querySelector<HTMLTextAreaElement>('[name="comment"]')!.value).toBe('Old.')
    await field('title', 'Momo')
    await field('pages', '700')
    // The backend may not know the last place yet.
    answer = () => Response.json({ ...books[1], title: 'Momo', pages: 700, pose: null })
    await click(button('Save'))
    expect(sent).toEqual([
      ['PUT', '/api/books/1', { title: 'Momo', author: 'Michael Ende', isbn: '', pages: '700', googleId: null, owned: true, timesRead: 0, rating: 2, comment: 'Old.' }],
    ])
    expect(dialog()).toBeNull()
    expect(onShelf()[1]!.text()).toContain('Momo')
    expect(moved).toEqual([[expect.objectContaining({ id: 0, x: 87 }), expect.objectContaining({ id: 2, x: 177 })]])
    expect(page.findAll('.taken')).toHaveLength(0)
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
    const before = named('Open Book 1')!.style.transform
    await press('ArrowUp')
    expect(named('Open Book 1')!.style.transform).toBe(before)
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
    books[0] = book(0, { pose: { x: 132, y: 191 - 30 - 15, angle: 90 } })
    books[2] = book(2, { pose: { x: 600, y: 121, angle: 0 } })
    const { onShelf } = await takeOut({ pose: { x: 132, y: 191 - 15, angle: 90 } })
    await click(button('Edit'))
    await click(button('Delete book'))
    expect(sent).toEqual([])
    await click(button('Cancel'))
    await click(button('Delete book'))
    await click(button('Delete'))
    expect(sent).toEqual([['DELETE', '/api/books/1', undefined]])
    expect(dialog()).toBeNull()
    expect(onShelf()).toHaveLength(2)
    expect(moved).toEqual([[{ id: 0, x: 132, y: 191 - 15, angle: 90 }]])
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
