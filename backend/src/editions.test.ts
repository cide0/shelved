import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type * as Editions from './editions.ts'
import { areSameBook, isSameBook } from './editions.ts'

const isSame = (title: string, author: string, edition: { title: string; subtitle?: string; authors?: string[] }) =>
  isSameBook({ title, author }, { subtitle: '', authors: [], ...edition })

describe('the same book', () => {
  it.each([
    ['Momo', 'Michael Ende', 'MOMO!', '', ['Michael Ende']],
    ['Momo', 'Michael Ende', 'Momo', 'oder Die seltsame Geschichte von den Zeit-Dieben', ['Michael Ende']],
    // What kind of book it is.
    ['Altes Land', 'Dörte Hansen', 'Altes Land: Roman', '', ['Dörte Hansen']],
    ['Altes Land: Roman', 'Dörte Hansen', 'Altes Land', '', ['Dörte Hansen']],
    ['Dune', 'Frank Herbert', 'Dune', 'A Novel', ['Frank Herbert']],
    ['Dune (Roman)', 'Frank Herbert', 'Dune - A Novel', '', ['Frank Herbert']],
    // A subtitle can also be a part of the title.
    ['Darm mit Charme: Alles über ein Organ', 'Giulia Enders', 'Darm mit Charme', 'Alles über ein Organ', ['Giulia Enders']],
    // Accents, umlauts and names.
    ['Das Parfüm', 'Patrick Suskind', 'Das Parfum', '', ['Patrick Süskind']],
    ['Herkunft', 'Sasa Stanisic', 'Herkunft', '', ['Saša Stanišić']],
    ['Emma', 'J. K. Rowling', 'Emma', '', ['Joanne K. Rowling']],
    ['Emma', 'J.K. Rowling', 'Emma', '', ['J. K. Rowling']],
    // Several authors, in any order, and translators.
    ['Good Omens', 'Terry Pratchett, Neil Gaiman', 'Good Omens', '', ['Neil Gaiman', 'Terry Pratchett']],
    ['Good Omens', 'Terry Pratchett, Neil Gaiman', 'Good Omens', '', ['Terry Pratchett']],
    ['It', 'Stephen King', 'It', '', ['Stephen King', 'A Translator']],
    // These words belong to the title itself.
    ['A Study in Scarlet', 'Arthur Conan Doyle', 'A Study in Scarlet', '', ['Arthur Conan Doyle']],
  ])('%s by %s is also "%s", "%s"', (title, author, other, subtitle, authors) => {
    expect(isSame(title, author, { title: other, subtitle, authors })).toBe(true)
  })

  it.each([
    // Study guides and books about the book.
    ['Die Verwandlung', 'Franz Kafka', 'Lektüreschlüssel. Franz Kafka: Die Verwandlung', '', ['Wilhelm Große']],
    ['Die Verwandlung', 'Franz Kafka', 'Die Verwandlung', 'Textausgabe mit Materialien', ['Franz Kafka']],
    ['Die Verwandlung', 'Franz Kafka', 'Die Verwandlung', '', ['Wilhelm Große', 'Franz Kafka']],
    ['Die Verwandlung', 'Franz Kafka', 'Franz Kafka, Die Verwandlung', '', ['Franz Kafka']],
    ['The Hitchhiker’s Guide to the Galaxy', 'Douglas Adams', 'The Hitchhiker’s Guide to the Galaxy', 'Study Guide', ['Douglas Adams']],
    ['Achtsam morden', 'Karsten Dusse', 'Achtsam morden', 'XXL-Leseprobe', ['Karsten Dusse']],
    // Other books of a series, and collections.
    ['Momo', 'Michael Ende', 'Momo und Jim Knopf', '', ['Michael Ende']],
    ['QualityLand', 'Marc-Uwe Kling', 'QualityLand 2.0', '', ['Marc-Uwe Kling']],
    ['Harry Potter: Der Stein', 'J. K. Rowling', 'Harry Potter', 'Die Kammer', ['J. K. Rowling']],
    ['Harry Potter: Der Stein', 'J. K. Rowling', 'Harry Potter', '', ['J. K. Rowling']],
    ['Der Schwarm', 'Frank Schätzing', 'Der Schwarm', 'Band 2', ['Frank Schätzing']],
    // Other authors.
    ['Momo', 'Michael Ende', 'Momo', '', ['Jonathan Garfinkel']],
    ['Momo', 'Michael Ende', 'Momo', '', ['Thomas Ende']],
    ['Momo', 'Ende', 'Momo', '', ['Michael Ende']],
    ['Good Omens', 'Terry Pratchett, Neil Gaiman', 'Good Omens', '', ['Neil Gaiman']],
    // Without an author, nobody knows.
    ['Momo', 'Michael Ende', 'Momo', '', []],
    ['Momo', '', 'Momo', '', []],
    ['Momo', '?', 'Momo', '', ['?']],
    ['?', 'Michael Ende', '!', '', ['Michael Ende']],
  ])('%s by %s is not "%s", "%s"', (title, author, other, subtitle, authors) => {
    expect(isSame(title, author, { title: other, subtitle, authors })).toBe(false)
  })
})

describe('two books in the app', () => {
  it.each([
    [false, 'Das Parfüm', 'Patrick Süskind', 'Das Parfüm: Die Geschichte eines Mörders', 'Patrick Süskind'],
    [true, 'Das Parfüm', 'Patrick Süskind', 'DAS PARFUM', 'Patrick Suskind'],
    [true, 'Altes Land: Roman', 'Dörte Hansen', 'Altes Land', 'Dörte Hansen'],
    [true, 'Emma', 'J. K. Rowling', 'Emma', 'Joanne K. Rowling'],
    [true, 'Good Omens', 'Terry Pratchett, Neil Gaiman', 'Good Omens', 'Neil Gaiman,Terry Pratchett'],
    // Also words with which the search at Google leaves out books about the book.
    [true, 'Lektüre für Minuten', 'Hermann Hesse', 'Lekture fur Minuten', 'Hermann Hesse'],
    [true, 'Note-Book', 'A. Author', 'NOTE BOOK', 'Anna Author'],
    [false, 'Emma', 'Jane Austen', 'Emma', 'Alexander McCall Smith'],
    [false, 'Momo', 'Ende', 'Momo', 'Michael Ende'],
    [false, 'Dune', 'Frank Herbert', 'Dune: Graphic Novel', 'Frank Herbert'],
    [false, '?', 'Michael Ende', '!', 'Michael Ende'],
  ])('is %s for %s by %s and %s by %s, in both directions', (same, title, author, otherTitle, otherAuthor) => {
    const [one, other] = [{ title, author }, { title: otherTitle, author: otherAuthor }]
    expect([areSameBook(one, other), areSameBook(other, one)]).toEqual([same, same])
  })
})

describe('the summary and the preview', () => {
  let findAtGoogle: typeof Editions.findAtGoogle
  const fetchMock = vi.fn<typeof fetch>()
  beforeEach(async () => {
    // Nothing is remembered from the test before.
    vi.resetModules()
    ;({ findAtGoogle } = await import('./editions.ts'))
    vi.stubGlobal('fetch', fetchMock)
    vi.stubEnv('GOOGLE_BOOKS_API_KEY', 'secret-key')
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })
  afterEach(() => {
    fetchMock.mockReset()
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
    vi.useRealTimers()
  })
  const answer = (body: unknown, status = 200) => fetchMock.mockResolvedValueOnce(Response.json(body, { status }))
  /** The questions so far, with the language that they are limited to. */
  const asked = () =>
    fetchMock.mock.calls.map(([address]) => {
      const { pathname, searchParams } = new URL(String(address))
      const [q, language] = [searchParams.get('q'), searchParams.get('langRestrict')]
      return [pathname.split('/volumes')[1], q, language].filter(Boolean).join(' ')
    })

  const isbn = '9783522202107'
  const momo = { title: 'Momo', author: 'Michael Ende', isbn, googleId: null }
  interface Fields {
    title?: string
    authors?: string[]
    description?: string
    language?: string
    preview?: string
    embeddable?: boolean
    isbn?: string
  }
  const volume = (id: string, { preview, embeddable = true, isbn, ...info }: Fields = {}) => ({
    id: id.padEnd(12, '0'),
    volumeInfo: {
      title: 'Momo',
      authors: ['Michael Ende'],
      language: 'de',
      ...info,
      industryIdentifiers: isbn ? [{ type: 'ISBN_13', identifier: isbn }] : [],
    },
    accessInfo: { embeddable, viewability: preview ?? 'NO_PAGES' },
  })
  const id = (start: string) => start.padEnd(12, '0')
  const nothing = { summary: null, summaryId: null, previewId: null }

  it('asks only once when the edition has both', async () => {
    answer(volume('exact', { description: '<b>Time</b>', preview: 'PARTIAL' }))
    expect(await findAtGoogle({ ...momo, googleId: id('exact') })).toEqual({
      summary: [{ text: 'Time', bold: true }],
      summaryId: id('exact'),
      previewId: id('exact'),
    })
    expect(asked()).toEqual([`/${id('exact')}`])
  })

  it('looks up the book itself when the search for its ISBN leaves out the summary', async () => {
    answer({ items: [volume('wrong', { description: 'Wrong' }), volume('exact', { isbn, preview: 'ALL_PAGES' })] })
    answer(volume('exact', { isbn, description: 'Time', preview: 'ALL_PAGES' }))
    expect(await findAtGoogle(momo)).toEqual({ summary: [{ text: 'Time' }], summaryId: id('exact'), previewId: id('exact') })
    expect(asked()).toEqual([`isbn:${isbn}`, `/${id('exact')}`])
  })

  it('takes only what is missing from other editions', async () => {
    answer(volume('exact', { description: 'Time' }))
    answer({
      items: [
        volume('guide', { title: 'Momo. Lektürehilfe', preview: 'PARTIAL' }),
        volume('closed', { preview: 'PARTIAL', embeddable: false }),
        volume('ebook', { description: 'Another one', preview: 'PARTIAL' }),
        volume('later', { preview: 'ALL_PAGES' }),
      ],
    })
    expect(await findAtGoogle({ ...momo, googleId: id('exact') })).toEqual({
      summary: [{ text: 'Time' }],
      summaryId: id('exact'),
      previewId: id('ebook'),
    })
    expect(asked()).toEqual([`/${id('exact')}`, 'intitle:"Momo" inauthor:Ende de'])
  })

  it('looks up one other edition when no search has a summary', async () => {
    answer({ items: [] })
    answer({ items: [volume('one'), volume('ebook', { preview: 'PARTIAL' })] })
    answer(volume('ebook', { description: 'Time', preview: 'PARTIAL' }))
    expect(await findAtGoogle(momo)).toEqual({ summary: [{ text: 'Time' }], summaryId: id('ebook'), previewId: id('ebook') })
    expect(asked()).toEqual([`isbn:${isbn}`, 'intitle:"Momo" inauthor:Ende de', `/${id('ebook')}`])
  })

  it('prefers the language of the book', async () => {
    answer(volume('exact', { language: 'en' }))
    answer({ items: [volume('german', { description: 'Zeit' }), volume('english', { language: 'en', description: 'Time' })] })
    const { summaryId } = await findAtGoogle({ ...momo, googleId: id('exact') })
    expect(summaryId).toBe(id('english'))
    expect(asked()[1]).toBe('intitle:"Momo" inauthor:Ende en')
    // Without any sign of it, all are searched, and the most common one counts.
    const others = [volume('one', { language: 'it', description: 'Tempo' }), volume('two', { description: 'Zeit' }), volume('three')]
    answer({ items: others })
    expect((await findAtGoogle({ ...momo, isbn: null })).summaryId).toBe(id('two'))
    expect(asked()[2]).toBe('intitle:"Momo" inauthor:Ende')
  })

  it('goes on when Google no longer has the edition, and searches without the subtitle', async () => {
    answer({}, 404)
    answer({ items: [] })
    expect(await findAtGoogle({ ...momo, title: 'Momo: "Ein" Roman', googleId: id('gone') })).toEqual(nothing)
    expect(asked()[1]).toBe('intitle:"Momo" inauthor:Ende de')
  })

  it('remembers answers for some hours, also that there is nothing', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    fetchMock.mockImplementation(async () => Response.json({}))
    // Two at the same time are only one, too.
    expect(await Promise.all([findAtGoogle(momo), findAtGoogle(momo)])).toEqual([nothing, nothing])
    await findAtGoogle(momo)
    expect(fetchMock).toHaveBeenCalledTimes(2)
    vi.advanceTimersByTime(6 * 60 * 60_000)
    await findAtGoogle(momo)
    expect(fetchMock).toHaveBeenCalledTimes(4)
  })

  it('does not remember failures, but shows what it has found before', async () => {
    answer(volume('exact', { description: 'Time' }))
    answer({}, 503)
    const book = { ...momo, googleId: id('exact') }
    expect(await findAtGoogle(book)).toEqual({ summary: [{ text: 'Time' }], summaryId: id('exact'), previewId: null })
    answer({}, 503)
    expect(await findAtGoogle(book)).toEqual(nothing)
    answer({}, 429)
    expect(await findAtGoogle(book)).toEqual(nothing)
    // From now on, Google is left alone for a while.
    expect(await findAtGoogle(book)).toEqual(nothing)
    expect(fetchMock).toHaveBeenCalledTimes(4)
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain('secret-key')
  })

  it('asks nobody without a key', async () => {
    vi.stubEnv('GOOGLE_BOOKS_API_KEY', '')
    expect(await findAtGoogle({ ...momo, googleId: id('exact') })).toEqual(nothing)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('copes with nonsense', async () => {
    answer({ items: [null, 7, { id: 'short' }, { id: id('a') }, { id: id('b'), volumeInfo: { title: 7, authors: 'x', industryIdentifiers: {}, description: [] }, accessInfo: 'x' }] })
    answer({ items: 'x' })
    expect(await findAtGoogle(momo)).toEqual(nothing)
  })
})
