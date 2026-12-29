import { EventEmitter } from 'node:events'
import type { Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { sql } from 'drizzle-orm'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp } from './app.ts'
import { createCaptcha } from './captcha.ts'
import type { Database } from './database.ts'
import { deleteUser } from './deleteUser.ts'
import { endAllStreams, openStream, tell, telling } from './events.ts'
import { hashPassword } from './passwords.ts'
import { createResetLink, useResetLink } from './resetLinks.ts'
import { books, borrowRequests, friendships, loans, sessions, users } from './schema.ts'
import { createSession, deleteExpiredSessions } from './sessions.ts'
import { createTestDatabase } from './testDatabase.ts'

interface User {
  id: number
  cookie: string
}
let db: Database
let passwordHash: string
let server: Server
let url: string
let mira: User
let jonas: User
let leni: User

async function createUser(username: string): Promise<User> {
  const [user] = await db.insert(users).values({ username, passwordHash }).returning()
  return { id: user!.id, cookie: `shelved_session=${await createSession(db, user!.id)}` }
}
const makeFriends = (a: User, b: User) =>
  db.insert(friendships).values({ firstId: Math.min(a.id, b.id), secondId: Math.max(a.id, b.id) })

beforeAll(async () => {
  db = await createTestDatabase()
  passwordHash = await hashPassword('old password')
})
beforeEach(async () => {
  await db.delete(users)
  mira = await createUser('mira')
  jonas = await createUser('jonas')
  leni = await createUser('leni')
  const app = createApp({ db, captcha: createCaptcha() })
  await new Promise<void>((resolve) => {
    server = app.listen(0, '127.0.0.1', () => resolve())
  })
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`
})
afterEach(() => {
  endAllStreams()
  server.closeAllConnections()
  server.close()
})

async function send(who: User, method: string, path: string, fields?: object) {
  const response = await fetch(`${url}/${path}`, {
    method,
    headers: { 'content-type': 'application/json', origin: new URL(url).origin, cookie: who.cookie },
    body: fields && JSON.stringify(fields),
  })
  const text = await response.text()
  return { status: response.status, body: text.startsWith('{') || text.startsWith('[') ? JSON.parse(text) : null }
}

/** An open page. */
async function listen(who: User) {
  const response = await fetch(`${url}/events`, { headers: { cookie: who.cookie } })
  const page = { response, heard: [] as string[], isOver: false }
  void (async () => {
    const decoder = new TextDecoder()
    for await (const part of response.body!) {
      for (const [, news] of decoder.decode(part).matchAll(/^data: (.*)$/gm)) page.heard.push(news!)
    }
  })().then(() => (page.isOver = true), () => (page.isOver = true))
  return page
}
/** Long enough for everything that was sent to arrive. */
const arrive = () => new Promise((resolve) => setTimeout(resolve, 50))
const over = (page: { isOver: boolean }) => vi.waitFor(() => expect(page.isOver).toBe(true))

async function addBook(owner: User) {
  const details = { title: 'Momo', author: 'Michael Ende', owned: true, timesRead: 0, comment: '', spineColor: '#000000', textColor: '#FFFFFF', height: 140 }
  const [book] = await db.insert(books).values({ ...details, ownerId: owner.id }).returning()
  return book!.id
}

describe('the stream', () => {
  it('needs a login', async () => {
    expect((await fetch(`${url}/events`)).status).toBe(401)
  })

  it('is one of server-sent events, which nothing on the way keeps back', async () => {
    const { response } = await listen(mira)
    expect(response.status).toBe(200)
    expect(Object.fromEntries(response.headers)).toMatchObject({
      'content-type': 'text/event-stream',
      'cache-control': 'no-store',
      'x-accel-buffering': 'no',
    })
  })

  it('ends at the logout, and only that of this user', async () => {
    const [page, other] = [await listen(mira), await listen(jonas)]
    await send(mira, 'POST', 'logout')
    await over(page)
    expect(other.isOver).toBe(false)
    expect((await fetch(`${url}/events`, { headers: { cookie: mira.cookie } })).status).toBe(401)
  })

  it('ends with the account', async () => {
    const page = await listen(mira)
    await deleteUser(db, mira.id)
    await over(page)
  })

  it('ends with a new password', async () => {
    const page = await listen(mira)
    await send(mira, 'PUT', 'me/password', { currentPassword: 'old password', newPassword: 'new password' })
    await over(page)
    const next = await listen(mira)
    expect(next.response.status).toBe(200)
    const { token } = (await createResetLink(db, mira.id))!
    await useResetLink(db, token, 'another password')
    await over(next)
  })

  it('ends when the login has expired', async () => {
    const page = await listen(mira)
    await db.update(sessions).set({ expiresAt: sql`now()` })
    await deleteExpiredSessions(db)
    await over(page)
  })

  it('ends for the oldest page if there are too many', async () => {
    const pages = []
    for (let i = 0; i < 11; i++) pages.push(await listen(mira))
    await over(pages[0]!)
    expect(pages.slice(1).some(({ isOver }) => isOver)).toBe(false)
    tell(db, mira.id)
    await arrive()
    expect(pages.map(({ heard }) => heard.length)).toEqual([0, ...Array(10).fill(1)])
  })

  it('sends something every 25 seconds, so that nothing on the way ends it', () => {
    vi.useFakeTimers()
    const write = vi.fn()
    const response = Object.assign(new EventEmitter(), { writeHead: vi.fn(), write, end: vi.fn() })
    openStream(1, response as never)
    write.mockClear()
    vi.advanceTimersByTime(50_000)
    expect(write.mock.calls).toEqual([[':\n\n'], [':\n\n']])
    response.emit('close')
    vi.advanceTimersByTime(50_000)
    tell(db, 1)
    expect(write).toHaveBeenCalledTimes(2)
    vi.useRealTimers()
  })

  it('ends when the app stops, which does not wait for it', async () => {
    const page = await listen(mira)
    const closed = new Promise((resolve) => server.close(resolve))
    endAllStreams()
    await over(page)
    await closed
  })
})

describe('telling', () => {
  it('waits until everything is saved, and tells each user once', async () => {
    const page = await listen(mira)
    await telling(db, async (tx) => {
      tell(tx, mira.id, 'loans')
      tell(tx, mira.id, 'news')
      await arrive()
      expect(page.heard).toEqual([])
    })
    await arrive()
    expect(page.heard).toEqual(['loans'])
  })

  it('says nothing if it could not be saved', async () => {
    const page = await listen(mira)
    const failing = telling(db, async (tx) => {
      tell(tx, mira.id)
      throw new Error('Not saved')
    })
    await expect(failing).rejects.toThrow('Not saved')
    await arrive()
    expect(page.heard).toEqual([])
  })
})

describe('the open pages hear', () => {
  it('about friend requests, but nobody else does', async () => {
    const [page, phone, asking, other] = [await listen(mira), await listen(mira), await listen(jonas), await listen(leni)]
    const { code } = (await send(mira, 'GET', 'friends')).body
    await send(jonas, 'POST', 'friends/requests', { code })
    await arrive()
    expect([page.heard, phone.heard, asking.heard, other.heard]).toEqual([['news'], ['news'], [], []])
    expect((await send(mira, 'GET', 'notifications/count')).body).toEqual({ count: 1, latestLoan: 0 })

    const [{ id }] = (await send(mira, 'GET', 'notifications')).body
    await send(mira, 'POST', 'notifications/seen', { ids: [id] })
    // Nothing is new anymore.
    await send(mira, 'POST', 'notifications/seen', { ids: [id] })
    await arrive()
    expect(phone.heard).toEqual(['news', 'news'])

    await send(mira, 'POST', `friends/requests/${jonas.id}/accept`)
    await arrive()
    expect(asking.heard).toEqual(['news'])
    expect(phone.heard).toHaveLength(3)
    await send(mira, 'DELETE', `friends/${jonas.id}`)
    await arrive()
    expect(asking.heard).toEqual(['news', 'news'])
    expect(other.heard).toEqual([])
  })

  it('when a request to borrow a book arrives and is taken back', async () => {
    await makeFriends(mira, jonas)
    const book = await addBook(mira)
    const page = await listen(mira)
    await send(jonas, 'PUT', `borrowing/books/${book}`)
    await send(jonas, 'DELETE', `borrowing/books/${book}`)
    await send(jonas, 'DELETE', `borrowing/books/${book}`)
    await arrive()
    expect(page.heard).toEqual(['news', 'news'])
  })

  it('when a book is lent and given back, for both and for everybody who has asked', async () => {
    await makeFriends(mira, jonas)
    await makeFriends(mira, leni)
    const book = await addBook(mira)
    const [request] = await db
      .insert(borrowRequests)
      .values([jonas, leni].map(({ id }) => ({ bookId: book, userId: id })))
      .returning()
    const [owner, borrower, other] = [await listen(mira), await listen(jonas), await listen(leni)]
    await send(mira, 'POST', `borrowing/requests/${request!.id}/accept`)
    await arrive()
    expect([owner.heard, borrower.heard, other.heard]).toEqual([['loans'], ['loans'], ['loans']])
    await send(jonas, 'POST', `borrowing/books/${book}/return`, { borrower: jonas.id })
    await arrive()
    expect([owner.heard, borrower.heard, other.heard]).toEqual([['loans', 'loans'], ['loans', 'loans'], ['loans']])
    const { latestLoan } = (await send(mira, 'GET', 'notifications/count')).body
    expect(latestLoan).toBe((await send(mira, 'GET', 'notifications')).body[0].id)
  })

  it('when the account of the other one is deleted', async () => {
    await makeFriends(mira, leni)
    const book = await addBook(mira)
    await db.insert(loans).values({ bookId: book, borrowerId: jonas.id })
    const [borrower, friend] = [await listen(jonas), await listen(leni)]
    await deleteUser(db, mira.id)
    await arrive()
    expect([borrower.heard, friend.heard]).toEqual([['loans'], ['news']])
  })
})
