import { and, desc, eq, isNotNull } from 'drizzle-orm'
import type { BookDetails } from '../../shared/books.ts'
import { byName, type Rating } from '../../shared/friends.ts'
import { personFields } from './accounts.ts'
import type { Database } from './database.ts'
import { areSameBook } from './editions.ts'
import { mayVisit } from './friends.ts'
import { books, loans, users } from './schema.ts'

/**
 * What this reader and their friends think of a book, in whatever edition they have it. Others are left out
 * completely, also on the shelf of a friend who knows them. The reader comes first, then A to Z.
 */
export async function listRatings(
  db: Database,
  book: BookDetails & { id: number },
  reader: number,
): Promise<Rating[]> {
  const { id, title, author } = books
  const [own, borrowed] = await Promise.all([
    db
      .select({ id, title, author, stars: books.rating, person: personFields })
      .from(books)
      .innerJoin(users, eq(users.id, books.ownerId))
      .where(and(isNotNull(books.rating), mayVisit(db, reader, books.ownerId)))
      .orderBy(desc(id)),
    db
      .select({ id, title, author, stars: loans.rating, person: personFields })
      .from(loans)
      .innerJoin(books, eq(id, loans.bookId))
      .innerJoin(users, eq(users.id, loans.borrowerId))
      .where(and(isNotNull(loans.rating), mayVisit(db, reader, loans.borrowerId)))
      .orderBy(desc(id)),
  ])

  // Everybody counts once: with the opened book if it is on their shelf, otherwise with the one they added last,
  // where their own books come before the borrowed ones.
  const byPerson = new Map<number, Rating>()
  for (const { id, title, author, stars, person } of [...own, ...borrowed]) {
    const isOpened = id === book.id
    if (isOpened || (!byPerson.has(person.id) && areSameBook(book, { title, author }))) {
      byPerson.set(person.id, { person, stars: stars! })
    }
  }
  const isReader = ({ person }: Rating) => Number(person.id === reader)
  return [...byPerson.values()].sort((a, b) => isReader(b) - isReader(a) || byName(a.person, b.person))
}
