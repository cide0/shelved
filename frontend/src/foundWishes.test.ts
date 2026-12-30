import { flushPromises } from '@vue/test-utils'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { FoundBook } from '../../shared/books.ts'
import { useFoundWishes } from './foundWishes.ts'

const momo: FoundBook = {
  title: 'Momo',
  author: 'Michael Ende',
  isbn: '9783522202107',
  pages: 304,
  year: 2018,
  googleId: 'XvApAQAAMAAJ',
  coverUrl: 'https://books.google.com/small',
}
const jim: FoundBook = { ...momo, title: 'Jim Knopf', isbn: null, pages: null, googleId: null }

/** Stands in for the backend, with the titles as they arrive. Each answer waits until the test lets it go. */
let saved: { id: number; title: string; author: string; isbn: string | null }[]
let sent: string[]
let bodies: unknown[]
let waiting: ((isFine: boolean) => void)[]
const failed = () => Response.json({ errors: { form: 'Your wishlist is full.' } }, { status: 409 })

beforeEach(() => {
  ;[saved, sent, bodies, waiting] = [[], [], [], []]
  vi.stubGlobal('fetch', async (path: string, { method = 'GET', body }: RequestInit) => {
    if (method === 'GET') return Response.json(saved)
    const book = body && JSON.parse(body as string)
    if (book) bodies.push(book)
    sent.push(book ? `add ${book.title}` : `remove ${path.split('/').at(-1)}`)
    if (!(await new Promise<boolean>((resolve) => waiting.push(resolve)))) return failed()
    if (!book) {
      saved = saved.filter(({ id }) => !path.endsWith(`/${id}`))
      return new Response(null, { status: 204 })
    }
    const wish = { id: 10 + sent.length, title: book.title, author: book.author, isbn: book.isbn || null }
    saved.push(wish)
    return Response.json(wish, { status: 201 })
  })
})
afterEach(() => vi.unstubAllGlobals())

async function answer(isFine = true) {
  waiting.shift()!(isFine)
  await flushPromises()
}

it('puts a book on the wishlist with the same details as the form, and takes it off again', async () => {
  const wishes = useFoundWishes()
  expect([wishes.swipes(momo).right?.text, wishes.swipes(momo).left]).toEqual(['Wishlist', undefined])
  wishes.swipes(momo).right!.run()
  // At once, although the backend still looks for the cover.
  expect(wishes.has(momo)).toBe(true)
  expect([wishes.swipes(momo).right, wishes.swipes(momo).left?.text]).toEqual([undefined, 'Remove'])
  await answer()
  expect(bodies).toEqual([
    { title: 'Momo', author: 'Michael Ende', isbn: '9783522202107', pages: '304', googleId: 'XvApAQAAMAAJ' },
  ])
  wishes.swipes(momo).left!.run()
  await answer()
  expect([wishes.has(momo), saved, sent]).toEqual([false, [], ['add Momo', 'remove 11']])
})

it('knows what was there before, and tells editions apart like the backend', async () => {
  saved = [{ id: 5, title: 'Momo', author: 'Michael Ende', isbn: '9783522202107' }]
  const wishes = useFoundWishes()
  await wishes.load()
  const others = [{ ...momo, isbn: null }, { ...momo, isbn: '9783522202558' }, { ...momo, author: 'Ende' }, jim]
  expect([momo, ...others].map(wishes.has)).toEqual([true, false, false, false, false])
  // The number of pages and the book at Google don't matter.
  expect(wishes.has({ ...momo, pages: 1, googleId: null })).toBe(true)
  wishes.swipes(momo).left!.run()
  await answer()
  expect(sent).toEqual(['remove 5'])
})

it('keeps what the user has changed while the old wishlist was still loading', async () => {
  saved = [{ id: 5, title: 'Momo', author: 'Michael Ende', isbn: '9783522202107' }]
  const wishes = useFoundWishes()
  const loading = wishes.load()
  wishes.swipes(jim).right!.run()
  await loading
  expect([wishes.has(momo), wishes.has(jim)]).toEqual([true, true])
})

it('saves several books at the same time', async () => {
  const wishes = useFoundWishes()
  wishes.swipes(momo).right!.run()
  wishes.swipes(jim).right!.run()
  expect(sent).toEqual(['add Momo', 'add Jim Knopf'])
  await answer()
  await answer()
  expect([wishes.has(momo), wishes.has(jim)]).toEqual([true, true])
})

it('sends one request after the other for the same book, and waits for all of them', async () => {
  const wishes = useFoundWishes()
  const isSettled = vi.fn()
  wishes.swipes(momo).right!.run()
  wishes.swipes(momo).left!.run()
  void wishes.settled().then(isSettled)
  expect([wishes.has(momo), sent]).toEqual([false, ['add Momo']])
  await answer()
  expect(sent).toEqual(['add Momo', 'remove 11'])
  expect(isSettled).not.toHaveBeenCalled()
  await answer()
  expect(isSettled).toHaveBeenCalledOnce()

  // The last wish is already what the backend has.
  wishes.swipes(momo).right!.run()
  wishes.swipes(momo).left!.run()
  wishes.swipes(momo).right!.run()
  await answer()
  expect([wishes.has(momo), sent.slice(2), saved.length]).toEqual([true, ['add Momo'], 1])
})

it('says what went wrong and shows the old state again', async () => {
  const wishes = useFoundWishes()
  wishes.swipes(momo).right!.run()
  await answer(false)
  expect([wishes.has(momo), wishes.errorOf(momo), wishes.errorOf(jim)]).toEqual([false, 'Your wishlist is full.', undefined])
  wishes.swipes(momo).right!.run()
  expect(wishes.errorOf(momo)).toBeUndefined()
  await answer()
  wishes.swipes(momo).left!.run()
  await answer(false)
  expect([wishes.has(momo), wishes.errorOf(momo)]).toEqual([true, 'Your wishlist is full.'])
})

it('says nothing when the user has already taken back what did not work', async () => {
  const wishes = useFoundWishes()
  wishes.swipes(momo).right!.run()
  wishes.swipes(momo).left!.run()
  await answer(false)
  expect([wishes.has(momo), wishes.errorOf(momo), sent]).toEqual([false, undefined, ['add Momo']])
})

it('is fine with a book that was already removed in another window', async () => {
  const wishes = useFoundWishes()
  wishes.swipes(momo).right!.run()
  await answer()
  saved = []
  wishes.swipes(momo).left!.run()
  await answer(false)
  expect([wishes.has(momo), wishes.errorOf(momo)]).toEqual([false, undefined])
})
