import { and, eq, inArray, isNotNull, isNull, or, sql } from 'drizzle-orm'
import type { Book } from '../../shared/books.ts'
import type { Borrowing } from '../../shared/friends.ts'
import { findReadable, findReturned, isBorrowed, isShelfFull, listBooks, lockUser } from './books.ts'
import { earn, keepEarnings } from './coins.ts'
import type { Database } from './database.ts'
import { tell, telling } from './events.ts'
import { lockPair } from './friends.ts'
import { notify } from './notifications.ts'
import { countRead, moveRead } from './readBooks.ts'
import { movePages } from './readPages.ts'
import { moveReads, saveRead } from './reads.ts'
import { books, borrowRequests, loans, notes, quotes, topBooks, users } from './schema.ts'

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
  telling(db, async (tx) => {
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
  const deleted = await db.delete(borrowRequests).where(isRequest(book, user)).returning({ id: borrowRequests.id })
  const [found] = deleted.length ? await db.select({ owner: books.ownerId }).from(books).where(eq(books.id, book)) : []
  if (found) tell(db, found.owner)
  return (await db.$count(loans, and(eq(loans.bookId, book), eq(loans.borrowerId, user)))) === 0
}

/**
 * Answers a request for a book of this owner. If they lend it, all other requests for the book end too, and
 * everybody who asked gets to know. The owner is paid for it right away, and is no longer reading the book. Returns
 * false if there is no such request any longer.
 */
export const answerRequest = (db: Database, owner: number, id: number, isLent: boolean): Promise<boolean> =>
  telling(db, async (tx) => {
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
      .select({ id: books.id, title: books.title, author: books.author, isbn: books.isbn, reading: books.reading })
      .from(books)
      .where(eq(books.id, asked.book))
      .for('no key update')
    if (!book) return false

    const [request] = await tx.delete(borrowRequests).where(eq(borrowRequests.id, id)).returning()
    if (!request) return false
    // Also the other devices of the owner, where the request is gone and the book looks lent.
    tell(tx, owner, isLent ? 'loans' : 'news')
    const about = { personId: owner, bookTitle: book.title }
    if (!isLent) {
      await notify(tx, { ...about, userId: request.userId, kind: 'borrow_declined' })
      return true
    }
    await tx.insert(loans).values({ bookId: asked.book, borrowerId: request.userId })
    if (book.reading === 'now') await tx.update(books).set({ reading: null }).where(eq(books.id, asked.book))
    await earn(tx, owner, 'lent', book, request.userId)
    await notify(tx, { ...about, userId: request.userId, kind: 'borrow_accepted' })
    const others = await tx.delete(borrowRequests).where(eq(borrowRequests.bookId, asked.book)).returning()
    for (const { userId } of others) await notify(tx, { ...about, userId, kind: 'borrow_missed' })
    return true
  })

/**
 * Marks a book as given back, for its owner or for its borrower. It is fine if the other one was faster. Returns the
 * book as it is on the shelf of the user from then on, or nothing if it is no longer there.
 */
export const giveBack = (db: Database, user: number, id: number, borrower: number): Promise<Book | undefined> =>
  telling(db, async (tx) => {
    const [found] = await tx.select({ owner: books.ownerId }).from(books).where(eq(books.id, id))
    if (!found || (user !== found.owner && user !== borrower)) return
    // From here on, neither of them can delete their account.
    if (await lockPair(tx, found.owner, borrower)) await endLoan(tx, user, id, borrower)
    const shown = user === found.owner ? id : await findReturned(tx, user, id)
    return (await listBooks(tx, user, user)).find((book) => book.id === shown)
  })

/**
 * The book is free at once. The borrower gets a copy of it in its place, with everything that is theirs, and decides
 * later if it stays there. What they have written also stays in the book itself.
 */
async function endLoan(tx: Database, user: number, id: number, borrower: number): Promise<void> {
  // Nobody can write in it or change it now. What just happened is copied too.
  const [book] = await tx.select().from(books).where(eq(books.id, id)).for('update')
  // Only if it is still this borrower. The owner may have lent it to the next one in another window.
  const [loan] = await tx.delete(loans).where(isBorrowed(borrower, id)).returning()
  if (!book || !loan) return
  // The copy is another book, which may not even stay.
  await tx.delete(topBooks).where(and(eq(topBooks.userId, borrower), eq(topBooks.bookId, id)))
  const { id: _id, addedAt, ...details } = book
  const { bookId, borrowerId, ...own } = loan
  const [copy] = await tx
    .insert(books)
    .values({ ...details, ...own, ownerId: borrower, owned: false, returnedFrom: id })
    .returning({ id: books.id })
  // Only for loans from before owners were paid when they lend a book. All others are paid already.
  await earn(tx, book.ownerId, 'lent', book, borrower)
  await keepEarnings(tx, borrower, book, { ...book, id: copy!.id })
  await moveRead(tx, borrower, id, copy!.id)
  await moveReads(tx, borrower, id, copy!.id)
  await movePages(tx, borrower, id, copy!.id)
  for (const table of [quotes, notes]) {
    await tx.execute(sql`
      insert into ${table} (book_id, writer_id, page, text)
      select ${copy!.id}::integer, writer_id, page, text from ${table}
      where book_id = ${id} and writer_id = ${borrower} order by id`)
  }
  const kind = user === borrower ? 'book_returned' : 'book_marked_returned'
  const userId = user === borrower ? book.ownerId : borrower
  await notify(tx, { userId, kind, personId: user, bookTitle: book.title })
  tell(tx, user, 'loans')
}

const isReturned = (user: number, id: number) =>
  and(eq(books.id, id), eq(books.ownerId, user), isNotNull(books.returnedFrom))

/** Keeps the copy of a book that was given back. Can be repeated. Returns nothing if it is no longer there. */
export const keepReturned = (db: Database, user: number, id: number, zone: string): Promise<Book | undefined> =>
  db.transaction(async (tx) => {
    await lockUser(tx, user)
    const [copy] = await tx.select().from(books).where(isReturned(user, id)).for('update')
    if (copy) {
      // It stays as "read, but not owned". If that is new, they are done reading it and no longer want to.
      const timesRead = Math.max(copy.timesRead, 1)
      const reading = copy.timesRead === 0 ? null : copy.reading
      // Nobody knows if they have read the rest of it today, so it doesn't count for their goal.
      const page = copy.timesRead === 0 ? 0 : copy.page
      await tx.update(books).set({ returnedFrom: null, reading, timesRead, page }).where(eq(books.id, id))
      if (copy.timesRead === 0) await earn(tx, user, 'read', copy)
      await countRead(tx, user, zone, copy.timesRead, { ...copy, timesRead })
      await saveRead(tx, user, zone, copy, { ...copy, reading, timesRead })
    }
    return (await listBooks(tx, user, user)).find((book) => book.id === id)
  })

/** It is fine if it is already gone. Returns false if the user has decided to keep it in the meantime. */
export async function removeReturned(db: Database, user: number, id: number): Promise<boolean> {
  await db.delete(books).where(isReturned(user, id))
  return (await db.$count(books, and(eq(books.id, id), eq(books.ownerId, user)))) === 0
}
