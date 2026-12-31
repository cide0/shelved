import type { Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { eq } from 'drizzle-orm'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { maxBooks } from '../../shared/books.ts'
import { plainShelf } from '../../shared/shelf.ts'
import { createApp } from './app.ts'
import { createCaptcha } from './captcha.ts'
import type { Database } from './database.ts'
import { deleteUser } from './deleteUser.ts'
import { removeFriend } from './friends.ts'
import { books, friendships, likes, loans, notes, quotes, users } from './schema.ts'
import { createSession } from './sessions.ts'
import { createTestDatabase } from './testDatabase.ts'

// The outside services have tests of their own.
vi.mock('./covers.ts')

let db: Database
let server: Server
let url: string
/** The owner of the book. */
let mira: { id: number; cookie: string; person: { id: number; username: string; picture: null } }
/** Has borrowed it, and is a friend of Mira. */
let jonas: typeof mira
/** A friend of both. */
let anna: typeof mira
let book: number

async function createUser(username: string) {
  const [user] = await db.insert(users).values({ username, passwordHash: 'x' }).returning()
  const { id } = user!
  return { id, cookie: `shelved_session=${await createSession(db, id)}`, person: { id, username, picture: null } }
}
const befriend = (a: typeof mira, b: typeof mira) =>
  db.insert(friendships).values({ firstId: Math.min(a.id, b.id), secondId: Math.max(a.id, b.id) })

const details = { title: 'Momo', author: 'Michael Ende', isbn: '9783522202107', pages: 300, googleId: 'XvApAQAAMAAJ' }
const look = { coverUrl: 'https://example.com/a.jpg', coverSize: null, spineColor: '#A31C0E', textColor: '#FFFFFF', height: 140 }
const owners = { owned: true, reading: null, timesRead: 2, rating: 5, comment: 'Mine.', pose: { x: 100, y: 121, angle: 0 } }
const theirs = { reading: 'now' as const, timesRead: 0, rating: 3, comment: 'Theirs.', pose: { x: 500, y: 315, angle: 90 } }
const createBook = async (owner: typeof mira, more: object = {}) =>
  (await db.insert(books).values({ ownerId: owner.id, ...details, ...look, ...owners, ...more }).returning())[0]!.id

beforeAll(async () => {
  db = await createTestDatabase()
})
beforeEach(async () => {
  await db.delete(users)
  mira = await createUser('Mira')
  jonas = await createUser('Jonas')
  anna = await createUser('Anna')
  await befriend(mira, jonas)
  await befriend(mira, anna)
  await befriend(jonas, anna)
  book = await createBook(mira)
  await db.insert(loans).values({ bookId: book, borrowerId: jonas.id, ...theirs })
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
const shelfOf = async (who: typeof mira) => (await send(who, 'GET', 'books')).body.books as any[]
const visit = async (who: typeof mira, owner: typeof mira) => (await send(who, 'GET', `shelves/${owner.id}`)).body
const newsOf = async (who: typeof mira) =>
  (await send(who, 'GET', 'notifications')).body.map(({ kind, person, bookTitle }: any) => [kind, person?.username ?? null, bookTitle])
const read = async (who: typeof mira, id = book) => (await send(who, 'GET', `books/${id}/entries`)).body
const add = async (who: typeof mira, kind: string, page: number, id = book) =>
  send(who, 'POST', `books/${id}/${kind}s`, { page: `${page}`, text: `${who.person.username} ${page}` })
const textsOf = (list: { text: string }[]) => list.map(({ text }) => text)

const giveBack = (who: typeof mira, borrower = jonas, id: number | string = book) =>
  send(who, 'POST', `borrowing/books/${id}/return`, { borrower: borrower.id })
const keep = (who: typeof mira, id: number) => send(who, 'PUT', `borrowing/returned/${id}`)
const removeIt = (who: typeof mira, id: number) => send(who, 'DELETE', `borrowing/returned/${id}`)
const lendTo = (who: typeof mira) => db.insert(loans).values({ bookId: book, borrowerId: who.id })

const own = { id: expect.any(Number), ...details, ...look, ...owners, page: 0, bookmark: 'classic' }
/** On the shelf of the borrower, while the app asks if they keep it. */
const copy = { ...own, ...theirs, owned: false }
const notFound = { status: 404, body: { errors: { form: 'This book is no longer on your shelf.' } } }
const undecided = { status: 409, body: { errors: { form: 'This book was given back. Decide first if it stays on your shelf.' } } }

describe('giving a book back', () => {
  it('by the borrower leaves a copy in its place, and the owner has their book again', async () => {
    const { status, body } = await giveBack(jonas)
    expect(status).toBe(200)
    expect(body).toEqual({ ...copy, returnedFrom: book })
    expect(body.id).not.toBe(book)
    expect(await shelfOf(jonas)).toEqual([body])
    expect(await shelfOf(mira)).toEqual([{ ...own, id: book }])
    expect(await newsOf(mira)).toEqual([['book_returned', 'Jonas', 'Momo']])
    expect(await newsOf(jonas)).toEqual([])
  })

  it('by the owner does the same, and tells the borrower instead', async () => {
    expect(await giveBack(mira)).toEqual({ status: 200, body: { ...own, id: book } })
    expect(await shelfOf(jonas)).toEqual([{ ...copy, returnedFrom: book }])
    expect(await newsOf(jonas)).toEqual([['book_marked_returned', 'Mira', 'Momo']])
    expect(await newsOf(mira)).toEqual([])
  })

  it('is no error if the other one was faster, and nobody is told twice', async () => {
    const [first, second] = [await giveBack(mira), await giveBack(jonas)]
    expect([first.status, second.status]).toEqual([200, 200])
    expect(second.body).toEqual({ ...copy, returnedFrom: book })
    expect(await giveBack(jonas)).toEqual(second)
    expect(await giveBack(mira)).toEqual(first)
    expect(await db.$count(books)).toBe(2)
    expect([await newsOf(mira), (await newsOf(jonas)).length]).toEqual([[], 1])
  })

  it('works when they are no friends any longer', async () => {
    await removeFriend(db, mira.id, jonas.id)
    expect((await giveBack(jonas)).status).toBe(200)
    expect(await newsOf(mira)).toEqual([['book_returned', 'Jonas', 'Momo']])
  })

  it('is only there for the two', async () => {
    expect(await giveBack(anna)).toEqual(notFound)
    expect(await giveBack(anna, anna)).toEqual(notFound)
    for (const id of [book + 99, 'x', 0]) expect((await giveBack(jonas, jonas, id)).status).toBe(404)
    for (const borrower of ['1', 0, null, {}]) {
      expect((await send(mira, 'POST', `borrowing/books/${book}/return`, { borrower })).status).toBe(404)
    }
    expect((await send(mira, 'POST', `borrowing/books/${book}/return`)).status).toBe(404)
    expect(await db.$count(loans)).toBe(1)
  })

  it('never ends the loan to the next borrower from an old window', async () => {
    await giveBack(jonas)
    await lendTo(anna)
    expect((await giveBack(mira)).body.loan).toEqual({ kind: 'lent', person: anna.person })
    expect((await giveBack(jonas)).body).toMatchObject({ returnedFrom: book })
    expect(await db.select().from(loans)).toMatchObject([{ bookId: book, borrowerId: anna.id }])
  })

  it('lets the owner lend, change and delete it again', async () => {
    expect((await visit(anna, mira)).borrowing.available).toEqual([])
    await giveBack(jonas)
    expect((await visit(anna, mira)).borrowing.available).toEqual([book])
    expect((await send(anna, 'PUT', `borrowing/books/${book}`)).status).toBe(204)
    const form = { ...details, pages: '300', timesRead: 0, rating: null, comment: '', owned: false }
    expect((await send(mira, 'PUT', `books/${book}`, form)).status).toBe(200)
    expect((await send(mira, 'DELETE', `books/${book}`)).status).toBe(204)
    // The copy of the borrower has nothing to do with it any longer.
    const [left] = await shelfOf(jonas)
    expect((await keep(jonas, left.id)).status).toBe(200)
  })
})

describe('what the borrower has written', () => {
  beforeEach(async () => {
    for (const page of [7, 3, 3]) for (const kind of ['quote', 'note']) await add(jonas, kind, page)
    for (const kind of ['quote', 'note']) await add(mira, kind, 1)
  })

  it('stays in the book: quotes for everybody, notes for nobody', async () => {
    const { quotes: before } = await read(mira)
    await send(anna, 'PUT', `books/${book}/quotes/${before[1].id}/like`)
    await giveBack(jonas)
    expect(textsOf((await read(mira)).quotes)).toEqual(['Mira 1', 'Jonas 3', 'Jonas 3', 'Jonas 7'])
    expect((await read(mira)).quotes[1].likes).toEqual([anna.person])
    expect(textsOf((await read(mira)).notes)).toEqual(['Mira 1'])
    // The former borrower is a visitor like any other, but learns why nothing can be written until they have decided.
    expect((await read(jonas)).notes).toEqual([])
    expect(await add(jonas, 'quote', 9)).toEqual(undecided)
    for (const { id, returnedFrom } of await shelfOf(jonas)) {
      if (returnedFrom) await send(jonas, 'DELETE', `borrowing/returned/${id}`)
    }
    expect((await add(jonas, 'quote', 9)).status).toBe(404)
    expect((await send(jonas, 'PUT', `books/${book}/quotes/${before[1].id}`, { page: '1', text: 'x' })).status).toBe(404)
    expect((await send(jonas, 'DELETE', `books/${book}/quotes/${before[1].id}`)).status).toBe(404)
    expect((await send(mira, 'DELETE', `books/${book}/quotes/${before[1].id}`)).status).toBe(204)
  })

  it('is also in their copy if they keep it, without anything of others', async () => {
    await send(anna, 'PUT', `books/${book}/quotes/${(await read(mira)).quotes[1].id}/like`)
    const { id } = (await giveBack(jonas)).body
    await keep(jonas, id)
    const kept = await read(jonas, id)
    expect(textsOf(kept.quotes)).toEqual(['Jonas 3', 'Jonas 3', 'Jonas 7'])
    expect(kept.quotes[0]).toMatchObject({ writer: jonas.person, likes: [] })
    expect(textsOf(kept.notes)).toEqual(['Jonas 3', 'Jonas 3', 'Jonas 7'])
    // Both can be changed without the other one.
    await send(jonas, 'DELETE', `books/${id}/quotes/${kept.quotes[0].id}`)
    expect((await read(mira)).quotes).toHaveLength(4)
    expect((await read(anna, id)).notes).toEqual([])
  })

  it('shows up again when they borrow the book once more, also after they removed it', async () => {
    const { id } = (await giveBack(jonas)).body
    await removeIt(jonas, id)
    expect(await db.$count(notes)).toBe(4)
    await lendTo(jonas)
    expect(textsOf((await read(jonas)).notes)).toEqual(['Jonas 3', 'Jonas 3', 'Jonas 7'])
    expect((await send(jonas, 'DELETE', `books/${book}/notes/${(await read(jonas)).notes[0].id}`)).status).toBe(204)
    expect((await read(jonas)).quotes).toHaveLength(4)
    expect((await giveBack(jonas)).status).toBe(200)
    expect(await shelfOf(jonas)).toHaveLength(1)
  })
})

describe('until the borrower has decided', () => {
  let id: number
  beforeEach(async () => {
    for (const kind of ['quote', 'note']) await add(jonas, kind, 3)
    id = (await giveBack(jonas)).body.id
  })

  it('nothing in the copy can be changed, and it can’t be deleted or requested', async () => {
    const [quote] = (await read(jonas, id)).quotes
    const [note] = await db.select().from(notes).where(eq(notes.bookId, id))
    expect((await read(jonas, id)).notes).toEqual([])
    const form = { ...details, pages: '300', timesRead: 0, rating: null, comment: '', owned: true }
    expect(await send(jonas, 'PUT', `books/${id}`, form)).toEqual(notFound)
    expect(await send(jonas, 'PUT', `books/${id}/opinion`, form)).toEqual(notFound)
    expect(await send(jonas, 'DELETE', `books/${id}`)).toEqual(notFound)
    for (const [kind, entry] of [['quote', quote], ['note', note]] as const) {
      expect(await add(jonas, kind, 9, id)).toEqual(undecided)
      expect(await send(jonas, 'PUT', `books/${id}/${kind}s/${entry.id}`, { page: '1', text: 'x' })).toEqual(undecided)
      expect(await send(jonas, 'DELETE', `books/${id}/${kind}s/${entry.id}`)).toEqual(undecided)
    }
    expect((await send(anna, 'PUT', `borrowing/books/${id}`)).status).toBe(409)
    expect(await shelfOf(jonas)).toEqual([{ ...copy, returnedFrom: book }])
  })

  it('it can be moved, also by a browser that only knows its old number', async () => {
    const pose = { x: 700, y: 121, angle: 0 }
    await send(jonas, 'PUT', 'books/poses', [{ id, ...pose }])
    expect((await shelfOf(jonas))[0].pose).toEqual(pose)
    await send(jonas, 'PUT', 'books/poses', [{ id: book, ...pose, x: 800 }])
    expect((await shelfOf(jonas))[0].pose.x).toBe(800)
    // Borrowed again, the old number is the one of the borrowed book.
    await lendTo(jonas)
    await send(jonas, 'PUT', 'books/poses', [{ id: book, ...pose, x: 200 }])
    expect((await shelfOf(jonas)).map(({ pose }) => pose.x)).toEqual([800, 200])
    expect((await shelfOf(mira))[0].pose).toEqual(owners.pose)
  })

  it('it counts for the limit, and friends only see that it isn’t owned', async () => {
    await db.insert(books).values(Array.from({ length: maxBooks(plainShelf) - 1 }, () => ({ ownerId: jonas.id, ...details, ...look, ...owners })))
    const form = { ...details, pages: '300', timesRead: 0, rating: null, comment: '', owned: true }
    expect((await send(jonas, 'POST', 'books', form)).status).toBe(409)
    // The page is only for the borrower.
    const { page, ...seen } = { ...copy, id, progress: 0 }
    for (const who of [anna, mira]) {
      expect((await visit(who, jonas)).books.find((book: any) => book.id === id)).toEqual(seen)
    }
  })

  it('only they can answer', async () => {
    for (const who of [mira, anna]) {
      expect(await keep(who, id)).toEqual(notFound)
      expect((await removeIt(who, id)).status).toBe(204)
    }
    expect(await shelfOf(jonas)).toHaveLength(1)
    // Nor is this a way to delete another book.
    const other = await createBook(jonas)
    expect((await removeIt(jonas, other)).status).toBe(409)
    expect(await shelfOf(jonas)).toHaveLength(2)
  })
})

describe('the answer of the borrower', () => {
  it('“Keep it” makes it a book like any other that isn’t owned, and read at least once', async () => {
    const { id } = (await giveBack(jonas)).body
    const kept = { status: 200, body: { ...copy, id, reading: null, timesRead: 1 } }
    expect(await keep(jonas, id)).toEqual(kept)
    expect(await keep(jonas, id)).toEqual(kept)
    expect(await shelfOf(jonas)).toEqual([kept.body])
    expect((await add(jonas, 'note', 5, id)).status).toBe(201)
    expect(await removeIt(jonas, id)).toMatchObject({ status: 409 })
    expect((await send(jonas, 'DELETE', `books/${id}`)).status).toBe(204)
    expect(await shelfOf(mira)).toHaveLength(1)
  })

  it('“Keep it” leaves a higher number of times read as it is, and that they are reading it again', async () => {
    await db.update(loans).set({ timesRead: 4 })
    const { id } = (await giveBack(jonas)).body
    expect((await keep(jonas, id)).body).toMatchObject({ reading: 'now', timesRead: 4 })
  })

  it('“Keep it” takes away that they want to read it, as it counts as read then', async () => {
    await db.update(loans).set({ reading: 'wanted' })
    const { id, reading } = (await giveBack(jonas)).body
    expect(reading).toBe('wanted')
    expect((await keep(jonas, id)).body).toMatchObject({ reading: null, timesRead: 1 })
  })

  it('“Remove it” takes it off the shelf', async () => {
    const { id } = (await giveBack(jonas)).body
    expect((await removeIt(jonas, id)).status).toBe(204)
    expect((await removeIt(jonas, id)).status).toBe(204)
    expect(await keep(jonas, id)).toEqual(notFound)
    expect(await shelfOf(jonas)).toEqual([])
    expect(await shelfOf(mira)).toEqual([{ ...own, id: book }])
  })

  it('has nothing to do with the same book when it is borrowed again', async () => {
    const { id } = (await giveBack(jonas)).body
    await keep(jonas, id)
    await lendTo(jonas)
    expect(await shelfOf(jonas)).toMatchObject([{ id }, { id: book, loan: { kind: 'borrowed' }, timesRead: 0 }])
    expect((await giveBack(jonas)).body).toMatchObject({ returnedFrom: book, timesRead: 0 })
    expect(await shelfOf(jonas)).toHaveLength(2)
  })
})

describe('a deleted account', () => {
  it('of the borrower brings all their books back, and tells the owner of each of them', async () => {
    const other = await createBook(mira, { title: 'Jim' })
    await db.insert(loans).values({ bookId: other, borrowerId: jonas.id })
    await add(jonas, 'quote', 3)
    const [mine] = (await add(mira, 'quote', 4)) ? (await read(mira)).quotes.slice(1) : []
    await send(jonas, 'PUT', `books/${book}/quotes/${mine.id}/like`)
    await deleteUser(db, jonas.id)
    expect(await shelfOf(mira)).toEqual([{ ...own, id: book }, { ...own, id: other, title: 'Jim' }])
    expect(await newsOf(mira)).toEqual([['borrower_deleted', null, 'Jim'], ['borrower_deleted', null, 'Momo']])
    expect((await read(mira)).quotes).toMatchObject([{ text: 'Jonas 3', writer: null }, { text: 'Mira 4', likes: [] }])
    expect(await db.$count(likes)).toBe(0)
  })

  it('of the owner takes the book off the shelf of the borrower, and tells them', async () => {
    expect((await send(mira, 'DELETE', 'me')).status).toBe(204)
    expect(await shelfOf(jonas)).toEqual([])
    expect(await newsOf(jonas)).toEqual([['owner_deleted', null, 'Momo']])
    expect(await db.$count(books)).toBe(0)
  })

  it('deletes the other notifications about them, and leaves a copy that waits for an answer', async () => {
    await giveBack(mira)
    expect(await newsOf(jonas)).toHaveLength(1)
    await deleteUser(db, mira.id)
    expect(await newsOf(jonas)).toEqual([])
    const [left] = await shelfOf(jonas)
    expect((await keep(jonas, left.id)).body).toEqual({ ...copy, reading: null, timesRead: 1 })
  })

  it('is told to nobody without a loan, and the admin can’t be deleted', async () => {
    await giveBack(jonas)
    await db.update(users).set({ isAdmin: true }).where(eq(users.id, anna.id))
    await lendTo(anna)
    expect(await deleteUser(db, anna.id)).toBe(false)
    expect(await deleteUser(db, jonas.id)).toBe(true)
    expect(await deleteUser(db, jonas.id)).toBe(false)
    expect(await newsOf(mira)).toEqual([])
    expect(await db.$count(loans)).toBe(1)
  })
})
