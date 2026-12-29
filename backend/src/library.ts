// Searches the German National Library: https://www.dnb.de/EN/sru
import { maxPages, maxText, readIsbn, type FoundBook } from '../../shared/books.ts'
import { loadFile } from './outside.ts'

const maxBooks = 30
// The library answers with the newest books first, and with at most 100 at once.
const maxRecords = 100

// Fiction and books for children, as the library sorts them.
const literature = '(sgt=B or sgt=K or sgt=810 or sgt=820 or sgt=830)'

interface LibraryAnswer {
  books: FoundBook[]
  /** Whether the library has stopped to answer, so that there may be more books. */
  incomplete: boolean
}

/** Throws when the library does not answer. */
export async function searchLibrary(text: string, signal?: AbortSignal): Promise<LibraryAnswer> {
  const isbn = readIsbn(text)
  if (isbn) {
    const books = withoutDuplicates((await ask(`num="${isbn}"`, signal)).books)
    // Others only name it as a wrong number.
    const exact = books.filter((book) => book.isbn === isbn)
    return { books: (exact.length > 0 ? exact : books).map(toFoundBook), incomplete: false }
  }

  const words = searchWords(text).filter((word) => word !== '&')
  if (words.length === 0) return { books: [], incomplete: false }
  const languages = '(spr=ger or spr=eng)'
  const query = `${inTitleOrAuthor(words)} and ${languages}`
  const { books, total } = await ask(query, signal)
  let incomplete = false
  // The library only sends the newest ones. Otherwise calendars and coloring books hide the novels about
  // Harry Potter, and everything with "Es" in its title hides the book with exactly this title.
  if (total > maxRecords) {
    const title = words.join(' ')
    // It sometimes refuses to answer several questions in a row.
    const [novels, titled] = await Promise.allSettled([
      ask(`${query} and ${literature}`, signal),
      ask(`tst="${title}" and mat=books and ${languages}`, signal),
    ])
    if (novels.status === 'fulfilled') books.push(...novels.value.books)
    // The library also knows original titles that are not in the records. These come first, as only the
    // first one of the same edition is kept.
    if (titled.status === 'fulfilled') books.unshift(...titled.value.books.map((book) => ({ ...book, original: title })))
    incomplete = [novels, titled].some(({ status }) => status === 'rejected')
  }
  if (books.length === 0) {
    // In all languages, and the user may still be typing the last word.
    const last = words.pop()!
    const query = inTitleOrAuthor([...words, last.length < 3 ? last : `${last}*`])
    books.push(...(await ask(query, signal)).books)
    words.push(last)
  }
  return { books: sort(withoutDuplicates(books), words).map(toFoundBook), incomplete }
}

/** Splits a text into words, without the signs that have a meaning in a search language. "&" is a word too. */
export const searchWords = (text: string): string[] =>
  text
    .split(/[\s"\\*?^:]+/)
    .map((word) => word.replace(/^[^\p{L}\p{N}&]+/u, ''))
    .filter(Boolean)
    .slice(0, 12)

const inTitleOrAuthor = (words: string[]) =>
  [...words.map((word) => `(tit="${word}" or atr="${word}")`), 'mat=books'].join(' and ')

async function ask(query: string, signal?: AbortSignal) {
  const url = new URL('https://services.dnb.de/sru/dnb')
  url.search = String(
    new URLSearchParams({
      version: '1.1',
      operation: 'searchRetrieve',
      recordSchema: 'MARC21-xml',
      maximumRecords: String(maxRecords),
      query,
    }),
  )
  const xml = String(await loadFile(url, { hosts: ['services.dnb.de'], maxSize: 10_000_000, signal }))
  const total = /<numberOfRecords>(\d+)</.exec(xml)
  if (!total) throw new Error('services.dnb.de did not understand the search')
  return { books: readRecords(xml), total: Number(total[1]) }
}

// The records are MARC 21 as XML: https://www.loc.gov/marc/bibliographic/
type Field = Partial<Record<string, string>>

/** A translation also has its original title, but only for the search. */
interface LibraryBook extends FoundBook {
  original: string
}

const toFoundBook = ({ original, ...book }: LibraryBook): FoundBook => book

/** Takes only printed books. Others are for example audio books, e-books, articles and games. */
export function readRecords(xml: string): LibraryBook[] {
  return [...xml.matchAll(/<record [^>]*>.*?<\/record>/gs)].flatMap(([record]) => {
    const fields = (...tags: string[]) => tags.flatMap((tag) => readFields(record, tag))
    const isPrintedText = /<leader>.{6}am/.test(record) && /tag="007">t/.test(record)
    const [carrier] = fields('338')
    const title = readTitle(fields('245')[0])
    if (!isPrintedText || (carrier && carrier.b !== 'nc') || !title) return []
    return {
      title,
      original: readTitle(fields('240')[0]),
      author: readAuthor(fields('100', '110', '700', '710')),
      isbn: fields('020').map(({ a = '' }) => readIsbn(a)).find(Boolean) ?? null,
      pages: readPages(fields('300')[0]?.a),
      year: Number(/tag="008">.{7}(\d{4})/.exec(record)?.[1]) || null,
      googleId: null,
      coverUrl: null,
    }
  })
}

function readFields(record: string, tag: string): Field[] {
  const fields = record.matchAll(new RegExp(`<datafield tag="${tag}"[^>]*>(.*?)</datafield>`, 'gs'))
  return [...fields].map(([, field]) => {
    const values: Field = {}
    // Only the first value counts when there are several with the same code.
    for (const [, code, value] of field!.matchAll(/<subfield code="(.)">([^<]*)/g)) {
      values[code!] ??= cleanText(decode(value!))
    }
    return values
  })
}

const signs: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }

const decode = (value: string) =>
  value.replace(/&(?:#(\d{1,6})|([a-z]+));/g, (all, code, name) =>
    code ? String.fromCodePoint(Number(code)) : (signs[name] ?? all),
  )

/** Also takes out the invisible marks around words that do not count for sorting, such as "Der". */
export const cleanText = (text: string): string =>
  text.replace(/\s+/g, ' ').replace(/\p{Cc}/gu, '').normalize('NFC').trim()

function readTitle({ a = '', p = '', n = '' }: Field = {}): string {
  // A volume has its own title after the one of the whole series.
  const title = p ? (p.startsWith(a) ? p : `${a}: ${p}`) : [a, n].filter(Boolean).join(', ')
  return title
    .replace(/ \/ .*/, '')
    // The place in a series, such as "(Harry Potter 1)".
    .replace(/ \([^()]* \d+\)$/, '')
    .replace(/[\s:;,=]+$/, '')
    .slice(0, maxText)
    .trim()
}

function readAuthor(fields: Field[]): string {
  // Translators, illustrators and many others are named in the same fields.
  const names = (isWanted: (role?: string) => boolean) =>
    fields.filter((field) => field.a && isWanted(field['4'])).map(({ a }) => a!)
  const lists = [names((role) => role === 'aut'), names((role) => !role), names((role) => role === 'edt')]
  const authors = lists.find((list) => list.length > 0) ?? []
  return joinNames(authors.map((name) => name.replace(/^([^,]+), ([^,]+)$/, '$2 $1')))
}

/** As many names as there is space for. */
export function joinNames(names: string[]): string {
  let all = ''
  for (const name of new Set(names)) {
    const longer = all ? `${all}, ${name}` : name
    if (longer.length > maxText) break
    all = longer
  }
  return all
}

/** The largest number before the first "pages", as in "XII, 312 S." or "312, 8 ungezählte Seiten". */
function readPages(text = ''): number | null {
  const [, before = ''] = /^(.*?\d.*?)\b(?:S|Seiten?|p|pages?)\b/i.exec(text) ?? []
  const pages = Math.max(0, ...(before.match(/\d+/g) ?? []).map(Number))
  return pages > 0 && pages <= maxPages ? pages : null
}

/** An entry without an ISBN is left out when another one says the same. */
function withoutDuplicates(books: LibraryBook[]): LibraryBook[] {
  const text = ({ title, author, year, pages }: FoundBook) => [title, author, year, pages].join('|')
  const seen = new Set(books.filter(({ isbn }) => isbn).map(text))
  return books.filter((book) => {
    const key = book.isbn ?? text(book)
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

/** The words in a form in which "Müller", "Mueller" and "Muller" are the same, as in the library. */
export const wordsOf = (text: string): string[] =>
  text
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/([aou])e/g, '$1')
    .replaceAll('ß', 'ss')
    .match(/[\p{L}\p{N}]+/gu) ?? []

/**
 * Exact titles come first, then translations with exactly this original title, then titles that begin with
 * the searched words. After that, the books with the most editions are the ones that most people mean. Of
 * each book, the newest edition comes first. The full name of an author means their books, and not those
 * about them with the name as title.
 */
function sort(books: LibraryBook[], words: string[]): LibraryBook[] {
  const wanted = words.flatMap(wordsOf)
  const works = Map.groupBy(books, ({ title, author }) => {
    const [first = ''] = author.split(', ')
    return `${wordsOf(title).join(' ')}, ${wordsOf(first).at(-1)}`
  })
  const sorted = [...works.values()]
    .map((editions) => ({
      editions: editions.toSorted((a, b) => (b.year ?? 0) - (a.year ?? 0)),
      // Not every edition names the original title.
      score: Math.max(...editions.map((book) => scoreOf(book, wanted))),
    }))
    .sort((a, b) => b.score - a.score || b.editions.length - a.editions.length)

  // Of an author, there is first one edition of each book.
  if (sorted[0]?.score === byName) {
    const rounds = sorted.flatMap(({ editions }) => editions.map((book, round) => ({ book, round })))
    return rounds.sort((a, b) => a.round - b.round).map(({ book }) => book).slice(0, maxBooks)
  }

  // When there are too many, other books need space too, unless the search means exactly this one.
  const show = (count: number) =>
    sorted.flatMap(({ editions, score }) => (score >= exact ? editions : editions.slice(0, count)))
  let count = maxBooks
  while (count > 4 && show(count).length > maxBooks) count--
  return show(count).slice(0, maxBooks)
}

const exact = 6
const byName = 8
// Nobody types all of them.
const small = new Set('der die das des dem den ein eine und von zu im in am the a an of and to'.split(' '))

export const withoutSmall = (words: string[]) => words.filter((word) => !small.has(word))

function scoreOf({ title, original, author }: LibraryBook, wanted: string[]): number {
  const inAuthor = wordsOf(author)
  const inTitle = wordsOf(title)
  const rest = wanted.filter((word) => !inAuthor.includes(word))
  const byAuthor = rest.length < wanted.length ? 1 : 0
  if (rest.length === 0) return wanted.length > 1 ? byName : byAuthor + 4
  const isIn = (title: string[]) => rest.every((word) => title.some((other) => other.startsWith(word)))
  const isAll = (title: string[]) => title.every((word) => wanted.includes(word) || small.has(word))
  if (isIn(inTitle) && isAll(inTitle)) return byAuthor + exact
  const inOriginal = wordsOf(original)
  if (isIn(inOriginal) && isAll(inOriginal)) return byAuthor + exact - 1
  if (!isIn(inTitle)) return byAuthor
  return byAuthor + (inTitle.join(' ').startsWith(rest.join(' ')) ? 4 : 2)
}

/** Whether any word is at least similar, so that a book can still be found with a typing mistake. */
export function isSimilar({ title, author }: FoundBook, text: string): boolean {
  const inBook = wordsOf(`${title} ${author}`)
  const words = searchWords(text).flatMap(wordsOf)
  return withoutSmall(words).some((word) => inBook.some((other) => other.startsWith(word.slice(0, 3))))
}
