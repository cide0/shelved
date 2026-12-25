import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type * as Google from './google.ts'

let searchGoogle: typeof Google.searchGoogle
let findGoogleCover: typeof Google.findGoogleCover

const fetchMock = vi.fn<typeof fetch>()
beforeEach(async () => {
  // Nothing is remembered from the test before.
  vi.resetModules()
  ;({ searchGoogle, findGoogleCover } = await import('./google.ts'))
  vi.stubGlobal('fetch', fetchMock)
  vi.stubEnv('GOOGLE_BOOKS_API_KEY', 'secret-key')
})
afterEach(() => {
  fetchMock.mockReset()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})
const answer = (body: unknown, status = 200) => fetchMock.mockResolvedValueOnce(Response.json(body, { status }))
const asked = () => {
  const [address, options] = fetchMock.mock.lastCall!
  return { url: new URL(String(address)), headers: new Headers(options!.headers) }
}

const questions = () =>
  fetchMock.mock.calls.map(([address]) => new URL(String(address)).searchParams.get('q'))

// Shortened real answers.
const hailMary = {
  id: '-Ff2DwAAQBAJ',
  volumeInfo: {
    title: 'Project Hail Mary',
    subtitle: 'A Novel',
    authors: ['Andy Weir'],
    publishedDate: '2021-05-04',
    industryIdentifiers: [
      { type: 'ISBN_10', identifier: '0593135210' },
      { type: 'ISBN_13', identifier: '9780593135211' },
    ],
    pageCount: 497,
    printType: 'BOOK',
    imageLinks: {
      thumbnail:
        'http://books.google.com/books/content?id=-Ff2DwAAQBAJ&printsec=frontcover&img=1&zoom=1&edge=curl&source=gbs_api',
    },
  },
}
const stein = {
  id: 'XvApAQAAMAAJ',
  volumeInfo: {
    title: 'Harry Potter und der Stein der Weisen',
    industryIdentifiers: [{ type: 'OTHER', identifier: 'UOM:39076002631195' }],
    pageCount: 0,
  },
}
const coverUrl = 'https://books.google.com/books/content?id=-Ff2DwAAQBAJ&printsec=frontcover&img=1&zoom=1'

it('finds books in the order of Google', async () => {
  answer({ totalItems: 2, items: [stein, hailMary] })
  expect(await searchGoogle('project hail mary "weir"')).toEqual([
    {
      title: 'Harry Potter und der Stein der Weisen',
      author: '',
      isbn: null,
      pages: null,
      year: null,
      googleId: 'XvApAQAAMAAJ',
      coverUrl: null,
    },
    {
      title: 'Project Hail Mary',
      author: 'Andy Weir',
      isbn: '9780593135211',
      pages: 497,
      year: 2021,
      googleId: '-Ff2DwAAQBAJ',
      coverUrl,
    },
  ])
})

const book = (title: string, author: string) => ({
  id: 'book00000000',
  volumeInfo: { title, authors: [author] },
})

it('asks only once, and keeps the "&" of a title', async () => {
  answer({ items: [stein, book('Legends and Lattes', 'Travis Baldree')] })
  expect(await searchGoogle('legends  & "lattes"')).toHaveLength(2)
  expect(questions()).toEqual(['legends & lattes'])
})

it('finds nothing when no book has anything to do with the text', async () => {
  answer({ items: [book('Weitgucker, Schnellspucker, Wegducker', 'Birgit Niehaus')] })
  expect(await searchGoogle('the xqzvwk brrgltz')).toEqual([])
  // With a typing mistake, Google still finds the right ones.
  answer({ items: [book('Der Herr der Ringe', 'J. R. R. Tolkien')] })
  expect(await searchGoogle('tolkin')).toHaveLength(1)
})

it.each([
  ['it king', '(intitle:it king) OR (it king)'],
  ['King Es', '(intitle:Es King) OR (King Es)'],
  ['es', 'intitle:es'],
  ['im westen nichts', 'im westen nichts'],
  ['7 king', '7 king'],
])('wants a very short word of "%s" to be in the title too', async (text, question) => {
  answer({ totalItems: 0 })
  await searchGoogle(text)
  expect(questions()).toEqual([question])
})

it('leaves out books with another ISBN than the searched one', async () => {
  answer({ items: [hailMary] })
  expect(await searchGoogle('978-3-551-55167-2')).toEqual([])
  answer({ items: [hailMary] })
  expect(await searchGoogle('0-593-13521-0')).toHaveLength(1)
  // Some old books have none there.
  answer({ items: [stein] })
  expect(await searchGoogle('978-3-551-55167-2')).toHaveLength(1)
})

it('sends the key only as a header', async () => {
  answer({ totalItems: 0 })
  expect(await searchGoogle('kafka')).toEqual([])
  const { url, headers } = asked()
  expect(url.host).toBe('www.googleapis.com')
  expect(headers.get('x-goog-api-key')).toBe('secret-key')
  expect(url.href).not.toContain('secret-key')
})

it('searches an ISBN as such', async () => {
  answer({ totalItems: 0 })
  expect(await searchGoogle('?!')).toEqual([])
  await searchGoogle('978-0-593-13521-1')
  expect(asked().url.searchParams.get('q')).toBe('isbn:9780593135211')
})

it('leaves out what it cannot use', async () => {
  answer({
    items: [
      null,
      { id: 'short', volumeInfo: { title: 'Wrong id' } },
      { id: 'aaaaaaaaaaaa', volumeInfo: {} },
      { id: 'bbbbbbbbbbbb', volumeInfo: { title: 7 } },
      {
        id: 'cccccccccccc',
        volumeInfo: { title: `  any\u0000\n${'b'.repeat(400)}`, authors: 'x', pageCount: '9', publishedDate: 5, industryIdentifiers: {} },
      },
    ],
  })
  const books = await searchGoogle('anything')
  expect(books).toEqual([
    { title: `any ${'b'.repeat(296)}`, author: '', isbn: null, pages: null, year: null, googleId: 'cccccccccccc', coverUrl: null },
  ])
})

it.each([undefined, '', 'your-google-books-api-key'])('is not asked with the key %s', async (key) => {
  vi.stubEnv('GOOGLE_BOOKS_API_KEY', key)
  expect(await searchGoogle('kafka')).toBeUndefined()
  expect(await findGoogleCover('9780593135211', null)).toBeUndefined()
  expect(fetchMock).not.toHaveBeenCalled()
})

it('fails without naming the key or the search when the daily limit is reached', async () => {
  answer({ error: { code: 429, message: 'Quota exceeded for secret-key' } }, 429)
  const error = await searchGoogle('kafka').catch((error) => error)
  expect(String(error)).toBe('Error: www.googleapis.com answered with 429')
})

it.each([429, 403])('is not asked again for a while after it refused with %s', async (status) => {
  vi.useFakeTimers({ toFake: ['Date'] })
  answer({}, status)
  await expect(searchGoogle('kafka')).rejects.toThrow()
  await expect(searchGoogle('momo')).rejects.toThrow('Google Books')
  await expect(findGoogleCover('9780593135211', null)).rejects.toThrow('Google Books')
  expect(fetchMock).toHaveBeenCalledTimes(1)
  vi.advanceTimersByTime(10 * 60_000)
  answer({ items: [book('Momo', 'Michael Ende')] })
  expect(await searchGoogle('momo')).toHaveLength(1)
  vi.useRealTimers()
})

it('is asked again at once after it was only not reachable', async () => {
  answer({}, 503)
  await expect(searchGoogle('momo')).rejects.toThrow('503')
  answer({ items: [book('Momo', 'Michael Ende')] })
  expect(await searchGoogle('momo')).toHaveLength(1)
})

it('already knows from the search which books have a cover', async () => {
  answer({ items: [hailMary, stein, book('Project Hail Mary', 'Andy Weir')] })
  await searchGoogle('project hail mary')
  expect(await findGoogleCover('9780593135211', '-Ff2DwAAQBAJ')).toEqual({ url: coverUrl, googleId: '-Ff2DwAAQBAJ' })
  expect(await findGoogleCover(null, 'XvApAQAAMAAJ')).toBeUndefined()
  expect(fetchMock).toHaveBeenCalledTimes(1)
})

it('finds the cover by the id of the book', async () => {
  answer({ volumeInfo: { imageLinks: hailMary.volumeInfo.imageLinks } })
  expect(await findGoogleCover('9780593135211', '-Ff2DwAAQBAJ')).toEqual({ url: coverUrl, googleId: '-Ff2DwAAQBAJ' })
  expect(asked().url.pathname).toBe('/books/v1/volumes/-Ff2DwAAQBAJ')
})

it('finds the cover by the ISBN', async () => {
  answer({ items: [stein, hailMary] })
  expect(await findGoogleCover('9780593135211', null)).toEqual({ url: coverUrl, googleId: '-Ff2DwAAQBAJ' })
  expect(asked().url.searchParams.get('q')).toBe('isbn:9780593135211')
})

it('finds no cover of another book', async () => {
  answer({ items: [hailMary] })
  expect(await findGoogleCover('9783551551672', null)).toBeUndefined()
  answer({ volumeInfo: {} })
  expect(await findGoogleCover(null, 'XvApAQAAMAAJ')).toBeUndefined()
  expect(await findGoogleCover(null, null)).toBeUndefined()
})
