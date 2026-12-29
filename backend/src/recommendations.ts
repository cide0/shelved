// Finds books that a user doesn't have yet.
import { and, eq } from 'drizzle-orm'
import type { Book, BookDetails } from '../../shared/books.ts'
import type { FromFriends, Suggestion } from '../../shared/recommendations.ts'
import { listBooks } from './books.ts'
import type { Database } from './database.ts'
import { areSameBook } from './editions.ts'
import { listFriends } from './friends.ts'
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
