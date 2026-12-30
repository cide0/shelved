import type { Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { eq } from 'drizzle-orm'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Suggestion } from '../../shared/recommendations.ts'
import { createApp } from './app.ts'
import { createCaptcha } from './captcha.ts'
import { findColors, findCover, findGoogleCovers, findOpenLibraryCovers } from './covers.ts'
import type { Database } from './database.ts'
import { findAtGoogle } from './editions.ts'
import {
  findByMood,
  findDescription,
  findIds,
  findPopular,
  findSimilar,
  isTiny,
  loadBooks,
  ratingOf,
  searchIds,
  type Edition,
  type HardcoverBook,
} from './hardcover.ts'
import { books, borrowRequests, earnings, friendships, loans, topBooks, users, wishes } from './schema.ts'
import { createSession } from './sessions.ts'
import { createTestDatabase } from './testDatabase.ts'

// The outside services have tests of their own.
vi.mock('./covers.ts')
vi.mock('./hardcover.ts')
vi.mock('./editions.ts', async (load) => ({ ...(await load<typeof import('./editions.ts')>()), findAtGoogle: vi.fn() }))

/** What Hardcover knows: the ids of each title, what is similar to an id, and the books. */
let titles: Record<string, number[]>
let similar: Record<number, number[]>
let atHardcover: Record<number, HardcoverBook>

const edition = (title: string, isbn: string, cover: Edition['cover'] = null): Edition => ({ title, isbn, pages: 200, cover })
const known = (id: number, title: string, more: Partial<HardcoverBook> = {}) => {
  const editions = { en: [edition(title, `en${id}`)], de: [edition(`${title} (de)`, `de${id}`)] }
  atHardcover[id] = { id, title, author: 'Ann Leckie', series: null, rating: null, editions, ...more }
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
  vi.mocked(findIds).mockImplementation(async (books) => books.map(({ title }) => titles[title] ?? []))
  vi.mocked(findSimilar).mockImplementation(async (ids) => new Map(ids.map((id) => [id, similar[id] ?? []])))
  vi.mocked(loadBooks).mockImplementation(async (ids) => pick(atHardcover, ids))
  vi.mocked(searchIds).mockImplementation(async (books) => books.map(() => []))
  vi.mocked(ratingOf).mockReturnValue(null)
  vi.mocked(isTiny).mockImplementation((size) => size !== null && size.width < 200)
  vi.mocked(findOpenLibraryCovers).mockImplementation(async (isbns) => Object.fromEntries(isbns.map((isbn) => [isbn, `cover ${isbn}`])))
  vi.mocked(findGoogleCovers).mockResolvedValue({})
  vi.mocked(findColors).mockResolvedValue(null)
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
    const cover = { coverUrl: 'https://covers.openlibrary.org/b/id/1-L.jpg', isbn: '9783522202558', pages: 304, coverSize: { width: 330, height: 500 } }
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
    expect(books[2]).toEqual({
      title: 'Momo',
      author: 'Michael Ende',
      ...cover,
      googleId: null,
      colors: { spineColor: expect.any(String), textColor: expect.any(String) },
      rating: null,
      reason: 'In Jonas’s top 5',
      onShelf: { owner: jonas.id, book: momo },
    })
  })

  it('adds books with at least 4 stars when there are only a few favorites, but says nothing about the stars', async () => {
    const top = await addBook(jonas, 'Momo', { rating: 5 })
    await setTop(jonas, [top])
    await addBook(jonas, 'Emma', { rating: 4 })
    await addBook(jonas, 'Faust', { rating: 5, comment: 'Secret' })
    await addBook(jonas, 'Persuasion', { rating: 4.5 })
    await addBook(jonas, 'Dune', { rating: 3.5 })
    await addBook(jonas, 'It')
    const { books } = await fromFriends()
    expect(reasons(books)).toEqual([
      ['Momo', 'In Jonas’s top 5'],
      ['Faust', 'Loved by Jonas'],
      ['Persuasion', 'Loved by Jonas'],
      ['Emma', 'Loved by Jonas'],
    ])
    // That is only for the readers at Hardcover.
    expect(books.map(({ rating }: Suggestion) => rating)).toEqual([null, null, null, null])
    expect(JSON.stringify(books)).not.toMatch(/Secret/)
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

describe('the very book of a friend', () => {
  const only = async () => (await load('friends')).body.books[0] as Suggestion

  it('is one that can be borrowed, if any friend has one, and best of all from somebody who likes it', async () => {
    const lent = await addBook(jonas, 'Momo', { rating: 5 })
    await db.insert(loans).values({ bookId: lent, borrowerId: leni.id })
    expect((await only()).onShelf).toEqual({ owner: jonas.id, book: lent })

    const unowned = await addBook(anna, 'Momo', { rating: 4, owned: false })
    expect((await only()).onShelf).toEqual({ owner: jonas.id, book: lent })

    // Tom has it, but says nothing about it.
    const tom = await createUser('Tom')
    await db.insert(friendships).values({ firstId: mira.id, secondId: tom.id })
    const free = await addBook(tom, 'MOMO', { pages: 304 })
    expect(await only()).toMatchObject({ title: 'MOMO', pages: 304, onShelf: { owner: tom.id, book: free } })
    expect((await only()).reason).toBe('Loved by Jonas and Anna')

    await db.update(books).set({ owned: true }).where(eq(books.id, unowned))
    expect((await only()).onShelf).toEqual({ owner: anna.id, book: unowned })
  })

  it('is left out while the user has asked for it, also those of other friends', async () => {
    const asked = await addBook(jonas, 'Momo', { rating: 5 })
    await addBook(anna, 'Momo', { rating: 5 })
    await addBook(anna, 'Emma', { rating: 4 })
    const titlesNow = async () => (await load('friends')).body.books.map(({ title }: Suggestion) => title)
    await db.insert(borrowRequests).values({ bookId: asked, userId: leni.id })
    expect(await titlesNow()).toEqual(['Momo', 'Emma'])
    await db.insert(borrowRequests).values({ bookId: asked, userId: mira.id })
    expect(await titlesNow()).toEqual(['Emma'])
    await db.delete(borrowRequests)
    expect(await titlesNow()).toEqual(['Momo', 'Emma'])
  })

  it('can also be one that the friend has borrowed, and that the user can open there', async () => {
    const book = await addBook(leni, 'Momo')
    await db.insert(loans).values({ bookId: book, borrowerId: jonas.id, rating: 5 })
    const { onShelf } = await only()
    expect(onShelf).toEqual({ owner: jonas.id, book })
    const response = await fetch(`${url}/shelves/${onShelf!.owner}`, { headers: { cookie: mira.cookie } })
    expect(((await response.json()) as any).books.map(({ id }: { id: number }) => id)).toContain(book)
  })

  it('has the rating of the readers at Hardcover, but does not wait for it', async () => {
    await addBook(jonas, 'Momo', { rating: 5 })
    titles = { Momo: [7] }
    vi.mocked(ratingOf).mockImplementation(([id]) => (id === 7 ? { average: 4.3, count: 12 } : null))
    expect((await only()).rating).toEqual({ average: 4.3, count: 12 })
    vi.mocked(findIds).mockReturnValue(new Promise(() => {}))
    const start = Date.now()
    expect(await only()).toMatchObject({ title: 'Momo', rating: null })
    expect(Date.now() - start).toBeLessThan(4000)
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
    const series = { id: 5, volumes: [[30, 31], [32], [33], [34]] }
    known(32, 'Volume 2', { series })
    known(33, 'Volume 3', { series })
    known(34, 'Volume 4', { series })
    known(41, 'Other')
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
    vi.mocked(findOpenLibraryCovers).mockResolvedValue({ b: 'cover b' })
    vi.mocked(findGoogleCovers).mockResolvedValue({ en12: { url: 'google', googleId: 'abc' } })
    const { books } = await forYou()
    expect(books.map(({ isbn, coverUrl, googleId }: Suggestion) => [isbn, coverUrl, googleId])).toEqual([
      ['en12', 'google', 'abc'],
      ['b', 'cover b', null],
      ['en11', null, null],
    ])
    expect(findGoogleCovers).toHaveBeenCalledWith(['en11', 'en12'])
  })

  it('has the covers and ratings of Hardcover, but no very small covers if there are others', async () => {
    await addBook(mira, 'Momo', { timesRead: 1 })
    titles = { Momo: [1] }
    similar = { 1: [11, 12, 13, 14] }
    const cover = (url: string, width?: number) => ({ url, size: width ? { width, height: 500 } : null })
    const only = (...en: Edition[]) => ({ editions: { en, de: [] } })
    known(11, 'Sharp', { rating: { average: 4.2, count: 9 }, ...only(edition('a', 'a', cover('tiny', 98)), edition('b', 'b', cover('sharp', 300))) })
    known(12, 'Tiny', only(edition('c', 'c', cover('tiny', 98))))
    known(13, 'Unknown', only(edition('d', 'd', cover('unknown'))))
    known(14, 'Only tiny', only(edition('e', 'e', cover('tiny', 98))))
    vi.mocked(findOpenLibraryCovers).mockResolvedValue({ c: 'cover c' })
    const { books } = await forYou()
    expect(books.map(({ isbn, coverUrl, coverSize, rating }: Suggestion) => [isbn, coverUrl, coverSize?.width, rating])).toEqual([
      ['b', 'sharp', 300, { average: 4.2, count: 9 }],
      ['c', 'cover c', undefined, null],
      ['d', 'unknown', undefined, null],
      ['e', 'tiny', 98, null],
    ])
    expect(findOpenLibraryCovers).toHaveBeenCalledWith(['c', 'e'])
  })

  it('has the colors of the covers, and waits only a moment for them', async () => {
    await addBook(mira, 'Momo', { timesRead: 1 })
    titles = { Momo: [1] }
    similar = { 1: [11, 12, 13] }
    for (const id of [11, 12, 13]) known(id, `Book ${id}`)
    vi.mocked(findOpenLibraryCovers).mockResolvedValue({ en11: 'cover en11', en12: 'slow' })
    const red = { spineColor: '#BC2D2D', textColor: '#FFFFFF' }
    vi.mocked(findColors).mockImplementation((url) => (url === 'slow' ? new Promise(() => {}) : Promise.resolve(red)))
    const start = Date.now()
    const { books } = await forYou()
    expect(books.map(({ isbn, colors }: Suggestion) => [isbn, colors])).toEqual([['en11', red], ['en12', null], ['en13', null]])
    expect(Date.now() - start).toBeLessThan(4000)
    expect(findColors).toHaveBeenCalledTimes(2)
  })

  /** What the books are recommended for, only the names. */
  const sources = async () => (await forYou()).books.map(({ reason }: Suggestion) => /“(.*)”/.exec(reason!)![1])
  const range = (from: number, length = 100) => Array.from({ length }, (_, i) => from + i)

  it('goes around the books that the user has read, with the favorites first', async () => {
    await addBook(mira, 'Fine', { timesRead: 1 })
    await addBook(mira, 'Good', { timesRead: 1, rating: 4 })
    await addBook(mira, 'Loved', { timesRead: 1, rating: 5 })
    titles = { Fine: [1], Good: [2], Loved: [3] }
    // Many of the first ones are unknown to Hardcover, belong to one series or have no cover.
    similar = { 1: range(100), 2: range(300), 3: range(500) }
    range(500).forEach((id) => known(id, `Loved ${id}`))
    range(300).forEach((id) => known(id, `Good ${id}`, { series: id < 350 ? { id: 5, volumes: [] } : null }))
    range(140, 20).forEach((id) => known(id, `Fine ${id}`))
    vi.mocked(findOpenLibraryCovers).mockImplementation(async (isbns) =>
      Object.fromEntries(isbns.filter((isbn) => isbn !== 'en500').map((isbn) => [isbn, 'cover'])),
    )
    const order = ['Loved', 'Good', 'Fine']
    expect(await sources()).toEqual(range(0, 20).map((i) => order[i % 3]))
  })

  it('counts half stars in between, and nothing below 3 stars', async () => {
    const stars = { Fine: null, Bad: 2.5, Better: 3.5, Good: 4, Great: 4.5 }
    Object.entries(stars).forEach(([title], i) => {
      titles[title] = [i + 1]
      similar[i + 1] = [i + 11]
      known(i + 11, `Like ${title}`)
    })
    for (const [title, rating] of Object.entries(stars)) await addBook(mira, title, { timesRead: 1, rating })
    expect(await sources()).toEqual(['Great', 'Good', 'Better', 'Fine'])
  })

  it('gives a book that is similar to several to the one that has no other', async () => {
    await addBook(mira, 'Loved', { timesRead: 1, rating: 5 })
    await addBook(mira, 'Fine', { timesRead: 1 })
    titles = { Loved: [1], Fine: [2] }
    similar = { 1: [11, 12], 2: [11] }
    known(11, 'Of both')
    known(12, 'Of loved')
    expect(reasons((await forYou()).books)).toEqual([
      ['Of loved', 'Because you read “Loved”'],
      ['Of both', 'Because you read “Fine”'],
    ])
  })

  it('has a series because of every book that any of its volumes is similar to', async () => {
    await addBook(mira, 'Loved', { timesRead: 1, rating: 5 })
    await addBook(mira, 'Fine', { timesRead: 1 })
    titles = { Loved: [1], Fine: [2] }
    similar = { 1: [31, 12], 2: [32] }
    const series = { id: 5, volumes: [[31], [32]] }
    known(31, 'Volume 1', { series })
    known(32, 'Volume 2', { series })
    known(12, 'Of loved')
    expect(reasons((await forYou()).books)).toEqual([
      ['Of loved', 'Because you read “Loved”'],
      ['Volume 1', 'Because you read “Fine”'],
    ])
  })

  it('asks Google for the very small covers that are shown', async () => {
    await addBook(mira, 'Momo', { timesRead: 1 })
    titles = { Momo: [1] }
    similar = { 1: range(100, 25) }
    const cover = (url: string, width: number) => ({ url, size: { width, height: 500 } })
    for (const id of range(100, 25)) known(id, `Book ${id}`, { editions: { en: [edition('x', `en${id}`, cover('sharp', 300))], de: [] } })
    for (const id of [100, 101, 124]) known(id, `Book ${id}`, { editions: { en: [edition('x', `en${id}`, cover('tiny', 98))], de: [] } })
    vi.mocked(findOpenLibraryCovers).mockResolvedValue({})
    vi.mocked(findGoogleCovers).mockResolvedValue({ en100: { url: 'google', googleId: 'abc' } })
    const { books } = await forYou()
    expect(findGoogleCovers).toHaveBeenCalledWith(['en100', 'en101'])
    expect(books.slice(0, 3).map(({ coverUrl, coverSize, googleId }: Suggestion) => [coverUrl, coverSize?.width, googleId])).toEqual([
      ['google', undefined, 'abc'],
      ['tiny', 98, null],
      ['sharp', 300, null],
    ])
  })

  it('does not keep the server busy with a lot of books', async () => {
    const own = range(0, 300).map((i) => ({ title: `Own book ${i}`, author: 'Michael Ende', ownerId: mira.id }))
    await db.insert(books).values(own.map((book) => ({ ...book, ...look, owned: true, timesRead: 1, comment: '', height: 140 })))
    titles = Object.fromEntries(own.map(({ title }, i) => [title, [i + 1]]))
    similar = Object.fromEntries(own.map((_, i) => [i + 1, range(1000 + i, 100)]))
    // All of them have several titles that nobody has.
    const editions = (id: number) => ({ en: range(0, 3).map((i) => edition(`Title ${id} ${i}`, `${id}${i}`)), de: [] })
    for (const id of range(1000, 400)) known(id, `Title ${id}`, { editions: editions(id) })
    const start = performance.now()
    expect((await forYou()).books).toHaveLength(20)
    expect(performance.now() - start).toBeLessThan(700)
    // Only once for the candidates and once for the volumes that take their place.
    expect(vi.mocked(loadBooks).mock.calls.map(([ids]) => ids.length)).toEqual([200, 200])
  })

  it('counts a book that is on the shelf twice once, with its best rating', async () => {
    await addBook(mira, 'Twice', { timesRead: 1 })
    await addBook(mira, 'Twice', { timesRead: 1, rating: 5 })
    await addBook(mira, 'Zweimal', { timesRead: 1 })
    await addBook(mira, 'Other', { timesRead: 1, rating: 4 })
    titles = { Twice: [1], Zweimal: [9, 1], Other: [2] }
    similar = { 1: range(100), 2: range(300) }
    for (const id of [...range(100), ...range(300)]) known(id, `Book ${id}`)
    expect((await sources()).slice(0, 4)).toEqual(['Twice', 'Other', 'Twice', 'Other'])
  })

  it('looks for another entry of a book without similar ones, and uses the search if there is none', async () => {
    await addBook(mira, 'Duplicate', { timesRead: 1 })
    await addBook(mira, 'Written differently', { timesRead: 1 })
    titles = { Duplicate: [1, 2] }
    similar = { 2: [11], 3: [12, 3] }
    known(3, 'Itself')
    known(11, 'Dune')
    known(12, 'Emma')
    vi.mocked(searchIds).mockResolvedValueOnce([[3]])
    expect(reasons((await forYou()).books)).toEqual([
      ['Dune', 'Because you read “Duplicate”'],
      ['Emma', 'Because you read “Written differently”'],
    ])
    expect(vi.mocked(searchIds).mock.lastCall![0].map(({ title }) => title)).toEqual(['Written differently'])
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.mocked(searchIds).mockRejectedValueOnce(new Error('The limit of Hardcover is reached'))
    expect(await names()).toEqual(['Dune'])
    log.mockRestore()
  })

  it('has at most 20 books, and not only because of a single one', async () => {
    await addBook(mira, 'Loved', { timesRead: 1, rating: 5 })
    await addBook(mira, 'Fine', { timesRead: 1 })
    titles = { Loved: [1], Fine: [2] }
    similar = { 1: range(100), 2: range(300) }
    for (const id of [...range(100), ...range(300)]) known(id, `Book ${id}`)
    const { books } = await forYou()
    expect(books).toHaveLength(20)
    expect(books.filter(({ reason }: Suggestion) => reason!.includes('Fine')).length).toBe(10)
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
    const series = { id: 5, volumes: [[31], [32], [33]] }
    known(31, 'Volume 1', { series })
    known(32, 'Volume 2', { series })
    known(33, 'Volume 3', { series })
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

describe('the details of a book', () => {
  const noTexts = { summary: null, summaryId: null, previewId: null }
  const details = async (query: Record<string, string>) => load(`details?${new URLSearchParams(query)}`)
  const momo = { title: 'Momo', author: 'Michael Ende', isbn: '978-3-522-20255-8', googleId: '' }
  const cover = { url: 'cover', googleId: null, coverSize: { width: 300, height: 450 }, ...look }
  const atHardcover = { summary: [{ text: 'A girl' }], url: 'https://hardcover.app/books/momo' }

  beforeEach(() => {
    vi.mocked(findCover).mockResolvedValue(cover)
    vi.mocked(findAtGoogle).mockResolvedValue(noTexts)
    vi.mocked(findDescription).mockResolvedValue(atHardcover)
  })

  it('are the cover and the summary of Google', async () => {
    const atGoogle = { summary: [{ text: 'Time' }], summaryId: 'a', previewId: 'b' }
    vi.mocked(findAtGoogle).mockResolvedValue(atGoogle)
    const { status, body } = await details(momo)
    expect(status).toBe(200)
    expect(body).toEqual({ coverUrl: 'cover', coverSize: cover.coverSize, ...look, atGoogle, atHardcover: null })
    expect(findCover).toHaveBeenCalledWith('9783522202558', null)
    expect(findDescription).not.toHaveBeenCalled()
  })

  it('have the summary of Hardcover if Google has none', async () => {
    titles = { Momo: [3, 1] }
    expect((await details(momo)).body).toMatchObject({ atGoogle: noTexts, atHardcover })
    expect(findDescription).toHaveBeenCalledWith([3, 1])
  })

  it('are there as far as the services answer', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.mocked(findIds).mockRejectedValue(new Error('There is no token for Hardcover'))
    expect((await details(momo)).body).toMatchObject({ coverUrl: 'cover', atGoogle: noTexts, atHardcover: null })
    vi.mocked(findCover).mockRejectedValue(new Error('fetch failed'))
    vi.mocked(findAtGoogle).mockRejectedValue(new Error('fetch failed'))
    const nothing = { coverUrl: null, coverSize: null, atGoogle: noTexts, atHardcover: null }
    const first = await details(momo)
    expect(first).toMatchObject({ status: 200, body: nothing })
    expect(first.body.spineColor).toMatch(/^#[0-9A-F]{6}$/)
    // The same colors each time.
    expect(await details(momo)).toEqual(first)
    log.mockRestore()
  })

  it('need a login and a valid book', async () => {
    expect((await load('details?title=Momo&author=Ende', { id: 0, cookie: '' })).status).toBe(401)
    const wrong = [{ title: '' }, { author: ' ' }, { isbn: '123' }, { googleId: '../a' }, { title: 'x'.repeat(301) }]
    for (const part of wrong) expect((await details({ ...momo, ...part })).status).toBe(400)
    expect((await load('details?title=Momo&author=Ende&googleId=a&googleId=b')).status).toBe(400)
    expect(findCover).not.toHaveBeenCalled()
  })
})

describe('moods', () => {
  it('have books that are new to the user, in the same order', async () => {
    await addBook(mira, 'Der Vorleser')
    titles = { 'Der Vorleser': [11] }
    vi.mocked(findByMood).mockResolvedValue([13, 11, 12])
    known(11, 'The Reader')
    known(12, 'Dune')
    known(13, 'Emma')
    const { status, body } = await load('moods/funny')
    expect(status).toBe(200)
    expect(findByMood).toHaveBeenCalledWith('funny')
    expect(reasons(body.books)).toEqual([
      ['Emma', undefined],
      ['Dune', undefined],
    ])
  })

  it('are only those that exist, and say when Hardcover does not answer', async () => {
    expect((await load('moods/toString')).status).toBe(404)
    expect((await load('moods/fantasy')).status).toBe(404)
    expect(findByMood).not.toHaveBeenCalled()
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.mocked(findByMood).mockRejectedValue(new Error('The limit of Hardcover is reached'))
    expect((await load('moods/funny')).status).toBe(503)
    log.mockRestore()
  })
})
