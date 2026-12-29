import { afterEach, beforeEach, expect, it, vi } from 'vitest'

const fetchMock = vi.fn<typeof fetch>()
let hardcover: typeof import('./hardcover.ts')
beforeEach(async () => {
  // Without what it remembers from the test before.
  vi.resetModules()
  hardcover = await import('./hardcover.ts')
  vi.stubGlobal('fetch', fetchMock)
  vi.stubEnv('HARDCOVER_API_TOKEN', 'secret')
})
afterEach(() => {
  fetchMock.mockReset()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  vi.useRealTimers()
})

const answer = (data: object) => fetchMock.mockResolvedValueOnce(Response.json({ data }))
const asked = () => fetchMock.mock.calls.map(([, options]) => JSON.parse(options!.body as string).variables)
const by = (...names: string[]) => names.map((name) => ({ author: { name } }))
const momo = { title: 'Momo', author: 'Michael Ende', isbn: '9783522202558' }

it('sends the token and only what is needed', async () => {
  answer({ byIsbn: [], byTitle: [] })
  await hardcover.findIds([{ ...momo, title: 'Momo: Ein Roman', comment: 'Secret' } as typeof momo])
  const [address, options] = fetchMock.mock.lastCall!
  expect(String(address)).toBe('https://api.hardcover.app/v1/graphql')
  expect(new Headers(options!.headers).get('authorization')).toBe('Bearer secret')
  expect(asked()).toEqual([{ isbns: ['9783522202558'], titles: ['Momo: Ein Roman', 'Momo'] }])
})

it('finds all ids of a book by its ISBN or by its title and author, the best known one first', async () => {
  answer({
    byIsbn: [{ isbn_13: momo.isbn, book: { id: 1, users_count: 5, canonical_id: null, contributions: [] } }],
    byTitle: [
      { title: 'Momo', book: { id: 2, users_count: 9, canonical_id: null, contributions: by('Someone Else', 'Michael Ende') } },
      { title: 'Momo', book: { id: 3, users_count: 99, canonical_id: null, contributions: by('Another Author') } },
      { title: 'Momo', book: { id: 4, users_count: 1, canonical_id: 1, contributions: by('M. Ende') } },
    ],
  })
  const emma = { title: 'Emma', author: 'Jane Austen', isbn: null }
  expect(await hardcover.findIds([momo, emma])).toEqual([[2, 1, 4], []])
  // Also remembers that there is nothing.
  expect(await hardcover.findIds([emma, momo])).toEqual([[], [2, 1, 4]])
  expect(fetchMock).toHaveBeenCalledTimes(1)
})

it('only asks for what it does not remember', async () => {
  answer({ books: [{ id: 1, cached_similar_book_ids: [5, 'x', 6] }] })
  expect(await hardcover.findSimilar([1, 2])).toEqual(new Map([[1, [5, 6]], [2, []]]))
  answer({ books: [{ id: 3, cached_similar_book_ids: null }] })
  expect(await hardcover.findSimilar([1, 3])).toEqual(new Map([[1, [5, 6]], [3, []]]))
  expect(asked()).toEqual([{ ids: [1, 2] }, { ids: [3] }])
})

it('reads the books with their editions, and takes nothing for granted', async () => {
  answer({
    books: [
      {
        id: 1,
        title: ' Dune ',
        contributions: by('Frank Herbert'),
        featured_book_series: { series_id: 7 },
        en: [{ title: 'Dune', isbn_13: '9780441172719', pages: 896 }, { title: 'Dune', isbn_13: 'x', pages: 1 }],
        de: [{ title: null, isbn_13: '9783453317178', pages: -1 }],
      },
      { id: 2, title: 'No author', contributions: [], en: [], de: [] },
    ],
  })
  expect(await hardcover.loadBooks([1, 2, 3])).toEqual(
    new Map([
      [
        1,
        {
          id: 1,
          title: 'Dune',
          author: 'Frank Herbert',
          series: 7,
          editions: {
            en: [{ title: 'Dune', isbn: '9780441172719', pages: 896 }],
            de: [{ title: 'Dune', isbn: '9783453317178', pages: null }],
          },
        },
      ],
    ]),
  )
})

it('sorts the volumes of a series and leaves out what is in between', async () => {
  const volume = (position: number | null, book_id: number) => ({ series_id: 7, position, book_id })
  answer({ book_series: [volume(2, 20), volume(1, 10), volume(1.5, 15), volume(1, 11), volume(null, 99)] })
  expect(await hardcover.findVolumes([7])).toEqual(new Map([[7, [[10, 11], [20]]]]))
})

it.each([undefined, '', 'your-hardcover-api-token'])('asks nothing with the token %j', async (token) => {
  vi.stubEnv('HARDCOVER_API_TOKEN', token)
  await expect(hardcover.findSimilar([1])).rejects.toThrow('There is no token for Hardcover')
  expect(fetchMock).not.toHaveBeenCalled()
})

it.each([
  [401, 'wrong or has expired'],
  [403, 'needs the permission read:catalog'],
  [429, 'The limit of Hardcover is reached'],
])('leaves it alone for a moment after a %i, and says why', async (status, reason) => {
  vi.useFakeTimers({ toFake: ['Date'] })
  fetchMock.mockResolvedValueOnce(new Response(null, { status }))
  await expect(hardcover.findSimilar([1])).rejects.toThrow(reason)
  await expect(hardcover.findSimilar([1])).rejects.toThrow(reason)
  expect(fetchMock).toHaveBeenCalledTimes(1)
  vi.setSystemTime(Date.now() + 21_000)
  answer({ books: [] })
  await hardcover.findSimilar([1])
  expect(fetchMock).toHaveBeenCalledTimes(2)
})

it('never remembers a failed question', async () => {
  fetchMock.mockResolvedValueOnce(Response.json({ errors: [{ message: 'field not found' }] }))
  await expect(hardcover.findSimilar([1])).rejects.toThrow('did not understand the question: field not found')
  answer({ books: [{ id: 1, cached_similar_book_ids: [5] }] })
  expect(await hardcover.findSimilar([1])).toEqual(new Map([[1, [5]]]))
})

it('waits for its turn when it has asked a lot, and gives up when that takes too long', async () => {
  vi.useFakeTimers()
  fetchMock.mockImplementation(async () => Response.json({ data: {} }))
  const search = (id: number) => hardcover.findSimilar([id])
  await Promise.all(Array.from({ length: 10 }, (_, id) => search(id)))
  expect(fetchMock).toHaveBeenCalledTimes(10)
  const next = search(10)
  await vi.advanceTimersByTimeAsync(900)
  expect(fetchMock).toHaveBeenCalledTimes(10)
  await vi.advanceTimersByTimeAsync(200)
  await next
  expect(fetchMock).toHaveBeenCalledTimes(11)
  const many = Promise.allSettled(Array.from({ length: 20 }, (_, id) => search(20 + id)))
  await vi.advanceTimersByTimeAsync(30_000)
  const refused = (await many).filter(({ status }) => status === 'rejected') as PromiseRejectedResult[]
  expect(refused.length).toBeGreaterThan(0)
  expect(refused[0]!.reason.message).toBe('Too many questions for Hardcover at once')
})

it('finds popular books of a genre, if it is one of their most common ones', async () => {
  const tags = (...slugs: string[]) => slugs.map((tagSlug) => ({ tagSlug }))
  answer({
    books: [
      { id: 1, cached_tags: tags('fantasy', 'humor') },
      { id: 2, cached_tags: tags('a', 'b', 'c', 'humor') },
      { id: 3, cached_tags: null },
      { id: 4, cached_tags: tags('humor') },
    ],
  })
  expect(await hardcover.findPopular('humor')).toEqual([1, 4])
  expect(await hardcover.findPopular('humor')).toEqual([1, 4])
  expect(asked()).toEqual([{ genre: 'humor' }])
})
