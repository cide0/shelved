import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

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
const picture = (name: string, width?: number) => ({
  url: `https://assets.hardcover.app/${name}.jpg`,
  ...(width && { width, height: width * 1.5 }),
})
const momo = { title: 'Momo', author: 'Michael Ende', isbn: '9783522202558' }

it('sends the token and only what is needed', async () => {
  answer({ byIsbn: [], byTitle: [] })
  await hardcover.findIds([{ ...momo, title: 'Momo: Ein Roman', comment: 'Secret' } as typeof momo])
  const [address, options] = fetchMock.mock.lastCall!
  expect(String(address)).toBe('https://api.hardcover.app/v1/graphql')
  expect(new Headers(options!.headers).get('authorization')).toBe('Bearer secret')
  expect(asked()).toEqual([{ isbns: ['9783522202558'], titles: ['Momo: Ein Roman', 'Momo'] }])
  answer({ byIsbn: [], byTitle: [] })
  await hardcover.findIds([{ ...momo, title: 'Momo (Roman)' }])
  expect(asked().at(-1).titles).toEqual(['Momo (Roman)', 'Momo'])
})

it('finds all ids of a book, first by its ISBN and then by its title and author, the best known one first', async () => {
  answer({
    byIsbn: [{ isbn_13: momo.isbn, book: { id: 1, users_count: 5, canonical_id: null, contributions: [] } }],
    byTitle: [
      { title: 'Momo', book: { id: 4, users_count: 1, canonical_id: 1, contributions: by('M. Ende') } },
      { title: 'Momo', book: { id: 2, users_count: 9, canonical_id: null, contributions: by('Someone Else', 'Michael Ende') } },
      { title: 'Momo', book: { id: 3, users_count: 99, canonical_id: null, contributions: by('Another Author') } },
    ],
  })
  const emma = { title: 'Emma', author: 'Jane Austen', isbn: null }
  expect(await hardcover.findIds([momo, emma])).toEqual([[1, 2, 4], []])
  // Also remembers that there is nothing.
  expect(await hardcover.findIds([emma, momo])).toEqual([[], [1, 2, 4]])
  expect(fetchMock).toHaveBeenCalledTimes(1)
})

it('does not believe an ISBN that leads to another book, but accepts translations', async () => {
  const book = (id: number, name: string) => ({ id, users_count: 5, canonical_id: null, contributions: by(name) })
  answer({
    byIsbn: [
      { isbn_13: '9783161484100', title: 'Logik der Forschung', book: book(1, 'Karl Popper') },
      { isbn_13: '9783257229530', title: 'Der Vorleser', book: book(2, 'Bernhard Schlink') },
      { isbn_13: '9783596906468', title: 'Schuld und Sühne', book: book(3, 'Fyodor Dostoevsky') },
      { isbn_13: '9780307454546', title: 'The Girl with the Dragon Tattoo', book: book(4, 'Stieg Larsson') },
    ],
    byTitle: [],
  })
  const ids = await hardcover.findIds([
    { title: 'Test', author: 'Jörg Größer', isbn: '9783161484100' },
    { title: 'The Reader', author: 'B. Schlink', isbn: '9783257229530' },
    { title: 'Schuld und Suehne: Roman', author: 'Fjodor Dostojewski', isbn: '9783596906468' },
    { title: 'The Hobbit', author: 'J.R.R. Tolkien', isbn: '9780307454546' },
  ])
  expect(ids).toEqual([[], [2], [3], []])
})

it('never takes a volume for another one because both begin with the same title', async () => {
  const mistborn = { title: 'Mistborn', book: { id: 1, users_count: 6000, rating: 4.5, ratings_count: 9, contributions: by('Brandon Sanderson') } }
  answer({ byIsbn: [], byTitle: [mistborn] })
  const own = { title: 'Mistborn: The Well of Ascension', author: 'Brandon Sanderson', isbn: null }
  expect(await hardcover.findIds([own])).toEqual([[]])
  expect(asked()[0].titles).toEqual([own.title])
  answer({ s0: { results: { hits: [{ document: { id: '1', title: 'Mistborn', author_names: ['Brandon Sanderson'] } }] } } })
  expect(await hardcover.searchIds([own])).toEqual([[]])
})

it('knows the ratings of the books it has found, also from the main entry of a duplicate', async () => {
  const book = { users_count: 5, contributions: [], canonical_id: null }
  const other = '9780593135211'
  answer({
    byIsbn: [
      { isbn_13: momo.isbn, book: { ...book, id: 1, rating: 3, ratings_count: 1, canonical_id: 2, canonical: { rating: 4.26, ratings_count: 9 } } },
      { isbn_13: other, book: { ...book, id: 3, rating: null, ratings_count: 0 } },
    ],
    byTitle: [],
  })
  const [first, second] = await hardcover.findIds([momo, { ...momo, title: 'Emma', isbn: other }])
  expect(first).toEqual([2, 1])
  expect(hardcover.ratingOf(first!)).toEqual({ average: 4.3, count: 9 })
  expect(hardcover.ratingOf(second!)).toBeNull()
  expect(hardcover.ratingOf([])).toBeNull()
})

describe('the search', () => {
  const found = (...documents: object[]) => ({ results: { hits: documents.map((document) => ({ document })) } })

  it('finds titles that are written differently, but no other books', async () => {
    const prince = { title: 'The Little Prince', author_names: ['Antoine de Saint-Exupéry'], users_count: 5 }
    answer({
      s0: found(
        { ...prince, id: '7', title: 'Der kleine Prinz: Workbook' },
        { ...prince, id: '8', alternative_titles: ['Der Kleine Prinz'] },
        { ...prince, id: '9', alternative_titles: ['DER KLEINE PRINZ'], users_count: 99 },
        { ...prince, id: '10', title: 'Der kleine Prinz: Roman', author_names: ['Somebody Else'] },
      ),
      s1: null,
    })
    const own = { title: 'Der kleine Prinz (Roman)', author: 'Antoine de Saint-Exupéry, Ein Übersetzer', isbn: null }
    expect(await hardcover.searchIds([own, momo])).toEqual([[9, 8], []])
    expect(await hardcover.searchIds([momo, own])).toEqual([[], [9, 8]])
    expect(asked()).toEqual([{ q0: 'Der kleine Prinz Saint-Exupéry', q1: 'Momo Ende' }])
  })

  it('hardly waits for its turn', async () => {
    vi.useFakeTimers()
    fetchMock.mockImplementation(async () => Response.json({ data: {} }))
    const others = Promise.all(Array.from({ length: 10 }, (_, id) => hardcover.findSimilar([id])))
    await expect(hardcover.searchIds([momo, { ...momo, title: 'Emma' }])).rejects.toThrow('Too many questions')
    await others
    const one = hardcover.searchIds([momo])
    await vi.advanceTimersByTimeAsync(1000)
    expect(await one).toEqual([[]])
  })

  it('is only used for a few at once, and for the others the next time', async () => {
    const all = ['A', 'B', 'C', 'D'].map((title) => ({ ...momo, title }))
    answer({})
    expect(await hardcover.searchIds(all)).toEqual([[], [], [], []])
    answer({ s1: found({ id: '4', title: 'D', author_names: ['Michael Ende'] }) })
    expect(await hardcover.searchIds(all)).toEqual([[], [], [], [4]])
    expect(asked()).toEqual([{ q0: 'A Ende', q1: 'B Ende' }, { q0: 'C Ende', q1: 'D Ende' }])
  })
})

describe('covers', () => {
  const none = '9780593135211'

  it('are the largest ones of an ISBN, and only from Hardcover itself', async () => {
    const edition = (image: object | null, isbn_13 = momo.isbn) => ({ isbn_13, image })
    answer({
      editions: [
        edition(picture('unknown')),
        edition(picture('large', 400)),
        edition(picture('small', 98)),
        edition(null),
        edition({ url: 'https://assets.hardcover.app.evil.example/a.jpg', width: 900, height: 900 }),
        edition({ url: 'http://assets.hardcover.app/a.jpg' }, none),
        edition({ url: 5 }, none),
      ],
    })
    const expected = new Map([[momo.isbn, { url: picture('large').url, size: { width: 400, height: 600 } }], [none, null]])
    expect(await hardcover.findHardcoverCovers([momo.isbn, none])).toEqual(expected)
    // Also remembers that there is none.
    expect(await hardcover.findHardcoverCovers([none, momo.isbn])).toEqual(expected)
    expect(asked()).toEqual([{ isbns: [momo.isbn, none] }])
  })

  it('are already known from the books', async () => {
    const en = [{ title: 'Momo', isbn_13: momo.isbn, image: picture('momo', 300) }]
    answer({ books: [{ id: 1, title: 'Momo', contributions: by('Michael Ende'), en }] })
    await hardcover.loadBooks([1])
    expect((await hardcover.findHardcoverCovers([momo.isbn])).get(momo.isbn)?.url).toBe(picture('momo').url)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('are not remembered from the books if they are very small, or if a wider one is known', async () => {
    const load = async (id: number, isbn_13: string, width: number) => {
      const en = [{ title: 'Momo', isbn_13, image: picture(`momo${width}`, width) }]
      answer({ books: [{ id, title: 'Momo', contributions: by('Michael Ende'), en }] })
      await hardcover.loadBooks([id])
    }
    await load(1, momo.isbn, 98)
    answer({ editions: [{ isbn_13: momo.isbn, image: picture('large', 400) }] })
    const width = async () => (await hardcover.findHardcoverCovers([momo.isbn])).get(momo.isbn)!.size!.width
    expect(await width()).toBe(400)
    await load(2, momo.isbn, 300)
    expect(await width()).toBe(400)
    await load(3, momo.isbn, 500)
    expect(await width()).toBe(500)
  })

  it('don’t need a token', async () => {
    vi.stubEnv('HARDCOVER_API_TOKEN', '')
    expect(await hardcover.findHardcoverCovers([momo.isbn])).toEqual(new Map())
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('don’t wait long for their turn', async () => {
    vi.useFakeTimers()
    fetchMock.mockImplementation(async () => Response.json({ data: {} }))
    const others = Promise.all(Array.from({ length: 13 }, (_, id) => hardcover.findSimilar([id])))
    await expect(hardcover.findHardcoverCovers([momo.isbn])).rejects.toThrow('Too many questions for Hardcover at once')
    await vi.advanceTimersByTimeAsync(5000)
    await others
    await hardcover.findHardcoverCovers([momo.isbn])
    expect(asked().at(-1)).toEqual({ isbns: [momo.isbn] })
  })
})

it('finds the description of a book as text, with a safe address', async () => {
  answer({
    books: [
      { id: 1, slug: 'momo', description: ' ' },
      { id: 2, slug: '../login', description: 'Wrong address' },
      { id: 3, slug: 'momo-3', description: 'A <i>girl</i>\n\nand time<script>x</script>' },
      { id: 4, slug: 'momo-4', description: 'Another one' },
    ],
  })
  expect(await hardcover.findDescription([1, 2, 3, 4])).toEqual({
    summary: [{ text: 'A' }, { text: ' girl', italic: true }, { text: '\n\nand time' }],
    url: 'https://hardcover.app/books/momo-3',
  })
  expect(await hardcover.findDescription([1])).toBeNull()
  expect(await hardcover.findDescription([])).toBeNull()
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
        rating: 4.2496,
        ratings_count: 12,
        en: [{ title: 'Dune', isbn_13: '9780441172719', pages: 896, image: picture('dune', 300) }, { title: 'Dune', isbn_13: 'x', pages: 1 }],
        de: [{ title: null, isbn_13: '9783453317178', pages: -1, image: { url: 'https://evil.example/a.jpg' } }],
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
          series: { id: 7, volumes: [] },
          rating: { average: 4.2, count: 12 },
          editions: {
            en: [{ title: 'Dune', isbn: '9780441172719', pages: 896, cover: { url: picture('dune').url, size: { width: 300, height: 450 } } }],
            de: [{ title: 'Dune', isbn: '9783453317178', pages: null, cover: null }],
          },
        },
      ],
    ]),
  )
})

it('sorts the volumes of a series and leaves out what is in between', async () => {
  const volume = (position: number | null, book_id: number) => ({ position, book_id })
  const book_series = [volume(2, 20), volume(1, 10), volume(1.5, 15), volume(1, 11), volume(null, 99)]
  const book = { title: 'Momo', contributions: by('Michael Ende') }
  answer({
    books: [
      { ...book, id: 10, featured_book_series: { series_id: 7, series: { book_series } } },
      { ...book, id: 5, featured_book_series: { series_id: 8, series: null } },
    ],
  })
  const found = await hardcover.loadBooks([10, 5])
  expect(found.get(10)!.series).toEqual({ id: 7, volumes: [[10, 11], [20]] })
  expect(found.get(5)!.series).toEqual({ id: 8, volumes: [] })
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
  // So that it is not in the log again.
  await expect(hardcover.findSimilar([1])).rejects.toMatchObject({ message: expect.stringContaining(reason), cause: 'paused' })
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
  expect(asked()).toEqual([{ tag: 'humor' }])
})

it('finds popular books with a mood, those first that have it more than any other', async () => {
  const tags = (counts: Record<string, number>) => Object.entries(counts).map(([tagSlug, count]) => ({ tagSlug, count }))
  answer({
    books: [
      { id: 1, cached_tags: tags({ adventurous: 300, funny: 100 }) },
      { id: 2, cached_tags: tags({ funny: 30, sad: 10 }) },
      { id: 3, cached_tags: tags({ funny: 4 }) },
      { id: 4, cached_tags: tags({ sad: 50 }) },
      { id: 5, cached_tags: null },
      { id: 6, cached_tags: tags({ dark: 5, sad: 5, tense: 5, funny: 5 }) },
      { id: 7, cached_tags: tags({ funny: 5, sad: 5 }) },
    ],
  })
  expect(await hardcover.findByMood('funny')).toEqual([2, 7, 1, 6])
  expect(await hardcover.findByMood('funny')).toEqual([2, 7, 1, 6])
  expect(asked()).toEqual([{ tag: 'funny' }])
})
