import type { Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { deleteUser } from './accounts.ts'
import { createApp } from './app.ts'
import { createCaptcha } from './captcha.ts'
import type { Database } from './database.ts'
import { findAtGoogle } from './editions.ts'
import { removeFriend } from './friends.ts'
import { books, friendships, likes, notes, quotes, users } from './schema.ts'
import { createSession } from './sessions.ts'
import { createTestDatabase } from './testDatabase.ts'

vi.mock('./editions.ts', () => ({ findAtGoogle: vi.fn() }))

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

async function createBook(ownerId: number) {
  const look = { spineColor: '#A31C0E', textColor: '#FFFFFF', height: 140 }
  const details = { title: 'Momo', author: 'Michael Ende', owned: true, timesRead: 0, comment: '' }
  return (await db.insert(books).values({ ownerId, ...details, ...look }).returning())[0]!.id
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
    const own = (await send('GET', 'books', undefined, mira.cookie)).body
    expect(body.books).toEqual(own)
    expect(Object.keys(body.books[0]).sort()).toEqual([
      'author', 'comment', 'coverUrl', 'googleId', 'height', 'id', 'isbn', 'owned', 'pages', 'pose', 'rating',
      'spineColor', 'textColor', 'timesRead', 'title',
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
