// Counts the books that the users read in each year, and pays them when they reach their goal for the year. Everything
// here expects that the user is locked, like in coins.ts.
import { and, eq, gte } from 'drizzle-orm'
import type { Book } from '../../shared/books.ts'
import { taskCoins, type TaskKind } from '../../shared/tasks.ts'
import { isSame, pay } from './coins.ts'
import type { Database } from './database.ts'
import { today } from './days.ts'
import { readBooks, tasks } from './schema.ts'

const yearOf = (day: string) => Number(day.slice(0, 4))

const isReadIn = (user: number, day: string) => and(eq(readBooks.userId, user), eq(readBooks.year, yearOf(day)))
export const countReadBooks = (db: Database, user: number, day: string) => db.$count(readBooks, isReadIn(user, day))

/** Paying again needs a later day or year than the last one, so changing the time zone never gives more than the calendar. */
export const isPaid = (kind: TaskKind, paidOn: string | null, day: string): boolean =>
  paidOn !== null && (kind === 'pages' ? paidOn >= day : yearOf(paidOn) >= yearOf(day))

export async function findTask(db: Database, user: number, kind: TaskKind) {
  const [task] = await db.select().from(tasks).where(and(eq(tasks.userId, user), eq(tasks.kind, kind)))
  return task
}

export async function payTask(tx: Database, user: number, kind: TaskKind, day: string): Promise<void> {
  await tx.update(tasks).set({ paidOn: day }).where(and(eq(tasks.userId, user), eq(tasks.kind, kind)))
  await pay(tx, user, taskCoins)
}

/** Pays if the user has read enough books this year, but only once. */
export async function payReadBooks(tx: Database, user: number, day: string): Promise<void> {
  const task = await findTask(tx, user, 'books')
  if (!task?.goal || isPaid('books', task.paidOn, day)) return
  if ((await countReadBooks(tx, user, day)) >= task.goal) await payTask(tx, user, 'books', day)
}

/**
 * For every change of a book that is already on the shelf. It counts once a year when it was read again, also in another
 * edition. It no longer does when the number of times is back to what it was before.
 */
export async function countRead(
  tx: Database,
  user: number,
  zone: string,
  timesBefore: number,
  { id, title, author, isbn, timesRead }: Pick<Book, 'id' | 'title' | 'author' | 'isbn' | 'timesRead'>,
): Promise<void> {
  if (timesRead < timesBefore) {
    const isTakenBack = and(eq(readBooks.bookId, id), gte(readBooks.timesBefore, timesRead))
    await tx.delete(readBooks).where(and(eq(readBooks.userId, user), isTakenBack))
  }
  if (timesRead <= timesBefore) return
  const day = today(zone)
  const book = { id, title, author, isbn }
  const counted = await tx.select().from(readBooks).where(isReadIn(user, day))
  if (counted.some((other) => isSame(other, book))) return
  await tx.insert(readBooks).values({ userId: user, year: yearOf(day), bookId: id, title, author, isbn, timesBefore })
  await payReadBooks(tx, user, day)
}

/** The copy that a borrower gets takes the place of the borrowed book. */
export const moveRead = (tx: Database, user: number, from: number, to: number) =>
  tx.update(readBooks).set({ bookId: to }).where(and(eq(readBooks.userId, user), eq(readBooks.bookId, from)))
