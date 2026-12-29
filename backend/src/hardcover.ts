// Asks Hardcover which books are alike: https://docs.hardcover.app/api/getting-started
import { maxPages, maxText, readIsbn, type BookDetails } from '../../shared/books.ts'
import type { BookLanguage, Genre } from '../../shared/recommendations.ts'
import { areSameBook } from './editions.ts'
import { cleanText, joinNames } from './library.ts'
import { createMemory } from './memory.ts'
import { loadJson } from './outside.ts'

const day = { minutes: 24 * 60 }

// After a refusal, it is left alone for a moment. The reason is only for the log.
let refused = { until: 0, reason: '' }

const reasons: Record<number, string> = {
  401: 'The token for Hardcover is wrong or has expired',
  403: 'The token for Hardcover needs the permission read:catalog',
  429: 'The limit of Hardcover is reached',
}

// Hardcover allows 10 lists at once and then one more per second. This is when all 10 are free again.
const allowed = 10
const longestWait = 12_000
let allFree = 0

/** Waits until Hardcover allows this many lists. */
async function waitForTurn(lists: number): Promise<void> {
  const free = Math.max(allFree, Date.now()) + lists * 1000
  const wait = free - Date.now() - allowed * 1000
  if (wait > longestWait) throw new Error('Too many questions for Hardcover at once')
  allFree = free
  if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait))
}

/** Asks for a number of lists. Throws when Hardcover does not answer, or when there is no token. */
async function ask(lists: number, query: string, variables: object): Promise<any> {
  const token = process.env.HARDCOVER_API_TOKEN?.replace(/^Bearer /i, '')
  if (!token || token === 'your-hardcover-api-token') throw new Error('There is no token for Hardcover')
  if (Date.now() < refused.until) throw new Error(refused.reason)
  await waitForTurn(lists)
  let answer: any
  try {
    answer = await loadJson('https://api.hardcover.app/v1/graphql', {
      hosts: ['api.hardcover.app'],
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: JSON.stringify({ query, variables }),
      maxSize: 20_000_000,
      seconds: 15,
    })
  } catch (error) {
    const reason = reasons[(error as Error).cause as number]
    if (!reason) throw error
    refused = { until: Date.now() + 20_000, reason }
    throw new Error(reason)
  }
  if (!answer?.data) throw new Error(`Hardcover did not understand the question: ${answer?.errors?.[0]?.message}`)
  return answer.data
}

const list = (value: unknown): any[] => (Array.isArray(value) ? value : [])
const text = (value: unknown): string => (typeof value === 'string' ? cleanText(value).slice(0, maxText) : '')
const isId = (value: unknown): value is number => Number.isInteger(value)

/**
 * Answers for what is known, and asks once for everything else. Whatever is missing in the answer is remembered as
 * `none`, so that nobody asks for it again.
 */
async function lookUp<Key, Value>(
  memory: { get(key: string): Value | undefined; set(key: string, value: Value): void },
  keys: Key[],
  none: Value,
  load: (missing: Key[]) => Promise<Map<Key, Value>>,
): Promise<Map<Key, Value>> {
  const found = new Map<Key, Value>()
  const missing: Key[] = []
  for (const key of new Set(keys)) {
    const known = memory.get(String(key))
    if (known === undefined) missing.push(key)
    else found.set(key, known)
  }
  if (missing.length) {
    const loaded = await load(missing)
    for (const key of missing) {
      const value = loaded.get(key) ?? none
      memory.set(String(key), value)
      found.set(key, value)
    }
  }
  return found
}

// Narrators and translators are contributors too.
const authors = 'contributions(where: { contributor_role: { slug: { _eq: "author" } } }) { author { name } }'
const authorsOf = (book: any): string[] => list(book?.contributions).map((one) => text(one?.author?.name)).filter(Boolean)

type Named = Pick<BookDetails, 'title' | 'author' | 'isbn'>

/** "Rubinrot: Liebe geht durch alle Zeiten" is often only "Rubinrot" there. */
const shortTitle = (title: string) => title.split(/:\s/)[0]!

const ids = createMemory<number[]>({ ...day, max: 20_000 })

/**
 * The ids that these books have at Hardcover, in the same order, each with the best known one first. Some books are
 * there several times, for example once for each language.
 */
export async function findIds(books: Named[]): Promise<number[][]> {
  const keyOf = ({ title, author, isbn }: Named) => JSON.stringify([title, author, isbn])
  const byKey = new Map(books.map((book) => [keyOf(book), book]))
  const found = await lookUp(ids, [...byKey.keys()], [], async (missing) => {
    const wanted = missing.map((key) => byKey.get(key)!)
    const book = `book { id canonical_id users_count ${authors} }`
    const answer = await ask(
      2,
      `query ($isbns: [String!]!, $titles: [String!]!) {
        byIsbn: editions(where: { isbn_13: { _in: $isbns } }) { isbn_13 ${book} }
        byTitle: editions(where: { title: { _in: $titles } }, order_by: { book: { users_count: desc } }) { title ${book} }
      }`,
      {
        isbns: wanted.flatMap(({ isbn }) => isbn ?? []),
        titles: [...new Set(wanted.flatMap(({ title }) => [title, shortTitle(title)]))],
      },
    )
    const byIsbn = Map.groupBy(list(answer.byIsbn), (edition) => edition?.isbn_13)
    const byTitle = Map.groupBy(list(answer.byTitle), (edition) => edition?.title)
    return new Map(
      wanted.map((own) => {
        const editions = [...(byIsbn.get(own.isbn) ?? [])]
        for (const title of new Set([own.title, shortTitle(own.title)])) {
          const same = (byTitle.get(title) ?? []).filter(({ book }) =>
            // The order of the authors there says nothing.
            authorsOf(book).some((author) => areSameBook({ title, author: own.author }, { title, author })),
          )
          editions.push(...same)
        }
        const known = editions.map(({ book }) => book).filter((book) => isId(book?.id))
        known.sort((a, b) => (b.users_count ?? 0) - (a.users_count ?? 0))
        const all = known.flatMap(({ id, canonical_id: other }) => (isId(other) ? [other, id] : [id]))
        return [keyOf(own), [...new Set(all)]]
      }),
    )
  })
  return books.map((book) => found.get(keyOf(book))!)
}

const similar = createMemory<number[]>({ ...day, max: 2000 })

/** The ids of up to 100 books for each of these, the most similar one first. */
export const findSimilar = (books: number[]): Promise<Map<number, number[]>> =>
  lookUp(similar, books, [], async (missing) => {
    const answer = await ask(
      1,
      'query ($ids: [Int!]!) { books(where: { id: { _in: $ids } }) { id cached_similar_book_ids } }',
      { ids: missing },
    )
    return new Map(list(answer.books).map((book) => [book.id, list(book.cached_similar_book_ids).filter(isId)]))
  })

const popular = createMemory<number[]>({ ...day, max: 100 })

/** The ids of well-rated books of a genre, the one with the most readers first. */
export async function findPopular(genre: Genre): Promise<number[]> {
  const found = await lookUp(popular, [genre], [], async () => {
    const answer = await ask(
      1,
      `query ($genre: String!) {
        books(
          where: {
            canonical_id: { _is_null: true }, compilation: { _eq: false }
            rating: { _gte: 3.7 }, ratings_count: { _gte: 20 }
            taggable_counts: { tag: { slug: { _eq: $genre } }, count: { _gte: 3 } }
          }
          order_by: { users_count: desc }
          limit: 300
        ) { id cached_tags(path: "Genre") }
      }`,
      { genre },
    )
    // Every reader can add a genre there, so only the most common ones of a book count.
    const fitting = list(answer.books).filter((book) =>
      list(book.cached_tags).slice(0, 3).some((tag) => tag?.tagSlug === genre),
    )
    return new Map([[genre, fitting.map(({ id }) => id).filter(isId)]])
  })
  return found.get(genre)!
}

export interface Edition {
  title: string
  isbn: string
  pages: number | null
}

/** A book with its printed editions, the most common one first. */
export interface HardcoverBook {
  id: number
  title: string
  author: string
  /** The number of its series there. */
  series: number | null
  editions: Record<BookLanguage, Edition[]>
}

const details = createMemory<HardcoverBook | null>({ ...day, max: 5000 })

/** Leaves out collections of several books, and books that are there a second time. */
export async function loadBooks(books: number[]): Promise<Map<number, HardcoverBook>> {
  const found = await lookUp<number, HardcoverBook | null>(details, books, null, async (missing) => {
    // E-books come last.
    const editions = (language: BookLanguage) =>
      `${language}: editions(
        where: { language: { code2: { _eq: "${language}" } }, isbn_13: { _is_null: false }, reading_format_id: { _in: [1, 4] } }
        order_by: [{ reading_format_id: asc }, { users_count: desc }]
        limit: 3
      ) { title isbn_13 pages }`
    const answer = await ask(
      1,
      `query ($ids: [Int!]!) {
        books(where: { id: { _in: $ids }, compilation: { _eq: false }, canonical_id: { _is_null: true } }) {
          id title ${authors} featured_book_series { series_id } ${editions('en')} ${editions('de')}
        }
      }`,
      { ids: missing },
    )
    return new Map(list(answer.books).map((book) => [book.id, readBook(book)]))
  })
  return new Map([...found].flatMap(([id, book]) => (book ? [[id, book] as const] : [])))
}

/** The answer comes from outside, so nothing in it is taken for granted. */
function readBook(book: any): HardcoverBook | null {
  const title = text(book.title)
  const author = joinNames(authorsOf(book))
  if (!title || !author) return null
  const read = (editions: unknown): Edition[] =>
    list(editions).flatMap((edition) => {
      const isbn = readIsbn(text(edition?.isbn_13))
      const pages = edition?.pages
      const isPages = Number.isInteger(pages) && pages > 0 && pages <= maxPages
      return isbn ? { title: text(edition.title) || title, isbn, pages: isPages ? pages : null } : []
    })
  const series = book.featured_book_series?.series_id
  return { id: book.id, title, author, series: isId(series) ? series : null, editions: { en: read(book.en), de: read(book.de) } }
}

/** The volumes of a series in their order. Each has all ids of this volume, with the best known one first. */
type Volumes = number[][]
const volumes = createMemory<Volumes>({ ...day, max: 2000 })

export const findVolumes = (series: number[]): Promise<Map<number, Volumes>> =>
  lookUp(volumes, series, [], async (missing) => {
    const answer = await ask(
      1,
      `query ($ids: [Int!]!) {
        book_series(
          where: {
            series_id: { _in: $ids }, position: { _gte: 1 }, compilation: { _eq: false }
            book: { compilation: { _eq: false }, canonical_id: { _is_null: true } }
          }
          order_by: { book: { users_count: desc } }
          limit: 900
        ) { series_id position book_id }
      }`,
      { ids: missing },
    )
    // Volume 1.5 is a story in between.
    const entries = list(answer.book_series).filter((one) => Number.isInteger(one?.position) && isId(one.book_id))
    return new Map(
      [...Map.groupBy(entries, (one) => one.series_id as number)].map(([id, books]) => {
        const byPosition = [...Map.groupBy(books, (one) => one.position as number)].sort(([a], [b]) => a - b)
        return [id, byPosition.map(([, same]) => same.map((one) => one.book_id as number))]
      }),
    )
  })
