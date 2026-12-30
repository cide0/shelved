// Asks Hardcover which books are alike, and for their covers: https://docs.hardcover.app/api/getting-started
import { maxPages, maxText, readIsbn, type BookDetails, type CoverSize } from '../../shared/books.ts'
import type { BookLanguage, Genre, Mood, ReaderRating, SuggestionDetails } from '../../shared/recommendations.ts'
import { areSameBook, withoutKind } from './editions.ts'
import { cleanText, joinNames, searchWords, withoutSmall, wordsOf } from './library.ts'
import { createMemory } from './memory.ts'
import { loadJson, paused } from './outside.ts'
import { readSummary } from './summary.ts'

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
let allFree = 0

/** How long a question may wait for its turn, and then for its answer. */
interface Patience {
  turn: number
  answer: number
}
const usual: Patience = { turn: 12, answer: 15 }
// There are others who have covers too.
const forCovers: Patience = { turn: 3, answer: 5 }
// Without the answer, only a few recommendations are missing.
const forSearches: Patience = { turn: 1, answer: 5 }

/** Waits until Hardcover allows this many lists. */
async function waitForTurn(lists: number, seconds: number): Promise<void> {
  const free = Math.max(allFree, Date.now()) + lists * 1000
  const wait = free - Date.now() - allowed * 1000
  if (wait > seconds * 1000) throw new Error('Too many questions for Hardcover at once')
  allFree = free
  if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait))
}

function readToken(): string | undefined {
  const token = process.env.HARDCOVER_API_TOKEN?.replace(/^Bearer /i, '')
  return token === 'your-hardcover-api-token' ? undefined : token
}

/** Asks for a number of lists. Throws when Hardcover does not answer, or when there is no token. */
async function ask(lists: number, query: string, variables: object, patience = usual): Promise<any> {
  const token = readToken()
  if (!token) throw new Error('There is no token for Hardcover')
  const isPaused = () => Date.now() < refused.until
  if (isPaused()) throw new Error(refused.reason, { cause: paused })
  await waitForTurn(lists, patience.turn)
  let answer: any
  try {
    answer = await loadJson('https://api.hardcover.app/v1/graphql', {
      hosts: ['api.hardcover.app'],
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: JSON.stringify({ query, variables }),
      maxSize: 20_000_000,
      seconds: patience.answer,
    })
  } catch (error) {
    const reason = reasons[(error as Error).cause as number]
    if (!reason) throw error
    // Another question was refused at the same time.
    if (isPaused()) throw new Error(refused.reason, { cause: paused })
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

const rating = 'rating ratings_count'

/** With one decimal place. */
function readRating(book: any): ReaderRating | null {
  const average = Math.round(Number(book?.rating) * 10) / 10
  const count = book?.ratings_count
  return Number.isInteger(count) && count > 0 && average >= 0.5 && average <= 5 ? { average, count } : null
}

const ratings = createMemory<ReaderRating>({ ...day, max: 20_000 })

/** The rating of a book with these ids, as far as findIds has already told it. */
export const ratingOf = (ids: number[]): ReaderRating | null =>
  ids.map((id) => ratings.get(String(id))).find(Boolean) ?? null

type Named = Pick<BookDetails, 'title' | 'author' | 'isbn'>
const keyOf = ({ title, author, isbn }: Named) => JSON.stringify([title, author, isbn])

/** A wrong ISBN leads to another book. With a translation, at least an author or a word of the title is the same. */
function isOther(edition: any, own: Named): boolean {
  const names = authorsOf(edition?.book)
  const lastNames = (names: string[]) => names.map((name) => wordsOf(name).at(-1))
  const isShared = <Word>(one: Word[], other: Word[]) => one.some((word) => other.includes(word))
  return (
    names.length > 0 &&
    !isShared(lastNames(names), lastNames(own.author.split(','))) &&
    !isShared(withoutSmall(wordsOf(text(edition?.title))), withoutSmall(wordsOf(own.title)))
  )
}

const bestKnownFirst = (books: any[]) => books.sort((a, b) => (b.users_count ?? 0) - (a.users_count ?? 0))

const ids = createMemory<number[]>({ ...day, max: 20_000 })

/**
 * The ids that these books have at Hardcover, in the same order. Some books are there several times, for example once
 * for each language. Those with the ISBN come first, then those with the title, each with the best known one first. A
 * part of the title is not enough: "Mistborn: The Well of Ascension" is not "Mistborn".
 */
export async function findIds(books: Named[]): Promise<number[][]> {
  const byKey = new Map(books.map((book) => [keyOf(book), book]))
  const found = await lookUp(ids, [...byKey.keys()], [], async (missing) => {
    const wanted = missing.map((key) => byKey.get(key)!)
    const book = `book { id canonical_id users_count ${rating} canonical { ${rating} } ${authors} }`
    const answer = await ask(
      2,
      `query ($isbns: [String!]!, $titles: [String!]!) {
        byIsbn: editions(where: { isbn_13: { _in: $isbns } }) { isbn_13 title ${book} }
        byTitle: editions(where: { title: { _in: $titles } }, order_by: { book: { users_count: desc } }) { title ${book} }
      }`,
      {
        isbns: wanted.flatMap(({ isbn }) => isbn ?? []),
        titles: [...new Set(wanted.flatMap(({ title }) => [title, withoutKind(title)]))],
      },
    )
    const byIsbn = Map.groupBy(list(answer.byIsbn), (edition) => edition?.isbn_13)
    const byTitle = Map.groupBy(list(answer.byTitle), (edition) => edition?.title)
    return new Map(
      wanted.map((own) => {
        const withIsbn = (byIsbn.get(own.isbn) ?? []).filter((edition) => !isOther(edition, own))
        const withTitle = [...new Set([own.title, withoutKind(own.title)])].flatMap((title) =>
          (byTitle.get(title) ?? []).filter(({ book }) =>
            // The order of the authors there says nothing.
            authorsOf(book).some((author) => areSameBook({ title, author: own.author }, { title, author })),
          ),
        )
        const known = [withIsbn, withTitle].flatMap((editions) =>
          bestKnownFirst(editions.map(({ book }) => book).filter((book) => isId(book?.id))),
        )
        for (const { id, canonical_id: other, canonical, ...book } of known) {
          for (const [key, value] of [[id, readRating(book)], [other, readRating(canonical)]] as const) {
            if (value) ratings.set(String(key), value)
          }
        }
        const all = known.flatMap(({ id, canonical_id: other }) => (isId(other) ? [other, id] : [id]))
        return [keyOf(own), [...new Set(all)]]
      }),
    )
  })
  return books.map((book) => found.get(keyOf(book))!)
}

const searched = createMemory<number[]>({ ...day, max: 5000 })
const maxSearches = 2

/**
 * The same with the search of Hardcover, which also knows titles that are written a little differently. Each book needs
 * a search of its own, so only a few are looked up at once, and the others when they are asked for the next time.
 */
export async function searchIds(books: Named[]): Promise<number[][]> {
  const missing = books.filter((book) => searched.get(keyOf(book)) === undefined).slice(0, maxSearches)
  if (missing.length) {
    const answer = await ask(
      missing.length,
      `query (${missing.map((_, i) => `$q${i}: String!`).join(', ')}) {
        ${missing.map((_, i) => `s${i}: search(query: $q${i}, query_type: "Book", per_page: 5, page: 1) { results }`).join('\n')}
      }`,
      Object.fromEntries(missing.map(({ title, author }, i) => [`q${i}`, searchText(title, author)])),
      forSearches,
    )
    missing.forEach((own, i) => {
      const books = list(answer[`s${i}`]?.results?.hits).map((hit) => hit?.document)
      const same = bestKnownFirst(books.filter((book) => isFound(book, own)))
      searched.set(keyOf(own), same.map(({ id }) => Number(id)).filter(isId))
    })
  }
  return books.map((book) => searched.get(keyOf(book)) ?? [])
}

const searchText = (title: string, author: string) =>
  [...searchWords(withoutKind(title)), searchWords(author.split(',')[0]!).at(-1) ?? ''].join(' ')

/** The search also finds books that are only similar. */
const isFound = (book: any, own: Named): boolean =>
  [book?.title, ...list(book?.alternative_titles)].map(text).some((title) =>
    list(book?.author_names).map(text).some((author) => areSameBook(own, { title, author })),
  )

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

/** Well-rated books with a tag, the one with the most readers first. Each has all its tags of this kind. */
async function loadTagged(kind: 'Genre' | 'Mood', tag: string): Promise<any[]> {
  const answer = await ask(
    1,
    `query ($tag: String!) {
      books(
        where: {
          canonical_id: { _is_null: true }, compilation: { _eq: false }
          rating: { _gte: 3.7 }, ratings_count: { _gte: 20 }
          taggable_counts: { tag: { slug: { _eq: $tag } }, count: { _gte: 3 } }
        }
        order_by: { users_count: desc }
        limit: 300
      ) { id cached_tags(path: "${kind}") }
    }`,
    { tag },
  )
  return list(answer.books).filter((book) => isId(book?.id))
}

const popular = createMemory<number[]>({ ...day, max: 100 })

/** The ids of well-rated books of a genre, the one with the most readers first. */
export async function findPopular(genre: Genre): Promise<number[]> {
  const found = await lookUp(popular, [genre], [], async () => {
    // Every reader can add a genre there, so only the most common ones of a book count.
    const fitting = (await loadTagged('Genre', genre)).filter((book) =>
      list(book.cached_tags).slice(0, 3).some((tag) => tag?.tagSlug === genre),
    )
    return new Map([[genre, fitting.map(({ id }) => id)]])
  })
  return found.get(genre)!
}

const byMood = createMemory<number[]>({ ...day, max: 100 })
/** With fewer readers who say so, a mood means little. */
const enoughReaders = 5

/**
 * The ids of popular and well-rated books with a mood. The best known books have nearly every mood, so those come first
 * where it has the largest part of all moods that readers have chosen.
 */
export async function findByMood(mood: Mood): Promise<number[]> {
  const found = await lookUp(byMood, [mood], [], async () => {
    const fitting = (await loadTagged('Mood', mood)).flatMap((book) => {
      const tags = list(book.cached_tags).filter((tag) => Number.isInteger(tag?.count) && tag.count > 0)
      const count: number = tags.find((tag) => tag.tagSlug === mood)?.count ?? 0
      const all = tags.reduce((sum: number, tag) => sum + tag.count, 0)
      return count >= enoughReaders ? [{ id: book.id as number, part: count / all }] : []
    })
    return new Map([[mood, fitting.sort((a, b) => b.part - a.part).map(({ id }) => id)]])
  })
  return found.get(mood)!
}

/** Hardcover also has very small pictures. */
export interface HardcoverCover {
  url: string
  /** As Hardcover says, which is not always right. */
  size: CoverSize | null
}

const image = 'image { url width height }'

/** The answer comes from outside, and other addresses are never loaded. */
function readCover(picture: any): HardcoverCover | null {
  const url = picture?.url
  if (typeof url !== 'string' || !/^https:\/\/assets\.hardcover\.app\/[^\s"'<>\\]{1,500}$/.test(url)) return null
  const { width, height } = picture
  const isKnown = [width, height].every((side) => Number.isInteger(side) && side > 0)
  return { url, size: isKnown ? { width, height } : null }
}

/** Whether another cover would look better. */
export const isTiny = (size: CoverSize | null): boolean => size !== null && size.width < 200

const isWider = (one: HardcoverCover, other: HardcoverCover | null | undefined): boolean =>
  !other || (one.size?.width ?? 0) > (other.size?.width ?? 0)

const covers = createMemory<HardcoverCover | null>({ ...day, max: 20_000 })

/** The cover for each ISBN, or null. Without a token, there are none. Throws when Hardcover does not answer quickly. */
export async function findHardcoverCovers(isbns: string[]): Promise<Map<string, HardcoverCover | null>> {
  if (!readToken()) return new Map()
  return lookUp(covers, isbns, null, async (missing) => {
    const answer = await ask(
      1,
      `query ($isbns: [String!]!) { editions(where: { isbn_13: { _in: $isbns } }) { isbn_13 ${image} } }`,
      { isbns: missing },
      forCovers,
    )
    const largest = new Map<string, HardcoverCover>()
    for (const edition of list(answer.editions)) {
      const cover = readCover(edition?.image)
      if (cover && isWider(cover, largest.get(edition.isbn_13))) largest.set(edition.isbn_13, cover)
    }
    return largest
  })
}

export interface Edition {
  title: string
  isbn: string
  pages: number | null
  cover: HardcoverCover | null
}

export interface Series {
  id: number
  /** In their order. Each has the ids of all books that are this volume, with the best known one first. */
  volumes: number[][]
}

/** A book with its printed editions, the most common one first. */
export interface HardcoverBook {
  id: number
  title: string
  author: string
  series: Series | null
  rating: ReaderRating | null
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
      ) { title isbn_13 pages ${image} }`
    // Asked for on their own, Hardcover only sends the first 1000 volumes of all series, and doesn't say so.
    const series = `featured_book_series { series_id series { book_series(
      where: {
        position: { _gte: 1 }, compilation: { _eq: false }
        book: { compilation: { _eq: false }, canonical_id: { _is_null: true } }
      }
      order_by: { book: { users_count: desc } }
      limit: 100
    ) { position book_id } } }`
    const answer = await ask(
      1,
      `query ($ids: [Int!]!) {
        books(where: { id: { _in: $ids }, compilation: { _eq: false }, canonical_id: { _is_null: true } }) {
          id title ${rating} ${authors} ${series} ${editions('en')} ${editions('de')}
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
      if (!isbn) return []
      const cover = readCover(edition.image)
      // So that the book keeps this cover on the wishlist, and nobody has to ask for it again.
      // Another edition with the same ISBN can have a better one than a very small one.
      if (cover && !isTiny(cover.size) && isWider(cover, covers.get(isbn))) covers.set(isbn, cover)
      return { title: text(edition.title) || title, isbn, pages: isPages ? pages : null, cover }
    })
  return {
    id: book.id,
    title,
    author,
    series: readSeries(book.featured_book_series),
    rating: readRating(book),
    editions: { en: read(book.en), de: read(book.de) },
  }
}

function readSeries(featured: any): Series | null {
  if (!isId(featured?.series_id)) return null
  // Volume 1.5 is a story in between.
  const entries = list(featured.series?.book_series).filter((one) => Number.isInteger(one?.position) && isId(one.book_id))
  const byPosition = [...Map.groupBy(entries, (one) => one.position as number)].sort(([a], [b]) => a - b)
  return { id: featured.series_id, volumes: byPosition.map(([, same]) => same.map((one) => one.book_id as number)) }
}

type Description = NonNullable<SuggestionDetails['atHardcover']>
const descriptions = createMemory<Description | null>({ ...day, max: 500 })

/** The description of the first of these books that has one, with the address of the book there. */
export async function findDescription(books: number[]): Promise<Description | null> {
  const found = await lookUp(descriptions, books, null, async (missing) => {
    const answer = await ask(1, 'query ($ids: [Int!]!) { books(where: { id: { _in: $ids } }) { id slug description } }', {
      ids: missing,
    })
    return new Map(list(answer.books).map((book) => [book.id, readDescription(book)]))
  })
  return books.map((id) => found.get(id)).find(Boolean) ?? null
}

function readDescription({ slug, description }: any): Description | null {
  if (typeof slug !== 'string' || !/^[a-z\d-]{1,300}$/.test(slug)) return null
  // Most of them are plain text with empty lines.
  const summary = typeof description === 'string' ? readSummary(description.replace(/\r?\n/g, '<br>')) : null
  return summary && { summary, url: `https://hardcover.app/books/${slug}` }
}
