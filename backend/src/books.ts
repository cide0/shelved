import { randomInt } from 'node:crypto'
import { and, asc, eq, getTableColumns } from 'drizzle-orm'
import { maxBooks, type Book, type BookDetails, type MovedBook, type OwnDetails } from '../../shared/books.ts'
import { plainColors, type SpineColors } from './colors.ts'
import type { FoundCover } from './covers.ts'
import type { Database } from './database.ts'
import { mayVisit } from './friends.ts'
import { books, borrowRequests, users } from './schema.ts'

const { ownerId, addedAt, ...bookFields } = getTableColumns(books)

/** The books of a user, in the order in which they were added. */
export const listBooks = (db: Database, owner: number): Promise<Book[]> =>
  db.select(bookFields).from(books).where(eq(ownerId, owner)).orderBy(asc(books.id))

/** Without a cover, they are chosen by chance. */
function colorsOf(cover: FoundCover | null | undefined): SpineColors {
  const { spineColor, textColor } = cover ?? plainColors()
  return { spineColor, textColor }
}

/** Everything a cover decides about a book. It may also come from Google when the details do not. */
export const lookOf = ({ googleId }: BookDetails, cover: FoundCover | null | undefined) => ({
  googleId: googleId ?? cover?.googleId ?? null,
  coverUrl: cover?.url ?? null,
  ...colorsOf(cover),
})

/** Two books that arrive at the same time are counted one after the other. */
export const lockUser = (tx: Database, id: number) =>
  tx.select({ id: users.id }).from(users).where(eq(users.id, id)).for('update')

/** Expects details without problems. Returns nothing if the shelf is full. */
export const addBook = (
  db: Database,
  owner: number,
  details: BookDetails & OwnDetails,
  cover: FoundCover | undefined,
): Promise<Book | undefined> =>
  db.transaction(async (tx) => {
    await lockUser(tx, owner)
    return insertBook(tx, owner, { ...details, ...lookOf(details, cover) })
  })

export const isShelfFull = async (db: Database, owner: number): Promise<boolean> =>
  (await db.$count(books, eq(ownerId, owner))) >= maxBooks

/** Expects that the user is locked. Returns nothing if the shelf is full. */
export async function insertBook(
  tx: Database,
  owner: number,
  book: BookDetails & OwnDetails & ReturnType<typeof lookOf>,
): Promise<Book | undefined> {
  if (await isShelfFull(tx, owner)) return
  const [added] = await tx
    .insert(books)
    // The height is in the pixels of the shelf, where a compartment is 172 high.
    .values({ ...book, ownerId: owner, height: randomInt(110, 153) })
    .returning(bookFields)
  return added
}

/** Only finds a book of this user. */
const isOwn = (owner: number, id: number) => and(eq(books.id, id), eq(ownerId, owner))

export const findBook = async (db: Database, owner: number, id: number): Promise<Book | undefined> =>
  (await db.select(bookFields).from(books).where(isOwn(owner, id)))[0]

/** Also finds the books of friends, which can only be read. */
export const findReadable = async (db: Database, reader: number, id: number): Promise<Book | undefined> =>
  (await db.select(bookFields).from(books).where(and(eq(books.id, id), mayVisit(db, reader, ownerId))))[0]

/**
 * Expects details without problems. Without a `cover`, the book keeps its own one and its colors, null takes
 * it away. The open requests for a book end when it is no longer owned. Returns nothing if the user has no
 * such book.
 */
export async function changeBook(
  db: Database,
  owner: number,
  id: number,
  details: BookDetails & OwnDetails,
  cover?: FoundCover | null,
): Promise<Book | undefined> {
  const newLook = cover !== undefined && lookOf(details, cover)
  return db.transaction(async (tx) => {
    const [book] = await tx
      .update(books)
      .set({ ...details, ...newLook })
      .where(isOwn(owner, id))
      .returning(bookFields)
    if (book && !book.owned) await tx.delete(borrowRequests).where(eq(borrowRequests.bookId, id))
    return book
  })
}

/** Returns false if the user has no such book. */
export async function deleteBook(db: Database, owner: number, id: number): Promise<boolean> {
  const deleted = await db.delete(books).where(isOwn(owner, id)).returning({ id: books.id })
  return deleted.length > 0
}

/**
 * Saves the new places of a user's books. It leaves out what is not theirs, as a book may have been deleted
 * in another window in the meantime. The places of all others still count then.
 */
export async function moveBooks(db: Database, owner: number, moved: MovedBook[]): Promise<void> {
  // Always in the same order, so that two requests never wait for each other.
  const inOrder = moved.toSorted((a, b) => a.id - b.id)
  await db.transaction(async (tx) => {
    for (const { id, ...pose } of inOrder) await tx.update(books).set({ pose }).where(isOwn(owner, id))
  })
}
