import sharp from 'sharp'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type * as Covers from './covers.ts'

let covers: typeof Covers
let red: Buffer

// What each host answers.
let openLibrary: () => Response
let google: (url: URL) => Response
let files: Record<string, () => Response | Promise<Response>>

const fetchMock = vi.fn<typeof fetch>(async (address) => {
  const url = new URL(String(address))
  if (url.host === 'openlibrary.org') return openLibrary()
  if (url.host === 'www.googleapis.com') return google(url)
  return (files[url.href] ?? (() => new Response(null, { status: 404 })))()
})
const asked = (host: string) =>
  fetchMock.mock.calls.map(([address]) => new URL(String(address))).filter((url) => url.host === host)

const isbn = '9783551557414'
const other = '9780593135211'
const inOpenLibrary = (...isbns: string[]) => () =>
  Response.json(
    Object.fromEntries(
      isbns.map((isbn) => [`ISBN:${isbn}`, { thumbnail_url: 'https://covers.openlibrary.org/b/id/10565554-S.jpg' }]),
    ),
  )
const large = 'https://covers.openlibrary.org/b/id/10565554-L.jpg'
const googleUrl = 'https://books.google.com/books/content?id=-Ff2DwAAQBAJ&printsec=frontcover&img=1&zoom=1'
const googleLargeUrl = googleUrl.replace('zoom=1', 'zoom=3')
const atGoogle = () => Response.json({ volumeInfo: { imageLinks: { thumbnail: 'x' } } })

beforeEach(async () => {
  red ??= await sharp({ create: { width: 128, height: 200, channels: 3, background: '#A31C0E' } }).jpeg().toBuffer()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.stubGlobal('fetch', fetchMock)
  vi.stubEnv('GOOGLE_BOOKS_API_KEY', 'secret-key')
  vi.spyOn(console, 'error').mockImplementation(() => {})
  openLibrary = () => Response.json({})
  google = () => Response.json({})
  files = { [large]: () => new Response(new Uint8Array(red)), [googleUrl]: () => new Response(new Uint8Array(red)) }
  // Nothing is remembered from the test before.
  vi.resetModules()
  covers = await import('./covers.ts')
})
afterEach(() => {
  fetchMock.mockClear()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
})

it('finds the covers of many books with one question', async () => {
  openLibrary = inOpenLibrary(isbn)
  expect(await covers.findCovers([isbn, other])).toEqual({
    [isbn]: 'https://covers.openlibrary.org/b/id/10565554-M.jpg',
  })
  // Both are known now, also that one has no cover.
  await covers.findCovers([other, isbn])
  const [url, ...more] = asked('openlibrary.org')
  expect(more).toEqual([])
  expect(url!.searchParams.get('bibkeys')).toBe(`ISBN:${isbn},ISBN:${other}`)
})

it('accepts no strange answer of Open Library', async () => {
  openLibrary = () =>
    Response.json({ [`ISBN:${isbn}`]: { thumbnail_url: 'https://evil.example/b/id/1-S.jpg' }, [`ISBN:${other}`]: 5 })
  expect(await covers.findCovers([isbn, other])).toEqual({})
})

it('asks again after Open Library was not reachable', async () => {
  openLibrary = () => new Response(null, { status: 500 })
  await expect(covers.findCovers([isbn])).rejects.toThrow('openlibrary.org answered with 500')
  openLibrary = inOpenLibrary(isbn)
  expect(Object.keys(await covers.findCovers([isbn]))).toEqual([isbn])
})

it('takes the cover of Open Library first, with its colors', async () => {
  openLibrary = inOpenLibrary(isbn)
  google = atGoogle
  expect(await covers.findCover(isbn, '-Ff2DwAAQBAJ')).toEqual({
    url: large,
    coverSize: { width: 128, height: 200 },
    googleId: null,
    spineColor: expect.stringMatching(/^#A[0-9A-F]1[0-9A-F]0[0-9A-F]$/),
    textColor: '#FFFFFF',
  })
  expect(asked('www.googleapis.com')).toEqual([])
})

it('loads each cover only once', async () => {
  openLibrary = inOpenLibrary(isbn)
  await Promise.all([covers.findCover(isbn, null), covers.findCover(isbn, null)])
  await covers.findCover(isbn, null)
  expect(asked('covers.openlibrary.org')).toHaveLength(1)
})

it.each([
  ['has none', () => Response.json({})],
  ['is not reachable', () => new Response(null, { status: 503 })],
  ['has a file that is no picture', inOpenLibrary(isbn)],
])('takes the cover of Google when Open Library %s', async (_case, answer) => {
  openLibrary = answer
  google = atGoogle
  files[large] = () => new Response('<svg/>')
  expect(await covers.findCover(isbn, '-Ff2DwAAQBAJ')).toMatchObject({ url: googleUrl, googleId: '-Ff2DwAAQBAJ' })
})

it('finds none when nobody has one, and remembers it', async () => {
  expect(await covers.findCover(isbn, null)).toBeUndefined()
  expect(await covers.findCover(isbn, null)).toBeUndefined()
  expect(asked('www.googleapis.com')).toHaveLength(1)
  expect(await covers.findCover(null, null)).toBeUndefined()
})

it('asks again after a service was not reachable', async () => {
  google = () => new Response(null, { status: 503 })
  expect(await covers.findCover(isbn, '-Ff2DwAAQBAJ')).toBeUndefined()
  google = atGoogle
  expect(await covers.findCover(isbn, '-Ff2DwAAQBAJ')).toMatchObject({ url: googleUrl })
})

it.each([1, 9])('does not take a picture that is only %s pixels high', async (height) => {
  const tiny = await sharp({ create: { width: 100, height, channels: 3, background: '#A31C0E' } }).png().toBuffer()
  openLibrary = inOpenLibrary(isbn)
  files[large] = () => new Response(new Uint8Array(tiny))
  expect(await covers.findCover(isbn, null)).toBeUndefined()
})

describe('the larger picture of Google', () => {
  /** A cover with a dark lower half, or a page with only a little text. */
  const draw = (width: number, height: number, isCover = true) =>
    sharp({ create: { width, height, channels: 3, background: isCover ? '#A31C0E' : 'white' } })
      .composite([
        {
          input: { create: { width, height: Math.round(height / (isCover ? 2 : 9)), channels: 3, background: 'black' } },
          gravity: 'south',
        },
      ])
      .png()
      .toBuffer()
  const answer = async (picture: Promise<Buffer>) => {
    const bytes = new Uint8Array(await picture)
    return () => new Response(bytes)
  }

  beforeEach(async () => {
    google = atGoogle
    files[googleUrl] = await answer(draw(128, 197))
  })
  const find = () => covers.findCover(null, '-Ff2DwAAQBAJ')

  it('is taken if it is there, also if it is cut a little differently', async () => {
    files[googleLargeUrl] = await answer(draw(575, 840))
    expect(await find()).toMatchObject({ url: googleLargeUrl, coverSize: { width: 575, height: 840 } })
  })

  it.each([
    ['a part of a page', 575, 92],
    ['another page', 575, 885],
  ])('is not taken if it is %s', async (_what, width, height) => {
    files[googleLargeUrl] = await answer(draw(width, height, false))
    expect(await find()).toMatchObject({ url: googleUrl, coverSize: { width: 128, height: 197 } })
  })

  it('is not needed', async () => {
    files[googleLargeUrl] = () => new Response(null, { status: 500 })
    expect(await find()).toMatchObject({ url: googleUrl })
  })
})

describe('covers from Google for a list of books', () => {
  it('are remembered for a day, also when there is none', async () => {
    const volumeInfo = { title: 'Momo', authors: ['Michael Ende'], imageLinks: { thumbnail: 'x' } }
    const answer = { items: [{ id: '-Ff2DwAAQBAJ', volumeInfo }] }
    google = (url) => Response.json(url.search.includes(isbn) ? answer : {})
    const covered = await covers.findGoogleCovers([isbn, other])
    expect(Object.keys(covered)).toEqual([isbn])
    expect(covered[isbn]).toMatchObject({ googleId: '-Ff2DwAAQBAJ' })
    const questions = asked('www.googleapis.com').length
    expect(await covers.findGoogleCovers([isbn, other])).toEqual(covered)
    expect(asked('www.googleapis.com')).toHaveLength(questions)
    vi.setSystemTime(Date.now() + 25 * 60 * 60_000)
    await covers.findGoogleCovers([other])
    expect(asked('www.googleapis.com').length).toBeGreaterThan(questions)
  })

  it('leave out what can’t be found right now, without remembering it', async () => {
    google = () => new Response(null, { status: 503 })
    expect(await covers.findGoogleCovers([isbn])).toEqual({})
    expect(console.error).toHaveBeenCalled()
    const questions = asked('www.googleapis.com').length
    await covers.findGoogleCovers([isbn])
    expect(asked('www.googleapis.com').length).toBeGreaterThan(questions)
  })
})
