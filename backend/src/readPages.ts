// Counts the pages that the users read each day, and pays them when they reach their goal for the day. Everything here
// expects that the user is locked, like in coins.ts.
import { and, eq, sql } from 'drizzle-orm'
import type { Database } from './database.ts'
import { today } from './days.ts'
import { findTask, isPaid, payTask } from './readBooks.ts'
import { readPages } from './schema.ts'

const isOn = (user: number, day: string) => and(eq(readPages.userId, user), eq(readPages.day, day))

export async function countReadPages(db: Database, user: number, day: string): Promise<number> {
  const count = sql<number>`coalesce(sum(greatest(${readPages.pages}, 0)), 0)::integer`
  return (await db.select({ count }).from(readPages).where(isOn(user, day)))[0]!.count
}

/** Pays if the user has read enough pages today, but only once. */
export async function payReadPages(tx: Database, user: number, day: string): Promise<void> {
  const task = await findTask(tx, user, 'pages')
  if (!task?.goal || isPaid('pages', task.paidOn, day)) return
  if ((await countReadPages(tx, user, day)) >= task.goal) await payTask(tx, user, 'pages', day)
}

/** For every new page in a book. A lower one takes back what was counted too much. `rest` is a part of the pages. */
export async function countPages(tx: Database, user: number, zone: string, book: number, pages: number, rest = 0): Promise<void> {
  if (!pages) return
  const day = today(zone)
  await tx
    .insert(readPages)
    .values({ userId: user, day, bookId: book, pages, rest })
    .onConflictDoUpdate({
      target: [readPages.userId, readPages.day, readPages.bookId],
      set: { pages: sql`${readPages.pages} + ${pages}`, rest },
    })
  await payReadPages(tx, user, day)
}

/** If the user has read a book to its end today and takes that back: returns how many pages were left then. */
export async function takeBackRest(tx: Database, user: number, zone: string, book: number): Promise<number> {
  const isToday = and(isOn(user, today(zone)), eq(readPages.bookId, book))
  const [found] = await tx.select({ rest: readPages.rest }).from(readPages).where(isToday)
  if (!found?.rest) return 0
  await tx.update(readPages).set({ pages: sql`${readPages.pages} - ${readPages.rest}`, rest: 0 }).where(isToday)
  return found.rest
}

/** The copy that a borrower gets takes the place of the borrowed book. */
export const movePages = (tx: Database, user: number, from: number, to: number) =>
  tx.update(readPages).set({ bookId: to }).where(and(eq(readPages.userId, user), eq(readPages.bookId, from)))
