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
import { books, borrowRequests, friendships, loans, quotes, users, wishes } from './schema.ts'
import { createSession } from './sessions.ts'
import { createTestDatabase } from './testDatabase.ts'

let db: Database
let server: Server
let url: string
/** The owner of the book. */
let mira: { id: number; cookie: string; person: { id: number; username: string; picture: null } }
/** Has borrowed it, and is a friend of Mira. */
let jonas: typeof mira
/** Only a friend of Mira. */
let anna: typeof mira
/** Only a friend of Jonas. */
let leni: typeof mira
/** Has no friends. */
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
const createBooks = (owner: typeof mira, count: number) =>
  db.insert(books).values(Array.from({ length: count }, () => ({ ownerId: owner.id, ...details, ...look })))

const owners = { reading: null, timesRead: 2, rating: 5, comment: 'Mine.', pose: { x: 100, y: 121, angle: 0 }, pages: 300 }

beforeAll(async () => {
  db = await createTestDatabase()
})
beforeEach(async () => {
  await db.delete(users)
  mira = await createUser('Mira')
  jonas = await createUser('Jonas')
  anna = await createUser('Anna')
  leni = await createUser('Leni')
  emil = await createUser('Emil')
  await befriend(mira, jonas)
  await befriend(mira, anna)
  await befriend(jonas, leni)
  book = await createBook(mira, owners)
  await db.insert(loans).values({ bookId: book, borrowerId: jonas.id })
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

const form = { ...details, isbn: '', pages: '300', googleId: null, rating: null }
const opinion = { reading: 'now', timesRead: 1, rating: 3, comment: 'Theirs.' }
const giveOpinion = (who: typeof mira, fields: object = opinion) => send(who, 'PUT', `books/${book}/opinion`, fields)
const gone = { status: 404, body: { errors: { form: 'This book is no longer on your shelf.' } } }

describe('a lent book', () => {
  it('is on both shelves, on each with the details and the place of its user', async () => {
    const same = { id: book, title: 'Momo', author: 'Michael Ende', isbn: null, googleId: null, coverUrl: null, coverSize: null, ...look, page: 0, bookmark: 'classic' }
    const lent = { ...same, ...owners, owned: true, loan: { kind: 'lent', person: jonas.person } }
    expect(await shelfOf(mira)).toEqual([lent])
    const borrowed = { ...same, pages: 300, owned: false, reading: null, timesRead: 0, rating: null, comment: '', pose: null }
    const own = await createBook(jonas)
    const [first, second] = await shelfOf(jonas)
    expect(first).toMatchObject({ id: own })
    expect(first).not.toHaveProperty('loan')
    expect(second).toEqual({ ...borrowed, loan: { kind: 'borrowed', person: mira.person } })
  })

  it('names the two only to each other', async () => {
    expect((await visit(jonas, mira)).books[0].loan).toEqual({ kind: 'lent', person: jonas.person })
    expect((await visit(mira, jonas)).books[0].loan).toEqual({ kind: 'borrowed', person: mira.person })
    const atOwner = await visit(anna, mira)
    expect(atOwner.books[0]).toMatchObject({ rating: 5, loan: { kind: 'lent' } })
    expect(JSON.stringify(atOwner)).not.toContain('Jonas')
    const atBorrower = await visit(leni, jonas)
    expect(atBorrower.books[0].loan).toEqual({ kind: 'borrowed' })
    expect(JSON.stringify(atBorrower)).not.toMatch(/Mira|Mine/)
    // Also to somebody who is a friend of both.
    await befriend(mira, leni)
    expect((await visit(leni, jonas)).books[0].loan).toEqual({ kind: 'borrowed' })
    expect((await visit(leni, mira)).books[0].loan).toEqual({ kind: 'lent' })
  })

  it('can be requested nowhere', async () => {
    for (const [who, owner] of [[anna, mira], [jonas, mira], [leni, jonas], [mira, jonas]] as const) {
      expect((await visit(who, owner)).borrowing).toMatchObject({ available: [], asked: [] })
      expect((await send(who, 'PUT', `borrowing/books/${book}`)).status).toBe(409)
    }
    expect((await send(emil, 'PUT', `borrowing/books/${book}`)).status).toBe(404)
    expect(await db.$count(borrowRequests)).toBe(0)
  })

  it('stays with all rights when the friendship ends', async () => {
    await removeFriend(db, mira.id, jonas.id)
    expect((await shelfOf(mira))[0].loan).toEqual({ kind: 'lent', person: jonas.person })
    expect((await shelfOf(jonas))[0].loan).toEqual({ kind: 'borrowed', person: mira.person })
    expect((await giveOpinion(jonas)).status).toBe(200)
    expect((await send(jonas, 'POST', `books/${book}/quotes`, { page: '3', text: 'Quote' })).status).toBe(201)
    expect((await send(mira, 'GET', `books/${book}/entries`)).body.quotes).toHaveLength(1)
    expect((await send(mira, 'GET', `shelves/${jonas.id}`)).status).toBe(404)
  })
})

describe('the opinion of the borrower', () => {
  it('is their own and changes nothing else', async () => {
    const more = { title: 'New', pages: '9', owned: true, pose: { x: 0, y: 0, angle: 0 }, borrowerId: emil.id }
    const answer = await giveOpinion(jonas, { ...opinion, ...more, comment: ' Theirs.\u0000 ' })
    expect(answer.status).toBe(200)
    const [borrowed] = await shelfOf(jonas)
    expect(answer.body).toEqual(borrowed)
    expect(borrowed).toMatchObject({ ...opinion, title: 'Momo', pages: 300, owned: false, pose: null })
    expect((await shelfOf(mira))[0]).toMatchObject({ ...owners, title: 'Momo' })
    expect((await visit(leni, jonas)).books[0]).toMatchObject(opinion)
  })

  it('can say something else than the owner about who is reading the book', async () => {
    const readingOf = async () => [(await shelfOf(mira))[0].reading, (await shelfOf(jonas))[0].reading]
    await giveOpinion(jonas)
    expect(await readingOf()).toEqual([null, 'now'])
    await send(mira, 'PUT', `books/${book}`, { ...form, reading: 'now' })
    await giveOpinion(jonas, { ...opinion, reading: null })
    expect(await readingOf()).toEqual(['now', null])
    expect([(await visit(anna, mira)).books[0].reading, (await visit(leni, jonas)).books[0].reading]).toEqual(['now', null])
  })

  it('can say that the borrower wants to read the book, which the friends of each see', async () => {
    await giveOpinion(jonas, { ...opinion, reading: 'wanted', timesRead: 0 })
    expect([(await visit(anna, mira)).books[0].reading, (await visit(leni, jonas)).books[0].reading]).toEqual([null, 'wanted'])
    await send(mira, 'PUT', `books/${book}`, { ...form, reading: 'wanted' })
    await giveOpinion(jonas, { ...opinion, reading: null })
    expect([(await visit(anna, mira)).books[0].reading, (await visit(leni, jonas)).books[0].reading]).toEqual(['wanted', null])
  })

  it('is checked like the one of the owner', async () => {
    const comment = 'x'.repeat(501)
    expect((await giveOpinion(jonas, { ...opinion, comment })).body.errors).toEqual({ comment: 'Use at most 500 characters.' })
    for (const wrong of [{ rating: 6 }, { reading: 'yes' }, { reading: 'wanted' }, { timesRead: -1 }, { timesRead: '1' }]) {
      const { status, body } = await giveOpinion(jonas, { ...opinion, ...wrong })
      expect([status, body.errors.form]).toEqual([400, 'This request is not valid.'])
    }
  })

  it('can only be given by the borrower', async () => {
    for (const who of [mira, anna, leni, emil]) expect(await giveOpinion(who)).toEqual(gone)
    expect((await shelfOf(jonas))[0]).toMatchObject({ timesRead: 0, rating: null })
    expect((await shelfOf(mira))[0]).toMatchObject(owners)
  })
})

describe('the borrower', () => {
  it('can neither change nor delete the book itself', async () => {
    expect(await send(jonas, 'PUT', `books/${book}`, { ...form, title: 'New' })).toEqual(gone)
    expect(await send(jonas, 'DELETE', `books/${book}`)).toEqual(gone)
    expect((await shelfOf(mira))[0]).toMatchObject({ title: 'Momo', ...owners })
  })

  it('moves it only on their own shelf', async () => {
    const own = await createBook(jonas)
    const pose = { x: 500, y: 315, angle: 90 }
    const moved = [{ id: own, ...pose, x: 700 }, { id: book, ...pose }]
    expect((await send(jonas, 'PUT', 'books/poses', moved)).status).toBe(204)
    expect((await shelfOf(jonas)).map(({ pose }) => pose.x)).toEqual([700, 500])
    expect((await shelfOf(mira))[0].pose).toEqual(owners.pose)
    await send(mira, 'PUT', 'books/poses', [{ id: book, ...pose, x: 200 }])
    expect((await shelfOf(jonas))[1].pose).toEqual(pose)
    for (const who of [anna, leni]) await send(who, 'PUT', 'books/poses', [{ id: book, ...pose, x: 900 }])
    expect([(await shelfOf(mira))[0].pose.x, (await shelfOf(jonas))[1].pose.x]).toEqual([200, 500])
  })

  it('writes quotes for everybody and notes for themselves, and deletes only their own', async () => {
    const add = (who: typeof mira, kind: string) => send(who, 'POST', `books/${book}/${kind}s`, { page: '3', text: who.person.username })
    const [mine, theirs] = [(await add(mira, 'quote')).body, (await add(jonas, 'quote')).body]
    await add(mira, 'note')
    const note = (await add(jonas, 'note')).body
    const read = async (who: typeof mira) => (await send(who, 'GET', `books/${book}/entries`)).body
    expect(await read(jonas)).toEqual({ quotes: [mine, theirs], notes: [note] })
    expect((await read(mira)).notes).toMatchObject([{ text: 'Mira' }])
    // Friends of both can read and like, but nothing more.
    for (const who of [anna, leni]) {
      expect(await read(who)).toMatchObject({ quotes: [{ id: mine.id }, { id: theirs.id }], notes: [] })
      expect((await add(who, 'quote')).status).toBe(404)
      expect((await add(who, 'note')).status).toBe(404)
      expect((await send(who, 'DELETE', `books/${book}/quotes/${theirs.id}`)).status).toBe(404)
      expect((await send(who, 'PUT', `books/${book}/quotes/${mine.id}/like`)).status).toBe(204)
    }
    expect((await send(emil, 'GET', `books/${book}/entries`)).status).toBe(404)
    expect((await send(emil, 'PUT', `books/${book}/quotes/${mine.id}/like`)).status).toBe(404)

    expect((await send(jonas, 'DELETE', `books/${book}/quotes/${mine.id}`)).status).toBe(404)
    const changed = { page: '4', text: 'New' }
    expect((await send(jonas, 'PUT', `books/${book}/quotes/${mine.id}`, changed)).status).toBe(404)
    expect((await send(jonas, 'PUT', `books/${book}/quotes/${theirs.id}`, changed)).status).toBe(200)
    expect((await send(jonas, 'PUT', `books/${book}/notes/${note.id}`, changed)).status).toBe(200)
    // The owner can delete all quotes.
    expect((await send(mira, 'DELETE', `books/${book}/quotes/${theirs.id}`)).status).toBe(204)
    expect((await send(jonas, 'DELETE', `books/${book}/notes/${note.id}`)).status).toBe(204)
    expect(await db.select().from(quotes)).toHaveLength(1)
  })
})

describe('the owner', () => {
  const lentText = (action: string) => `This book is lent to Jonas. You can ${action} after it has been given back.`

  it('can neither delete the book nor mark it as not owned', async () => {
    expect(await send(mira, 'DELETE', `books/${book}`)).toEqual({ status: 409, body: { errors: { form: lentText('delete it') } } })
    const notOwned = await send(mira, 'PUT', `books/${book}`, { ...form, title: 'New', owned: false })
    expect(notOwned).toEqual({ status: 409, body: { errors: { owned: lentText('change this') } } })
    expect((await shelfOf(mira))[0]).toMatchObject({ title: 'Momo', owned: true })
    await db.delete(loans)
    expect((await send(mira, 'DELETE', `books/${book}`)).status).toBe(204)
  })

  it('can change everything else, for both shelves', async () => {
    await giveOpinion(jonas)
    const pose = { x: 500, y: 315, angle: 90 }
    await send(jonas, 'PUT', 'books/poses', [{ id: book, ...pose }])
    const { body } = await send(mira, 'PUT', `books/${book}`, { ...form, title: 'New', rating: 4 })
    expect(body).toEqual((await shelfOf(mira))[0])
    expect(body).toMatchObject({ title: 'New', rating: 4, loan: { kind: 'lent', person: jonas.person } })
    expect((await shelfOf(jonas))[0]).toMatchObject({ title: 'New', ...opinion, pose })
    // It has another thickness then, and needs a new place on the other shelf.
    await send(mira, 'PUT', `books/${book}`, { ...form, pages: '900' })
    expect((await shelfOf(mira))[0]).toMatchObject({ pages: 900, pose: owners.pose })
    expect((await shelfOf(jonas))[0]).toMatchObject({ pages: 900, pose: null, ...opinion })
  })
})

describe('the limit of a shelf', () => {
  const add = (who: typeof mira) => send(who, 'POST', 'books', form)

  it('counts borrowed books for the borrower, and lent ones still for the owner', async () => {
    await createBooks(jonas, maxBooks(plainShelf) - 1)
    await createBooks(mira, maxBooks(plainShelf) - 1)
    for (const who of [mira, jonas]) {
      expect(await shelfOf(who)).toHaveLength(maxBooks(plainShelf))
      expect(await add(who)).toMatchObject({ status: 409, body: { errors: { form: 'Your shelf is full.' } } })
    }
    const other = await createBook(mira)
    expect((await visit(jonas, mira)).borrowing).toEqual({ available: expect.arrayContaining([other]), asked: [], isShelfFull: true })
    expect((await send(jonas, 'PUT', `borrowing/books/${other}`)).status).toBe(409)
    const [wish] = await db.insert(wishes).values({ ownerId: jonas.id, title: 'x', author: 'x', spineColor: '#000000', textColor: '#FFFFFF' }).returning()
    expect((await send(jonas, 'POST', `wishlist/${wish!.id}/shelf`)).status).toBe(409)
    // Requested before the shelf was full.
    const [request] = await db.insert(borrowRequests).values({ bookId: other, userId: jonas.id }).returning()
    expect((await send(mira, 'POST', `borrowing/requests/${request!.id}/accept`)).status).toBe(204)
    expect(await shelfOf(jonas)).toHaveLength(maxBooks(plainShelf) + 1)
  })
})

describe('the ratings', () => {
  const ratings = async (who: typeof mira) =>
    (await send(who, 'GET', `books/${book}/ratings`)).body.map(({ person, stars }: any) => [person.username, stars])

  it('have those of the owner and the borrower, for everybody who is their friend', async () => {
    await giveOpinion(jonas)
    expect(await ratings(jonas)).toEqual([['Jonas', 3], ['Mira', 5]])
    expect(await ratings(mira)).toEqual([['Mira', 5], ['Jonas', 3]])
    expect(await ratings(anna)).toEqual([['Mira', 5]])
    expect(await ratings(leni)).toEqual([['Jonas', 3]])
    await giveOpinion(jonas, { ...opinion, rating: 2.5 })
    expect(await ratings(leni)).toEqual([['Jonas', 2.5]])
    await removeFriend(db, mira.id, jonas.id)
    expect(await ratings(mira)).toEqual([['Mira', 5]])
  })

  it('count once for a borrower who also has a book of their own', async () => {
    const own = await createBook(jonas, { rating: 1 })
    expect(await ratings(jonas)).toEqual([['Jonas', 1], ['Mira', 5]])
    await giveOpinion(jonas)
    expect(await ratings(jonas)).toEqual([['Jonas', 3], ['Mira', 5]])
    const ofOwn = (await send(jonas, 'GET', `books/${own}/ratings`)).body
    expect(ofOwn).toMatchObject([{ stars: 1 }, { stars: 5 }])
  })
})

it('a loan ends with the account of the borrower, and the book with the one of the owner', async () => {
  await deleteUser(db, jonas.id)
  expect((await shelfOf(mira))[0]).not.toHaveProperty('loan')
  await db.insert(loans).values({ bookId: book, borrowerId: anna.id })
  await deleteUser(db, mira.id)
  expect(await shelfOf(anna)).toEqual([])
  expect(await db.select().from(books).where(eq(books.id, book))).toEqual([])
})
