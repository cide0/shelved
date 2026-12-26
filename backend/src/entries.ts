import { and, asc, eq, inArray, or } from 'drizzle-orm'
import { maxEntries, type Entries, type Entry, type EntryKind } from '../../shared/entries.ts'
import type { Database } from './database.ts'
import { books, notes, quotes, users } from './schema.ts'

type Details = Omit<Entry, 'id'>

/** Both tables have the same columns. Only what happens with a deleted account is different. */
const tableOf = (kind: EntryKind) => (kind === 'quote' ? quotes : (notes as unknown as typeof quotes))

/** Everything in a book that this reader may see: all quotes, but only their own notes. */
export async function listEntries(db: Database, book: number, reader: number): Promise<Entries> {
  const [foundQuotes, foundNotes] = await Promise.all([
    db
      .select({
        id: quotes.id,
        page: quotes.page,
        text: quotes.text,
        // Null without an account.
        writer: { id: users.id, username: users.username, picture: users.pictureVersion },
      })
      .from(quotes)
      .leftJoin(users, eq(users.id, quotes.writerId))
      .where(eq(quotes.bookId, book))
      .orderBy(asc(quotes.page), asc(quotes.id)),
    db
      .select({ id: notes.id, page: notes.page, text: notes.text })
      .from(notes)
      .where(and(eq(notes.bookId, book), eq(notes.writerId, reader)))
      .orderBy(asc(notes.page), asc(notes.id)),
  ])
  return { quotes: foundQuotes, notes: foundNotes }
}

/** Returns nothing if the book has no room for more. */
export async function addEntry(
  db: Database,
  kind: EntryKind,
  book: number,
  writer: number,
  details: Details,
): Promise<Entry | undefined> {
  const table = tableOf(kind)
  // The notes of others don't count, as nobody should learn that there are any.
  const others = kind === 'note' ? eq(table.writerId, writer) : undefined
  return db.transaction(async (tx) => {
    // Two that arrive at the same time are counted one after the other.
    await tx.select({ id: books.id }).from(books).where(eq(books.id, book)).for('update')
    if ((await tx.$count(table, and(eq(table.bookId, book), others))) >= maxEntries) return
    const [entry] = await tx
      .insert(table)
      .values({ ...details, bookId: book, writerId: writer })
      .returning({ id: table.id, page: table.page, text: table.text })
    return entry
  })
}

/** Returns nothing if the user has not written this in the book. */
export async function changeEntry(
  db: Database,
  kind: EntryKind,
  book: number,
  writer: number,
  id: number,
  details: Details,
): Promise<Entry | undefined> {
  const table = tableOf(kind)
  const [entry] = await db
    .update(table)
    .set(details)
    .where(and(eq(table.id, id), eq(table.bookId, book), eq(table.writerId, writer)))
    .returning({ id: table.id, page: table.page, text: table.text })
  return entry
}

/** Quotes can also be deleted by the owner of the book. Returns false if there is nothing the user may delete. */
export async function deleteEntry(
  db: Database,
  kind: EntryKind,
  book: number,
  user: number,
  id: number,
): Promise<boolean> {
  const table = tableOf(kind)
  const ownBooks = db.select({ id: books.id }).from(books).where(eq(books.ownerId, user))
  const mayDelete = or(eq(table.writerId, user), kind === 'quote' ? inArray(table.bookId, ownBooks) : undefined)
  const deleted = await db
    .delete(table)
    .where(and(eq(table.id, id), eq(table.bookId, book), mayDelete))
    .returning({ id: table.id })
  return deleted.length > 0
}
