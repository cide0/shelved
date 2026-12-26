import { and, desc, eq, isNotNull } from 'drizzle-orm'
import type { Book } from '../../shared/books.ts'
import { byName, type Rating } from '../../shared/friends.ts'
import { personFields } from './accounts.ts'
import type { Database } from './database.ts'
import { areSameBook } from './editions.ts'
import { mayVisit } from './friends.ts'
import { books, users } from './schema.ts'

/**
 * What this reader and their friends think of a book, in whatever edition they have it. Others are left out
 * completely, also on the shelf of a friend who knows them. The reader comes first, then A to Z.
 */
export async function listRatings(db: Database, book: Book, reader: number): Promise<Rating[]> {
  const rated = await db
    .select({ id: books.id, title: books.title, author: books.author, stars: books.rating, person: personFields })
    .from(books)
    .innerJoin(users, eq(users.id, books.ownerId))
    .where(and(isNotNull(books.rating), mayVisit(db, reader, books.ownerId)))
    .orderBy(desc(books.id))

  // Everybody counts once: with the opened book if it is theirs, otherwise with the one they added last.
  const byPerson = new Map<number, Rating>()
  for (const { id, title, author, stars, person } of rated) {
    const isOpened = id === book.id
    if (isOpened || (!byPerson.has(person.id) && areSameBook(book, { title, author }))) {
      byPerson.set(person.id, { person, stars: stars! })
    }
  }
  const isReader = ({ person }: Rating) => Number(person.id === reader)
  return [...byPerson.values()].sort((a, b) => isReader(b) - isReader(a) || byName(a.person, b.person))
}
