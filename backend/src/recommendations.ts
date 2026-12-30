// Finds books that a user doesn't have yet.
import { and, eq } from 'drizzle-orm'
import type { Book, BookDetails } from '../../shared/books.ts'
import type { BookLanguage, ForYou, FromFriends, Genre, Mood, ReaderRating, Suggestion } from '../../shared/recommendations.ts'
import { listBooks } from './books.ts'
import { findColors, findGoogleCovers, findOpenLibraryCovers } from './covers.ts'
import type { Database } from './database.ts'
import { areSameBook, plainTitle } from './editions.ts'
import { listFriends } from './friends.ts'
import {
  findByMood,
  findIds,
  findPopular,
  findSimilar,
  isTiny,
  loadBooks,
  ratingOf,
  searchIds,
  type Edition,
  type HardcoverBook,
} from './hardcover.ts'
import { logFailure, within } from './outside.ts'
import { books as allBooks, borrowRequests, earnings, wishes } from './schema.ts'
import { listTopBooks } from './topBooks.ts'

/** How many books each section has at most. */
const maxSuggestions = 20
/** With fewer favorite books than this, those that the friends have rated well follow. */
const enoughTopBooks = 10

type Named = Pick<BookDetails, 'title' | 'author' | 'isbn'>

/** Finds the same book among many. What is compared is only worked out once for each of them. */
function createIndex<Item extends Named>(items: Item[] = []) {
  const byKey = new Map<string, Item[]>()
  // The second one is for titles without any letters, which have nothing else to compare.
  const exactKeys = ({ title, author, isbn }: Named) => [...(isbn ? [isbn] : []), JSON.stringify([title, author])]
  const titleKey = ({ title }: Named) => `title ${plainTitle(title)}`
  const add = (item: Item) => {
    for (const key of [...exactKeys(item), titleKey(item)]) {
      const same = byKey.get(key)
      if (same) same.push(item)
      else byKey.set(key, [item])
    }
  }
  const find = (book: Named): Item[] => {
    const exact = exactKeys(book).flatMap((key) => byKey.get(key) ?? [])
    const similar = (byKey.get(titleKey(book)) ?? []).filter((other) => areSameBook(other, book))
    return [...new Set([...exact, ...similar])]
  }
  items.forEach(add)
  return { add, find, has: (book: Named) => find(book).length > 0 }
}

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

/** A book that the user has read, and why others are recommended. */
interface Source {
  title: string
  weight: number
}

/** A book that may be recommended. */
interface Candidate {
  id: number
  /** What it is similar to, and how much. Popular books have neither. */
  sources: Source[]
  score: number
}

/** The first volume of the series that the user doesn't have. */
const nextVolume = (volumes: number[][], { ids }: Known): number | undefined =>
  volumes.find((same) => !same.some((id) => ids.has(id)))?.[0]

/** More than are shown, as some have no cover, belong to the same series or turn out to be known. */
const maxCandidates = 200
const maxChosen = 30

/** One that is new to the user, with its editions in the language they want, if there are any. */
interface NewBook extends Omit<Candidate, 'id'> {
  book: HardcoverBook
  editions: Edition[]
}

/** Finds out which of the candidates are really new to the user, in the same order and only as many as needed. */
async function findNew(candidates: Candidate[], known: Known, language: BookLanguage, max: number): Promise<NewBook[]> {
  const found = await loadBooks(candidates.map(({ id }) => id))
  // Of each series, only one volume, which stands for all of them.
  const bySeries = new Map<number, Candidate>()
  const wanted: Candidate[] = []
  for (const candidate of candidates) {
    const series = found.get(candidate.id)?.series
    const same = series && bySeries.get(series.id)
    if (same) {
      same.sources = [...new Set([...same.sources, ...candidate.sources])]
      same.score = Math.max(same.score, candidate.score)
      continue
    }
    const own = { ...candidate, id: (series && nextVolume(series.volumes, known)) ?? candidate.id }
    if (series) bySeries.set(series.id, own)
    wanted.push(own)
  }
  const books = await loadBooks(wanted.map(({ id }) => id))

  const seen = createIndex(known.books)
  const fresh: NewBook[] = []
  for (const { id, ...why } of wanted) {
    if (fresh.length === max) break
    const book = books.get(id)
    if (!book) continue
    const { en, de } = book.editions
    const editions = book.editions[language].length ? book.editions[language] : [...en, ...de]
    const names = [...new Set([book, ...en, ...de].map(({ title }) => title))]
    const isKnown = names.some((title) => seen.has({ title, author: book.author, isbn: null }))
    if (editions.length === 0 || isKnown) continue
    fresh.push({ ...why, book, editions })
    seen.add({ title: book.title, author: book.author, isbn: null })
  }
  return fresh
}

type Covered<Chosen> = Chosen & { suggestion: Suggestion }

/** Takes the edition with a cover, if there is one. Those without any are in the second list. */
async function withCovers<Chosen extends Pick<NewBook, 'book' | 'editions'>>(
  chosen: Chosen[],
): Promise<[Covered<Chosen>[], Covered<Chosen>[]]> {
  const isSharp = ({ cover }: Edition) => cover !== null && !isTiny(cover.size)
  const others = chosen.filter(({ editions }) => !editions.some(isSharp))
  const isbns = others.flatMap(({ editions }) => editions.map(({ isbn }) => isbn))
  // Only a few are missing, and nobody should wait long for them. The answer is remembered for the next time.
  const atOpenLibrary = await within(4, findOpenLibraryCovers(isbns)).catch((error: Error) => {
    logFailure('Covers could not be found', error)
    return {} as Record<string, string>
  })
  const without = new Set(others.filter(({ editions }) => !editions.some(({ isbn }) => atOpenLibrary[isbn])))
  // Google is only asked for those that are shown. Books without any cover come after those with a very small one.
  const isPlain = (one: Chosen) => without.has(one) && !one.editions.some(({ cover }) => cover)
  const shown = [...chosen.filter((one) => !isPlain(one)), ...chosen.filter(isPlain)].slice(0, maxSuggestions)
  const atGoogle = await findGoogleCovers(shown.filter((one) => without.has(one)).map(({ editions }) => editions[0]!.isbn))
  const covered = chosen.map((one): Covered<Chosen> => {
    const { book, editions } = one
    const edition =
      editions.find(isSharp) ??
      editions.find(({ isbn }) => atOpenLibrary[isbn] ?? atGoogle[isbn]) ??
      // A very small one is still better than none.
      editions.find(({ cover }) => cover) ??
      editions[0]!
    const { title, isbn, pages, cover } = edition
    const url = isSharp(edition) ? undefined : (atOpenLibrary[isbn] ?? atGoogle[isbn]?.url)
    const suggestion: Suggestion = {
      title,
      author: book.author,
      isbn,
      pages,
      googleId: atGoogle[isbn]?.googleId ?? null,
      coverUrl: url ?? cover?.url ?? null,
      coverSize: url ? null : (cover?.size ?? null),
      colors: null,
      rating: book.rating,
    }
    return { ...one, suggestion }
  })
  const hasCover = ({ suggestion }: Covered<Chosen>) => suggestion.coverUrl !== null
  return [covered.filter(hasCover), covered.filter((one) => !hasCover(one))]
}

/**
 * With the colors of their covers, so that a book has the right ones from the start when it is opened. Nobody waits long
 * for them: those that are missing are remembered for the next time, and are found when the book is opened.
 */
const withColors = (books: Suggestion[]): Promise<Suggestion[]> =>
  Promise.all(
    books.map(async (book) => {
      const colors = book.coverUrl ? await within(1.5, findColors(book.coverUrl)).catch(() => null) : null
      return { ...book, colors }
    }),
  )

/** How much a book that the user has read counts. Those that they didn't like don't count at all. */
const weightOf = (rating: number | null) => (rating === null || rating === 3 ? 1 : rating < 3 ? 0 : rating - 2)

type Spreadable = Pick<Candidate, 'sources' | 'score'>

/**
 * Spreads the books as evenly as possible over what they are similar to: in each round, every source that still has one
 * gets its best one. The favorites of the user come first in it.
 */
function spread<Item extends Spreadable>(items: Item[], max: number): (Item & { source: Source })[] {
  let rest = items.toSorted((a, b) => b.score - a.score)
  const all: (Item & { source: Source })[] = []
  while (all.length < max) {
    const round = giveEachOne(rest)
    if (round.size === 0) break
    const inOrder = [...round].sort(([a, one], [b, other]) => other.weight - one.weight || b.score - a.score)
    all.push(...inOrder.map(([item, source]) => ({ ...item, source })))
    rest = rest.filter((item) => !round.has(item))
  }
  return all.slice(0, max)
}

/** Gives one book to as many sources as possible. A book can be similar to several, but only one of them gets it. */
function giveEachOne<Item extends Spreadable>(items: Item[]): Map<Item, Source> {
  const given = new Map<Item, Source>()
  const bySource = new Map<Source, Item[]>()
  for (const item of items) {
    for (const source of item.sources) {
      const own = bySource.get(source)
      if (own) own.push(item)
      else bySource.set(source, [item])
    }
  }
  function give(source: Source, tried: Set<Item>): boolean {
    const own = bySource.get(source)!
    const free = own.find((item) => !given.has(item))
    if (free) given.set(free, source)
    if (free) return true
    // Whoever has one of its books takes another one instead, if they can.
    for (const item of own) {
      if (tried.has(item)) continue
      tried.add(item)
      if (!give(given.get(item)!, tried)) continue
      given.set(item, source)
      return true
    }
    return false
  }
  for (const source of [...bySource.keys()].sort((a, b) => b.weight - a.weight)) give(source, new Set())
  return given
}

/** The books that the user has read and liked, the best ones first. One that is on the shelf twice counts once. */
function gatherRead(shelf: Book[], ids: number[][]) {
  const read: { books: Book[]; ids: number[] }[] = []
  const groups = createIndex<Named & { group: (typeof read)[number] }>()
  const byId = new Map<number, (typeof read)[number]>()
  shelf.forEach((book, index) => {
    if (book.timesRead === 0) return
    const own = ids[index]!
    let group = own.map((id) => byId.get(id)).find(Boolean) ?? groups.find(book)[0]?.group
    if (!group) read.push((group = { books: [], ids: [] }))
    group.books.push(book)
    group.ids = [...new Set([...group.ids, ...own])]
    for (const id of own) byId.set(id, group)
    groups.add({ ...book, group })
  })
  return read
    .map(({ books, ids }) => {
      const [best] = books.toSorted((a, b) => (b.rating ?? 0) - (a.rating ?? 0))
      return { book: best!, ids, source: { title: best!.title, weight: weightOf(best!.rating) } }
    })
    .filter(({ source }) => source.weight > 0)
    .sort((a, b) => b.source.weight - a.source.weight)
}

type Read = ReturnType<typeof gatherRead>

/** What is similar to each of them. Some books are at Hardcover several times, and only one of these has similar ones. */
async function findSimilarTo(read: Read, known: Known): Promise<Map<Source, number[]>> {
  const found = new Map<Source, number[]>()
  async function lookUp(read: Read) {
    const similar = await findSimilar(read.flatMap(({ ids }) => ids))
    for (const { ids, source } of read) {
      const list = ids.map((id) => similar.get(id)!).find((list) => list.length > 0)
      if (list) found.set(source, list)
    }
  }
  await lookUp(read)
  const missing = read.filter(({ source }) => !found.has(source))
  if (missing.length === 0) return found
  try {
    const ids = await searchIds(missing.map(({ book }) => book))
    for (const id of ids.flat()) known.ids.add(id)
    await lookUp(missing.map((one, index) => ({ ...one, ids: ids[index]! })))
  } catch (error) {
    // The others are enough.
    logFailure('Books could not be searched at Hardcover', error)
  }
  return found
}

/** Books that are similar to those that the user has read. Throws when Hardcover does not answer. */
export async function findForYou(db: Database, user: number, language: BookLanguage): Promise<ForYou> {
  const shelf = await listBooks(db, user, user)
  if (!shelf.some(({ timesRead }) => timesRead > 0)) return { books: [], hasRead: false }
  const books = await listKnown(db, user, shelf)
  // The shelf comes first in it, in the same order.
  const allIds = await findIds(books)
  const known = { books, ids: new Set(allIds.flat()) }
  const similar = await findSimilarTo(gatherRead(shelf, allIds), known)

  // The more books something is similar to, and the more similar it is, the better.
  const candidates = new Map<number, Candidate>()
  for (const [source, others] of similar) {
    others.forEach((id, place) => {
      const { sources, score } = candidates.get(id) ?? { sources: [], score: 0 }
      const part = source.weight * (1 - place / others.length)
      candidates.set(id, { id, sources: [...sources, source], score: score + part })
    })
  }
  for (const id of known.ids) candidates.delete(id)
  const best = spread([...candidates.values()], maxCandidates)
  const fresh = await findNew(best, known, language, maxCandidates)
  // Spread again after each step that leaves some of them out.
  const [covered, plain] = await withCovers(spread(fresh, maxChosen))
  const chosen = [...spread(covered, maxSuggestions), ...spread(plain, maxSuggestions)].slice(0, maxSuggestions)
  return {
    books: await withColors(
      chosen.map(({ suggestion, source }) => ({ ...suggestion, reason: `Because you read “${source.title}”` })),
    ),
    hasRead: true,
  }
}

// Popular books often belong to the same few series.
const maxPopular = 100

/** Popular books of a genre. Throws when Hardcover does not answer. */
export const findOfGenre = (db: Database, user: number, genre: Genre, language: BookLanguage) =>
  findNewOf(db, user, () => findPopular(genre), language)

/** The same for a mood. */
export const findOfMood = (db: Database, user: number, mood: Mood, language: BookLanguage) =>
  findNewOf(db, user, () => findByMood(mood), language)

/** Those of the popular books that the user doesn't have yet, in the same order. */
async function findNewOf(
  db: Database,
  user: number,
  load: () => Promise<number[]>,
  language: BookLanguage,
): Promise<Suggestion[]> {
  const books = await listKnown(db, user, await listBooks(db, user, user))
  const [popular, ids] = await Promise.all([load(), findIds(books)])
  const known = { books, ids: new Set(ids.flat()) }
  const candidates = popular.filter((id) => !known.ids.has(id)).slice(0, maxPopular)
  const fresh = await findNew(candidates.map((id) => ({ id, sources: [], score: 0 })), known, language, maxChosen)
  const chosen = await withCovers(fresh)
  return withColors(chosen.flat().slice(0, maxSuggestions).map(({ suggestion }) => suggestion))
}

/** A book that friends like, with those who do. */
interface Liked {
  book: Book
  names: string[]
}

/** As in listBorrowing. A book that the friend has only borrowed is not theirs. */
const canBorrow = ({ owned, loan }: Book) => owned && !loan

/** The same book of several friends is only there once. Those that most of them like come first. */
function gather(liked: { book: Book; name: string }[], known: ReturnType<typeof createIndex>): Liked[] {
  const list: Liked[] = []
  const index = createIndex<Named & { entry: Liked }>()
  for (const { book, name } of liked) {
    if (known.has(book)) continue
    const same = index.find(book)[0]?.entry
    if (same) {
      if (!same.names.includes(name)) same.names.push(name)
      continue
    }
    const entry = { book, names: [name] }
    list.push(entry)
    index.add({ ...book, entry })
  }
  return list.sort((a, b) => b.names.length - a.names.length).slice(0, maxSuggestions)
}

/** "Jonas", "Jonas and Mira" or "Jonas and 2 others". */
const namesText = ([first, second, ...others]: string[]) =>
  others.length ? `${first} and ${others.length + 1} others` : second ? `${first} and ${second}` : first!

/**
 * Which of the books the user has in another language, and what the readers at Hardcover think of them. Without a quick
 * answer from there, nothing, as the books of the friends don't depend on it. The answer is remembered for the next time.
 */
async function askAbout(books: Named[], known: Named[]) {
  const translated: Named[] = []
  const ratings = new Map<Named, ReaderRating | null>()
  const ids = await within(3, findIds([...known, ...books])).catch((error: Error) => {
    logFailure('Translations could not be recognized', error)
  })
  if (!ids) return { translated, ratings }
  const own = new Set(ids.slice(0, known.length).flat())
  books.forEach((book, index) => {
    const same = ids[known.length + index]!
    if (same.some((id) => own.has(id))) translated.push(book)
    ratings.set(book, ratingOf(same))
  })
  return { translated, ratings }
}

/**
 * The favorite books of the friends, and if these are only a few, also those they gave 4 or 5 stars. One that the user has
 * already asked for is left out, no matter whose it is.
 */
export async function findFromFriends(db: Database, user: number): Promise<FromFriends> {
  const friends = await listFriends(db, user)
  if (friends.length === 0) return { books: [], hasFriends: false }
  const [shelf, ...shelves] = await Promise.all([
    listBooks(db, user, user),
    ...friends.map(async ({ id, username }) => {
      const [books, top] = await Promise.all([listBooks(db, id, user), listTopBooks(db, id)])
      return { id, name: username, books, top }
    }),
  ])
  const requested = await db
    .select({ title: allBooks.title, author: allBooks.author, isbn: allBooks.isbn })
    .from(borrowRequests)
    .innerJoin(allBooks, eq(allBooks.id, borrowRequests.bookId))
    .where(eq(borrowRequests.userId, user))
  const known = [...(await listKnown(db, user, shelf)), ...requested]
  const isLiked = (top: number[]) => (book: Book) => top.includes(book.id) || (book.rating ?? 0) >= 4
  const { translated, ratings } = await askAbout(shelves.flatMap(({ books, top }) => books.filter(isLiked(top))), known)
  const seen = createIndex([...known, ...translated])
  const copies = createIndex(shelves.flatMap(({ id, name, books }) => books.map((book) => ({ ...book, owner: id, name, book }))))
  const suggest = ({ book, names }: Liked, reason: string): Suggestion => {
    // It should be one that the user can borrow, and best of all from somebody who likes it.
    const same = copies.find(book).filter((copy) => copy.book === book || canBorrow(copy.book))
    const rank = (copy: (typeof same)[number]) =>
      Number(canBorrow(copy.book)) * 4 + Number(names.includes(copy.name)) * 2 + Number(copy.book === book)
    const [best] = same.sort((a, b) => rank(b) - rank(a))
    const { id, title, author, isbn, pages, googleId, coverUrl, coverSize, spineColor, textColor } = best!.book
    const onShelf = { owner: best!.owner, book: id }
    const colors = { spineColor, textColor }
    const rating = ratings.get(book) ?? null
    return { title, author, isbn, pages, googleId, coverUrl, coverSize, colors, rating, reason, onShelf }
  }

  // The best one of each friend first, then all second ones and so on.
  const favorites = shelves
    .flatMap(({ name, books, top }) =>
      top.flatMap((id, place) => {
        const book = books.find((book) => book.id === id)
        return book ? [{ book, name, place }] : []
      }),
    )
    .sort((a, b) => a.place - b.place)
  const top = gather(favorites, seen)
  const books = top.map((liked) => {
    const { names } = liked
    return suggest(liked, names.length > 1 ? `In the top 5 of ${namesText(names)}` : `In ${names[0]}’s top 5`)
  })
  if (books.length < enoughTopBooks) {
    const rated = shelves
      .flatMap(({ name, books }) => books.filter(({ rating }) => (rating ?? 0) >= 4).map((book) => ({ book, name })))
      .sort((a, b) => b.book.rating! - a.book.rating!)
    for (const { book } of top) seen.add(book)
    books.push(...gather(rated, seen).map((liked) => suggest(liked, `Loved by ${namesText(liked.names)}`)))
  }
  return { books: books.slice(0, maxSuggestions), hasFriends: true }
}
