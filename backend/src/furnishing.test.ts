import type { Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { eq } from 'drizzle-orm'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { maxBooks } from '../../shared/books.ts'
import { createApp } from './app.ts'
import { createCaptcha } from './captcha.ts'
import type { Database } from './database.ts'
import { books, friendships, users } from './schema.ts'
import { createSession } from './sessions.ts'
import { createTestDatabase } from './testDatabase.ts'

// The outside services have tests of their own.
vi.mock('./covers.ts')

let db: Database
let server: Server
let url: string
let mira: { id: number; cookie: string }
let jonas: typeof mira

async function createUser(username: string, coins: number) {
  const [user] = await db.insert(users).values({ username, passwordHash: 'x', coins }).returning()
  return { id: user!.id, cookie: `shelved_session=${await createSession(db, user!.id)}` }
}

beforeAll(async () => {
  db = await createTestDatabase()
})
beforeEach(async () => {
  await db.delete(users)
  mira = await createUser('Mira', 10_000)
  jonas = await createUser('Jonas', 0)
  await db.insert(friendships).values({ firstId: mira.id, secondId: jonas.id })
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

async function send(who: typeof mira, method: string, path: string, fields?: unknown) {
  const response = await fetch(`${url}/${path}`, {
    method,
    headers: { 'content-type': 'application/json', origin: new URL(url).origin, cookie: who.cookie },
    body: fields === undefined ? undefined : JSON.stringify(fields),
  })
  return { status: response.status, body: response.status === 204 ? null : ((await response.json()) as any) }
}
const plain = { type: 'oak', color: '#4FA3FF', sections: 0, owned: [] }
const shelfOf = async (who: typeof mira) => (await send(who, 'GET', 'shelf')).body
const coinsOf = async (who: typeof mira) => (await db.select().from(users).where(eq(users.id, who.id)))[0]!.coins
const poor = { status: 409, body: { errors: { form: 'You don’t have enough coins.' } } }

const details = {
  title: 'Momo', author: 'Michael Ende', height: 140, owned: true, timesRead: 0, comment: '', spineColor: '#7A5BD0', textColor: '#FFFFFF',
}
const fill = (who: typeof mira, count: number) =>
  db.insert(books).values(Array.from({ length: count }, () => ({ ...details, ownerId: who.id }))).returning()

it('is an oak shelf without more sections at the start', async () => {
  expect(await shelfOf(mira)).toEqual(plain)
  expect((await send(mira, 'GET', 'books')).body).toEqual({ books: [], shelf: plain })
})

describe('more shelf space', () => {
  it('can be bought again and again, as long as there are enough coins', async () => {
    for (const sections of [1, 2, 3, 4, 5]) {
      const shelf = { ...plain, sections }
      expect(await send(mira, 'POST', 'shelf/sections')).toEqual({ status: 200, body: { coins: 10_000 - 2000 * sections, shelf } })
    }
    expect(await send(mira, 'POST', 'shelf/sections')).toEqual(poor)
    expect(await shelfOf(mira)).toMatchObject({ sections: 5 })
    expect(await shelfOf(jonas)).toEqual(plain)
  })

  it('has room for 25 more books each', async () => {
    const add = () => send(mira, 'POST', 'books', { title: 'Emma', author: 'Jane Austen', owned: true, timesRead: 0 })
    await fill(mira, maxBooks(0))
    expect((await add()).status).toBe(409)
    await send(mira, 'POST', 'shelf/sections')
    await fill(mira, 24)
    expect((await add()).status).toBe(201)
    expect((await add()).status).toBe(409)
    expect(await db.$count(books)).toBe(75)
  })

  it('counts for what its owner borrows, and not for who borrows from them', async () => {
    const [book] = await fill(mira, 1)
    await fill(jonas, maxBooks(0))
    await send(mira, 'POST', 'shelf/sections')
    expect((await send(jonas, 'GET', `shelves/${mira.id}`)).body.borrowing.isShelfFull).toBe(true)
    expect((await send(jonas, 'PUT', `borrowing/books/${book!.id}`)).status).toBe(409)
    await db.update(users).set({ sections: 1 }).where(eq(users.id, jonas.id))
    expect((await send(jonas, 'GET', `shelves/${mira.id}`)).body.borrowing.isShelfFull).toBe(false)
    expect((await send(jonas, 'PUT', `borrowing/books/${book!.id}`)).status).toBe(204)
  })

  it('takes books only in the compartments that are there', async () => {
    const [book] = await fill(mira, 1)
    const move = async (x: number, y = 121) => (await send(mira, 'PUT', 'books/poses', [{ id: book!.id, x, y, angle: 0 }])).status
    for (const x of [1200, 1080, 43, -500, 1e300]) expect(await move(x)).toBe(400)
    await send(mira, 'POST', 'shelf/sections')
    for (const x of [44, 1056, 1104, 1606]) expect(await move(x)).toBe(204)
    // In the post between the parts, behind the end, and in a board.
    for (const x of [1057, 1080, 1103, 1607, 1700]) expect(await move(x)).toBe(400)
    expect(await move(1200, 200)).toBe(400)
    expect((await send(mira, 'GET', 'books')).body.books[0].pose).toEqual({ x: 1606, y: 121, angle: 0 })
  })
})

describe('the types', () => {
  it('are in use as soon as they are bought, and cost nothing the second time', async () => {
    const dark = { ...plain, type: 'dark', owned: ['dark'] }
    expect(await send(mira, 'POST', 'shelf/types', { type: 'dark' })).toEqual({ status: 200, body: { coins: 8000, shelf: dark } })
    await send(mira, 'PUT', 'shelf/type', { type: 'oak' })
    expect(await send(mira, 'POST', 'shelf/types', { type: 'dark' })).toEqual({ status: 200, body: { coins: 8000, shelf: dark } })
    const both = { ...plain, type: 'plastic', owned: ['dark', 'plastic'] }
    expect(await send(mira, 'POST', 'shelf/types', { type: 'plastic' })).toEqual({ status: 200, body: { coins: 5000, shelf: both } })
  })

  it('can be changed for free, but only to one that the user has', async () => {
    expect((await send(mira, 'PUT', 'shelf/type', { type: 'dark' })).status).toBe(409)
    await send(mira, 'POST', 'shelf/types', { type: 'dark' })
    for (const type of ['oak', 'dark', 'oak']) {
      expect(await send(mira, 'PUT', 'shelf/type', { type })).toEqual({ status: 200, body: { ...plain, type, owned: ['dark'] } })
    }
    expect((await send(mira, 'PUT', 'shelf/type', { type: 'plastic' })).status).toBe(409)
    expect(await coinsOf(mira)).toBe(8000)
  })

  it('need enough coins', async () => {
    for (const type of ['dark', 'plastic']) expect(await send(jonas, 'POST', 'shelf/types', { type })).toEqual(poor)
    expect(await shelfOf(jonas)).toEqual(plain)
  })

  it.each([undefined, {}, { type: 'oak' }, { type: 'gold' }, { type: ['dark'] }, { type: null }])('can’t be bought with %o', async (fields) => {
    expect((await send(mira, 'POST', 'shelf/types', fields)).status).toBe(400)
    expect(await coinsOf(mira)).toBe(10_000)
  })
})

describe('the color', () => {
  it('belongs to the plastic shelf and stays while another one is in use', async () => {
    expect((await send(mira, 'PUT', 'shelf/color', { color: '#112233' })).status).toBe(409)
    await send(mira, 'POST', 'shelf/types', { type: 'plastic' })
    expect((await send(mira, 'PUT', 'shelf/color', { color: '#aabbcc' })).body).toMatchObject({ type: 'plastic', color: '#AABBCC' })
    await send(mira, 'PUT', 'shelf/type', { type: 'oak' })
    expect(await shelfOf(mira)).toMatchObject({ type: 'oak', color: '#AABBCC' })
  })

  it.each([undefined, 'red', '#fff', '#1234567', '#12345G', 'url(x)', '#112233;', 112233, ['#112233']])('is refused as %o', async (color) => {
    await send(mira, 'POST', 'shelf/types', { type: 'plastic' })
    expect((await send(mira, 'PUT', 'shelf/color', { color })).status).toBe(400)
    expect(await shelfOf(mira)).toMatchObject({ color: '#4FA3FF' })
  })
})

it('shows a visitor how the shelf looks, but not what else its owner has', async () => {
  await send(mira, 'POST', 'shelf/types', { type: 'dark' })
  await send(mira, 'POST', 'shelf/types', { type: 'plastic' })
  await send(mira, 'POST', 'shelf/sections')
  const { body } = await send(jonas, 'GET', `shelves/${mira.id}`)
  expect(body.shelf).toEqual({ type: 'plastic', color: '#4FA3FF', sections: 1 })
  expect(body.owner).toEqual({ id: mira.id, username: 'Mira', picture: null })
})
