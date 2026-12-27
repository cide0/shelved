// The favorite books of a user, in their order.
import { and, asc, eq, inArray } from 'drizzle-orm'
import { lockUser } from './books.ts'
import type { Database } from './database.ts'
import { books, loans, topBooks } from './schema.ts'

/** The ids of the books, the best one first. All of them are on the shelf of the user. */
export async function listTopBooks(db: Database, user: number): Promise<number[]> {
  const list = await db
    .select({ id: topBooks.bookId })
    .from(topBooks)
    .where(eq(topBooks.userId, user))
    .orderBy(asc(topBooks.position))
  return list.map(({ id }) => id)
}

/** Expects each id only once. Returns false if one of the books is not on the shelf of the user. */
export const saveTopBooks = (db: Database, user: number, ids: number[]): Promise<boolean> =>
  db.transaction(async (tx) => {
    // From here on, none of their books can be given back.
    await lockUser(tx, user)
    const own = await tx.$count(books, and(eq(books.ownerId, user), inArray(books.id, ids)))
    const borrowed = await tx.$count(loans, and(eq(loans.borrowerId, user), inArray(loans.bookId, ids)))
    if (own + borrowed < ids.length) return false
    await tx.delete(topBooks).where(eq(topBooks.userId, user))
    if (ids.length) await tx.insert(topBooks).values(ids.map((bookId, position) => ({ userId: user, bookId, position })))
    return true
  })
