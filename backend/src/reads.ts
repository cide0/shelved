// Saves on which days the users started and finished their books, once for each read. Nothing shows it yet. Everything
// here expects that the user is locked, like in coins.ts.
import { and, eq, gte, isNull } from 'drizzle-orm'
import type { Book } from '../../shared/books.ts'
import type { Database } from './database.ts'
import { today } from './days.ts'
import { reads } from './schema.ts'

type ReadBook = Pick<Book, 'id' | 'title' | 'author' | 'isbn'>
type Progress = Pick<Book, 'reading' | 'timesRead'>

const isAbout = (user: number, book: number) => and(eq(reads.userId, user), eq(reads.bookId, book))
const isOpen = (user: number, book: number) => and(isAbout(user, book), isNull(reads.finishedOn))

const copyOf = (user: number, { id, title, author, isbn }: ReadBook) => ({ userId: user, bookId: id, title, author, isbn })

/** A read that is already open keeps its own start. */
async function open(tx: Database, user: number, book: ReadBook, startedOn: string): Promise<void> {
  await tx.insert(reads).values({ ...copyOf(user, book), startedOn }).onConflictDoNothing()
}

/** Without an open read, nobody knows when it was started. */
async function finish(tx: Database, user: number, book: ReadBook, finishedOn: string, timesBefore: number): Promise<void> {
  const end = { finishedOn, timesBefore }
  const finished = await tx.update(reads).set(end).where(isOpen(user, book.id)).returning({ id: reads.id })
  if (!finished.length) await tx.insert(reads).values({ ...copyOf(user, book), ...end })
}

/** For a lower number of times. Returns whether the user is back in the middle of a read that they had finished. */
async function takeBack(tx: Database, user: number, book: ReadBook, timesRead: number): Promise<boolean> {
  const takenBack = await tx
    .delete(reads)
    .where(and(isAbout(user, book.id), gte(reads.timesBefore, timesRead)))
    .returning({ startedOn: reads.startedOn, timesBefore: reads.timesBefore })
  const latest = takenBack.filter(({ startedOn }) => startedOn).toSorted((a, b) => b.timesBefore! - a.timesBefore!)[0]
  if (!latest) return false
  // One that was started since then goes on in it, as its start is the real one.
  await tx.delete(reads).where(isOpen(user, book.id))
  await open(tx, user, book, latest.startedOn!)
  return true
}

/** For a book that arrives on the shelf. If it was read before, nobody knows when. */
export async function startRead(tx: Database, user: number, zone: string, book: ReadBook & Progress): Promise<void> {
  if (book.reading === 'now') await open(tx, user, book, today(zone))
}

/** For every change of a book that is already on the shelf. */
export async function saveRead(
  tx: Database,
  user: number,
  zone: string,
  old: Progress,
  book: ReadBook & Progress,
): Promise<void> {
  const day = today(zone)
  const isFinished = book.timesRead > old.timesRead
  if (isFinished) await finish(tx, user, book, day, old.timesRead)
  const isReopened = book.timesRead < old.timesRead && (await takeBack(tx, user, book, book.timesRead))
  if (book.reading === 'now') {
    // A mark from before the days were saved has no start, and it doesn't get a wrong one later.
    if (isFinished || old.reading !== 'now') await open(tx, user, book, day)
  } else if (old.reading === 'now' && !isFinished && !isReopened) {
    // It was only a wrong click if the mark goes away on the same day, or even on the one before after a flight to the
    // west. An older start is kept, as they may go on reading later.
    await tx.delete(reads).where(and(isOpen(user, book.id), gte(reads.startedOn, day)))
  }
}

/** The copy that a borrower gets takes the place of the borrowed book. */
export const moveReads = (tx: Database, user: number, from: number, to: number) =>
  tx.update(reads).set({ bookId: to }).where(isAbout(user, from))
