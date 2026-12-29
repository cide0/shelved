import type { Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import type { Suggestion } from '../../shared/recommendations.ts'
import { createApp } from './app.ts'
import { createCaptcha } from './captcha.ts'
import type { Database } from './database.ts'
import { books, earnings, friendships, loans, topBooks, users, wishes } from './schema.ts'
import { createSession } from './sessions.ts'
import { createTestDatabase } from './testDatabase.ts'

let db: Database
let server: Server
let url: string
let mira: { id: number; cookie: string }
/** Both are friends of Mira. */
let jonas: typeof mira
let anna: typeof mira
/** Not a friend of Mira. */
let leni: typeof mira

async function createUser(username: string) {
  const [user] = await db.insert(users).values({ username, passwordHash: 'x' }).returning()
  return { id: user!.id, cookie: `shelved_session=${await createSession(db, user!.id)}` }
}

const look = { spineColor: '#A31C0E', textColor: '#FFFFFF' }
async function addBook({ id }: typeof mira, title: string, more: Partial<typeof books.$inferInsert> = {}) {
  const details = { title, author: 'Michael Ende', owned: true, timesRead: 0, comment: '', height: 140 }
  const [book] = await db.insert(books).values({ ownerId: id, ...details, ...look, ...more }).returning()
  return book!.id
}
const setTop = ({ id }: typeof mira, ids: number[]) =>
  db.insert(topBooks).values(ids.map((bookId, position) => ({ userId: id, bookId, position })))

beforeAll(async () => {
  db = await createTestDatabase()
})
beforeEach(async () => {
  await db.delete(users)
  mira = await createUser('Mira')
  jonas = await createUser('Jonas')
  anna = await createUser('Anna')
  leni = await createUser('Leni')
  await db.insert(friendships).values([jonas, anna].map(({ id }) => ({ firstId: mira.id, secondId: id })))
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

async function load(path: string, { cookie } = mira) {
  const response = await fetch(`${url}/recommendations/${path}`, { headers: { cookie } })
  return { status: response.status, body: (await response.json()) as any }
}
const reasons = (books: Suggestion[]) => books.map(({ title, reason }) => [title, reason])

describe('from friends', () => {
  const fromFriends = async () => (await load('friends')).body

  it('needs a login and friends', async () => {
    expect((await load('friends', { id: 0, cookie: '' })).status).toBe(401)
    expect(await fromFriends()).toEqual({ books: [], hasFriends: true })
    expect((await load('friends', leni)).body).toEqual({ books: [], hasFriends: false })
  })

  it('shows their favorite books, and those of several friends first', async () => {
    const cover = { coverUrl: 'https://covers.openlibrary.org/b/id/1-L.jpg', isbn: '9783522202558', pages: 304 }
    const [momo, emma, faust] = [
      await addBook(jonas, 'Momo', cover),
      await addBook(jonas, 'Emma'),
      await addBook(jonas, 'Faust'),
    ]
    await setTop(jonas, [momo, emma, faust])
    await setTop(anna, [await addBook(anna, 'Dune'), await addBook(anna, 'FAUST: Roman')])
    await addBook(leni, 'It', { rating: 5 })
    const { books } = await fromFriends()
    expect(reasons(books)).toEqual([
      ['FAUST: Roman', 'In the top 5 of Anna and Jonas'],
      ['Dune', 'In Anna’s top 5'],
      ['Momo', 'In Jonas’s top 5'],
      ['Emma', 'In Jonas’s top 5'],
    ])
    expect(books[2]).toEqual({ title: 'Momo', author: 'Michael Ende', ...cover, googleId: null, reason: 'In Jonas’s top 5' })
  })

  it('adds books with 4 or 5 stars when there are only a few favorites, but says nothing about the stars', async () => {
    const top = await addBook(jonas, 'Momo', { rating: 5 })
    await setTop(jonas, [top])
    await addBook(jonas, 'Emma', { rating: 4 })
    await addBook(jonas, 'Faust', { rating: 5, comment: 'Secret' })
    await addBook(jonas, 'Dune', { rating: 3 })
    await addBook(jonas, 'It')
    const { books } = await fromFriends()
    expect(reasons(books)).toEqual([
      ['Momo', 'In Jonas’s top 5'],
      ['Faust', 'Loved by Jonas'],
      ['Emma', 'Loved by Jonas'],
    ])
    expect(JSON.stringify(books)).not.toMatch(/rating|Secret/)
  })

  it('leaves these out when there are enough favorites, and never shows more than 20 books', async () => {
    for (const friend of [jonas, anna]) {
      const ids = []
      for (let i = 0; i < 5; i++) ids.push(await addBook(friend, `Top ${friend.id} ${i}`))
      await setTop(friend, ids)
    }
    await addBook(jonas, 'Emma', { rating: 5 })
    expect((await fromFriends()).books).toHaveLength(10)

    await db.delete(topBooks)
    for (let i = 0; i < 25; i++) await addBook(anna, `Rated ${i}`, { rating: 5 })
    expect((await fromFriends()).books).toHaveLength(20)
  })

  it('only has books that are new to the user, whatever edition they have', async () => {
    const lent = await addBook(jonas, 'Borrowed', { rating: 5 })
    await db.insert(loans).values({ bookId: lent, borrowerId: mira.id })
    for (const title of ['On the shelf', 'Wished', 'Read before', 'New']) await addBook(jonas, title, { rating: 5 })
    await addBook(jonas, 'Another title', { rating: 5, isbn: '9783522202558' })
    await addBook(mira, 'ON THE SHELF: Roman')
    await addBook(mira, 'Same number', { isbn: '9783522202558' })
    await db.insert(wishes).values({ ownerId: mira.id, title: 'Wished', author: 'Michael Ende', ...look })
    const read = { title: 'Read before', author: 'M. Ende', bookId: 999 }
    await db.insert(earnings).values({ userId: mira.id, action: 'read', ...read })
    expect(reasons((await fromFriends()).books)).toEqual([['New', 'Loved by Jonas']])
  })
})
