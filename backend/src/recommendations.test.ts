import type { Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Suggestion } from '../../shared/recommendations.ts'
import { createApp } from './app.ts'
import { createCaptcha } from './captcha.ts'
import { findCovers, findGoogleCovers } from './covers.ts'
import type { Database } from './database.ts'
import { findIds, findPopular, findSimilar, findVolumes, loadBooks, type HardcoverBook } from './hardcover.ts'
import { books, earnings, friendships, loans, topBooks, users, wishes } from './schema.ts'
import { createSession } from './sessions.ts'
import { createTestDatabase } from './testDatabase.ts'

// The outside services have tests of their own.
vi.mock('./covers.ts')
vi.mock('./hardcover.ts')

/** What Hardcover knows: the ids of each title, what is similar to an id, the books and the volumes of each series. */
let titles: Record<string, number[]>
let similar: Record<number, number[]>
let atHardcover: Record<number, HardcoverBook>
let volumes: Record<number, number[][]>

const edition = (title: string, isbn: string) => ({ title, isbn, pages: 200 })
const known = (id: number, title: string, more: Partial<HardcoverBook> = {}) => {
  const editions = { en: [edition(title, `en${id}`)], de: [edition(`${title} (de)`, `de${id}`)] }
  atHardcover[id] = { id, title, author: 'Ann Leckie', series: null, editions, ...more }
}
const pick = <Value>(all: Record<number, Value>, ids: number[]) =>
  new Map(ids.flatMap((id) => (all[id] ? [[id, all[id]] as const] : [])))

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
  titles = {}
  similar = {}
  atHardcover = {}
  volumes = {}
  vi.mocked(findIds).mockImplementation(async (books) => books.map(({ title }) => titles[title] ?? []))
  vi.mocked(findSimilar).mockImplementation(async (ids) => new Map(ids.map((id) => [id, similar[id] ?? []])))
  vi.mocked(loadBooks).mockImplementation(async (ids) => pick(atHardcover, ids))
  vi.mocked(findVolumes).mockImplementation(async (ids) => pick(volumes, ids))
  vi.mocked(findCovers).mockImplementation(async (isbns) => Object.fromEntries(isbns.map((isbn) => [isbn, `cover ${isbn}`])))
  vi.mocked(findGoogleCovers).mockResolvedValue({})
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
  vi.clearAllMocks()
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

  it('also leaves out translations, but does not need Hardcover', async () => {
    await addBook(mira, 'The Reader')
    await addBook(jonas, 'Der Vorleser', { rating: 5 })
    await addBook(jonas, 'Emma', { rating: 5 })
    titles = { 'The Reader': [3], 'Der Vorleser': [8, 3], Emma: [4] }
    expect(reasons((await fromFriends()).books)).toEqual([['Emma', 'Loved by Jonas']])
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.mocked(findIds).mockRejectedValue(new Error('There is no token for Hardcover'))
    expect((await fromFriends()).books).toHaveLength(2)
    expect(log).toHaveBeenCalledWith('Translations could not be recognized: There is no token for Hardcover')
    log.mockRestore()
  })
})

describe('for you', () => {
  const forYou = async () => (await load('for-you')).body
  const names = async () => (await forYou()).books.map(({ title }: Suggestion) => title)

  it('needs a book that the user has read', async () => {
    await addBook(mira, 'Momo')
    expect(await forYou()).toEqual({ books: [], hasRead: false })
    expect(findIds).not.toHaveBeenCalled()
  })

  it('has books that are similar to them, and says to which', async () => {
    await addBook(mira, 'Momo', { timesRead: 1 })
    titles = { Momo: [1] }
    similar = { 1: [11, 12] }
    known(11, 'Dune')
    known(12, 'Emma')
    const { books, hasRead } = await forYou()
    expect(hasRead).toBe(true)
    expect(reasons(books)).toEqual([
      ['Dune', 'Because you read “Momo”'],
      ['Emma', 'Because you read “Momo”'],
    ])
    expect(books[0]).toMatchObject({ author: 'Ann Leckie', isbn: 'en11', pages: 200, googleId: null, coverUrl: 'cover en11' })
  })

  it('prefers what is similar to several of them or to a favorite, and leaves out what the user did not like', async () => {
    await addBook(mira, 'Fine', { timesRead: 1 })
    await addBook(mira, 'Loved', { timesRead: 1, rating: 5 })
    await addBook(mira, 'Bad', { timesRead: 1, rating: 2 })
    await addBook(mira, 'Unread', { rating: 5 })
    titles = { Fine: [1], Loved: [2], Bad: [3], Unread: [4] }
    similar = { 1: [11, 13], 2: [12, 13], 3: [14], 4: [15] }
    for (const [id, title] of [[11, 'Of fine'], [12, 'Of loved'], [13, 'Of both'], [14, 'Of bad'], [15, 'Of unread']] as const) known(id, title)
    expect(await names()).toEqual(['Of loved', 'Of both', 'Of fine'])
  })

  it('only has books that are new to the user, in any language', async () => {
    await addBook(mira, 'Momo', { timesRead: 1 })
    await addBook(mira, 'Der Vorleser')
    await db.insert(wishes).values({ ownerId: mira.id, title: 'Wished (de)', author: 'A. Leckie', ...look })
    titles = { Momo: [1], 'Der Vorleser': [20, 11] }
    similar = { 1: [1, 11, 12, 13, 14] }
    known(11, 'The Reader')
    known(12, 'Wished')
    known(13, 'New')
    known(14, 'NEW')
    expect(await names()).toEqual(['New'])
  })

  it('has one volume of each series, the first one that the user does not have', async () => {
    await addBook(mira, 'Momo', { timesRead: 1 })
    await addBook(mira, 'Volume 1')
    titles = { Momo: [1], 'Volume 1': [31] }
    similar = { 1: [34, 33, 41] }
    known(32, 'Volume 2', { series: 5 })
    known(33, 'Volume 3', { series: 5 })
    known(34, 'Volume 4', { series: 5 })
    known(41, 'Other')
    volumes = { 5: [[30, 31], [32], [33], [34]] }
    expect(await names()).toEqual(['Volume 2', 'Other'])
  })

  it('is in the language that the user has chosen, if there is such an edition', async () => {
    await addBook(mira, 'Momo', { timesRead: 1 })
    titles = { Momo: [1] }
    similar = { 1: [11, 12, 13] }
    known(11, 'Dune')
    known(12, 'Emma', { editions: { en: [edition('Emma', 'en12')], de: [] } })
    known(13, 'Nothing', { editions: { en: [], de: [] } })
    expect(await names()).toEqual(['Dune', 'Emma'])
    await db.update(users).set({ bookLanguage: 'de' })
    expect(await names()).toEqual(['Dune (de)', 'Emma'])
  })

  it('takes an edition with a cover, asks Google for the others, and has books without a cover at the end', async () => {
    await addBook(mira, 'Momo', { timesRead: 1 })
    titles = { Momo: [1] }
    similar = { 1: [11, 12, 13] }
    known(11, 'Plain')
    known(12, 'Google')
    known(13, 'Two', { editions: { en: [edition('Two', 'a'), edition('Two!', 'b')], de: [] } })
    vi.mocked(findCovers).mockResolvedValue({ b: 'cover b' })
    vi.mocked(findGoogleCovers).mockResolvedValue({ en12: { url: 'google', googleId: 'abc' } })
    const { books } = await forYou()
    expect(books.map(({ isbn, coverUrl, googleId }: Suggestion) => [isbn, coverUrl, googleId])).toEqual([
      ['en12', 'google', 'abc'],
      ['b', 'cover b', null],
      ['en11', null, null],
    ])
    expect(findGoogleCovers).toHaveBeenCalledWith(['en11', 'en12'])
  })

  it('has at most 20 books, and not only because of a single one', async () => {
    await addBook(mira, 'Loved', { timesRead: 1, rating: 5 })
    await addBook(mira, 'Fine', { timesRead: 1 })
    const range = (from: number) => Array.from({ length: 100 }, (_, i) => from + i)
    titles = { Loved: [1], Fine: [2] }
    similar = { 1: range(100), 2: range(300) }
    for (const id of [...range(100), ...range(300)]) known(id, `Book ${id}`)
    const { books } = await forYou()
    expect(books).toHaveLength(20)
    expect(books.filter(({ reason }: Suggestion) => reason!.includes('Fine')).length).toBeGreaterThan(3)
  })

  it('says when Hardcover does not answer, with the reason only in the log', async () => {
    await addBook(mira, 'Momo', { timesRead: 1 })
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.mocked(findIds).mockRejectedValue(new Error('The token for Hardcover is wrong or has expired'))
    const { status, body } = await load('for-you')
    expect(status).toBe(503)
    expect(body.errors.form).toContain('can’t be reached right now')
    expect(JSON.stringify(body)).not.toContain('token')
    expect(log).toHaveBeenCalledWith('Books could not be recommended: The token for Hardcover is wrong or has expired')
    log.mockRestore()
  })
})

describe('genres', () => {
  it('have popular books that are new to the user, one of each series', async () => {
    await addBook(mira, 'Volume 1', { timesRead: 1 })
    await addBook(mira, 'Der Vorleser')
    titles = { 'Volume 1': [31], 'Der Vorleser': [11] }
    vi.mocked(findPopular).mockResolvedValue([11, 31, 33, 12])
    known(11, 'The Reader')
    known(12, 'Dune')
    known(31, 'Volume 1', { series: 5 })
    known(32, 'Volume 2', { series: 5 })
    known(33, 'Volume 3', { series: 5 })
    volumes = { 5: [[31], [32], [33]] }
    const { status, body } = await load('genres/fantasy')
    expect(status).toBe(200)
    expect(findPopular).toHaveBeenCalledWith('fantasy')
    expect(reasons(body.books)).toEqual([
      ['Volume 2', undefined],
      ['Dune', undefined],
    ])
  })

  it('are only those that exist, and say when Hardcover does not answer', async () => {
    expect((await load('genres/toString')).status).toBe(404)
    expect(findPopular).not.toHaveBeenCalled()
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.mocked(findPopular).mockRejectedValue(new Error('The limit of Hardcover is reached'))
    expect((await load('genres/fantasy')).status).toBe(503)
    log.mockRestore()
  })
})
