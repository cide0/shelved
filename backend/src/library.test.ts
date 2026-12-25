import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { isSimilar, readRecords, searchLibrary } from './library.ts'

// Shortened real records from the German National Library, one field in each line. "˜" and "œ" stand
// for the invisible marks around "Der" and other words that do not count for sorting.
const xml = (record: string) => {
  const text = (value: string) =>
    value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('˜', '&#152;').replaceAll('œ', '&#156;')
  const lines = record.trim().split('\n').map((line) => {
    const [tag, ...rest] = line.trim().split(' ')
    const value = rest.join(' ')
    if (tag === 'leader') return `<leader>${value}</leader>`
    if (tag! < '010') return `<controlfield tag="${tag}">${value}</controlfield>`
    const parts = value.slice(1).split(' $').map((part) => {
      return `      <subfield code="${part[0]}">${text(part.slice(2))}</subfield>\n`
    })
    return `<datafield tag="${tag}" ind1=" " ind2=" ">\n${parts.join('')}    </datafield>`
  })
  return `<record xmlns="http://www.loc.gov/MARC21/slim" type="Bibliographic">\n    ${lines.join('\n    ')}\n  </record>`
}
const answer = (records: string[], total = records.length) =>
  `<?xml version="1.0" encoding="UTF-8"?>
<searchRetrieveResponse xmlns="http://www.loc.gov/zing/srw/"><version>1.1</version><numberOfRecords>${total}</numberOfRecords><records>${records
    .map((record) => `<record><recordData>${xml(record)}</recordData></record>`)
    .join('')}</records></searchRetrieveResponse>`

const start = 'leader 00000pam a2200000 cc4500\n007 tu\n'
const band = '338 $a Band $b nc $2 rdacarrier'

const verwandlung = `${start}008 260406s2027    gw ||||| |||| 00||||ger
020 $a 9783328115380 $c : EUR 10.00 (DE) $9 978-3-328-11538-0
020 $a 3328115382 $9 3-328-11538-2
100 $a Kafka, Franz $d 1883-1924 $e Verfasser $4 aut $2 gnd
245 $a ˜Dieœ Verwandlung $b Penguin Klassiker - Mit einem Nachwort von Peter Staengle $c Franz Kafka
300 $a 96 Seiten $c 19.1 cm, 115 g
${band}
700 $a Staengle, Peter $d 1953- $e Verfasser eines Nachworts $4 waw $2 gnd`

const hoerbuch = `leader 00000nim a2200000 cc4500
007 sd||||||||||||
008 260406s2026    gw ||||| |||| 00||||ger
020 $a 9783844558272
100 $a Tolkien, J. R. R. $4 aut
245 $a ˜Derœ Hobbit $c gelesen von Gert Heidenreich
300 $a 1 CD
338 $a Audiodisk $b sd`

const book = (fields: string, year = 2020) => `${start}008 100101s${year}    gw ||||| |||| 00||||ger\n${fields}`
const read = (fields: string) => readRecords(answer([book(fields)]))[0]

describe('records', () => {
  it('become tidy books', () => {
    expect(readRecords(answer([verwandlung]))).toEqual([
      {
        title: 'Die Verwandlung',
        original: '',
        author: 'Franz Kafka',
        isbn: '9783328115380',
        pages: 96,
        year: 2027,
        googleId: null,
        coverUrl: null,
      },
    ])
  })

  it('are left out when they are no printed books', () => {
    const game = book('245 $a CreArt, Malen nach Zahlen Harry Potter\n338 $a Gegenstand $b nr')
    const ebook = verwandlung.replace('007 tu', '007 cr||||||||||||')
    const article = verwandlung.replace('00000pam', '00000naa')
    const untitled = book('100 $a Kafka, Franz $4 aut')
    expect(readRecords(answer([hoerbuch, game, ebook, article, untitled]))).toEqual([])
  })

  it.each([
    ['$a ˜"Dieœ größte Eselei meines Lebens" $b wie Albert Einstein', '"Die größte Eselei meines Lebens"'],
    ['$a Harry Potter und der Stein der Weisen (Harry Potter 1) $c J.K. Rowling', 'Harry Potter und der Stein der Weisen'],
    ['$a Harry Potter $n 1. $p Harry Potter und der Stein der Weisen $c Joanne K. Rowling', 'Harry Potter und der Stein der Weisen'],
    ['$a ˜Dasœ Lied von Eis und Feuer $n 1. $p ˜Dieœ Herren von Winterfell / ins Dt. übertr. von Jörn Ingwersen', 'Das Lied von Eis und Feuer: Die Herren von Winterfell'],
    ['$a Zeitreisen $n Band 3 $c Jody Revenson', 'Zeitreisen, Band 3'],
    ['$a Tom & Jerry <3', 'Tom & Jerry <3'],
    ['$a Gru\u0308ne Tomaten :', 'Grüne Tomaten'],
    [`$a ${'lang '.repeat(100)}`, 'lang '.repeat(60).trim()],
  ])('%s has the right title', (field, title) => {
    expect(read(`245 ${field}`)?.title).toBe(title)
  })

  it.each([
    ['100 $a Goethe, Johann Wolfgang von $4 aut', 'Johann Wolfgang von Goethe'],
    ['100 $a Davidson, J. $4 aut\n700 $a Davidson, J. $4 aut\n700 $a Gregory, Kate $4 aut\n700 $a Fritz, Klaus $4 trl', 'J. Davidson, Kate Gregory'],
    ['100 $a Kafka, Franz\n700 $a Fritz, Klaus $4 trl', 'Franz Kafka'],
    ['100 $a Wenzel, David $4 ill\n700 $a Dixon, Chuck $4 aut', 'Chuck Dixon'],
    ['700 $a Kunkel-Razum, Kathrin $4 edt\n710 $a Bibliographisches Institut $4 isb', 'Kathrin Kunkel-Razum'],
    ['710 $a Dudenredaktion $4 aut $4 edt', 'Dudenredaktion'],
    ['700 $a Fritz, Klaus $4 trl', ''],
    [Array(40).fill(0).map((_, i) => `700 $a Nummer${i}, Autorin $4 aut`).join('\n'), Array(17).fill(0).map((_, i) => `Autorin Nummer${i}`).join(', ')],
  ])('%s has the right author', (fields, author) => {
    expect(read(`245 $a Titel\n${fields}`)?.author).toBe(author)
  })

  it.each([
    ['312 S.', 312],
    ['XII, 312 Seiten', 312],
    ['circa 210 Seiten', 210],
    ['172 Seiten, 35 ungezählte Seiten', 172],
    ['28 ungezählte Seiten', 28],
    ['[16] S.', 16],
    ['72 S', 72],
    ['95 pages', 95],
    ['249 p.', 249],
    ['800 Seiten in 2 Teilen', 800],
    ['1 gefaltetes Blatt (6 Seiten)', 6],
    ['1 Band (verschiedene Seitenzählungen)', null],
    ['7 Bände', null],
    ['91 Bl.', null],
    ['12000 Seiten', null],
  ])('"%s" has the right number of pages', (text, pages) => {
    expect(read(`245 $a Titel\n300 $a ${text}`)?.pages).toBe(pages)
  })

  it('without ISBN, year or pages are fine', () => {
    const old = `${start}008 990101nuuuu    gw ||||| |||| 00||||ger\n020 $z 3551551670\n245 $a Titel\n100 $a Ende, Michael $4 aut`
    expect(readRecords(answer([old]))[0]).toMatchObject({ isbn: null, year: null, pages: null })
    expect(read('020 $a 3-551-55167-7\n245 $a Titel')?.isbn).toBe('9783551551672')
  })
})

const fetchMock = vi.fn<typeof fetch>()
beforeEach(() => void vi.stubGlobal('fetch', fetchMock))
afterEach(() => {
  fetchMock.mockReset()
  vi.unstubAllGlobals()
})
const answers = (...list: string[]) => {
  for (const text of list) fetchMock.mockResolvedValueOnce(new Response(text))
}
const booksOf = async (text: string) => (await searchLibrary(text)).books
const queries = () =>
  fetchMock.mock.calls.map(([address]) => new URL(String(address)).searchParams.get('query'))

describe('a search', () => {
  const inGermanOrEnglish = ' and mat=books and (spr=ger or spr=eng)'

  it('looks for each word in title and author', async () => {
    answers(answer([verwandlung]))
    const books = await booksOf('Kafka  Verwandlung')
    expect(books).toEqual([
      { title: 'Die Verwandlung', author: 'Franz Kafka', isbn: '9783328115380', pages: 96, year: 2027, googleId: null, coverUrl: null },
    ])
    expect(queries()).toEqual([
      `(tit="Kafka" or atr="Kafka") and (tit="Verwandlung" or atr="Verwandlung")${inGermanOrEnglish}`,
    ])
  })

  it('takes nothing from the text as a command', async () => {
    answers(answer([verwandlung]))
    await searchLibrary('"a" or* tit=\\x & – ?? größte')
    expect(queries()).toEqual([
      `(tit="a" or atr="a") and (tit="or" or atr="or") and (tit="tit=" or atr="tit=")` +
        ` and (tit="x" or atr="x") and (tit="größte" or atr="größte")${inGermanOrEnglish}`,
    ])
  })

  it('asks nothing without any letter or number', async () => {
    expect(await booksOf(' ?! "*" ')).toEqual([])
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('goes on in all languages and with the beginning of the last word', async () => {
    answers(answer([]), answer([verwandlung]))
    expect(await booksOf('kafka verw')).toHaveLength(1)
    expect(queries()[1]).toBe('(tit="kafka" or atr="kafka") and (tit="verw*" or atr="verw*") and mat=books')
  })

  it('does not look for the beginning of very short words', async () => {
    answers(answer([]), answer([]))
    expect(await booksOf('kafka ve')).toEqual([])
    expect(queries()[1]).toContain('tit="ve"')
  })

  it('finds an ISBN by its number', async () => {
    answers(answer([verwandlung]))
    await searchLibrary('3-328-11538-2')
    expect(queries()).toEqual(['num="9783328115380"'])
  })

  it('leaves out books that only name the ISBN as a wrong one', async () => {
    const stray = book('245 $a Mein Bio-Kochtagebuch\n020 $z 9783161484100')
    const popper = book('245 $a Logik der Forschung\n020 $a 9783161484100')
    answers(answer([stray, popper]), answer([stray]))
    expect((await booksOf('9783161484100')).map(({ title }) => title)).toEqual(['Logik der Forschung'])
    // Better than nothing, as the number may be printed in the book.
    expect(await booksOf('9783161484100')).toHaveLength(1)
  })

  it('asks for the whole title when there are too many books', async () => {
    const hobbit = book('245 $a The hobbit\n100 $a Tolkien, J. R. R. $4 aut')
    answers(answer([verwandlung], 865), answer([]), answer([hobbit]))
    expect((await booksOf('the hobbit'))[0]!.title).toBe('The hobbit')
    expect(queries()[2]).toBe('tst="the hobbit" and mat=books and (spr=ger or spr=eng)')
  })

  it('asks for literature again when there are too many books', async () => {
    const colouring = book('245 $a Harry Potter - Das Malbuch\n020 $a 9783833249204')
    const novel = book('245 $a Harry Potter und der Feuerkelch\n100 $a Rowling, J. K. $4 aut\n020 $a 9783551559258')
    answers(answer([colouring], 865), answer([novel, colouring], 553), answer([]))
    const books = await booksOf('harry potter')
    expect(books).toHaveLength(2)
    expect(queries()[1]).toContain('(sgt=B or sgt=K or sgt=810 or sgt=820 or sgt=830)')
  })

  it('knows that these books have the title, even when it is not to be seen', async () => {
    const tolkien = (title: string) => book(`245 $a ${title}\n100 $a Tolkien, J. R. R. $4 aut`)
    const [small, bombadil] = [tolkien('˜Derœ kleine Hobbit'), tolkien('˜Theœ Hobbit Song Book')]
    answers(answer([bombadil, small], 865), answer([bombadil]), answer([small]))
    expect((await booksOf('the hobbit')).map(({ title }) => title)).toEqual(['Der kleine Hobbit', 'The Hobbit Song Book'])
  })

  it('keeps the first books when the library then refuses to answer', async () => {
    answers(answer([verwandlung], 865), answer([]))
    fetchMock.mockResolvedValueOnce(new Response('', { status: 429 }))
    const { books, incomplete } = await searchLibrary('kafka')
    expect([books.length, incomplete]).toEqual([1, true])
    answers(answer([verwandlung], 865), answer([]), answer([]))
    expect((await searchLibrary('kafka')).incomplete).toBe(false)
  })

  it('fails when the library does not answer or does not understand', async () => {
    fetchMock.mockResolvedValueOnce(new Response('', { status: 503 }))
    await expect(searchLibrary('kafka')).rejects.toThrow('services.dnb.de answered with 503')
    answers('<searchRetrieveResponse><diagnostics>General System Error</diagnostics></searchRetrieveResponse>')
    await expect(searchLibrary('kafka')).rejects.toThrow('did not understand')
  })
})

describe('the order', () => {
  const by = (title: string, author: string, year: number, more = '') =>
    book(`245 $a ${title}\n100 $a ${author} $4 aut\n${more}`, year)
  const order = async (text: string, records: string[]) => {
    answers(answer(records))
    return (await booksOf(text)).map(({ title, author, year }) => `${title}, ${author}, ${year}`)
  }

  it('starts with the exact title, and with the newest edition', async () => {
    expect(
      await order('der prozess kafka', [
        by('Kafkas "Der Prozess". Eine Einführung', 'Muster, Eva', 2026),
        by('˜Derœ Prozess und andere Texte', 'Kafka, Franz', 2025),
        by('˜Derœ Prozess', 'Kafka, Franz', 2010),
        by('˜Derœ Prozeß', 'Kafka, Franz', 2024),
        by('Briefe', 'Kafka, Franz', 2026, '700 $a Prozess, Peter $4 aut'),
      ]),
    ).toEqual([
      'Der Prozeß, Franz Kafka, 2024',
      'Der Prozess, Franz Kafka, 2010',
      'Der Prozess und andere Texte, Franz Kafka, 2025',
      'Kafkas "Der Prozess". Eine Einführung, Eva Muster, 2026',
      'Briefe, Franz Kafka, Peter Prozess, 2026',
    ])
  })

  it('starts with the newest edition of each book by an author', async () => {
    const editions = [2021, 2023, 2022].map((year) => by('Momo', 'Ende, Michael', year))
    const others = [by('Neues', 'Ende, Michael', 2026), by('Jim Knopf', 'Ende, Michael', 2019), by('Jim Knopf', 'Ende, Michael', 2020)]
    const about = by('Michael Ende', 'Muster, Eva', 2026)
    expect(await order('michael ende', [about, ...others, ...editions])).toEqual([
      'Momo, Michael Ende, 2023',
      'Jim Knopf, Michael Ende, 2020',
      'Neues, Michael Ende, 2026',
      'Michael Ende, Eva Muster, 2026',
      'Momo, Michael Ende, 2022',
      'Jim Knopf, Michael Ende, 2019',
      'Momo, Michael Ende, 2021',
    ])
  })

  it('goes on with the books that have the most editions', async () => {
    const editions = [2021, 2022].map((year) => by('Momo und mehr', 'Ende, Michael', year))
    expect(await order('momo', [by('Momo heute', 'Muster, Eva', 2026), ...editions])).toEqual([
      'Momo und mehr, Michael Ende, 2022',
      'Momo und mehr, Michael Ende, 2021',
      'Momo heute, Eva Muster, 2026',
    ])
  })

  it('leaves out old editions when there is no space for all, but keeps at least 4 of each', async () => {
    const editions = (title: string, count: number) =>
      Array.from({ length: count }, (_, i) => by(title, 'Ende, Michael', 1980 + i))
    const count = (books: string[], title: string) => books.filter((book) => book.startsWith(title)).length
    const few = await order('ende', [...editions('Momo', 30), ...editions('Jim', 10)])
    expect([count(few, 'Momo'), count(few, 'Jim')]).toEqual([20, 10])
    expect(few[0]).toBe('Momo, Michael Ende, 2009')
    const many = 'ABCDEFGH'.split('').flatMap((title) => editions(title, 6))
    const books = await order('ende', many)
    expect([books.length, count(books, 'A'), count(books, 'H')]).toEqual([30, 4, 2])
  })

  it('shows the books of an author before books about them', async () => {
    const about = by('Kafka in Bagdad', 'Nörtemann, Stefan', 2026)
    expect(await order('kafka', [about, by('Das Schloss', 'Kafka, Franz', 2020)])).toEqual([
      'Das Schloss, Franz Kafka, 2020',
      'Kafka in Bagdad, Stefan Nörtemann, 2026',
    ])
  })

  it('knows the original title, but starts with books that have it themselves', async () => {
    const es = by('Es', 'King, Stephen', 2019, '240 $0 (DE-588)7723444-3 $a It')
    // Not every edition names it.
    const old = by('Es', 'King, Stephen', 2022)
    expect(await order('it king', [by('Hug it out', 'King, Davidson', 2024), old, es])).toEqual([
      'Es, Stephen King, 2022',
      'Es, Stephen King, 2019',
      'Hug it out, Davidson King, 2024',
    ])
    const hobbit = by('˜Derœ kleine Hobbit', 'Tolkien, J. R. R.', 2024, '240 $a ˜Theœ hobbit')
    expect(await order('the hobbit', [hobbit, by('˜Theœ Hobbit', 'Tolkien, J. R. R.', 2003)])).toEqual([
      'The Hobbit, J. R. R. Tolkien, 2003',
      'Der kleine Hobbit, J. R. R. Tolkien, 2024',
    ])
  })

  it('shows all editions when the title is exact, but at most 30 books', async () => {
    const editions = Array.from({ length: 40 }, (_, i) => by('Momo', 'Ende, Michael', 1980 + i))
    expect(await order('momo', editions)).toHaveLength(30)
  })

  it('leaves out duplicates', async () => {
    const pages = '300 $a 335 S.'
    const isbn = '020 $a 9783551551672'
    expect(
      await order('momo', [
        by('Momo', 'Ende, Michael', 2000, pages),
        by('Momo', 'Ende, Michael', 2000, `${isbn}\n${pages}`),
        by('Momo', 'Ende, Michael', 2000, `${isbn}\n${pages}`),
        by('Momo', 'Ende, Michael', 2000, pages),
        by('Momo', 'Ende, Michael', 1999, pages),
        by('Momo', 'Ende, Michael', 1999, pages),
      ]),
    ).toEqual(['Momo, Michael Ende, 2000', 'Momo, Michael Ende, 1999'])
  })
})

it.each([
  ['weir', true],
  ['ein astronot', true],
  ['the project', false],
  // Only small words.
  ['der', false],
])('"%s" is similar to a book: %s', (text, expected) => {
  const [astronaut] = readRecords(answer([`${start}100 $a Weir, Andy $4 aut\n245 $a ˜Derœ Astronaut`]))
  expect(isSimilar(astronaut!, text)).toBe(expected)
})
