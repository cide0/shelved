import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { FoundBook } from '../../shared/books.ts'
import type { searchGoogle } from './google.ts'
import type { searchLibrary } from './library.ts'
import type { searchBooks } from './search.ts'

// Both services have tests of their own.
vi.mock('./google.ts')
vi.mock('./library.ts')

let google: ReturnType<typeof vi.mocked<typeof searchGoogle>>
let library: ReturnType<typeof vi.mocked<typeof searchLibrary>>
let ask: typeof searchBooks

beforeEach(async () => {
  // Nothing is remembered from the test before.
  vi.resetModules()
  google = vi.mocked((await import('./google.ts')).searchGoogle).mockReset().mockResolvedValue([])
  library = vi.mocked((await import('./library.ts')).searchLibrary).mockReset().mockResolvedValue({ books: [], incomplete: false })
  ask = (await import('./search.ts')).searchBooks
  vi.spyOn(console, 'error').mockReset().mockImplementation(() => {})
})
const search = (text: string) => ask(text, new AbortController().signal)

const book = (title: string, author: string, more: Partial<FoundBook> = {}): FoundBook => ({
  title,
  author,
  isbn: null,
  pages: null,
  year: null,
  googleId: null,
  coverUrl: null,
  ...more,
})
const atGoogle = (title: string, author = '', more: Partial<FoundBook> = {}) =>
  book(title, author, { googleId: 'XvApAQAAMAAJ', ...more })
const momo = atGoogle('Momo', 'Michael Ende')
const ownMomo = book('Momo', 'Michael Ende')
const refused = new Error('www.googleapis.com answered with 429')

const found = (books: FoundBook[], incomplete = false) => ({ books, incomplete })

it('asks both at the same time and shows Google first, each in its own order', async () => {
  const others = [atGoogle('Das Momo-Prinzip', 'Sabine Hertweck'), momo]
  google.mockImplementationOnce(async () => {
    await null
    expect(library).toHaveBeenCalled()
    return others
  })
  library.mockResolvedValueOnce(found([ownMomo]))
  expect(await search('momo')).toEqual({ books: [...others, ownMomo], incomplete: false })
  expect(google.mock.lastCall![0]).toBe('momo')
  expect(library.mock.lastCall![0]).toBe('momo')
})

it.each([
  ['finds nothing', () => google.mockResolvedValue([]), false],
  ['has no key', () => google.mockResolvedValue(undefined), false],
  ['is not reachable or has reached its limit', () => google.mockRejectedValue(refused), true],
])('shows only the library when Google %s', async (_case, prepare, incomplete) => {
  prepare()
  library.mockResolvedValue(found([ownMomo]))
  expect(await search('momo')).toEqual({ books: [ownMomo], incomplete })
  library.mockResolvedValue(found([]))
  expect(await search('jim knopf')).toEqual({ books: [], incomplete })
})

it('shows only Google when the library is not reachable', async () => {
  google.mockResolvedValueOnce([momo])
  library.mockRejectedValueOnce(new Error('fetch failed'))
  expect(await search('momo')).toEqual({ books: [momo], incomplete: true })
})

it('shows the same edition once, and with its pages', async () => {
  const isbn = '9783522202107'
  const both = async (atGooglePages: number | null, pages: number | null) => {
    google.mockResolvedValueOnce([momo, { ...momo, isbn, pages: atGooglePages }])
    library.mockResolvedValueOnce(found([ownMomo, { ...ownMomo, isbn, pages }]))
    // Each time another text, as the answers are remembered.
    const { books } = (await search(`momo ${atGooglePages} ${pages}`))!
    return books.map((book) => `${book.googleId ? 'Google' : 'library'} ${book.isbn} ${book.pages}`)
  }
  const others = ['Google null null', 'library null null']
  expect(await both(304, 300)).toEqual([others[0], `Google ${isbn} 304`, others[1]])
  expect(await both(null, null)).toEqual([others[0], `Google ${isbn} null`, others[1]])
  expect(await both(null, 304)).toEqual([others[0], `Google ${isbn} null`, others[1], `library ${isbn} 304`])
})

describe('a slow service', () => {
  beforeEach(() => void vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] }))
  afterEach(() => void vi.useRealTimers())
  /** Answers after some time, unless it is stopped before. */
  const after =
    <Answer>(seconds: number, answer: Answer) =>
    (_text: string, signal?: AbortSignal) =>
      new Promise<Answer>((resolve, reject) => {
        setTimeout(() => resolve(answer), seconds * 1000)
        signal!.addEventListener('abort', () => reject(signal!.reason))
      })
  const timeOf = async (text: string) => {
    let seconds = 0
    let result: Awaited<ReturnType<typeof search>> | null = null
    void search(text).then((answer) => (result = answer))
    while (!result && seconds < 20) {
      await vi.advanceTimersByTimeAsync(500)
      seconds += 0.5
    }
    return { seconds, result }
  }

  it('is left out when the other one has had books for a while', async () => {
    google.mockImplementationOnce(after(1, [momo]))
    library.mockImplementationOnce(after(9, found([ownMomo])))
    expect(await timeOf('momo')).toEqual({ seconds: 3.5, result: { books: [momo], incomplete: true } })
    google.mockImplementationOnce(after(9, [momo]))
    library.mockImplementationOnce(after(1, found([ownMomo])))
    expect(await timeOf('momo')).toEqual({ seconds: 3.5, result: { books: [ownMomo], incomplete: true } })
  })

  it('is waited for when the other one has nothing', async () => {
    google.mockImplementationOnce(after(1, []))
    library.mockImplementationOnce(after(6, found([ownMomo])))
    expect(await timeOf('momo')).toEqual({ seconds: 6, result: { books: [ownMomo], incomplete: false } })
  })
})

it('says when nobody answers', async () => {
  library.mockRejectedValue(new Error('fetch failed'))
  google.mockResolvedValueOnce(undefined)
  expect(await search('momo')).toBeUndefined()
  google.mockRejectedValueOnce(refused)
  expect(await search('momo')).toBeUndefined()
  google.mockResolvedValueOnce([])
  expect(await search('momo')).toEqual({ books: [], incomplete: true })
})

it('remembers a complete answer, but asks again when something was missing', async () => {
  google.mockRejectedValueOnce(refused)
  await search('momo')
  library.mockResolvedValueOnce(found([ownMomo], true))
  expect(await search('momo')).toEqual({ books: [ownMomo], incomplete: true })
  google.mockResolvedValue([momo])
  await search('momo')
  expect(google).toHaveBeenCalledTimes(3)
  expect((await search('Momo'))!.books).toEqual([momo])
  expect(google).toHaveBeenCalledTimes(3)
})

it('stops when nobody waits for the answer any longer', async () => {
  const controller = new AbortController()
  google.mockImplementationOnce(async () => {
    controller.abort()
    throw new Error('aborted')
  })
  await expect(ask('momo', controller.signal)).rejects.toThrow()
  expect(console.error).not.toHaveBeenCalled()
})
