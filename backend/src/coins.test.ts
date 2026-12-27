import type { Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { eq } from 'drizzle-orm'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { maxBooks } from '../../shared/books.ts'
import { plainShelf } from '../../shared/shelf.ts'
import { maxEntries } from '../../shared/entries.ts'
import { createApp } from './app.ts'
import { createCaptcha } from './captcha.ts'
import type { Database } from './database.ts'
import { deleteUser } from './deleteUser.ts'
import { books, borrowRequests, earnings, loans, quotes, users } from './schema.ts'
import { createSession } from './sessions.ts'
import { createTestDatabase } from './testDatabase.ts'

// The outside services have tests of their own.
vi.mock('./covers.ts')

let db: Database
let server: Server
let url: string
let mira: { id: number; cookie: string }
let jonas: typeof mira

async function createUser(username: string) {
  const [user] = await db.insert(users).values({ username, passwordHash: 'x' }).returning()
  return { id: user!.id, cookie: `shelved_session=${await createSession(db, user!.id)}` }
}

beforeAll(async () => {
  db = await createTestDatabase()
})
beforeEach(async () => {
  await db.delete(users)
  mira = await createUser('Mira')
  jonas = await createUser('Jonas')
  const app = createApp({ db, captcha: createCaptcha() })
  await new Promise<void>((resolve) => {
    server = app.listen(0, '127.0.0.1', () => resolve())
  })
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`
})
afterEach(() => {
  server.closeAllConnections()
  server.close()
})

async function send(who: typeof mira, method: string, path: string, fields?: object) {
  const response = await fetch(`${url}/${path}`, {
    method,
    headers: { 'content-type': 'application/json', origin: new URL(url).origin, cookie: who.cookie },
    body: fields && JSON.stringify(fields),
  })
  return { status: response.status, body: response.status === 204 ? null : ((await response.json()) as any) }
}

/** What the user has earned so far. */
const earned = async (who = mira) => (await send(who, 'GET', 'me/coins')).body.coins - 1000

const form = {
  title: 'Momo', author: 'Michael Ende', isbn: '9783522202107', pages: '300', googleId: null,
  owned: true, timesRead: 0, rating: null, comment: '',
}
/** Adds a book and returns its id. */
const add = async (more: object = {}, who = mira): Promise<number> =>
  (await send(who, 'POST', 'books', { ...form, ...more })).body.id
const change = (id: number, more: object = {}) => send(mira, 'PUT', `books/${id}`, { ...form, ...more })
const remove = (id: number) => send(mira, 'DELETE', `books/${id}`)

const opinion = { timesRead: 0, rating: null, comment: '' }
const lend = (book: number, borrower = jonas) => db.insert(loans).values({ bookId: book, borrowerId: borrower.id })
/** Asks for the book and answers as its owner. */
async function answer(book: number, method: 'POST' | 'DELETE', borrower = jonas) {
  const [request] = await db.insert(borrowRequests).values({ bookId: book, userId: borrower.id }).returning()
  const { status } = await send(mira, method, `borrowing/requests/${request!.id}${method === 'POST' ? '/accept' : ''}`)
  expect(status).toBe(204)
}
const giveBack = (who: typeof mira, book: number, borrower = jonas) =>
  send(who, 'POST', `borrowing/books/${book}/return`, { borrower: borrower.id })
const sayAs = (who: typeof mira, book: number, more: object) =>
  send(who, 'PUT', `books/${book}/opinion`, { ...opinion, ...more })

describe('the balance', () => {
  it('starts with 1,000 coins and is only there for the user themselves', async () => {
    expect(await send(mira, 'GET', 'me/coins')).toEqual({ status: 200, body: { coins: 1000 } })
    expect((await fetch(`${url}/me/coins`)).status).toBe(401)
    expect((await send(mira, 'GET', 'me')).body).not.toHaveProperty('coins')
  })

  it('ignores every amount that a browser sends', async () => {
    await add({ coins: 9999, amount: 9999 })
    expect(await earned()).toBe(500)
  })
})

describe('adding a book', () => {
  it('pays 500 coins, whether the user owns it or not', async () => {
    await add()
    expect(await earned()).toBe(500)
    await add({ title: 'Krabat', author: 'Otfried Preußler', isbn: '', owned: false })
    expect(await earned()).toBe(1000)
    expect(await earned(jonas)).toBe(0)
  })

  it.each([
    ['the same one', {}],
    ['another edition', { title: 'MOMO: Roman', author: 'M. Ende', isbn: '9783522177504' }],
    ['the same ISBN', { title: 'Something else', author: 'Somebody' }],
  ])('pays only once for %s, also after it was deleted', async (_name, more) => {
    const id = await add()
    await add(more)
    expect(await earned()).toBe(500)
    await remove(id)
    await add(more)
    expect(await earned()).toBe(500)
  })

  it('pays only once for a title without any letters', async () => {
    await remove(await add({ title: '!!!', author: '???', isbn: '' }))
    await add({ title: '!!!', author: '???', isbn: '' })
    expect(await earned()).toBe(500)
  })

  it('pays nothing for a book that can’t be added', async () => {
    expect((await send(mira, 'POST', 'books', { ...form, title: '' })).status).toBe(400)
    const row = { ownerId: mira.id, title: 'x', author: 'x', spineColor: '#7A5BD0', textColor: '#FFFFFF', height: 140, owned: true, timesRead: 0, comment: '' }
    await db.insert(books).values(Array.from({ length: maxBooks(plainShelf) }, () => row))
    expect((await send(mira, 'POST', 'books', { ...form, rating: 5 })).status).toBe(409)
    expect(await earned()).toBe(0)
    expect(await db.$count(earnings)).toBe(0)
  })

  it('pays for a wish when it gets on the shelf, but not before', async () => {
    const { body: wish } = await send(mira, 'POST', 'wishlist', form)
    expect(await earned()).toBe(0)
    expect((await send(mira, 'POST', `wishlist/${wish.id}/shelf`)).status).toBe(201)
    expect((await send(mira, 'POST', `wishlist/${wish.id}/shelf`)).status).toBe(404)
    expect(await earned()).toBe(500)
  })
})

describe('reading a book', () => {
  it('pays 1,000 coins for the first time only', async () => {
    const id = await add()
    await change(id, { timesRead: 1 })
    expect(await earned()).toBe(1500)
    for (const timesRead of [2, 0, 1]) await change(id, { timesRead })
    expect(await earned()).toBe(1500)
    await remove(id)
    await change(await add(), { timesRead: 1 })
    expect(await earned()).toBe(1500)
  })

  it('pays nothing if it was already read when it was added, also not later', async () => {
    const id = await add({ timesRead: 1 })
    for (const timesRead of [0, 1, 2]) await change(id, { timesRead })
    expect(await earned()).toBe(500)
    await remove(id)
    await change(await add(), { timesRead: 1 })
    expect(await earned()).toBe(500)
  })
})

describe('rating a book', () => {
  it('pays 300 coins for the first rating only', async () => {
    const id = await add()
    for (const rating of [4, 5, null, 3]) await change(id, { rating })
    expect(await earned()).toBe(800)
  })

  it('also pays while the book is added', async () => {
    const id = await add({ rating: 4 })
    expect(await earned()).toBe(800)
    for (const rating of [null, 3]) await change(id, { rating })
    expect(await earned()).toBe(800)
  })

  it('pays nothing for a comment or a change that is refused', async () => {
    const id = await add()
    await change(id, { comment: 'Good.' })
    expect((await change(id, { title: '', rating: 5 })).status).toBe(400)
    await lend(id)
    expect((await change(id, { owned: false, rating: 5, timesRead: 1 })).status).toBe(409)
    expect((await send(jonas, 'PUT', `books/${id}`, { ...form, rating: 5 })).status).toBe(404)
    expect([await earned(), await earned(jonas)]).toEqual([500, 0])
  })
})

describe('another title', () => {
  const other = { title: 'Krabat', author: 'Otfried Preußler', isbn: '' }

  it('pays nothing again for the same book on the shelf', async () => {
    const id = await add({ rating: 5 })
    await change(id, { timesRead: 1, rating: 5 })
    expect(await earned()).toBe(1800)
    await change(id, other)
    await change(id, { ...other, rating: 5, timesRead: 1 })
    expect(await earned()).toBe(1800)
  })

  it('pays nothing for adding the book again, with its new name or with its old one', async () => {
    const id = await add({ rating: 5 })
    await change(id, { ...other, rating: 5 })
    await remove(id)
    await add({ rating: 5 })
    await add({ ...other, rating: 5 })
    expect(await earned()).toBe(800)
  })
})

describe('writing in a book', () => {
  const write = (who: typeof mira, book: number, kind = 'quotes') =>
    send(who, 'POST', `books/${book}/${kind}`, { page: '4', text: 'Time is life.' })

  it('pays 200 coins for every quote, but nothing for notes, changes and deleting', async () => {
    const id = await add()
    await write(mira, id)
    const { body: quote } = await write(mira, id)
    expect(await earned()).toBe(900)
    await write(mira, id, 'notes')
    await send(mira, 'PUT', `books/${id}/quotes/${quote.id}`, { page: '5', text: 'Changed.' })
    await send(mira, 'DELETE', `books/${id}/quotes/${quote.id}`)
    expect(await earned()).toBe(900)
  })

  it('pays nothing for a quote that is not saved', async () => {
    const id = await add()
    expect((await send(mira, 'POST', `books/${id}/quotes`, { page: '', text: 'x' })).status).toBe(400)
    expect((await write(jonas, id)).status).toBe(404)
    await db.insert(quotes).values(Array.from({ length: maxEntries }, () => ({ bookId: id, writerId: mira.id, page: 1, text: 'x' })))
    expect((await write(mira, id)).status).toBe(409)
    expect([await earned(), await earned(jonas)]).toEqual([500, 0])
  })

  it('pays the borrower for quotes in a borrowed book, but not for the copies of them', async () => {
    const id = await add()
    await lend(id)
    await write(jonas, id)
    expect(await earned(jonas)).toBe(200)
    await giveBack(jonas, id)
    expect(await earned(jonas)).toBe(200)
  })
})

describe('lending a book', () => {
  it('pays the owner 500 coins at once, and nothing more when it is given back', async () => {
    const book = await add()
    await answer(book, 'POST')
    expect([await earned(), await earned(jonas)]).toEqual([1000, 0])
    // It is still the same book.
    await change(book, { title: 'Krabat', author: 'Otfried Preußler', isbn: '' })
    await giveBack(jonas, book)
    expect(await earned()).toBe(1000)
  })

  it('pays once for each friend, also if they borrow it again', async () => {
    const book = await add()
    for (const expected of [1000, 1000]) {
      await answer(book, 'POST')
      expect(await earned()).toBe(expected)
      await giveBack(mira, book)
    }
    const anna = await createUser('Anna')
    await answer(book, 'POST', anna)
    expect(await earned()).toBe(1500)
  })

  it('pays nothing for declining', async () => {
    await answer(await add(), 'DELETE')
    expect([await earned(), await earned(jonas)]).toEqual([500, 0])
  })
})

describe('a book that was lent before lending was paid at once', () => {
  let book: number
  beforeEach(async () => {
    book = await add()
    await lend(book)
  })

  it.each([['the owner', 0], ['the borrower', 1]])('pays the owner 500 coins once when %s gives it back', async (_name, who) => {
    await giveBack([mira, jonas][who]!, book)
    expect([await earned(), await earned(jonas)]).toEqual([1000, 0])
    await giveBack(mira, book)
    await giveBack(jonas, book)
    expect(await earned()).toBe(1000)
  })

  it('pays again for another friend, but not for the same one', async () => {
    await giveBack(mira, book)
    await lend(book)
    await giveBack(mira, book)
    expect(await earned()).toBe(1000)
    // Another edition is no other book.
    const edition = await add({ title: 'Momo: Roman', isbn: '' })
    await lend(edition)
    await giveBack(mira, edition)
    expect(await earned()).toBe(1000)
    const anna = await createUser('Anna')
    await lend(book, anna)
    await giveBack(anna, book, anna)
    expect(await earned()).toBe(1500)
  })

  it('pays nothing when an account is deleted', async () => {
    await deleteUser(db, jonas.id)
    expect(await earned()).toBe(500)
  })

  it('pays the borrower for reading and rating it, but not for getting it', async () => {
    await sayAs(jonas, book, { comment: 'Good.' })
    expect(await earned(jonas)).toBe(0)
    await sayAs(jonas, book, { timesRead: 1 })
    expect(await earned(jonas)).toBe(1000)
    await sayAs(jonas, book, { timesRead: 2, rating: 3 })
    await sayAs(jonas, book, {})
    await sayAs(jonas, book, { timesRead: 1, rating: 4 })
    expect(await earned(jonas)).toBe(1300)
    expect(await earned()).toBe(500)
  })

  it('pays nothing again for the copy that the borrower keeps, also if its owner has changed the title', async () => {
    await sayAs(jonas, book, { timesRead: 1, rating: 4 })
    await change(book, { title: 'Krabat', author: 'Otfried Preußler', isbn: '' })
    const { body: copy } = await giveBack(jonas, book)
    await send(jonas, 'PUT', `borrowing/returned/${copy.id}`)
    for (const more of [{}, { timesRead: 1, rating: 5 }]) {
      const renamed = { title: 'Emil', author: 'Erich Kästner', isbn: '' }
      expect((await send(jonas, 'PUT', `books/${copy.id}`, { ...form, ...renamed, owned: false, ...more })).status).toBe(200)
    }
    expect(await earned(jonas)).toBe(1300)
  })

  it('pays the borrower when "Keep it" makes it a read book, but nothing for "Remove it"', async () => {
    const { body: first } = await giveBack(jonas, book)
    await send(jonas, 'DELETE', `borrowing/returned/${first.id}`)
    expect(await earned(jonas)).toBe(0)
    await lend(book)
    const { body: second } = await giveBack(jonas, book)
    for (let i = 0; i < 2; i++) await send(jonas, 'PUT', `borrowing/returned/${second.id}`)
    expect(await earned(jonas)).toBe(1000)
    // The own copy that they add later is a new book on their shelf, but no new book to read.
    await add({ timesRead: 0 }, jonas)
    expect(await earned(jonas)).toBe(1500)
  })
})

it('forgets what has earned coins together with the account', async () => {
  const id = await add({ rating: 5 })
  await lend(id)
  await sayAs(jonas, id, { rating: 5 })
  await giveBack(mira, id)
  await deleteUser(db, jonas.id)
  expect((await db.select().from(earnings).where(eq(earnings.userId, mira.id))).map(({ action }) => action)).toEqual(['added', 'rated'])
  await deleteUser(db, mira.id)
  expect(await db.$count(earnings)).toBe(0)
})
