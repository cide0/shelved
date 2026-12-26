import { and, asc, eq, inArray, or, type SQL } from 'drizzle-orm'
import { maxEntries, type Entries, type Entry, type EntryKind } from '../../shared/entries.ts'
import { byName, type Person } from '../../shared/friends.ts'
import { personFields } from './accounts.ts'
import { mayWrite } from './books.ts'
import { earnQuote } from './coins.ts'
import type { Database } from './database.ts'
import { books, likes, notes, quotes, users } from './schema.ts'

type Details = Omit<Entry, 'id'>

/** Both tables have the same columns. Only what happens with a deleted account is different. */
const tableOf = (kind: EntryKind) => (kind === 'quote' ? quotes : (notes as unknown as typeof quotes))

/** Who likes these quotes, by the id of the quote. */
async function findLikes(db: Database, which: SQL): Promise<Map<number, Person[]>> {
  const found = await db
    .select({ quote: likes.quoteId, person: personFields })
    .from(likes)
    .innerJoin(users, eq(users.id, likes.userId))
    .innerJoin(quotes, eq(quotes.id, likes.quoteId))
    .where(which)
  const byQuote = Map.groupBy(found, ({ quote }) => quote)
  return new Map([...byQuote].map(([quote, list]) => [quote, list.map(({ person }) => person).sort(byName)]))
}

export const likesOf = async (db: Database, quote: number): Promise<Person[]> =>
  (await findLikes(db, eq(quotes.id, quote))).get(quote) ?? []

/**
 * Everything in a book that this reader may see: all quotes, but only their own notes. Those in a book they have
 * given back wait there until they borrow it again.
 */
export async function listEntries(db: Database, book: number, reader: number): Promise<Entries> {
  const [foundQuotes, foundNotes, foundLikes, hasNotes] = await Promise.all([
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
    findLikes(db, eq(quotes.bookId, book)),
    mayWrite(db, reader, book),
  ])
  return {
    quotes: foundQuotes.map((quote) => ({ ...quote, likes: foundLikes.get(quote.id) ?? [] })),
    notes: hasNotes ? foundNotes : [],
  }
}

/** Expects that the writer and the book are locked. Returns nothing if it has no room for more. */
export async function addEntry(
  tx: Database,
  kind: EntryKind,
  book: number,
  writer: number,
  details: Details,
): Promise<Entry | undefined> {
  const table = tableOf(kind)
  // The notes of others don't count, as nobody should learn that there are any.
  const others = kind === 'note' ? eq(table.writerId, writer) : undefined
  if ((await tx.$count(table, and(eq(table.bookId, book), others))) >= maxEntries) return
  const [entry] = await tx
    .insert(table)
    .values({ ...details, bookId: book, writerId: writer })
    .returning({ id: table.id, page: table.page, text: table.text })
  if (kind === 'quote') await earnQuote(tx, writer)
  return entry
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

/** Can be repeated. Nobody can like a quote of their own. */
export const likeQuote = (db: Database, book: number, user: number, id: number): Promise<'liked' | 'own' | 'gone'> =>
  db.transaction(async (tx) => {
    // It can't be deleted in the meantime.
    const [quote] = await tx
      .select({ writer: quotes.writerId })
      .from(quotes)
      .where(and(eq(quotes.id, id), eq(quotes.bookId, book)))
      .for('key share')
    if (!quote) return 'gone'
    if (quote.writer === user) return 'own'
    await tx.insert(likes).values({ quoteId: id, userId: user }).onConflictDoNothing()
    return 'liked'
  })

/** Takes a like back. It is fine if there is none. */
export async function unlikeQuote(db: Database, book: number, user: number, id: number): Promise<void> {
  const inBook = db.select({ id: quotes.id }).from(quotes).where(eq(quotes.bookId, book))
  await db.delete(likes).where(and(eq(likes.quoteId, id), eq(likes.userId, user), inArray(likes.quoteId, inBook)))
}
