import sharp from 'sharp'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type * as Covers from './covers.ts'

let covers: typeof Covers
let red: Buffer

// What each host answers.
let hardcover: () => Response | Promise<Response>
let openLibrary: () => Response
let google: (url: URL) => Response
let files: Record<string, () => Response | Promise<Response>>

const realTimeout = setTimeout
const fetchMock = vi.fn<typeof fetch>(async (address) => {
  const url = new URL(String(address))
  if (url.host === 'api.hardcover.app') return hardcover()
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
const atHardcover = (...editions: [isbn: string, name: string, width?: number][]) => () =>
  Response.json({
    data: {
      editions: editions.map(([isbn_13, name, width]) => ({
        isbn_13,
        image: { url: `https://assets.hardcover.app/${name}.jpg`, width: width ?? null, height: width ? width * 1.5 : null },
      })),
    },
  })
const large = 'https://covers.openlibrary.org/b/id/10565554-L.jpg'
const googleUrl = 'https://books.google.com/books/content?id=-Ff2DwAAQBAJ&printsec=frontcover&img=1&zoom=1'
const googleLargeUrl = googleUrl.replace('zoom=1', 'zoom=3')
const atGoogle = () => Response.json({ volumeInfo: { imageLinks: { thumbnail: 'x' } } })

beforeEach(async () => {
  red ??= await sharp({ create: { width: 128, height: 200, channels: 3, background: '#A31C0E' } }).jpeg().toBuffer()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.stubGlobal('fetch', fetchMock)
  vi.stubEnv('GOOGLE_BOOKS_API_KEY', 'secret-key')
  vi.stubEnv('HARDCOVER_API_TOKEN', 'secret-token')
  vi.spyOn(console, 'error').mockImplementation(() => {})
  hardcover = () => Response.json({ data: { editions: [] } })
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
  expect(await covers.findCovers([isbn])).toEqual({})
  expect(console.error).toHaveBeenCalledWith('Covers could not be found: openlibrary.org answered with 500')
  await expect(covers.findOpenLibraryCovers([isbn])).rejects.toThrow('openlibrary.org answered with 500')
  openLibrary = inOpenLibrary(isbn)
  expect(Object.keys(await covers.findCovers([isbn]))).toEqual([isbn])
})

it('takes the cover of Open Library before the one of Google, with its colors', async () => {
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

describe('covers of Hardcover', () => {
  const draw = async (width: number) => {
    const picture = sharp({ create: { width, height: Math.round(width * 1.5), channels: 3, background: '#1C0EA3' } })
    const bytes = new Uint8Array(await picture.jpeg().toBuffer())
    return () => new Response(bytes)
  }
  const [good, tiny] = ['https://assets.hardcover.app/good.jpg', 'https://assets.hardcover.app/tiny.jpg']
  beforeEach(async () => {
    openLibrary = inOpenLibrary(isbn)
    google = atGoogle
    files[good] = await draw(300)
    files[tiny] = await draw(98)
  })
  const withoutHardcover = { url: large, coverSize: { width: 128, height: 200 } }

  it('come first, with their real size', async () => {
    hardcover = atHardcover([isbn, 'tiny', 98], [isbn, 'good', 5000])
    expect(await covers.findCover(isbn, '-Ff2DwAAQBAJ')).toEqual({
      url: good,
      coverSize: { width: 300, height: 450 },
      googleId: null,
      spineColor: expect.stringMatching(/^#/),
      textColor: '#FFFFFF',
    })
    expect(asked('openlibrary.org')).toEqual([])
    expect(asked('www.googleapis.com')).toEqual([])
  })

  it.each([98, undefined])('come last if they are very small, also if Hardcover says a width of %s', async (width) => {
    hardcover = atHardcover([isbn, 'tiny', width])
    expect(await covers.findCover(isbn, null)).toMatchObject(withoutHardcover)
    openLibrary = () => Response.json({})
    google = () => Response.json({})
    vi.setSystemTime(Date.now() + 25 * 60 * 60_000)
    expect(await covers.findCover(isbn, null)).toMatchObject({ url: tiny, coverSize: { width: 98, height: 147 } })
  })

  it('are not needed: the others are asked when it refuses, their cover is kept for some minutes, and the log has one line', async () => {
    hardcover = () => new Response(null, { status: 429 })
    expect(await covers.findCover(isbn, null)).toMatchObject(withoutHardcover)
    openLibrary = inOpenLibrary(other)
    expect(await covers.findCovers([other])).toEqual({ [other]: 'https://covers.openlibrary.org/b/id/10565554-M.jpg' })
    expect(await covers.findCover(other, null)).toMatchObject(withoutHardcover)
    expect(vi.mocked(console.error).mock.calls).toEqual([['A cover could not be loaded: The limit of Hardcover is reached']])

    vi.setSystemTime(Date.now() + 21_000)
    hardcover = atHardcover([isbn, 'good', 300])
    const questions = fetchMock.mock.calls.length
    expect(await covers.findCover(isbn, null)).toMatchObject(withoutHardcover)
    expect(fetchMock).toHaveBeenCalledTimes(questions)
    vi.setSystemTime(Date.now() + 5 * 60_000)
    expect(await covers.findCover(isbn, null)).toMatchObject({ url: good })
  })

  it('are left out without a token, and the log stays empty', async () => {
    vi.stubEnv('HARDCOVER_API_TOKEN', '')
    expect(await covers.findCover(isbn, null)).toMatchObject(withoutHardcover)
    expect(Object.keys(await covers.findCovers([isbn]))).toEqual([isbn])
    expect(asked('api.hardcover.app')).toEqual([])
    expect(console.error).not.toHaveBeenCalled()
  })

  it('come first in a list too, where Open Library is only asked for the others', async () => {
    const third = '9783522202558'
    hardcover = atHardcover([isbn, 'good', 300], [other, 'tiny', 98], [third, 'tiny', 98])
    openLibrary = inOpenLibrary(other)
    expect(await covers.findCovers([isbn, other, third])).toEqual({
      [isbn]: good,
      [other]: 'https://covers.openlibrary.org/b/id/10565554-M.jpg',
      [third]: tiny,
    })
    expect(asked('openlibrary.org')[0]!.searchParams.get('bibkeys')).toBe(`ISBN:${other},ISBN:${third}`)
    expect(asked('api.hardcover.app')).toHaveLength(1)
  })

  it('are there in a list when Open Library is not reachable', async () => {
    hardcover = atHardcover([isbn, 'good', 300])
    openLibrary = () => new Response(null, { status: 500 })
    expect(await covers.findCovers([isbn, other])).toEqual({ [isbn]: good })
  })
})

describe('a service that accepts a question but never answers', () => {
  /** Only ends when the app gives up. */
  const never = (_address: unknown, options?: RequestInit) =>
    new Promise<Response>((_, reject) => {
      options!.signal!.addEventListener('abort', () => reject(options!.signal!.reason as Error))
    })
  const answer = fetchMock.getMockImplementation()!
  const silence = (...hosts: string[]) =>
    fetchMock.mockImplementation((address, options) =>
      hosts.includes(new URL(String(address)).host) ? never(address, options) : answer(address, options),
    )
  afterEach(() => void fetchMock.mockImplementation(answer))
  /** Finds a cover, and says after how many seconds. */
  async function find() {
    const start = Date.now()
    let seconds: number | undefined
    const search = covers.findCover(isbn, '-Ff2DwAAQBAJ').then((cover) => {
      seconds = (Date.now() - start) / 1000
      return cover
    })
    // The pictures are opened outside of the fake time, so it runs only 25 times as fast.
    while (seconds === undefined) {
      await new Promise((resolve) => realTimeout(resolve, 10))
      await vi.advanceTimersByTimeAsync(250)
    }
    return { cover: await search, seconds }
  }
  beforeEach(() => void vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] }))

  it.each(['api.hardcover.app', 'assets.hardcover.app'])('is not waited for long if it is %s', async (host) => {
    hardcover = atHardcover([isbn, 'good', 300])
    openLibrary = inOpenLibrary(isbn)
    silence(host)
    const { cover, seconds } = await find()
    expect(cover).toMatchObject({ url: large })
    expect(seconds).toBeLessThan(8)
  })

  it('does not take away the very small cover of Hardcover', async () => {
    const bytes = new Uint8Array(
      await sharp({ create: { width: 98, height: 147, channels: 3, background: '#A31C0E' } }).jpeg().toBuffer(),
    )
    files['https://assets.hardcover.app/tiny.jpg'] = () => new Response(bytes)
    hardcover = atHardcover([isbn, 'tiny', 98])
    openLibrary = inOpenLibrary(isbn)
    google = atGoogle
    silence('covers.openlibrary.org', 'books.google.com')
    const { cover, seconds } = await find()
    expect(cover).toMatchObject({ coverSize: { width: 98, height: 147 } })
    expect(seconds).toBeLessThan(12)
  })
})

describe('the colors for a list of books', () => {
  it('finds them once for each cover, and tries again after a failure', async () => {
    const colors = { spineColor: expect.stringMatching(/^#A[0-9A-F]1[0-9A-F]0[0-9A-F]$/), textColor: '#FFFFFF' }
    const url = 'https://assets.hardcover.app/red.jpg'
    expect(await covers.findColors(url)).toBeNull()
    files[url] = () => new Response(new Uint8Array(red))
    expect(await covers.findColors(url)).toEqual(colors)
    expect(await covers.findColors(url)).toEqual(colors)
    expect(asked('assets.hardcover.app')).toHaveLength(2)
  })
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
