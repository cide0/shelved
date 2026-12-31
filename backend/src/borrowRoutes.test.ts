import type { Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { eq } from 'drizzle-orm'
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { maxBooks } from '../../shared/books.ts'
import { plainShelf } from '../../shared/shelf.ts'
import { createApp } from './app.ts'
import { createCaptcha } from './captcha.ts'
import type { Database } from './database.ts'
import { deleteUser } from './deleteUser.ts'
import { removeFriend } from './friends.ts'
import { books, borrowRequests, friendships, loans, notifications, users } from './schema.ts'
import { createSession } from './sessions.ts'
import { createTestDatabase } from './testDatabase.ts'

let db: Database
let server: Server
let url: string
/** The owner of the book. Jonas and Leni are friends of Mira, but not of each other. Emil has no friends. */
let mira: { id: number; cookie: string; person: { id: number; username: string; picture: null } }
let jonas: typeof mira
let leni: typeof mira
let emil: typeof mira
let book: number

async function createUser(username: string) {
  const [user] = await db.insert(users).values({ username, passwordHash: 'x' }).returning()
  const { id } = user!
  return { id, cookie: `shelved_session=${await createSession(db, id)}`, person: { id, username, picture: null } }
}
const befriend = (a: typeof mira, b: typeof mira) =>
  db.insert(friendships).values({ firstId: Math.min(a.id, b.id), secondId: Math.max(a.id, b.id) })

const details = { title: 'Momo', author: 'Michael Ende', owned: true, timesRead: 0, comment: '' }
const look = { spineColor: '#A31C0E', textColor: '#FFFFFF', height: 140 }
const createBook = async (owner: typeof mira, more: Partial<typeof books.$inferInsert> = {}) =>
  (await db.insert(books).values({ ownerId: owner.id, ...details, ...look, ...more }).returning())[0]!.id
const fillShelf = (who: typeof mira) =>
  db.insert(books).values(Array.from({ length: maxBooks(plainShelf) }, () => ({ ownerId: who.id, ...details, ...look })))

beforeAll(async () => {
  db = await createTestDatabase()
})
beforeEach(async () => {
  await db.delete(users)
  mira = await createUser('mira')
  jonas = await createUser('jonas')
  leni = await createUser('leni')
  emil = await createUser('emil')
  await befriend(mira, jonas)
  await befriend(mira, leni)
  book = await createBook(mira)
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
const ask = (who: typeof mira, id: number | string = book) => send(who, 'PUT', `borrowing/books/${id}`)
const takeBack = (who: typeof mira, id: number | string = book) => send(who, 'DELETE', `borrowing/books/${id}`)
const lend = (who: typeof mira, request: number | string) => send(who, 'POST', `borrowing/requests/${request}/accept`)
const decline = (who: typeof mira, request: number | string) => send(who, 'DELETE', `borrowing/requests/${request}`)
const listOf = async (who: typeof mira) => (await send(who, 'GET', 'notifications')).body
/** The id of the open request of this user. */
const requestOf = async (who: typeof mira): Promise<number> =>
  (await db.select().from(borrowRequests).where(eq(borrowRequests.userId, who.id)))[0]!.id
const borrowingOf = async (who: typeof mira, owner = mira) => (await send(who, 'GET', `shelves/${owner.id}`)).body.borrowing

const ok = { status: 204, body: null }
const noBook = { status: 404, body: { errors: { form: 'This book is no longer there.' } } }
const unavailable = { status: 409, body: { errors: { form: 'This book can’t be borrowed right now.' } } }
const full = { status: 409, body: { errors: { form: 'Your shelf is full.' } } }
const noRequest = { status: 404, body: { errors: { request: 'This request no longer exists.' } } }

const news = (kind: string, person: typeof mira, bookTitle = 'Momo') =>
  ({ id: expect.any(Number), kind, person: person.person, bookTitle, borrowRequest: null, quoteOff: null, isNew: true })
const asked = (by: typeof mira) => ({ ...news('borrow_request', by), borrowRequest: expect.any(Number) })

describe('requesting a book', () => {
  it('tells its owner, and shows the visitor what they have asked for', async () => {
    const other = await createBook(mira, { title: 'Emma' })
    expect(await borrowingOf(jonas)).toEqual({ available: [book, other], asked: [], isShelfFull: false })
    expect(await ask(jonas)).toEqual(ok)
    expect(await borrowingOf(jonas)).toEqual({ available: [book, other], asked: [book], isShelfFull: false })
    expect(await listOf(mira)).toEqual([asked(jonas)])
    // Nobody else learns about it.
    expect(await borrowingOf(leni)).toEqual({ available: [book, other], asked: [], isShelfFull: false })
    expect([await listOf(jonas), await listOf(leni)]).toEqual([[], []])
  })

  it('counts once, however often it arrives', async () => {
    const all = await Promise.all([ask(jonas), ask(jonas), ask(jonas)])
    expect(all).toEqual([ok, ok, ok])
    expect(await ask(jonas)).toEqual(ok)
    expect(await listOf(mira)).toHaveLength(1)
  })

  it('is only for friends of the owner', async () => {
    expect(await ask(emil)).toEqual(noBook)
    for (const id of [2 ** 31 - 1, 2 ** 31, 0, 'x']) expect(await ask(jonas, id)).toEqual(noBook)
    expect(await ask(mira)).toEqual(unavailable)
    expect((await borrowingOf(mira)).available).toEqual([])
    expect((await ask({ ...jonas, cookie: '' })).status).toBe(401)
    await removeFriend(db, mira.id, jonas.id)
    expect(await ask(jonas)).toEqual(noBook)
    expect(await db.$count(borrowRequests)).toBe(0)
  })

  it('needs a book that is owned and not lent', async () => {
    const notOwned = await createBook(mira, { owned: false })
    expect((await borrowingOf(jonas)).available).toEqual([book])
    expect(await ask(jonas, notOwned)).toEqual(unavailable)
    await db.insert(loans).values({ bookId: book, borrowerId: leni.id })
    expect((await borrowingOf(jonas)).available).toEqual([])
    expect(await ask(jonas)).toEqual(unavailable)
    // The same for the one who has it.
    expect(await ask(leni)).toEqual(unavailable)
    expect(await listOf(mira)).toEqual([])
  })

  it('needs room on the own shelf, but earlier requests stay', async () => {
    const other = await createBook(mira)
    await ask(jonas)
    await fillShelf(jonas)
    expect(await borrowingOf(jonas)).toEqual({ available: [book, other], asked: [book], isShelfFull: true })
    expect(await ask(jonas, other)).toEqual(full)
    expect(await ask(jonas)).toEqual(ok)
    expect(await listOf(mira)).toEqual([asked(jonas)])
    expect(await lend(mira, await requestOf(jonas))).toEqual(ok)
    expect(await listOf(jonas)).toEqual([news('borrow_accepted', mira)])
    // Of course, the shelf of the owner may be full.
    await fillShelf(mira)
    expect(await ask(leni, other)).toEqual(ok)
  })

  it('can be taken back, also twice and with a full shelf', async () => {
    await ask(jonas)
    await ask(leni)
    await fillShelf(jonas)
    expect(await Promise.all([takeBack(jonas), takeBack(jonas)])).toEqual([ok, ok])
    expect(await listOf(mira)).toEqual([asked(leni)])
    expect((await borrowingOf(jonas)).asked).toEqual([])
    expect(await ask(jonas)).toEqual(full)
    // Nobody learns anything about books they can't see.
    expect(await takeBack(emil)).toEqual(ok)
    expect(await takeBack(jonas, 2 ** 31 - 1)).toEqual(ok)
    expect(await listOf(mira)).toHaveLength(1)
  })
})

describe('answering a request', () => {
  it('lends the book to one, and tells all others that they did not get it', async () => {
    await befriend(mira, emil)
    const other = await createBook(mira, { title: 'Emma' })
    for (const who of [jonas, leni, emil]) await ask(who)
    await ask(leni, other)
    expect(await lend(mira, (await listOf(mira)).at(-1).borrowRequest)).toEqual(ok)
    expect(await db.select().from(loans)).toEqual([
      { bookId: book, borrowerId: jonas.id, pose: null, reading: null, timesRead: 0, page: 0, bookmark: null, rating: null, comment: '' },
    ])
    expect(await listOf(jonas)).toEqual([news('borrow_accepted', mira)])
    expect(await listOf(leni)).toEqual([news('borrow_missed', mira)])
    expect(await listOf(emil)).toEqual([news('borrow_missed', mira)])
    // The request for the other book is still open.
    expect(await listOf(mira)).toEqual([{ ...asked(leni), bookTitle: 'Emma' }])
    expect(await borrowingOf(leni)).toMatchObject({ available: [other], asked: [other] })
  })

  it('ends that the owner is reading the book, but only if they lend it', async () => {
    const readingOf = async (id = book) => (await db.select().from(books).where(eq(books.id, id)))[0]!.reading
    const wanted = await createBook(mira, { reading: 'wanted' })
    const other = await createBook(mira, { reading: 'now' })
    await db.update(books).set({ reading: 'now' }).where(eq(books.id, book))
    await ask(jonas)
    await decline(mira, await requestOf(jonas))
    expect(await readingOf()).toBe('now')
    for (const id of [book, wanted]) {
      await ask(jonas, id)
      await lend(mira, await requestOf(jonas))
    }
    expect([await readingOf(), await readingOf(wanted), await readingOf(other)]).toEqual([null, 'wanted', 'now'])
  })

  it('can decline it, and the user can ask again', async () => {
    await ask(jonas)
    await ask(leni)
    const request = await requestOf(jonas)
    expect(await decline(mira, request)).toEqual(ok)
    expect(await decline(mira, request)).toEqual(noRequest)
    expect(await listOf(jonas)).toEqual([news('borrow_declined', mira)])
    expect(await listOf(leni)).toEqual([])
    expect(await listOf(mira)).toEqual([asked(leni)])
    expect(await db.$count(loans)).toBe(0)
    expect(await ask(jonas)).toEqual(ok)
    expect(await listOf(mira)).toEqual([asked(jonas), asked(leni)])
    // The old answer does not count for the new request.
    expect(await lend(mira, request)).toEqual(noRequest)
  })

  it('counts only once, also for two requests at the same time', async () => {
    await ask(jonas)
    await ask(leni)
    const requests = [await requestOf(jonas), await requestOf(leni)] as const
    const all = await Promise.all([
      lend(mira, requests[0]),
      lend(mira, requests[1]),
      lend(mira, requests[0]),
      decline(mira, requests[0]),
    ])
    expect(all.filter(({ status }) => status === 204)).toHaveLength(1)
    expect(all.filter(({ status }) => status === 404)).toEqual([noRequest, noRequest, noRequest])
    expect(await db.$count(loans)).toBeLessThan(2)
    expect((await listOf(jonas)).length).toBe(1)
  })

  it('is too late when the request was taken back', async () => {
    await ask(jonas)
    const request = await requestOf(jonas)
    await takeBack(jonas)
    expect(await lend(mira, request)).toEqual(noRequest)
    expect(await decline(mira, request)).toEqual(noRequest)
    expect(await db.$count(loans)).toBe(0)
    expect([await listOf(mira), await listOf(jonas)]).toEqual([[], []])
  })

  it('makes it too late to take the request back', async () => {
    await ask(jonas)
    await lend(mira, await requestOf(jonas))
    const received = { status: 409, body: { errors: { form: 'You have already received this book.' } } }
    expect(await takeBack(jonas)).toEqual(received)
    expect(await takeBack(leni)).toEqual(ok)
    expect(await db.$count(loans)).toBe(1)
  })

  it('is only for the owner of the book', async () => {
    await ask(jonas)
    const request = await requestOf(jonas)
    for (const who of [jonas, leni, emil]) {
      expect(await lend(who, request)).toEqual(noRequest)
      expect(await decline(who, request)).toEqual(noRequest)
    }
    expect((await lend(mira, 'x')).status).toBe(404)
    expect(await lend(mira, 2 ** 31 - 1)).toEqual(noRequest)
    expect(await listOf(mira)).toEqual([asked(jonas)])
    expect(await db.$count(loans)).toBe(0)
  })
})

describe('an open request', () => {
  /** Nothing is left of it, and nobody was told. */
  async function expectNoTrace(request: number) {
    expect(await lend(mira, request)).toEqual(noRequest)
    expect(await db.$count(borrowRequests)).toBe(0)
    expect(await db.$count(loans)).toBe(0)
    expect(await db.$count(notifications)).toBe(0)
  }

  it.each(['owner', 'visitor'])('ends with the friendship, in both directions: removed by the %s', async (who) => {
    await ask(jonas)
    await ask(mira, await createBook(jonas))
    const request = await requestOf(jonas)
    await send(who === 'owner' ? mira : jonas, 'DELETE', `friends/${who === 'owner' ? jonas.id : mira.id}`)
    await expectNoTrace(request)
  })

  it('stays when another friendship ends', async () => {
    await ask(jonas)
    await ask(leni)
    await removeFriend(db, mira.id, leni.id)
    expect(await listOf(mira)).toEqual([asked(jonas)])
  })

  it('ends when the book is deleted', async () => {
    await ask(jonas)
    const request = await requestOf(jonas)
    await send(mira, 'DELETE', `books/${book}`)
    await expectNoTrace(request)
  })

  it('ends when the book is no longer owned, but not with other changes', async () => {
    await ask(jonas)
    const request = await requestOf(jonas)
    const form = { ...details, isbn: '', pages: '', googleId: null, rating: null }
    expect((await send(mira, 'PUT', `books/${book}`, { ...form, title: 'New' })).status).toBe(200)
    expect(await listOf(mira)).toEqual([asked(jonas)])
    expect((await send(mira, 'PUT', `books/${book}`, { ...form, owned: false })).status).toBe(200)
    await expectNoTrace(request)
  })

  it('ends with both accounts', async () => {
    await ask(jonas)
    const request = await requestOf(jonas)
    await deleteUser(db, jonas.id)
    await expectNoTrace(request)
    await ask(leni)
    await deleteUser(db, mira.id)
    expect([await db.$count(borrowRequests), await listOf(leni)]).toEqual([0, []])
  })
})

describe('a lent book', () => {
  it('is free again without its borrower, and gone without its owner', async () => {
    await ask(jonas)
    await lend(mira, await requestOf(jonas))
    await deleteUser(db, jonas.id)
    expect((await borrowingOf(leni)).available).toEqual([book])
    await ask(leni)
    await lend(mira, await requestOf(leni))
    await deleteUser(db, mira.id)
    expect(await db.$count(loans)).toBe(0)
  })

  it('stays lent when the friendship ends', async () => {
    await ask(jonas)
    await lend(mira, await requestOf(jonas))
    await removeFriend(db, mira.id, jonas.id)
    expect(await db.$count(loans)).toBe(1)
  })
})

describe('notifications about a book', () => {
  it('keep its title when it is gone', async () => {
    await ask(jonas)
    await decline(mira, await requestOf(jonas))
    await send(mira, 'DELETE', `books/${book}`)
    expect(await listOf(jonas)).toEqual([news('borrow_declined', mira)])
  })

  it('never push out an open request', async () => {
    await ask(jonas)
    const many = Array.from({ length: 105 }, () => ({ userId: mira.id, kind: 'friend_accepted' as const, personId: leni.id }))
    await db.insert(notifications).values(many)
    await ask(leni)
    const list = await listOf(mira)
    expect(list).toHaveLength(101)
    expect([list[0], list.at(-1)]).toEqual([asked(leni), asked(jonas)])
  })
})
