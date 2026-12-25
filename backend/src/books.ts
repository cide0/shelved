import { randomInt } from 'node:crypto'
import { asc, eq, getTableColumns } from 'drizzle-orm'
import type { Book, BookDetails, OwnDetails } from '../../shared/books.ts'
import { plainColors } from './colors.ts'
import type { FoundCover } from './covers.ts'
import type { Database } from './database.ts'
import { books } from './schema.ts'

const { ownerId, addedAt, ...bookFields } = getTableColumns(books)

/** The books of a user, in the order in which they were added. */
export const listBooks = (db: Database, owner: number): Promise<Book[]> =>
  db.select(bookFields).from(books).where(eq(ownerId, owner)).orderBy(asc(books.id))

/** Expects details without problems. */
export async function addBook(
  db: Database,
  owner: number,
  details: BookDetails & OwnDetails,
  cover: FoundCover | undefined,
): Promise<Book> {
  const { spineColor, textColor } = cover ?? plainColors()
  const [book] = await db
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
  return book!
}
