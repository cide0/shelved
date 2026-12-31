import type { Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { eq } from 'drizzle-orm'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { exclusiveBookmarks } from '../../shared/bookmarks.ts'
import { allBookmarksCoins, allChances } from '../../shared/wheel.ts'
import { createApp } from './app.ts'
import { createCaptcha } from './captcha.ts'
import type { Database } from './database.ts'
import { books, friendships, loans, readPages, users } from './schema.ts'
import { createSession } from './sessions.ts'
import { createTestDatabase } from './testDatabase.ts'
import { spin } from './wheel.ts'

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
const setDay = (day: number) => vi.setSystemTime(new Date(Date.UTC(2026, 11, day, 11)))

beforeAll(async () => {
  db = await createTestDatabase()
})
beforeEach(async () => {
  await db.delete(users)
  vi.useFakeTimers({ toFake: ['Date'] })
  setDay(1)
  mira = await createUser('Mira')
  jonas = await createUser('Jonas')
  await db.insert(friendships).values({ firstId: mira.id, secondId: jonas.id })
  const app = createApp({ db, captcha: createCaptcha() })
  await new Promise<void>((resolve) => {
    server = app.listen(0, '127.0.0.1', () => resolve())
  })
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`
})
afterEach(() => {
  vi.useRealTimers()
  server.closeAllConnections()
  server.close()
})

const zone = 'Europe/Berlin'
async function send(who: typeof mira, method: string, path: string, fields?: object) {
  const response = await fetch(`${url}/${path}`, {
    method,
    headers: { 'content-type': 'application/json', origin: new URL(url).origin, cookie: who.cookie },
    body: fields && JSON.stringify({ zone, ...fields }),
  })
  return { status: response.status, body: response.status === 204 ? null : ((await response.json()) as any) }
}

const momo = { title: 'Momo', author: 'Michael Ende', isbn: '', pages: '300', googleId: null, owned: true, timesRead: 0, rating: null, comment: '' }
const add = async (page?: string, more = {}) =>
  (await send(mira, 'POST', 'books', { ...momo, reading: 'now', page, ...more })).body
const edit = (id: number, more: object) => send(mira, 'PUT', `books/${id}`, { ...momo, reading: 'now', ...more })
const turnTo = (id: number, page: string, more = {}, who = mira) => send(who, 'PUT', `books/${id}/progress`, { page, ...more })
const readToday = async (who = mira) => (await send(who, 'GET', `tasks?zone=${zone}`)).body.pages.read
const coinsOf = async ({ id }: typeof mira) => (await db.select().from(users).where(eq(users.id, id)))[0]!.coins

describe('the page', () => {
  it('starts at 0, or where the user says, and this is not read today', async () => {
    expect(await add()).toMatchObject({ page: 0, bookmark: 'classic' })
    expect(await add('')).toMatchObject({ page: 0 })
    const { id } = await add('120')
    expect((await send(mira, 'GET', 'books')).body.books.at(-1)).toMatchObject({ id, page: 120, bookmark: 'classic' })
    // The menu marks the book first and asks for the page after that.
    expect((await turnTo(id, '150', { isStart: true })).body.page).toBe(150)
    expect(await readToday()).toBe(0)
  })

  it('counts what is read each day, and takes back what was wrong', async () => {
    const { id } = await add('100')
    expect((await turnTo(id, '130')).body).toMatchObject({ page: 130 })
    await edit(id, { page: '140' })
    expect(await readToday()).toBe(40)
    await turnTo(id, '125')
    expect(await readToday()).toBe(25)
    const other = await add('10')
    await turnTo(other.id, '15')
    expect(await readToday()).toBe(30)

    setDay(2)
    expect(await readToday()).toBe(0)
    // A correction of yesterday takes nothing away from other books, and what is read after it starts there.
    await turnTo(id, '110')
    await turnTo(other.id, '20')
    expect(await readToday()).toBe(5)
    await turnTo(id, '150')
    expect(await readToday()).toBe(30)
  })

  it('has to be in the book', async () => {
    const { id } = await add()
    for (const page of ['301', '-1', '1.5', 'x']) {
      expect(await turnTo(id, page)).toMatchObject({ status: 400, body: { errors: { page: 'Use a number from 0 to 300.' } } })
    }
    expect((await edit(id, { page: '301' })).body.errors.page).toBe('Use a number from 0 to 300.')
    expect((await turnTo(id, '300')).status).toBe(200)
    // Another edition has fewer pages.
    expect((await edit(id, { pages: '200' })).body.page).toBe(200)
    const { id: unknown } = await add(undefined, { pages: '' })
    expect((await turnTo(unknown, '9999')).status).toBe(200)
    expect((await turnTo(unknown, '10000')).status).toBe(400)
  })

  it('stays while the user does something else with the book, or stops reading it', async () => {
    const { id } = await add('80')
    expect((await edit(id, { rating: 4 })).body.page).toBe(80)
    expect((await edit(id, { reading: null, page: '90' })).body).toMatchObject({ page: 80, reading: null })
    expect(await turnTo(id, '90')).toMatchObject({ status: 409 })
    expect((await edit(id, {})).body.page).toBe(80)
    expect((await turnTo(id + 100, '90')).status).toBe(404)
    expect((await turnTo(id, '90', {}, jonas)).status).toBe(404)
  })

  it('counts the rest of a book that was read, until that is taken back', async () => {
    const { id } = await add('100')
    await turnTo(id, '250')
    expect((await edit(id, { timesRead: 1, reading: null })).body.page).toBe(0)
    expect(await readToday()).toBe(200)
    expect((await edit(id, { timesRead: 0 })).body.page).toBe(250)
    expect(await readToday()).toBe(150)
    // Nobody who never enters a page has read the whole book today.
    const other = await add()
    await edit(other.id, { timesRead: 1, reading: null })
    expect(await readToday()).toBe(150)
  })

  it('pays the goal of the day by itself, but only once', async () => {
    const { id } = await add()
    await send(mira, 'PUT', 'tasks/pages', { goal: '30' })
    const before = await coinsOf(mira)
    await turnTo(id, '29')
    expect(await coinsOf(mira)).toBe(before)
    await turnTo(id, '30')
    expect(await coinsOf(mira)).toBe(before + 100)
    expect((await send(mira, 'GET', `tasks?zone=${zone}`)).body.pages).toEqual({ goal: 30, done: true, read: 30 })
    await turnTo(id, '0')
    await turnTo(id, '90')
    await send(mira, 'POST', 'tasks/pages/done', {})
    expect(await coinsOf(mira)).toBe(before + 100)
    setDay(2)
    await turnTo(id, '110')
    // Enough was read already for the new goal.
    await send(mira, 'PUT', 'tasks/pages', { goal: '20' })
    expect(await coinsOf(mira)).toBe(before + 200)
  })
})

describe('friends', () => {
  it('see the bookmark roughly where it is, but never the page', async () => {
    await db.update(users).set({ wonBookmarks: ['koi'] }).where(eq(users.id, mira.id))
    const { id } = await add('100')
    await turnTo(id, '101', { bookmark: 'koi' })
    await add('77', { reading: null })
    const { body } = await send(jonas, 'GET', `shelves/${mira.id}`)
    expect(body.books[0]).toMatchObject({ bookmark: 'koi', progress: 0.3 })
    expect(body.books[1]).not.toHaveProperty('bookmark')
    expect(body.books[1]).not.toHaveProperty('progress')
    for (const book of body.books) expect(book).not.toHaveProperty('page')
    expect((await send(mira, 'GET', `shelves/${mira.id}`)).body.books[0].page).toBe(101)
  })

  it('have a page and a bookmark of their own in a borrowed book, and keep them afterwards', async () => {
    await db.update(users).set({ bookmark: 'dachshund', wonBookmarks: ['dachshund', 'dragon'] }).where(eq(users.id, jonas.id))
    const { id } = await add('60', { reading: null })
    await db.insert(loans).values({ bookId: id, borrowerId: jonas.id })
    const opinion = { reading: 'now', timesRead: 0, rating: null, comment: '' }
    expect((await send(jonas, 'PUT', `books/${id}/opinion`, { ...opinion, page: '301' })).status).toBe(400)
    expect((await send(jonas, 'PUT', `books/${id}/opinion`, { ...opinion, page: '20' })).body).toMatchObject({ page: 20, bookmark: 'dachshund' })
    expect((await turnTo(id, '50', { bookmark: 'dragon' }, jonas)).body).toMatchObject({ page: 50, bookmark: 'dragon', loan: { kind: 'borrowed' } })
    expect(await readToday(jonas)).toBe(30)
    expect(await readToday()).toBe(0)

    // Neither of them learns the page of the other one.
    const [own] = (await send(mira, 'GET', 'books')).body.books
    expect(own).toMatchObject({ page: 0, bookmark: 'classic', reading: null })
    const [seen] = (await send(mira, 'GET', `shelves/${jonas.id}`)).body.books
    expect(seen).toMatchObject({ progress: 0.2, bookmark: 'dragon' })
    expect(seen).not.toHaveProperty('page')

    // The copy that stays with the borrower goes on where they were, and is finished when they keep it.
    const { body: copy } = await send(jonas, 'POST', `borrowing/books/${id}/return`, { borrower: jonas.id })
    expect(copy).toMatchObject({ page: 50, bookmark: 'dragon', returnedFrom: id })
    expect(await db.select().from(readPages)).toMatchObject([{ bookId: copy.id, pages: 30 }])
    expect((await send(jonas, 'PUT', `borrowing/returned/${copy.id}`, {})).body).toMatchObject({ page: 0, timesRead: 1 })
    expect(await readToday(jonas)).toBe(30)
  })
})

describe('bookmarks', () => {
  it('can only be used by whoever has won them', async () => {
    const { id } = await add('5')
    const choose = (bookmark: unknown) => send(mira, 'PUT', 'bookmarks/standard', { bookmark })
    expect((await send(mira, 'GET', 'bookmarks')).body).toEqual({ standard: 'classic', won: [] })
    for (const bookmark of ['phoenix', 'toString', 5, null]) expect((await choose(bookmark)).status).toBe(400)
    expect((await send(mira, 'PUT', `books/${id}/progress`, { bookmark: 'phoenix' })).status).toBe(400)

    await db.update(users).set({ wonBookmarks: ['phoenix', 'koi'] }).where(eq(users.id, mira.id))
    expect((await choose('phoenix')).body).toEqual({ standard: 'phoenix', won: ['phoenix', 'koi'] })
    const bookmarkIn = async () => (await send(mira, 'GET', 'books')).body.books[0].bookmark
    expect(await bookmarkIn()).toBe('phoenix')
    expect((await send(mira, 'PUT', `books/${id}/progress`, { bookmark: 'koi' })).body).toMatchObject({ bookmark: 'koi', page: 5 })
    await choose('classic')
    expect(await bookmarkIn()).toBe('koi')
    // Back to the usual one, whatever that will be.
    await send(mira, 'PUT', `books/${id}/progress`, { bookmark: 'classic' })
    await choose('phoenix')
    expect(await bookmarkIn()).toBe('phoenix')
  })

  it('are won one after the other on the wheel, and then it pays coins', async () => {
    await db.update(users).set({ respins: 20 }).where(eq(users.id, mira.id))
    const before = await coinsOf(mira)
    const won = new Set<string>()
    for (const _ of exclusiveBookmarks) {
      const result = await spin(db, mira.id, zone, allChances - 1)
      expect(result).toMatchObject({ prize: 'exclusive', coins: before, bookmark: expect.any(String) })
      won.add(result!.bookmark!)
    }
    expect(won).toEqual(new Set(exclusiveBookmarks))
    const last = await spin(db, mira.id, zone, allChances - 1)
    expect(last).toMatchObject({ prize: 'exclusive', coins: before + allBookmarksCoins })
    expect(last).not.toHaveProperty('bookmark')
  })
})
