import type { Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterEach, beforeAll, beforeEach, expect, it } from 'vitest'
import { createApp } from './app.ts'
import { createCaptcha } from './captcha.ts'
import type { Database } from './database.ts'
import { deleteUser } from './deleteUser.ts'
import { books, friendships, loans, topBooks, users } from './schema.ts'
import { createSession } from './sessions.ts'
import { createTestDatabase } from './testDatabase.ts'

let db: Database
let server: Server
let url: string
let mira: { id: number; cookie: string }
/** A friend of Mira. */
let jonas: typeof mira
/** Not a friend of Mira. */
let leni: typeof mira
/** Six books of Mira. */
let own: number[]
/** Belongs to Jonas, and Mira has borrowed it. */
let borrowed: number

async function createUser(username: string) {
  const [user] = await db.insert(users).values({ username, passwordHash: 'x' }).returning()
  return { id: user!.id, cookie: `shelved_session=${await createSession(db, user!.id)}` }
}

async function createBooks(ownerId: number, count: number) {
  const look = { spineColor: '#A31C0E', textColor: '#FFFFFF', height: 140 }
  const details = { title: 'Momo', author: 'Michael Ende', owned: true, timesRead: 0, comment: '' }
  const list = Array.from({ length: count }, () => ({ ownerId, ...details, ...look }))
  return (await db.insert(books).values(list).returning()).map(({ id }) => id)
}

beforeAll(async () => {
  db = await createTestDatabase()
})
beforeEach(async () => {
  await db.delete(users)
  mira = await createUser('Mira')
  jonas = await createUser('Jonas')
  leni = await createUser('Leni')
  await db.insert(friendships).values({ firstId: mira.id, secondId: jonas.id })
  own = await createBooks(mira.id, 6)
  borrowed = (await createBooks(jonas.id, 1))[0]!
  await db.insert(loans).values({ bookId: borrowed, borrowerId: mira.id })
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

async function send(who: typeof mira, method: string, path: string, body?: unknown) {
  const response = await fetch(`${url}/${path}`, {
    method,
    headers: { 'content-type': 'application/json', origin: new URL(url).origin, cookie: who.cookie },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  return { status: response.status, body: response.status === 204 ? null : ((await response.json()) as any) }
}
const save = async (who: typeof mira, ids: unknown) => (await send(who, 'PUT', 'books/top', ids)).status
const listOf = async (who: typeof mira) => (await send(who, 'GET', 'books')).body.topBooks

it('keeps the favorite books in their order, for the user and their friends', async () => {
  expect(await listOf(mira)).toEqual([])
  const list = [own[4], own[0], borrowed, own[2], own[1]]
  expect(await save(mira, list)).toBe(204)
  expect(await listOf(mira)).toEqual(list)
  expect((await send(jonas, 'GET', `shelves/${mira.id}`)).body.topBooks).toEqual(list)
  expect(await listOf(jonas)).toEqual([])

  expect(await save(mira, [own[0], own[4]])).toBe(204)
  expect(await listOf(mira)).toEqual([own[0], own[4]])
  expect(await save(mira, [])).toBe(204)
  expect(await listOf(mira)).toEqual([])
})

it('says nothing about them to anybody else', async () => {
  await save(mira, [own[0]])
  const { status, body } = await send(leni, 'GET', `shelves/${mira.id}`)
  expect([status, Object.keys(body)]).toEqual([404, ['errors']])
  expect((await send({ id: 0, cookie: '' }, 'PUT', 'books/top', [])).status).toBe(401)
})

it('takes at most five books of the own shelf, and none twice', async () => {
  await save(mira, [own[0]])
  for (const wrong of [own, [own[1], own[1]], ['1'], [0], [null], {}, { ids: own }]) {
    expect(await save(mira, wrong), JSON.stringify(wrong)).toBe(400)
  }
  const { status, body } = await send(jonas, 'PUT', 'books/top', [borrowed, own[1]])
  expect(status).toBe(409)
  expect(body.errors.form).toMatch(/^One of these books is no longer on your shelf\./)
  expect(await save(mira, [own[1], 2 ** 31 - 1])).toBe(409)
  expect(await listOf(mira)).toEqual([own[0]])
  expect(await listOf(jonas)).toEqual([])
})

it('forgets a book that is deleted, and the others move up', async () => {
  await save(mira, own.slice(0, 3))
  expect((await send(mira, 'DELETE', `books/${own[1]}`)).status).toBe(204)
  expect(await listOf(mira)).toEqual([own[0], own[2]])
})

it('keeps a lent book for its owner, and forgets it for the borrower when it is given back', async () => {
  await save(jonas, [borrowed])
  await save(mira, [borrowed, own[0]])
  expect(await listOf(jonas)).toEqual([borrowed])
  expect((await send(mira, 'POST', `borrowing/books/${borrowed}/return`, { borrower: mira.id })).status).toBe(200)
  expect(await listOf(mira)).toEqual([own[0]])
  expect(await listOf(jonas)).toEqual([borrowed])
  // Not even if the same book is borrowed again.
  await db.insert(loans).values({ bookId: borrowed, borrowerId: mira.id })
  expect(await listOf(mira)).toEqual([own[0]])
})

it('goes together with an account', async () => {
  await save(mira, [borrowed, own[0]])
  await deleteUser(db, jonas.id)
  expect(await listOf(mira)).toEqual([own[0]])
  await deleteUser(db, mira.id)
  expect(await db.$count(topBooks)).toBe(0)
})
