import type { Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { asc, eq } from 'drizzle-orm'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp } from './app.ts'
import { createCaptcha } from './captcha.ts'
import type { Database } from './database.ts'
import { deleteUser } from './deleteUser.ts'
import { borrowRequests, friendships, loans, reads, users, wishes } from './schema.ts'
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
/** Noon in Berlin on this day of December. */
const setDay = (day: number) => vi.setSystemTime(new Date(Date.UTC(2026, 11, day, 11)))
const dec = (day: number) => `2026-12-${String(day).padStart(2, '0')}`

beforeAll(async () => {
  db = await createTestDatabase()
})
beforeEach(async () => {
  await db.delete(users)
  vi.useFakeTimers({ toFake: ['Date'] })
  setDay(1)
  mira = await createUser('Mira')
  jonas = await createUser('Jonas')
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

async function send(who: typeof mira, method: string, path: string, fields?: object) {
  const response = await fetch(`${url}/${path}`, {
    method,
    headers: { 'content-type': 'application/json', origin: new URL(url).origin, cookie: who.cookie },
    body: fields && JSON.stringify(fields),
  })
  return { status: response.status, body: response.status === 204 ? null : ((await response.json()) as any) }
}

const now = 'now'
const form = (timesRead: number, reading: string | null, more: object = {}) => ({
  title: 'Momo', author: 'Michael Ende', isbn: '9783522202107', pages: '', googleId: null,
  owned: true, reading, timesRead, rating: null, comment: '', zone: 'Europe/Berlin', ...more,
})
async function add(timesRead = 0, reading: string | null = null, more?: object): Promise<number> {
  const { status, body } = await send(mira, 'POST', 'books', form(timesRead, reading, more))
  expect(status).toBe(201)
  return body.id
}
async function save(id: number, timesRead: number, reading: string | null = null, more?: object) {
  expect((await send(mira, 'PUT', `books/${id}`, form(timesRead, reading, more))).status).toBe(200)
}
const rowsOf = (who = mira) => db.select().from(reads).where(eq(reads.userId, who.id)).orderBy(asc(reads.id))
/** The start, the end and how many times it was read before, of each read. */
const list = async (who = mira) =>
  (await rowsOf(who)).map(({ startedOn, finishedOn, timesBefore }) => [startedOn, finishedOn, timesBefore])

describe('starting a book', () => {
  it('saves the day, also for a book that is added as being read', async () => {
    const id = await add()
    expect(await list()).toEqual([])
    setDay(3)
    await save(id, 0, now)
    await add(2, now)
    expect(await list()).toEqual([[dec(3), null, null], [dec(3), null, null]])
    expect((await rowsOf())[0]).toMatchObject({ bookId: id, title: 'Momo', author: 'Michael Ende', isbn: '9783522202107' })
  })

  it('saves nothing for a book that is added as read or wanted, or that comes from the wishlist', async () => {
    await add(3)
    await add(0, 'wanted')
    const [wish] = await db
      .insert(wishes)
      .values({ ownerId: mira.id, title: 'Emil', author: 'Erich Kästner', spineColor: '#7A5BD0', textColor: '#FFFFFF' })
      .returning()
    expect((await send(mira, 'POST', `wishlist/${wish!.id}/shelf`)).status).toBe(201)
    expect(await list()).toEqual([])
  })

  it('uses the day in the time zone of the user, or UTC if it is not known', async () => {
    vi.setSystemTime(new Date('2026-12-24T23:30:00Z'))
    await add(0, now)
    await add(0, now, { zone: 'America/New_York' })
    await add(0, now, { zone: 'Mars' })
    await save(await add(), 0, now, { zone: undefined })
    expect(await list()).toEqual([25, 24, 24, 24].map((day) => [dec(day), null, null]))
  })

  it('keeps the first day when the book is saved or marked again', async () => {
    const id = await add(0, now)
    setDay(5)
    await save(id, 0, now, { rating: 4 })
    await save(id, 0)
    await save(id, 0, now)
    expect(await list()).toEqual([[dec(1), null, null]])
  })

  it('is forgotten when the mark goes away on the same day, but not later', async () => {
    const id = await add(0, now)
    await save(id, 0)
    expect(await list()).toEqual([])
    await save(id, 0, now)
    await save(id, 0, 'wanted')
    expect(await list()).toEqual([])
    await save(id, 0, now)
    setDay(2)
    await save(id, 0, 'wanted')
    expect(await list()).toEqual([[dec(1), null, null]])
  })
})

describe('finishing a book', () => {
  it('saves the day together with the start', async () => {
    const id = await add(0, now)
    setDay(9)
    await save(id, 1)
    expect(await list()).toEqual([[dec(1), dec(9), 0]])
  })

  it('has no start if the book was never marked, and is only one read for several at once', async () => {
    const id = await add(1)
    await save(id, 4)
    setDay(2)
    await save(id, 5)
    expect(await list()).toEqual([[null, dec(1), 1], [null, dec(2), 4]])
  })

  it('invents no start for a mark from before the days were saved', async () => {
    const id = await add(0, now)
    await db.delete(reads)
    await save(id, 0, now, { rating: 4 })
    expect(await list()).toEqual([])
    await save(id, 1)
    expect(await list()).toEqual([[null, dec(1), 0]])
  })

  it('starts the next read when the book is still or newly marked', async () => {
    const id = await add(0, now)
    setDay(5)
    await save(id, 1, now)
    expect(await list()).toEqual([[dec(1), dec(5), 0], [dec(5), null, null]])
    setDay(8)
    await save(id, 2)
    setDay(9)
    await save(id, 3, now)
    expect(await list()).toEqual([
      [dec(1), dec(5), 0], [dec(5), dec(8), 1], [null, dec(9), 2], [dec(9), null, null],
    ])
  })
})

describe('taking back that a book was read', () => {
  it('opens the read again, also if it was started today and the mark goes away', async () => {
    const id = await add(0, now)
    await save(id, 1)
    await save(id, 0)
    expect(await list()).toEqual([[dec(1), null, null]])
    setDay(2)
    await save(id, 1)
    expect(await list()).toEqual([[dec(1), dec(2), 0]])
    // Lowered together with a new mark, it keeps its start too.
    await save(id, 0, now)
    expect(await list()).toEqual([[dec(1), null, null]])
  })

  it('doesn’t delete the read that it has just opened when the mark goes away in the same save', async () => {
    const id = await add(0, now)
    await save(id, 1, now)
    // Now the first read is over and the second one is open.
    await db.delete(reads).where(eq(reads.timesBefore, 0))
    await db.update(reads).set({ finishedOn: dec(1), timesBefore: 0 })
    await save(id, 0)
    expect(await list()).toEqual([[dec(1), null, null]])
  })

  it('deletes a read without a start, and goes back to the start of one if the next one is already open', async () => {
    const id = await add()
    await save(id, 1)
    await save(id, 0)
    expect(await list()).toEqual([])

    await save(id, 0, now)
    setDay(4)
    await save(id, 1, now)
    setDay(6)
    await save(id, 0, now)
    expect(await list()).toEqual([[dec(1), null, null]])
  })

  it('keeps the start when a wrong finish and a new mark are taken back at once', async () => {
    const id = await add()
    await save(id, 0, now)
    setDay(4)
    await save(id, 1, now)
    await save(id, 0)
    expect(await list()).toEqual([[dec(1), null, null]])
  })

  it('only opens the latest of several and keeps those from before', async () => {
    const id = await add()
    for (const times of [0, 1, 2]) {
      setDay(times * 2 + 1)
      await save(id, times, now)
      setDay(times * 2 + 2)
      await save(id, times + 1)
    }
    expect(await list()).toEqual([[dec(1), dec(2), 0], [dec(3), dec(4), 1], [dec(5), dec(6), 2]])
    await save(id, 1)
    expect(await list()).toEqual([[dec(1), dec(2), 0], [dec(5), null, null]])
  })
})

describe('a borrowed book', () => {
  let book: number
  beforeEach(async () => {
    book = await add()
    await db.insert(loans).values({ bookId: book, borrowerId: jonas.id })
  })
  const say = async (timesRead: number, reading: string | null = null) => {
    const opinion = { timesRead, reading, rating: null, comment: '', zone: 'Europe/Berlin' }
    expect((await send(jonas, 'PUT', `books/${book}/opinion`, opinion)).status).toBe(200)
  }
  const giveBack = async () => (await send(jonas, 'POST', `borrowing/books/${book}/return`, { borrower: jonas.id })).body.id
  const keep = (copy: number) => send(jonas, 'PUT', `borrowing/returned/${copy}`, { zone: 'Europe/Berlin' })

  it('belongs to the borrower, and goes on in the copy that they keep', async () => {
    await say(0, now)
    setDay(3)
    const copy = await giveBack()
    expect(await rowsOf(jonas)).toMatchObject([{ bookId: copy, startedOn: dec(1), finishedOn: null }])
    setDay(4)
    await keep(copy)
    await keep(copy)
    expect(await list(jonas)).toEqual([[dec(1), dec(4), 0]])
    expect(await list()).toEqual([])
  })

  it('is not finished again by “Keep it” if it was already read', async () => {
    await say(1, now)
    const copy = await giveBack()
    setDay(2)
    await keep(copy)
    expect(await list(jonas)).toEqual([[null, dec(1), 0], [dec(1), null, null]])
  })

  it('leaves the dates when the copy is removed', async () => {
    await say(1)
    const copy = await giveBack()
    await send(jonas, 'DELETE', `borrowing/returned/${copy}`)
    expect(await list(jonas)).toEqual([[null, dec(1), 0]])
  })
})

it('keeps the start of the owner when they lend the book, also on the same day', async () => {
  const id = await add(0, now)
  await db.insert(friendships).values({ firstId: mira.id, secondId: jonas.id })
  const [request] = await db.insert(borrowRequests).values({ bookId: id, userId: jonas.id }).returning()
  expect((await send(mira, 'POST', `borrowing/requests/${request!.id}/accept`)).status).toBe(204)
  expect((await send(mira, 'GET', 'books')).body.books[0].reading).toBeNull()
  expect(await list()).toEqual([[dec(1), null, null]])
})

it('keeps the dates of a deleted book until the account is deleted, and sends them to nobody', async () => {
  const id = await add(0, now)
  await save(id, 1)
  expect(JSON.stringify((await send(mira, 'GET', 'books')).body)).not.toMatch(/startedOn|finishedOn|timesBefore|2026-12/)
  await send(mira, 'DELETE', `books/${id}`)
  expect(await list()).toEqual([[dec(1), dec(1), 0]])
  await deleteUser(db, mira.id)
  expect(await db.$count(reads)).toBe(0)
})
