import type { Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { eq } from 'drizzle-orm'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp } from './app.ts'
import { createCaptcha } from './captcha.ts'
import type { Database } from './database.ts'
import { deleteUser } from './deleteUser.ts'
import type * as Editions from './editions.ts'
import { findAtGoogle } from './editions.ts'
import { removeFriend } from './friends.ts'
import { books, friendships, likes, notes, quotes, users } from './schema.ts'
import { createSession } from './sessions.ts'
import { createTestDatabase } from './testDatabase.ts'

vi.mock('./editions.ts', async (load) => ({ ...(await load<typeof Editions>()), findAtGoogle: vi.fn() }))

let db: Database
let server: Server
let url: string
let mira: { id: number; cookie: string }
/** A friend of Mira. */
let jonas: typeof mira
/** Not a friend of Mira, but of Jonas. */
let leni: typeof mira
/** Belongs to Mira. */
let book: number

async function createUser(username: string) {
  const [user] = await db.insert(users).values({ username, passwordHash: 'x' }).returning()
  return { id: user!.id, cookie: `shelved_session=${await createSession(db, user!.id)}` }
}

async function createBook(ownerId: number, more: Partial<typeof books.$inferInsert> = {}) {
  const look = { spineColor: '#A31C0E', textColor: '#FFFFFF', height: 140 }
  const details = { title: 'Momo', author: 'Michael Ende', owned: true, timesRead: 0, comment: '' }
  return (await db.insert(books).values({ ownerId, ...details, ...look, ...more }).returning())[0]!.id
}

beforeAll(async () => {
  db = await createTestDatabase()
})
beforeEach(async () => {
  await db.delete(users)
  mira = await createUser('Mira')
  jonas = await createUser('Jonas')
  leni = await createUser('Leni')
  await db.insert(friendships).values([
    { firstId: mira.id, secondId: jonas.id },
    { firstId: jonas.id, secondId: leni.id },
  ])
  book = await createBook(mira.id)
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

async function send(method: string, path: string, fields?: object, cookie = jonas.cookie) {
  const response = await fetch(`${url}/${path}`, {
    method,
    headers: { 'content-type': 'application/json', origin: new URL(url).origin, cookie },
    body: fields && JSON.stringify(fields),
  })
  return { status: response.status, body: response.status === 204 ? null : ((await response.json()) as any) }
}
const missing = { errors: { shelf: 'You can only visit the shelves of your friends.' } }
const noBook = { errors: { form: 'This book is no longer there.' } }

async function addQuote(writerId: number) {
  return (await db.insert(quotes).values({ bookId: book, writerId, page: 1, text: 'x' }).returning())[0]!.id
}
const person = (who: typeof mira, username: string) => ({ id: who.id, username, picture: null })

describe('the shelf of a friend', () => {
  it('has the owner and the books, but nothing private', async () => {
    const { status, body } = await send('GET', `shelves/${mira.id}`)
    expect(status).toBe(200)
    expect(body.owner).toEqual(person(mira, 'Mira'))
    const own = (await send('GET', 'books', undefined, mira.cookie)).body.books
    // Only the user themselves gets to know about the page.
    expect(body.books).toEqual(own.map(({ page, bookmark, ...book }: any) => book))
    expect(Object.keys(body.books[0]).sort()).toEqual([
      'author', 'comment', 'coverSize', 'coverUrl', 'googleId', 'height', 'id', 'isbn', 'owned', 'pages', 'pose', 'rating',
      'reading', 'spineColor', 'textColor', 'timesRead', 'title',
    ])
    // It works in both directions.
    expect((await send('GET', `shelves/${jonas.id}`, undefined, mira.cookie)).body.books).toEqual([])
  })

  it('looks to everybody else as if it did not exist', async () => {
    for (const id of [mira.id, 2 ** 31 - 1, 2 ** 31, 0, 'x']) {
      expect(await send('GET', `shelves/${id}`, undefined, leni.cookie)).toEqual({ status: 404, body: missing })
    }
    expect((await send('GET', `shelves/${mira.id}`, undefined, '')).status).toBe(401)
  })

  it('has books that can be read, but not changed', async () => {
    const quote = await addQuote(mira.id)
    await db.insert(notes).values({ bookId: book, writerId: mira.id, page: 1, text: 'Secret' })
    vi.mocked(findAtGoogle).mockResolvedValue({ summary: null, summaryId: null, previewId: 'abc' })
    expect((await send('GET', `books/${book}/google`)).body.previewId).toBe('abc')
    const before = await send('GET', `books/${book}/entries`)
    const writer = person(mira, 'Mira')
    expect(before.body).toEqual({ quotes: [{ id: quote, page: 1, text: 'x', writer, likes: [] }], notes: [] })

    const entry = { text: 'Hello', page: '1' }
    for (const [method, path, fields] of [
      ['PUT', `books/${book}`, { title: 'Mine', author: 'x', owned: true, timesRead: 0 }],
      ['DELETE', `books/${book}`],
      ['POST', `books/${book}/quotes`, entry],
      ['POST', `books/${book}/notes`, entry],
      ['PUT', `books/${book}/quotes/${quote}`, entry],
      ['DELETE', `books/${book}/quotes/${quote}`],
    ] as const) {
      expect((await send(method, path, fields)).status).toBe(404)
    }
    await send('PUT', 'books/poses', [{ id: book, x: 100, y: 100, angle: 0 }])
    expect((await send('GET', `shelves/${mira.id}`)).body.books[0]).toMatchObject({ title: 'Momo', pose: null })
    expect(await send('GET', `books/${book}/entries`)).toEqual(before)
  })

  it('closes at once when the friendship ends', async () => {
    const quote = await addQuote(mira.id)
    await removeFriend(db, mira.id, jonas.id)
    expect(await send('GET', `shelves/${mira.id}`)).toEqual({ status: 404, body: missing })
    for (const id of [book, 2 ** 31 - 1]) {
      for (const [method, path] of [
        ['GET', 'entries'],
        ['GET', 'google'],
        ['GET', 'ratings'],
        ['PUT', `quotes/${quote}/like`],
        ['DELETE', `quotes/${quote}/like`],
      ] as const) {
        expect(await send(method, `books/${id}/${path}`)).toEqual({ status: 404, body: noBook })
      }
    }
    expect(await db.$count(likes)).toBe(0)
  })
})

describe('likes', () => {
  const like = (quote: number, cookie?: string) => send('PUT', `books/${book}/quotes/${quote}/like`, undefined, cookie)
  const unlike = (quote: number, cookie?: string) => send('DELETE', `books/${book}/quotes/${quote}/like`, undefined, cookie)
  const likesOf = async () => (await send('GET', `books/${book}/entries`)).body.quotes.map((quote: any) => quote.likes)

  it('are set and taken back, however often a request arrives', async () => {
    const quote = await addQuote(mira.id)
    const other = await addQuote(leni.id)
    await Promise.all([like(quote), like(quote)])
    expect((await like(quote)).status).toBe(204)
    expect((await like(other, mira.cookie)).status).toBe(204)
    expect((await like(other)).status).toBe(204)
    expect(await likesOf()).toEqual([[person(jonas, 'Jonas')], [person(jonas, 'Jonas'), person(mira, 'Mira')]])
    expect((await unlike(quote)).status).toBe(204)
    expect((await unlike(quote)).status).toBe(204)
    expect((await likesOf())[0]).toEqual([])
  })

  it('are refused for own quotes and for those that are not in this book', async () => {
    const own = await addQuote(jonas.id)
    expect(await like(own)).toEqual({ status: 409, body: { errors: { form: 'You can’t like your own quotes.' } } })
    const gone = { status: 404, body: { errors: { form: 'This quote is no longer in the book.' } } }
    const [elsewhere] = await db
      .insert(quotes)
      .values({ bookId: await createBook(leni.id), writerId: leni.id, page: 1, text: 'x' })
      .returning()
    for (const id of [elsewhere!.id, 2 ** 31 - 1, 0]) expect(await like(id)).toEqual(gone)
    expect(await db.$count(likes)).toBe(0)
  })

  it('stay when the quote is changed, and go with it or with the account', async () => {
    const quote = await addQuote(mira.id)
    await like(quote)
    const changed = await send('PUT', `books/${book}/quotes/${quote}`, { page: '2', text: 'New' }, mira.cookie)
    expect(changed.body.likes).toEqual([person(jonas, 'Jonas')])
    await deleteUser(db, jonas.id)
    expect(await db.$count(likes)).toBe(0)
    const other = await addQuote(leni.id)
    await like(other, mira.cookie)
    expect(await db.$count(likes)).toBe(1)
    await send('DELETE', `books/${book}/quotes/${other}`, undefined, mira.cookie)
    expect(await db.$count(likes)).toBe(0)
  })
})

describe('ratings', () => {
  /** Who gives how many stars to a book, as this user sees it. */
  async function ratingsOf(id: number, who: typeof mira) {
    const { status, body } = await send('GET', `books/${id}/ratings`, undefined, who.cookie)
    expect(status).toBe(200)
    return body.map(({ person, stars }: any) => `${person.username} ${stars}`)
  }
  const rate = (id: number, rating: number | null) => db.update(books).set({ rating }).where(eq(books.id, id))

  it('come from the user and their friends, the own one first and the others from A to Z', async () => {
    expect(await ratingsOf(book, mira)).toEqual([])
    const zoe = await createUser('Zoe')
    const anna = await createUser('anna')
    await db.insert(friendships).values([zoe, anna].map(({ id }) => ({ firstId: mira.id, secondId: id })))
    for (const [who, rating] of [[zoe, 1], [jonas, 3], [anna, 2]] as const) await createBook(who.id, { rating })
    // The opened book has no stars itself.
    expect(await ratingsOf(book, mira)).toEqual(['anna 2', 'Jonas 3', 'Zoe 1'])
    await rate(book, 5)
    expect(await ratingsOf(book, mira)).toEqual(['Mira 5', 'anna 2', 'Jonas 3', 'Zoe 1'])
    expect((await send('GET', `books/${book}/ratings`)).body[0]).toEqual({ person: person(jonas, 'Jonas'), stars: 3 })
  })

  it('belong to all editions with the same title and author', async () => {
    await rate(book, 5)
    const other = await createBook(jonas.id, { rating: 1 })
    for (const [title, author, isbn] of [
      ['Momo', 'Michael Ende', '9783522202107'],
      ['MÓMO: Roman', 'michael ende', '9783522177504'],
      ['Momo!', 'M. Ende, A Translator', null],
    ] as const) {
      await db.update(books).set({ title, author, isbn }).where(eq(books.id, other))
      expect(await ratingsOf(book, mira)).toEqual(['Mira 5', 'Jonas 1'])
      expect(await ratingsOf(other, jonas)).toEqual(['Jonas 1', 'Mira 5'])
    }
    for (const [title, author] of [['Momo', 'Thomas Ende'], ['Momo 2', 'Michael Ende']] as const) {
      // Not even the same ISBN makes it the same book.
      await db.update(books).set({ title, author, isbn: '9783522202107' }).where(eq(books.id, other))
      await db.update(books).set({ isbn: '9783522202107' }).where(eq(books.id, book))
      expect(await ratingsOf(book, mira)).toEqual(['Mira 5'])
      expect(await ratingsOf(other, jonas)).toEqual(['Jonas 1'])
    }
  })

  it('of somebody who is not a friend do not appear at all', async () => {
    await rate(book, 5)
    await createBook(jonas.id, { rating: 3 })
    const hers = await createBook(leni.id, { rating: 1 })
    expect(await ratingsOf(book, mira)).toEqual(['Mira 5', 'Jonas 3'])
    // On the same shelf, everybody sees those of their own friends.
    expect(await ratingsOf(book, jonas)).toEqual(['Jonas 3', 'Leni 1', 'Mira 5'])
    expect(await ratingsOf(hers, jonas)).toEqual(['Jonas 3', 'Leni 1', 'Mira 5'])
    expect(await ratingsOf(hers, leni)).toEqual(['Leni 1', 'Jonas 3'])
    expect(await send('GET', `books/${hers}/ratings`, undefined, mira.cookie)).toEqual({ status: 404, body: noBook })
  })

  it('are gone when the friendship ends', async () => {
    await rate(book, 5)
    const his = await createBook(jonas.id, { rating: 3 })
    await removeFriend(db, mira.id, jonas.id)
    expect(await ratingsOf(book, mira)).toEqual(['Mira 5'])
    expect(await ratingsOf(his, jonas)).toEqual(['Jonas 3'])
  })

  it('count once for each person', async () => {
    await rate(book, 5)
    const second = await createBook(mira.id, { rating: 2, title: 'Momo: Roman' })
    await createBook(mira.id, { title: 'momo' })
    // The opened book counts, and otherwise the one that was added last.
    expect(await ratingsOf(book, mira)).toEqual(['Mira 5'])
    expect(await ratingsOf(second, mira)).toEqual(['Mira 2'])
    expect(await ratingsOf(await createBook(jonas.id), jonas)).toEqual(['Mira 2'])
    await rate(book, null)
    expect(await ratingsOf(book, mira)).toEqual(['Mira 2'])
  })

  it('stay with a book whose title has no letters', async () => {
    const odd = await createBook(mira.id, { title: '?!', rating: 4 })
    await createBook(jonas.id, { title: '...', rating: 1 })
    expect(await ratingsOf(odd, mira)).toEqual(['Mira 4'])
  })
})
