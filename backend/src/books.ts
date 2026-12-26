import { randomInt } from 'node:crypto'
import { and, asc, eq, getTableColumns, TransactionRollbackError } from 'drizzle-orm'
import { maxBooks, type Book, type BookDetails, type MovedBook, type OwnDetails } from '../../shared/books.ts'
import { plainColors } from './colors.ts'
import type { FoundCover } from './covers.ts'
import type { Database } from './database.ts'
import { books, users } from './schema.ts'

const { ownerId, addedAt, ...bookFields } = getTableColumns(books)

/** The books of a user, in the order in which they were added. */
export const listBooks = (db: Database, owner: number): Promise<Book[]> =>
  db.select(bookFields).from(books).where(eq(ownerId, owner)).orderBy(asc(books.id))

/** Expects details without problems. Returns nothing if the shelf is full. */
export async function addBook(
  db: Database,
  owner: number,
  details: BookDetails & OwnDetails,
  cover: FoundCover | undefined,
): Promise<Book | undefined> {
  const { spineColor, textColor } = cover ?? plainColors()
  return db.transaction(async (tx) => {
    // Two books that arrive at the same time are counted one after the other.
    await tx.select({ id: users.id }).from(users).where(eq(users.id, owner)).for('update')
    if ((await tx.$count(books, eq(ownerId, owner))) >= maxBooks) return
    const [book] = await tx
      .insert(books)
      .values({
        ...details,
        ownerId: owner,
        googleId: details.googleId ?? cover?.googleId ?? null,
        coverUrl: cover?.url ?? null,
        spineColor,
        textColor,
        // In the pixels of the shelf, where a compartment is 172 high.
        height: randomInt(110, 153),
      })
      .returning(bookFields)
    return book
  })
}

/** Saves the new places of a user's books. If one of the books is not theirs, it saves none and returns false. */
export async function moveBooks(db: Database, owner: number, moved: MovedBook[]): Promise<boolean> {
  // Always in the same order, so that two requests never wait for each other.
  const inOrder = moved.toSorted((a, b) => a.id - b.id)
  try {
    await db.transaction(async (tx) => {
      for (const { id, ...pose } of inOrder) {
        const found = await tx
          .update(books)
          .set({ pose })
          .where(and(eq(books.id, id), eq(ownerId, owner)))
          .returning({ id: books.id })
        if (!found.length) tx.rollback()
      }
    })
    return true
  } catch (error) {
    if (error instanceof TransactionRollbackError) return false
    throw error
  }
}
