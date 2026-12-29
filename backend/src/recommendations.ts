// Finds books that a user doesn't have yet.
import { setTimeout as sleep } from 'node:timers/promises'
import { and, eq } from 'drizzle-orm'
import type { Book, BookDetails } from '../../shared/books.ts'
import type { BookLanguage, ForYou, FromFriends, Genre, Suggestion } from '../../shared/recommendations.ts'
import { listBooks } from './books.ts'
import { findCovers, findGoogleCovers } from './covers.ts'
import type { Database } from './database.ts'
import { areSameBook } from './editions.ts'
import { listFriends } from './friends.ts'
import { findIds, findPopular, findSimilar, findVolumes, loadBooks, type Edition, type HardcoverBook } from './hardcover.ts'
import { earnings, wishes } from './schema.ts'
import { listTopBooks } from './topBooks.ts'

/** How many books each section has at most. */
const maxSuggestions = 20
/** With fewer favorite books than this, those that the friends have rated well follow. */
const enoughTopBooks = 10

type Named = Pick<BookDetails, 'title' | 'author' | 'isbn'>

const isSame = (one: Named, other: Named) =>
  (one.isbn !== null && one.isbn === other.isbn) ||
  // For titles without any letters, which have nothing else to compare.
  (one.title === other.title && one.author === other.author) ||
  areSameBook(one, other)

/** Everything that is not new to a user: on their shelf, on their wishlist, or read before and deleted since. */
async function listKnown(db: Database, user: number, shelf: Named[]): Promise<Named[]> {
  const [wished, read] = await Promise.all([
    db
      .select({ title: wishes.title, author: wishes.author, isbn: wishes.isbn })
      .from(wishes)
      .where(eq(wishes.ownerId, user)),
    db
      .select({ title: earnings.title, author: earnings.author, isbn: earnings.isbn })
      .from(earnings)
      .where(and(eq(earnings.userId, user), eq(earnings.action, 'read'))),
  ])
  return [...shelf, ...wished, ...read]
}

/** The same with all ids that these books have at Hardcover, which also stand for translations. */
interface Known {
  books: Named[]
  ids: Set<number>
}

interface Candidate {
  id: number
  reason?: string
}

/** The first volume of the series that the user doesn't have. */
const nextVolume = (volumes: number[][] | undefined, { ids }: Known): number | undefined =>
  volumes?.find((same) => !same.some((id) => ids.has(id)))?.[0]

/** More than are shown, as some have no cover, belong to the same series or turn out to be known. */
const maxCandidates = 60
const maxChosen = 30

/** Turns the best candidates into books that are new to the user. */
async function choose(candidates: Candidate[], known: Known, language: BookLanguage, max = maxCandidates): Promise<Suggestion[]> {
  const best = candidates.filter(({ id }) => !known.ids.has(id)).slice(0, max)
  const found = await loadBooks(best.map(({ id }) => id))
  const seriesOf = ({ id }: Candidate) => found.get(id)?.series ?? null
  const volumes = await findVolumes(best.flatMap((candidate) => seriesOf(candidate) ?? []))

  // Of each series, only one volume.
  const seen = new Set<number>()
  const wanted = best.flatMap((candidate) => {
    const series = seriesOf(candidate)
    if (series === null) return candidate
    if (seen.has(series)) return []
    seen.add(series)
    return { ...candidate, id: nextVolume(volumes.get(series), known) ?? candidate.id }
  })
  const books = await loadBooks(wanted.map(({ id }) => id))

  const chosen: { book: HardcoverBook; editions: Edition[]; reason?: string }[] = []
  for (const { id, reason } of wanted) {
    const book = books.get(id)
    if (!book || chosen.length === maxChosen) continue
    const { en, de } = book.editions
    const editions = book.editions[language].length ? book.editions[language] : [...en, ...de]
    const names = [book, ...en, ...de].map(({ title }) => ({ title, author: book.author, isbn: null }))
    const others = [...known.books, ...chosen.map(({ book }) => ({ ...book, isbn: null }))]
    if (editions.length && !names.some((name) => others.some((other) => isSame(name, other)))) {
      chosen.push({ book, editions, reason })
    }
  }
  return withCovers(chosen)
}

/** Takes the edition with a cover, if there is one. Books without any come last. */
async function withCovers(chosen: { book: HardcoverBook; editions: Edition[]; reason?: string }[]): Promise<Suggestion[]> {
  const covers = await findCovers(chosen.flatMap(({ editions }) => editions.map(({ isbn }) => isbn))).catch((error: Error) => {
    console.error(`Covers could not be found: ${error.message}`)
    return {} as Record<string, string>
  })
  const without = chosen.filter(({ editions }) => !editions.some(({ isbn }) => covers[isbn]))
  // Google is only asked for as many as are needed.
  const needed = without.slice(0, Math.max(0, maxSuggestions - (chosen.length - without.length)))
  const google = await findGoogleCovers(needed.map(({ editions }) => editions[0]!.isbn))
  const books = chosen.map(({ book, editions, reason }): Suggestion => {
    const { title, isbn, pages } = editions.find(({ isbn }) => covers[isbn]) ?? editions[0]!
    const cover = google[isbn]
    return {
      title,
      author: book.author,
      isbn,
      pages,
      googleId: cover?.googleId ?? null,
      coverUrl: covers[isbn] ?? cover?.url ?? null,
      reason,
    }
  })
  return books.sort((a, b) => Number(!a.coverUrl) - Number(!b.coverUrl)).slice(0, maxSuggestions)
}

/** How much a book that the user has read counts. Those that they didn't like don't count at all. */
const weightOf = ({ rating }: Book) => (rating === null || rating === 3 ? 1 : rating < 3 ? 0 : rating - 2)

/** The best ones first, but each one makes others with the same title as its reason a little less likely. */
function mix<Scored extends { score: number; title: string }>(all: Scored[]): Scored[] {
  const byTitle = [...Map.groupBy(all, ({ title }) => title).values()].map((same) => ({
    rest: same.sort((a, b) => b.score - a.score),
    factor: 1,
  }))
  const mixed: Scored[] = []
  while (mixed.length < Math.min(all.length, maxCandidates)) {
    const valueOf = ({ rest, factor }: (typeof byTitle)[number]) => (rest[0]?.score ?? -1) * factor
    const next = byTitle.reduce((best, other) => (valueOf(other) > valueOf(best) ? other : best))
    mixed.push(next.rest.shift()!)
    next.factor *= 0.85
  }
  return mixed
}

/** Books that are similar to those that the user has read. Throws when Hardcover does not answer. */
export async function findForYou(db: Database, user: number, language: BookLanguage): Promise<ForYou> {
  const shelf = await listBooks(db, user, user)
  const read = shelf.filter(({ timesRead }) => timesRead > 0)
  if (read.length === 0) return { books: [], hasRead: false }
  const books = await listKnown(db, user, shelf)
  // The shelf comes first in it, in the same order.
  const allIds = await findIds(books)
  const known = { books, ids: new Set(allIds.flat()) }
  const liked = shelf.flatMap((book, index) => {
    const id = allIds[index]![0]
    return book.timesRead > 0 && weightOf(book) > 0 && id !== undefined ? { book, id } : []
  })
  const similar = await findSimilar(liked.map(({ id }) => id))

  // The more books something is similar to, and the more similar it is, the better.
  const scores = new Map<number, { score: number; best: number; title: string }>()
  for (const { book, id } of liked) {
    const others = similar.get(id)!
    others.forEach((other, place) => {
      const part = weightOf(book) * (1 - place / others.length)
      const { score, best, title } = scores.get(other) ?? { score: 0, best: 0, title: '' }
      scores.set(other, { score: score + part, best: Math.max(best, part), title: part > best ? book.title : title })
    })
  }
  for (const id of known.ids) scores.delete(id)
  const candidates = mix([...scores].map(([id, { score, title }]) => ({ id, score, title })))
  const reasons = candidates.map(({ id, title }) => ({ id, reason: `Because you read “${title}”` }))
  return { books: await choose(reasons, known, language), hasRead: true }
}

// Popular books often belong to the same few series.
const maxPopular = 100

/** Popular books of a genre. Throws when Hardcover does not answer. */
export async function findOfGenre(db: Database, user: number, genre: Genre, language: BookLanguage): Promise<Suggestion[]> {
  const books = await listKnown(db, user, await listBooks(db, user, user))
  const [popular, ids] = await Promise.all([findPopular(genre), findIds(books)])
  const known = { books, ids: new Set(ids.flat()) }
  return choose(popular.map((id) => ({ id })), known, language, maxPopular)
}

/** A book that friends like, with those who do. */
interface Liked {
  book: Book
  names: string[]
}

/** The same book of several friends is only there once. Those that most of them like come first. */
function gather(liked: { book: Book; name: string }[], known: Named[]): Liked[] {
  const list: Liked[] = []
  for (const { book, name } of liked) {
    if (known.some((other) => isSame(other, book))) continue
    const same = list.find((other) => isSame(other.book, book))
    if (!same) list.push({ book, names: [name] })
    else if (!same.names.includes(name)) same.names.push(name)
  }
  return list.sort((a, b) => b.names.length - a.names.length)
}

const suggest = ({ title, author, isbn, pages, googleId, coverUrl }: Book, reason: string): Suggestion => ({
  title,
  author,
  isbn,
  pages,
  googleId,
  coverUrl,
  reason,
})

/** "Jonas", "Jonas and Mira" or "Jonas and 2 others". */
const namesText = ([first, second, ...others]: string[]) =>
  others.length ? `${first} and ${others.length + 1} others` : second ? `${first} and ${second}` : first!

/**
 * Those of the books that the user has in another language. Without a quick answer from Hardcover, none of them, as the
 * books of the friends don't depend on it. The answer is remembered for the next time.
 */
async function findTranslated(books: Named[], known: Named[]): Promise<Set<Named>> {
  const search = findIds([...known, ...books]).catch((error: Error) => {
    console.error(`Translations could not be recognized: ${error.message}`)
  })
  const ids = await Promise.race([search, sleep(3000, undefined, { ref: false })])
  if (!ids) return new Set()
  const own = new Set(ids.slice(0, known.length).flat())
  return new Set(books.filter((_, index) => ids[known.length + index]!.some((id) => own.has(id))))
}

/** The favorite books of the friends, and if these are only a few, also those they gave 4 or 5 stars. */
export async function findFromFriends(db: Database, user: number): Promise<FromFriends> {
  const friends = await listFriends(db, user)
  if (friends.length === 0) return { books: [], hasFriends: false }
  const [shelf, ...shelves] = await Promise.all([
    listBooks(db, user, user),
    ...friends.map(async ({ id, username }) => {
      const [books, top] = await Promise.all([listBooks(db, id, user), listTopBooks(db, id)])
      return { name: username, books, top }
    }),
  ])
  const known = await listKnown(db, user, shelf)
  const isLiked = (top: number[]) => (book: Book) => top.includes(book.id) || (book.rating ?? 0) >= 4
  const translated = await findTranslated(shelves.flatMap(({ books, top }) => books.filter(isLiked(top))), known)
  known.push(...translated)

  // The best one of each friend first, then all second ones and so on.
  const favorites = shelves
    .flatMap(({ name, books, top }) =>
      top.flatMap((id, place) => {
        const book = books.find((book) => book.id === id)
        return book ? [{ book, name, place }] : []
      }),
    )
    .sort((a, b) => a.place - b.place)
  const top = gather(favorites, known)
  const books = top.map(({ book, names }) =>
    suggest(book, names.length > 1 ? `In the top 5 of ${namesText(names)}` : `In ${names[0]}’s top 5`),
  )
  if (books.length < enoughTopBooks) {
    const rated = shelves
      .flatMap(({ name, books }) => books.filter(({ rating }) => (rating ?? 0) >= 4).map((book) => ({ book, name })))
      .sort((a, b) => b.book.rating! - a.book.rating!)
    const others = gather(rated, [...known, ...top.map(({ book }) => book)])
    books.push(...others.map(({ book, names }) => suggest(book, `Loved by ${namesText(names)}`)))
  }
  return { books: books.slice(0, maxSuggestions), hasFriends: true }
}
