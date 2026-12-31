import type { Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { eq } from 'drizzle-orm'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { maxBooks, type Book, type SearchResult } from '../../shared/books.ts'
import { plainShelf } from '../../shared/shelf.ts'
import { createApp } from './app.ts'
import { createCaptcha } from './captcha.ts'
import { findCover, findCovers } from './covers.ts'
import type { Database } from './database.ts'
import { findAtGoogle } from './editions.ts'
import { books, users } from './schema.ts'
import { searchBooks } from './search.ts'
import { createSession } from './sessions.ts'
import { createTestDatabase } from './testDatabase.ts'

// The outside services have tests of their own.
vi.mock('./covers.ts')
vi.mock('./editions.ts')
vi.mock('./search.ts')

let db: Database
let server: Server
let url: string
let mira: { id: number; cookie: string }

async function createUser(username: string) {
  const [user] = await db.insert(users).values({ username, passwordHash: 'x' }).returning()
  return { id: user!.id, cookie: `shelved_session=${await createSession(db, user!.id)}` }
}

beforeAll(async () => {
  db = await createTestDatabase()
})
beforeEach(async () => {
  await db.delete(users)
  mira = await createUser('Mira')
  const app = createApp({ db, captcha: createCaptcha() })
  await new Promise<void>((resolve) => {
    server = app.listen(0, '127.0.0.1', () => resolve())
  })
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/books`
  vi.mocked(findCover).mockResolvedValue(undefined)
  vi.mocked(findCovers).mockResolvedValue({})
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => {
  vi.clearAllMocks()
  server.closeAllConnections()
  server.close()
})

const get = async (path: string, cookie = mira.cookie) => {
  const response = await fetch(url + path, { headers: { cookie } })
  return { status: response.status, body: (await response.json()) as any }
}

const form = {
  title: 'Momo',
  author: 'Michael Ende',
  isbn: '978-3-522-20210-7',
  pages: '304',
  googleId: null,
  owned: true,
  timesRead: 2,
  rating: 5,
  comment: 'Every year.',
}
const cover = {
  url: 'https://covers.openlibrary.org/b/id/1-L.jpg',
  googleId: null,
  coverSize: { width: 330, height: 500 },
  spineColor: '#A31C0E',
  textColor: '#FFFFFF',
}

async function add(fields: object = {}, cookie = mira.cookie) {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: new URL(url).origin, cookie },
    body: JSON.stringify({ ...form, ...fields }),
  })
  return { status: response.status, body: (await response.json()) as any }
}

describe('adding a book', () => {
  it('saves everything with the cover that the backend found', async () => {
    vi.mocked(findCover).mockResolvedValue(cover)
    const { status, body } = await add()
    expect(status).toBe(201)
    expect(body).toEqual({
      id: expect.any(Number),
      title: 'Momo',
      author: 'Michael Ende',
      isbn: '9783522202107',
      pages: 304,
      coverUrl: cover.url,
      coverSize: cover.coverSize,
      googleId: null,
      spineColor: '#A31C0E',
      textColor: '#FFFFFF',
      // 92 * 500 / 330
      height: 139,
      pose: null,
      owned: true,
      reading: null,
      timesRead: 2,
      rating: 5,
      comment: 'Every year.',
      page: 0,
      bookmark: 'classic',
    })
    expect(findCover).toHaveBeenCalledWith('9783522202107', null)
    expect((await get('')).body.books).toEqual([body])
    const [saved] = await db.select().from(books)
    expect(saved).toMatchObject({ ownerId: mira.id, addedAt: expect.any(Date) })
  })

  it('needs only a title and an author', async () => {
    const { status, body } = await add({ isbn: '', pages: ' ', rating: null, timesRead: 0, comment: '', owned: false })
    expect(status).toBe(201)
    expect(body).toMatchObject({ isbn: null, pages: null, rating: null, timesRead: 0, comment: '', owned: false })
  })

  it('chooses a plain color and a random height without a cover', async () => {
    const added: Book[] = []
    for (let i = 0; i < 40; i++) added.push((await add()).body)
    expect(added.every(({ coverUrl }) => coverUrl === null)).toBe(true)
    expect(new Set(added.map(({ spineColor }) => spineColor)).size).toBeGreaterThan(2)
    const heights = added.map(({ height }) => height)
    expect(new Set(heights).size).toBeGreaterThan(10)
    expect(Math.min(...heights)).toBeGreaterThanOrEqual(110)
    expect(Math.max(...heights)).toBeLessThanOrEqual(152)
  })

  it('takes no cover, color, height or owner from the browser', async () => {
    const other = await createUser('Jonas')
    const { body } = await add({
      coverUrl: 'https://evil.example/x.jpg',
      spineColor: 'red;}',
      height: 9000,
      ownerId: other.id,
      id: 77,
    })
    expect(body.coverUrl).toBeNull()
    expect(body.spineColor).toMatch(/^#[0-9A-F]{6}$/)
    expect(body.height).toBeLessThan(153)
    expect((await get('', other.cookie)).body.books).toEqual([])
    expect((await get('')).body.books).toHaveLength(1)
  })

  it('keeps the link to Google Books when the details or the cover come from there', async () => {
    expect((await add({ googleId: '-Ff2DwAAQBAJ' })).body.googleId).toBe('-Ff2DwAAQBAJ')
    vi.mocked(findCover).mockResolvedValue({ ...cover, googleId: 'XvApAQAAMAAJ' })
    expect((await add()).body.googleId).toBe('XvApAQAAMAAJ')
    vi.mocked(findCover).mockClear()
    expect((await add({ googleId: '../../x?key=' })).status).toBe(400)
    expect(findCover).not.toHaveBeenCalled()
  })

  it('tidies up the texts', async () => {
    const { body } = await add({ title: '  Mo\u0000mo \n und ', author: ' Ende ', comment: '  One.\r\n\r\nTwo.\u0007 ' })
    expect(body).toMatchObject({ title: 'Momo und', author: 'Ende', comment: 'One.\n\nTwo.' })
  })

  it.each([
    ['title', ' ', 'Enter a title.'],
    ['title', '\u200b', 'Enter a title.'],
    ['title', 5, 'Enter a title.'],
    ['title', 'a'.repeat(301), 'Use at most 300 characters.'],
    ['author', '', 'Enter an author.'],
    ['author', 'a'.repeat(301), 'Use at most 300 characters.'],
    ['isbn', '978-3-522-20210-8', 'This is no valid ISBN. Check the digits.'],
    ['isbn', 'x', 'This is no valid ISBN. Check the digits.'],
    ['pages', '0', 'Use a number from 1 to 9999.'],
    ['pages', '10000', 'Use a number from 1 to 9999.'],
    ['pages', '12.5', 'Use a number from 1 to 9999.'],
    ['pages', '0x10', 'Use a number from 1 to 9999.'],
    ['pages', 'many', 'Use a number from 1 to 9999.'],
    ['comment', 'a'.repeat(501), 'Use at most 500 characters.'],
  ])('refuses the %s "%s"', async (field, value, error) => {
    expect(await add({ [field]: value })).toEqual({ status: 400, body: { errors: { [field]: error } } })
    expect(await db.$count(books)).toBe(0)
  })

  it.each([
    { timesRead: -1 },
    { timesRead: 100 },
    { timesRead: 1.5 },
    { timesRead: '2' },
    { rating: 0 },
    { reading: 'later' },
    { reading: true },
    { rating: 5.5 },
    { rating: 6 },
    { rating: 2.25 },
    { rating: '2.5' },
    { rating: -0.5 },
    { owned: 'yes' },
  ])('refuses %o, which the form never sends', async (fields) => {
    expect((await add(fields)).status).toBe(400)
    expect(await db.$count(books)).toBe(0)
  })

  it.each([0.5, 1, 3.5, 5])('takes a rating of %d', async (rating) => {
    const { status, body } = await add({ rating })
    expect([status, body.rating]).toEqual([201, rating])
    expect((await get('')).body.books[0].rating).toBe(rating)
    const changed = await send('PUT', body.id, { rating: 4.5 })
    expect([changed.status, changed.body.rating]).toEqual([200, 4.5])
  })

  it('names all problems at once', async () => {
    const { body } = await add({ title: '', author: '', pages: '-1' })
    expect(Object.keys(body.errors)).toEqual(['title', 'author', 'pages'])
  })
})

describe('a full shelf', () => {
  const fill = async (count: number) => {
    const { id: _id, ...book } = (await db.select().from(books))[0]!
    await db.insert(books).values(Array.from({ length: count - 1 }, () => book))
  }

  it('takes no more books, but the shelves of others do', async () => {
    const jonas = await createUser('Jonas')
    await add()
    await fill(maxBooks(plainShelf) - 1)
    expect((await add()).status).toBe(201)
    expect(await add()).toEqual({ status: 409, body: { errors: { form: 'Your shelf is full.' } } })
    expect((await get('')).body.books).toHaveLength(maxBooks(plainShelf))
    expect((await add({}, jonas.cookie)).status).toBe(201)
  })

  it('takes only one of two books for the last place', async () => {
    await add()
    await fill(maxBooks(plainShelf) - 1)
    const added = await Promise.all([add(), add(), add()])
    expect(added.map(({ status }) => status).sort()).toEqual([201, 409, 409])
    expect(await db.$count(books)).toBe(maxBooks(plainShelf))
  })
})

describe('the books of a user', () => {
  it('are in the order in which they were added, and only their own', async () => {
    const jonas = await createUser('Jonas')
    await add({ title: 'Momo' })
    await add({ title: 'Emma' }, jonas.cookie)
    await add({ title: 'Faust' })
    expect((await get('')).body.books.map(({ title }: Book) => title)).toEqual(['Momo', 'Faust'])
    expect((await get('', jonas.cookie)).body.books.map(({ title }: Book) => title)).toEqual(['Emma'])
  })

  it('are deleted together with the account', async () => {
    await add()
    await db.delete(users).where(eq(users.id, mira.id))
    expect(await db.$count(books)).toBe(0)
  })

  it('need a login', async () => {
    for (const path of ['', '/search?q=momo', '/cover?isbn=9783522202107', '/covers?isbns=9783522202107']) {
      expect((await get(path, '')).status).toBe(401)
    }
    expect((await add({}, '')).status).toBe(401)
    expect(searchBooks).not.toHaveBeenCalled()
  })
})

describe('moving books', () => {
  const pose = { x: 100.25, y: 136.5, angle: -12.123456789 }

  async function move(moved: unknown, cookie = mira.cookie) {
    const response = await fetch(`${url}/poses`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json', origin: new URL(url).origin, cookie },
      body: JSON.stringify(moved),
    })
    return response.status
  }
  const poses = async (cookie?: string) => (await get('', cookie)).body.books.map(({ pose }: Book) => pose)

  it('saves the places of several books at once, and leaves the others alone', async () => {
    const [one, two] = [(await add()).body.id, (await add()).body.id, (await add()).body.id]
    expect(await move([{ id: two, ...pose, x: 200 }, { id: one, ...pose, title: 'Emma' }])).toBe(204)
    expect(await poses()).toEqual([pose, { ...pose, x: 200 }, null])
    expect((await get('')).body.books[0].title).toBe('Momo')
  })

  it('leaves out what belongs to somebody else or no longer exists, and saves the rest', async () => {
    const jonas = await createUser('Jonas')
    const own = (await add()).body.id
    const other = (await add({}, jonas.cookie)).body.id
    expect(await move([{ id: own, ...pose }, { id: other, ...pose }, { id: 2 ** 31 - 1, ...pose }])).toBe(204)
    expect(await poses()).toEqual([pose])
    expect(await poses(jonas.cookie)).toEqual([null])
  })

  it.each([
    { x: 33 },
    { x: 1057 },
    { y: 27 },
    { y: 200 },
    { y: 580 },
    { angle: 181 },
    { angle: null },
    { x: '100' },
    { x: NaN },
    { id: 1.5 },
    { id: 2 ** 31 },
    { id: 'x' },
  ])('refuses %o, and all other places with it', async (wrong) => {
    const id = (await add()).body.id
    expect(await move([{ id, ...pose }, { id, ...pose, ...wrong }])).toBe(400)
    expect(await poses()).toEqual([null])
  })

  it('needs a list and a login', async () => {
    expect(await move({ id: 1, ...pose })).toBe(400)
    expect(await move([null])).toBe(400)
    expect(await move([], '')).toBe(401)
  })
})

async function send(method: string, id: unknown, fields?: object, cookie = mira.cookie) {
  const response = await fetch(`${url}/${id}`, {
    method,
    headers: { 'content-type': 'application/json', origin: new URL(url).origin, cookie },
    body: fields && JSON.stringify({ ...form, ...fields }),
  })
  return { status: response.status, body: response.status === 204 ? null : ((await response.json()) as any) }
}

describe('editing a book', () => {
  it('can say that the user is reading it right now, also about several books', async () => {
    const [first, second] = [(await add({ reading: 'now' })).body, (await add({ reading: 'now' })).body]
    expect((await get('')).body.books.map(({ reading }: Book) => reading)).toEqual(['now', 'now'])
    const change = async (fields: object) => (await send('PUT', first.id, fields)).body.reading
    // Whoever has read it once more says themselves if they are done with it.
    expect(await change({ reading: 'now', timesRead: 3 })).toBe('now')
    expect(await change({ reading: null })).toBeNull()
    expect((await get('')).body.books.map(({ id, reading }: Book) => [id, reading])).toEqual([[first.id, null], [second.id, 'now']])
  })

  it('can say that the user wants to read it, but only before they have read it', async () => {
    const { id, reading } = (await add({ reading: 'wanted', timesRead: 0 })).body
    expect(reading).toBe('wanted')
    const wrong = { status: 400, body: { errors: { form: 'This request is not valid.' } } }
    expect(await send('PUT', id, { reading: 'wanted', timesRead: 3 })).toMatchObject(wrong)
    expect(await add({ reading: 'wanted', timesRead: 1 })).toMatchObject(wrong)
    expect((await get('')).body.books).toHaveLength(1)
    expect((await get('')).body.books[0].reading).toBe('wanted')
    expect((await send('PUT', id, { reading: 'now' })).body.reading).toBe('now')
  })

  it('saves the form and keeps the cover, colors, height and place', async () => {
    vi.mocked(findCover).mockResolvedValueOnce(cover)
    const old = (await add()).body
    vi.mocked(findCover).mockClear()
    const fields = { title: ' Emma ', author: 'Jane Austen', pages: '', owned: false, timesRead: 0, rating: null, comment: '' }
    const { status, body } = await send('PUT', old.id, { ...fields, height: 9, coverUrl: 'x', googleId: 'XvApAQAAMAAJ' })
    expect(status).toBe(200)
    expect(body).toEqual({ ...old, ...fields, title: 'Emma', pages: null })
    expect((await get('')).body.books).toEqual([body])
    expect(findCover).not.toHaveBeenCalled()
  })

  it('looks for the cover again with another ISBN', async () => {
    const old = (await add({ googleId: '-Ff2DwAAQBAJ' })).body
    vi.mocked(findCover).mockResolvedValueOnce(cover)
    const { body } = await send('PUT', old.id, { isbn: '9783551551672' })
    expect(findCover).toHaveBeenLastCalledWith('9783551551672', null)
    expect(body).toEqual({ ...old, isbn: '9783551551672', coverUrl: cover.url, coverSize: cover.coverSize, height: 139, googleId: null, spineColor: '#A31C0E', textColor: '#FFFFFF' })
    // There is none for the next one, and the old one would be wrong.
    expect((await send('PUT', old.id, {})).body).toMatchObject({ coverUrl: null, coverSize: null, googleId: null, height: 139 })
  })

  it('is still the same book at Google when it only had no ISBN before', async () => {
    const old = (await add({ isbn: '', googleId: '-Ff2DwAAQBAJ' })).body
    expect((await send('PUT', old.id, {})).body.googleId).toBe('-Ff2DwAAQBAJ')
    expect(findCover).toHaveBeenLastCalledWith('9783522202107', '-Ff2DwAAQBAJ')
  })

  it('checks everything like adding one', async () => {
    const old = (await add()).body
    expect(await send('PUT', old.id, { title: '', isbn: 'x' })).toEqual({
      status: 400,
      body: { errors: { title: 'Enter a title.', isbn: 'This is no valid ISBN. Check the digits.' } },
    })
    expect((await send('PUT', old.id, { rating: 6 })).status).toBe(400)
    expect((await get('')).body.books).toEqual([old])
  })
})

describe('deleting a book', () => {
  it('only takes this one off the shelf', async () => {
    const [one, two] = [(await add()).body, (await add()).body]
    expect((await send('DELETE', one.id)).status).toBe(204)
    expect((await get('')).body.books).toEqual([two])
    expect((await send('DELETE', one.id)).status).toBe(404)
  })
})

describe.each(['PUT', 'DELETE'])('%s', (method) => {
  it('finds no books of others and no unknown ones', async () => {
    const jonas = await createUser('Jonas')
    const other = (await add({}, jonas.cookie)).body
    for (const id of [other.id, 2 ** 31 - 1, 2 ** 31, 0, -1, 'x', '1.5', '1e3']) {
      expect((await send(method, id, { title: 'Mine' })).status).toBe(404)
    }
    expect((await get('', jonas.cookie)).body.books).toEqual([other])
    expect((await send(method, other.id, {}, '')).status).toBe(401)
  })
})

describe('the summary and the preview', () => {
  const found = { summary: [{ text: 'Time' }], summaryId: 'XvApAQAAMAAJ', previewId: null }

  it('come for a book on the own shelf', async () => {
    vi.mocked(findAtGoogle).mockResolvedValueOnce(found)
    const { id } = (await add()).body
    expect(await get(`/${id}/google`)).toEqual({ status: 200, body: found })
    expect(vi.mocked(findAtGoogle).mock.lastCall![0]).toMatchObject({ title: 'Momo', isbn: '9783522202107' })
  })

  it('do not come for books of others and unknown ones', async () => {
    const jonas = await createUser('Jonas')
    const { id } = (await add({}, jonas.cookie)).body
    for (const other of [id, 2 ** 31, 0, 'x']) expect((await get(`/${other}/google`)).status).toBe(404)
    expect((await get(`/${id}/google`, '')).status).toBe(401)
    expect(findAtGoogle).not.toHaveBeenCalled()
  })
})

describe('the search', () => {
  const none: SearchResult = { books: [], incomplete: false }
  const search = (q: string) => get(`/search?q=${encodeURIComponent(q)}`)

  it('hands over what was found', async () => {
    const book = { title: 'Momo', author: 'Michael Ende', isbn: null, pages: 304, year: 2018, googleId: null, coverUrl: null }
    vi.mocked(searchBooks).mockResolvedValueOnce({ books: [book], incomplete: true })
    expect(await search(' ende & "momo" ')).toEqual({ status: 200, body: { books: [book], incomplete: true } })
    expect(vi.mocked(searchBooks).mock.lastCall![0]).toBe('ende & "momo"')
  })

  it('says so when no service is reachable', async () => {
    vi.mocked(searchBooks).mockResolvedValueOnce(undefined)
    expect(await search('momo')).toEqual({
      status: 503,
      body: { errors: { form: 'The book search can’t be reached right now. Try again in a moment, or type the book in.' } },
    })
  })

  it('asks nobody without a text, and shortens a very long one', async () => {
    expect((await search(' ')).body).toEqual(none)
    expect((await get('/search')).body).toEqual(none)
    expect((await get('/search?q=a&q=b')).body).toEqual(none)
    expect(searchBooks).not.toHaveBeenCalled()
    vi.mocked(searchBooks).mockResolvedValueOnce(none)
    await search('a'.repeat(1000))
    expect(vi.mocked(searchBooks).mock.lastCall![0]).toHaveLength(200)
  })

  it('stops when the browser does not wait any longer', async () => {
    let signal: AbortSignal | undefined
    vi.mocked(searchBooks).mockImplementationOnce((_text, given) => {
      signal = given
      return new Promise((_resolve, reject) => given.addEventListener('abort', () => reject(given.reason)))
    })
    const controller = new AbortController()
    const answer = fetch(`${url}/search?q=momo`, { headers: { cookie: mira.cookie }, signal: controller.signal })
    await vi.waitFor(() => expect(signal).toBeDefined())
    controller.abort()
    await expect(answer).rejects.toThrow()
    await vi.waitFor(() => expect(signal!.aborted).toBe(true))
    expect(console.error).not.toHaveBeenCalled()
  })
})

describe('covers', () => {
  it('come for many books at once', async () => {
    vi.mocked(findCovers).mockResolvedValueOnce({ 9783522202107: 'https://covers.openlibrary.org/b/id/1-M.jpg' })
    const { body } = await get('/covers?isbns=9783522202107,9783522202107,3551551677,nonsense')
    expect(body).toEqual({ 9783522202107: 'https://covers.openlibrary.org/b/id/1-M.jpg' })
    expect(findCovers).toHaveBeenCalledWith(['9783522202107', '9783551551672'])
    // As many as a search can find.
    await get(`/covers?isbns=${'nonsense,'.repeat(49)}9783522202107,9783551551672`)
    expect(findCovers).toHaveBeenLastCalledWith(['9783522202107'])
  })

  it('come for a single book, without its colors', async () => {
    vi.mocked(findCover).mockResolvedValueOnce(cover)
    expect((await get('/cover?isbn=978-3-522-20210-7&googleId=XvApAQAAMAAJ')).body).toEqual({
      url: cover.url,
      googleId: null,
    })
    expect(findCover).toHaveBeenLastCalledWith('9783522202107', 'XvApAQAAMAAJ')
    expect((await get('/cover?isbn=https://evil.example&googleId=../x')).body).toBeNull()
    expect(findCover).toHaveBeenLastCalledWith(null, null)
  })
})
