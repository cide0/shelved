import { and, eq, inArray, isNull, or } from 'drizzle-orm'
import type { Borrowing } from '../../shared/friends.ts'
import { findReadable, isShelfFull } from './books.ts'
import type { Database } from './database.ts'
import { lockPair } from './friends.ts'
import { notify } from './notifications.ts'
import { books, borrowRequests, loans, users } from './schema.ts'

const isRequest = (book: number, user: number) =>
  and(eq(borrowRequests.bookId, book), eq(borrowRequests.userId, user))

/** What a visitor can borrow from this shelf. */
export async function listBorrowing(db: Database, owner: number, visitor: number): Promise<Borrowing> {
  const [found, isFull] = await Promise.all([
    db
      .select({ id: books.id, request: borrowRequests.id })
      .from(books)
      .leftJoin(loans, eq(loans.bookId, books.id))
      .leftJoin(borrowRequests, and(eq(borrowRequests.bookId, books.id), eq(borrowRequests.userId, visitor)))
      .where(and(eq(books.ownerId, owner), eq(books.owned, true), isNull(loans.bookId)))
      .orderBy(books.id),
    isShelfFull(db, visitor),
  ])
  // Nobody borrows from themselves.
  const available = owner === visitor ? [] : found
  return {
    available: available.map(({ id }) => id),
    asked: available.filter(({ request }) => request).map(({ id }) => id),
    isShelfFull: isFull,
  }
}

/** Can be repeated. */
export const requestBook = (
  db: Database,
  user: number,
  id: number,
): Promise<'requested' | 'gone' | 'unavailable' | 'full'> =>
  db.transaction(async (tx) => {
    const [found] = await tx.select({ owner: books.ownerId }).from(books).where(eq(books.id, id))
    if (!found) return 'gone'
    if (found.owner === user) return 'unavailable'
    // From here on, the friendship can't end, nobody can answer, and the user's own shelf stays as it is.
    if (!(await lockPair(tx, user, found.owner))) return 'gone'
    // The book can't be changed or deleted either.
    await tx.select({ id: books.id }).from(books).where(eq(books.id, id)).for('share')
    // First, as only friends of the borrower may find the book below while it is lent.
    const isLent = (await tx.$count(loans, eq(loans.bookId, id))) > 0
    const book = await findReadable(tx, user, id)
    if (!book) return 'gone'
    if (!book.owned || isLent) return 'unavailable'
    if ((await tx.$count(borrowRequests, isRequest(id, user))) > 0) return 'requested'
    if (await isShelfFull(tx, user)) return 'full'
    const [request] = await tx.insert(borrowRequests).values({ bookId: id, userId: user }).returning()
    await notify(tx, {
      userId: found.owner,
      kind: 'borrow_request',
      personId: user,
      borrowRequestId: request!.id,
      bookTitle: book.title,
    })
    return 'requested'
  })

/** It is fine if there is no request. Returns false if the owner was faster and has already lent the book. */
export async function takeBackRequest(db: Database, user: number, book: number): Promise<boolean> {
  // This also deletes the notification of the owner.
  await db.delete(borrowRequests).where(isRequest(book, user))
  return (await db.$count(loans, and(eq(loans.bookId, book), eq(loans.borrowerId, user)))) === 0
}

/**
 * Answers a request for a book of this owner. If they lend it, all other requests for the book end too, and
 * everybody who asked gets to know. Returns false if there is no such request any longer.
 */
export const answerRequest = (db: Database, owner: number, id: number, isLent: boolean): Promise<boolean> =>
  db.transaction(async (tx) => {
    const isAsked = and(eq(borrowRequests.id, id), eq(books.ownerId, owner))
    const [asked] = await tx
      .select({ book: books.id })
      .from(borrowRequests)
      .innerJoin(books, eq(books.id, borrowRequests.bookId))
      .where(isAsked)
    if (!asked) return false
    // Nobody who is told about it can delete their account now, and no other request can arrive. All of them
    // are locked at once and by their ids, so that two answers never wait for each other.
    const everyone = tx
      .select({ id: borrowRequests.userId })
      .from(borrowRequests)
      .where(eq(borrowRequests.bookId, asked.book))
    await tx
      .select({ id: users.id })
      .from(users)
      .where(or(eq(users.id, owner), inArray(users.id, everyone)))
      .orderBy(users.id)
      .for('no key update')
    const [book] = await tx
      .select({ title: books.title })
      .from(books)
      .where(eq(books.id, asked.book))
      .for('share')
    if (!book) return false

    const [request] = await tx.delete(borrowRequests).where(eq(borrowRequests.id, id)).returning()
    if (!request) return false
    const about = { personId: owner, bookTitle: book.title }
    if (!isLent) {
      await notify(tx, { ...about, userId: request.userId, kind: 'borrow_declined' })
      return true
    }
    await tx.insert(loans).values({ bookId: asked.book, borrowerId: request.userId })
    await notify(tx, { ...about, userId: request.userId, kind: 'borrow_accepted' })
    const others = await tx.delete(borrowRequests).where(eq(borrowRequests.bookId, asked.book)).returning()
    for (const { userId } of others) await notify(tx, { ...about, userId, kind: 'borrow_missed' })
    return true
  })
