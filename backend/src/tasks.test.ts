import type { Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp } from './app.ts'
import { createCaptcha } from './captcha.ts'
import type { Database } from './database.ts'
import { deleteUser } from './deleteUser.ts'
import { loans, readBooks, tasks, users } from './schema.ts'
import { createSession } from './sessions.ts'
import { createTestDatabase } from './testDatabase.ts'

// The outside services have tests of their own.
vi.mock('./covers.ts')

const berlin = 'Europe/Berlin'
const kiritimati = 'Pacific/Kiritimati'

let db: Database
let server: Server
let url: string
let mira: { id: number; cookie: string }
let jonas: typeof mira

async function createUser(username: string) {
  const [user] = await db.insert(users).values({ username, passwordHash: 'x' }).returning()
  return { id: user!.id, cookie: `shelved_session=${await createSession(db, user!.id)}` }
}
const setTime = (time: string) => vi.setSystemTime(new Date(time))

beforeAll(async () => {
  db = await createTestDatabase()
})
beforeEach(async () => {
  await db.delete(users)
  vi.useFakeTimers({ toFake: ['Date'] })
  setTime('2026-12-24T12:00:00Z')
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

const load = async (who = mira, zone = berlin) => (await send(who, 'GET', `tasks?zone=${zone}`)).body
const setGoal = (kind: 'pages' | 'books', goal: string | null, who = mira) =>
  send(who, 'PUT', `tasks/${kind}`, { goal, zone: berlin })
const tick = (zone = berlin) => send(mira, 'POST', 'tasks/pages/done', { zone })
const coinsOf = async (who = mira) => (await send(who, 'GET', 'me/coins')).body.coins
/** How many coins this brings. */
async function gain(action: () => Promise<unknown>, who = mira) {
  const before = await coinsOf(who)
  await action()
  return (await coinsOf(who)) - before
}

const form = (title: string, timesRead: number) => ({
  title, author: `Author of ${title}`, isbn: '', pages: '', googleId: null,
  owned: true, timesRead, rating: null, comment: '', zone: berlin,
})
const add = async (title: string, timesRead = 0, who = mira): Promise<number> =>
  (await send(who, 'POST', 'books', form(title, timesRead))).body.id
const read = (id: number, title: string, timesRead: number, more: object = {}) =>
  send(mira, 'PUT', `books/${id}`, { ...form(title, timesRead), ...more })
const count = async (who = mira) => (await load(who)).books.read

it('starts without goals, needs a login and a time zone, and is only about the user themselves', async () => {
  const nothing = { pages: { goal: null, done: false, read: 0 }, books: { goal: null, done: false, read: 0 } }
  expect(await load()).toEqual(nothing)
  await setGoal('pages', '30')
  await setGoal('books', '12')
  expect(await load(jonas)).toEqual(nothing)
  expect((await fetch(`${url}/tasks?zone=${berlin}`)).status).toBe(401)
  for (const answer of [
    await send(mira, 'GET', 'tasks'),
    await send(mira, 'PUT', 'tasks/pages', { goal: '30' }),
    await send(mira, 'POST', 'tasks/pages/done', { zone: 'Mars' }),
  ]) {
    expect(answer).toEqual({ status: 400, body: { errors: { form: 'The time zone of your device is not known.' } } })
  }
})

it('only takes whole numbers from 1 to 999 as a goal', async () => {
  for (const goal of ['', '0', '-1', '1.5', '1000', 'ten', 5, undefined]) {
    const { status, body } = await send(mira, 'PUT', 'tasks/books', { goal, zone: berlin })
    expect([status, body.errors.goal]).toEqual([400, 'Use a number from 1 to 999.'])
  }
  expect((await setGoal('books', ' 999 ')).body.books.goal).toBe(999)
  expect((await setGoal('books', null)).body.books.goal).toBeNull()
})

describe('pages per day', () => {
  it('can’t be ticked off without a goal', async () => {
    expect(await tick()).toEqual({ status: 409, body: { errors: { form: 'Set a goal first.' } } })
    await setGoal('pages', '30')
    await setGoal('pages', null)
    expect((await tick()).status).toBe(409)
    expect(await coinsOf()).toBe(1000)
  })

  it('pays 100 coins once a day, also for clicks at the same moment', async () => {
    await setGoal('pages', '30')
    expect(await gain(() => Promise.all(Array.from({ length: 5 }, () => tick())))).toBe(100)
    expect((await load()).pages).toEqual({ goal: 30, done: true, read: 0 })
    setTime('2026-12-24T22:59:59Z')
    expect(await gain(() => tick())).toBe(0)
    // Midnight in Berlin.
    setTime('2026-12-24T23:00:00Z')
    expect((await load()).pages).toEqual({ goal: 30, done: false, read: 0 })
    expect(await gain(() => tick())).toBe(100)
  })

  it('pays nothing more for a new goal on the same day', async () => {
    await setGoal('pages', '30')
    await tick()
    await setGoal('pages', '10')
    expect(await gain(() => tick())).toBe(0)
    expect((await setGoal('pages', null)).body.pages).toEqual({ goal: null, done: true, read: 0 })
    expect((await setGoal('pages', '20')).body.pages).toEqual({ goal: 20, done: true, read: 0 })
    expect(await gain(() => tick())).toBe(0)
  })

  it('pays once for each day of the calendar, whatever the time zone is', async () => {
    await setGoal('pages', '30')
    // It is the 25th there already.
    expect(await gain(() => tick(kiritimati))).toBe(100)
    expect(await gain(() => tick())).toBe(0)
    setTime('2026-12-25T12:00:00Z')
    expect(await gain(() => tick())).toBe(0)
  })
})

describe('books per year', () => {
  it('counts a book once a year when it was read again, also without a goal', async () => {
    const id = await add('Momo')
    expect(await count()).toBe(0)
    await read(id, 'Momo', 1)
    await read(id, 'Momo', 2)
    expect(await count()).toBe(1)
    await read(await add('Krabat', 3), 'Krabat', 4)
    expect(await count()).toBe(2)
  })

  it('doesn’t count a book that was already read when it was added, or another change of it', async () => {
    const id = await add('Momo', 2)
    await read(id, 'Momo', 2, { rating: 5 })
    await read(id, 'Momo', 1)
    expect(await count()).toBe(0)
  })

  it('no longer counts a book when the number is back to what it was', async () => {
    const id = await add('Momo', 1)
    await read(id, 'Momo', 3)
    await read(id, 'Momo', 2)
    expect(await count()).toBe(1)
    await read(id, 'Momo', 1)
    expect(await count()).toBe(0)
    await read(id, 'Momo', 2)
    expect(await count()).toBe(1)
  })

  it('pays 100 coins together with the last book, and only once a year', async () => {
    await setGoal('books', '2')
    const [first, second, third] = [await add('Momo'), await add('Krabat'), await add('Emil')]
    // Reading a book for the first time brings 1,000.
    expect(await gain(() => read(first, 'Momo', 1))).toBe(1000)
    expect((await load()).books).toEqual({ goal: 2, done: false, read: 1 })
    expect(await gain(() => read(second, 'Krabat', 1))).toBe(1100)
    expect((await load()).books).toEqual({ goal: 2, done: true, read: 2 })

    expect(await gain(() => read(second, 'Krabat', 0))).toBe(0)
    expect((await load()).books).toEqual({ goal: 2, done: true, read: 1 })
    expect(await gain(() => read(second, 'Krabat', 1))).toBe(0)
    expect(await gain(() => setGoal('books', null))).toBe(0)
    expect(await gain(() => setGoal('books', '3'))).toBe(0)
    expect(await gain(() => read(third, 'Emil', 1))).toBe(1000)
    expect((await load()).books).toEqual({ goal: 3, done: true, read: 3 })
  })

  it('pays once for the last two books at the same moment', async () => {
    await setGoal('books', '1')
    const [first, second] = [await add('Momo', 1), await add('Krabat', 1)]
    expect(await gain(() => Promise.all([read(first, 'Momo', 2), read(second, 'Krabat', 2)]))).toBe(100)
  })

  it('pays at once for a goal that is already reached', async () => {
    await read(await add('Momo'), 'Momo', 1)
    expect(await gain(() => setGoal('books', '2'))).toBe(0)
    expect(await gain(() => Promise.all([setGoal('books', '1'), setGoal('books', '1')]))).toBe(100)
    expect((await load()).books).toEqual({ goal: 1, done: true, read: 1 })
  })

  it('starts again on January 1 in the time zone of the user', async () => {
    await setGoal('books', '1')
    const id = await add('Momo')
    setTime('2026-12-31T22:59:59Z')
    expect(await gain(() => read(id, 'Momo', 1))).toBe(1100)
    setTime('2026-12-31T23:00:00Z')
    expect((await load()).books).toEqual({ goal: 1, done: false, read: 0 })
    // New York still has the old year.
    expect((await load(mira, 'America/New_York')).books).toEqual({ goal: 1, done: true, read: 1 })
    expect(await gain(() => read(id, 'Momo', 2))).toBe(100)
    expect((await load()).books).toEqual({ goal: 1, done: true, read: 1 })
  })

  it('still counts a deleted book, but not once more when it is added again', async () => {
    const id = await add('Momo')
    await read(id, 'Momo', 1)
    await send(mira, 'DELETE', `books/${id}`)
    expect(await count()).toBe(1)
    await read(await add('Momo'), 'Momo', 1)
    expect(await count()).toBe(1)
  })

  it('saves a book without a known time zone too', async () => {
    const id = await add('Momo')
    expect((await read(id, 'Momo', 1, { zone: undefined })).status).toBe(200)
    expect(await count()).toBe(1)
  })
})

describe('a borrowed book', () => {
  let book: number
  beforeEach(async () => {
    book = await add('Momo')
    await db.insert(loans).values({ bookId: book, borrowerId: jonas.id })
    await setGoal('books', '1', jonas)
  })
  const say = (timesRead: number) =>
    send(jonas, 'PUT', `books/${book}/opinion`, { timesRead, rating: null, comment: '', zone: berlin })
  const giveBack = async () => (await send(jonas, 'POST', `borrowing/books/${book}/return`, { borrower: jonas.id })).body.id
  const keep = (copy: number) => send(jonas, 'PUT', `borrowing/returned/${copy}`, { zone: berlin })

  it('counts for the borrower, and only once when they keep a copy', async () => {
    expect(await gain(() => say(1), jonas)).toBe(1100)
    expect([await count(jonas), await count()]).toEqual([1, 0])
    const copy = await giveBack()
    await keep(copy)
    expect(await count(jonas)).toBe(1)
    const change = (timesRead: number) =>
      send(jonas, 'PUT', `books/${copy}`, { ...form('Momo', timesRead), owned: false })
    await change(2)
    expect(await count(jonas)).toBe(1)
    await change(0)
    expect(await count(jonas)).toBe(0)
  })

  it('counts when "Keep it" makes it a read book, and stays when the copy is removed', async () => {
    const copy = await giveBack()
    expect(await count(jonas)).toBe(0)
    expect(await gain(() => keep(copy), jonas)).toBe(1100)
    await keep(copy)
    expect(await count(jonas)).toBe(1)
    await send(jonas, 'DELETE', `books/${copy}`)
    expect(await count(jonas)).toBe(1)
  })
})

it('forgets everything together with the account', async () => {
  await setGoal('books', '1')
  await read(await add('Momo'), 'Momo', 1)
  await deleteUser(db, mira.id)
  expect([await db.$count(tasks), await db.$count(readBooks)]).toEqual([0, 0])
})
