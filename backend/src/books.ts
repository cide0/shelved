import { randomInt } from 'node:crypto'
import { and, asc, eq, exists, getTableColumns, or } from 'drizzle-orm'
import {
  maxBooks,
  type Book,
  type BookDetails,
  type Loan,
  type MovedBook,
  type Opinion,
  type OwnDetails,
} from '../../shared/books.ts'
import type { Person } from '../../shared/friends.ts'
import { personFields } from './accounts.ts'
import { plainColors, type SpineColors } from './colors.ts'
import type { FoundCover } from './covers.ts'
import type { Database } from './database.ts'
import { mayVisit } from './friends.ts'
import { books, borrowRequests, loans, users } from './schema.ts'

const { ownerId, addedAt, ...bookFields } = getTableColumns(books)
const { bookId, borrowerId, ...loanFields } = getTableColumns(loans)

/** The books on the shelf of a user, as this viewer may see them: first their own ones, then the borrowed ones. */
export async function listBooks(db: Database, owner: number, viewer: number): Promise<Book[]> {
  const [own, borrowed] = await Promise.all([
    db
      .select({ book: bookFields, borrower: personFields })
      .from(books)
      .leftJoin(loans, eq(bookId, books.id))
      .leftJoin(users, eq(users.id, borrowerId))
      .where(eq(ownerId, owner))
      .orderBy(asc(books.id)),
    listBorrowed(db, owner, viewer),
  ])
  const lent = own.map(({ book, borrower }) =>
    borrower ? { ...book, loan: showLoan('lent', borrower, owner, viewer) } : book,
  )
  return [...lent, ...borrowed]
}

/** The same book as on the shelf of its owner, but nothing that the owner says about it. */
async function listBorrowed(db: Database, borrower: number, viewer: number, id?: number): Promise<Book[]> {
  const list = await db
    .select({ book: bookFields, own: loanFields, lender: personFields })
    .from(loans)
    .innerJoin(books, eq(books.id, bookId))
    .innerJoin(users, eq(users.id, ownerId))
    .where(and(eq(borrowerId, borrower), id === undefined ? undefined : eq(bookId, id)))
    .orderBy(asc(bookId))
  return list.map(({ book, own, lender }) => {
    const loan = showLoan('borrowed', lender, borrower, viewer)
    return { ...book, ...own, owned: false, loan }
  })
}

/** Everybody who sees the book learns that it is lent, but only the two users themselves learn between whom. */
const showLoan = (kind: Loan['kind'], person: Person, shelfOwner: number, viewer: number): Loan =>
  viewer === shelfOwner || viewer === person.id ? { kind, person } : { kind }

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

/** Borrowed books count too, and so do those that are lent to others. */
export const isShelfFull = async (db: Database, owner: number): Promise<boolean> =>
  (await db.$count(books, eq(ownerId, owner))) + (await db.$count(loans, eq(borrowerId, owner))) >= maxBooks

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

/** Only finds a book of this user, and not one they have borrowed. */
const isOwn = (owner: number, id: number) => and(eq(books.id, id), eq(ownerId, owner))

export const findBook = async (db: Database, owner: number, id: number): Promise<Book | undefined> =>
  (await db.select(bookFields).from(books).where(isOwn(owner, id)))[0]

/** Whether a book is on the shelf of this user, no matter if it is theirs or borrowed. */
export async function isOnShelf(db: Database, user: number, id: number): Promise<boolean> {
  if ((await db.$count(books, isOwn(user, id))) > 0) return true
  return (await db.$count(loans, isBorrowed(user, id))) > 0
}

const isBorrowed = (borrower: number, id: number) => and(eq(bookId, id), eq(borrowerId, borrower))

/** What a book is, wherever it is. */
export type ReadableBook = BookDetails & Pick<Book, 'id' | 'owned'>

/** Finds every book that this user can open: on their own shelf, or on the one of a friend who owns or has borrowed it. */
export async function findReadable(db: Database, reader: number, id: number): Promise<ReadableBook | undefined> {
  const { title, author, isbn, pages, googleId, owned } = books
  const isWithFriend = db
    .select({ id: bookId })
    .from(loans)
    .where(and(eq(bookId, books.id), mayVisit(db, reader, borrowerId)))
  const [book] = await db
    .select({ id: books.id, title, author, isbn, pages, googleId, owned })
    .from(books)
    .where(and(eq(books.id, id), or(mayVisit(db, reader, ownerId), exists(isWithFriend))))
  return book
}

/** Locks a book of this user, so that nobody can lend it in the meantime, and finds out who has it. */
async function lockBook(tx: Database, owner: number, id: number) {
  const [book] = await tx.select({ pages: books.pages }).from(books).where(isOwn(owner, id)).for('update')
  if (!book) return
  // Not together with the lock, as that could still miss somebody who got the book while this was waiting.
  const [borrower] = await tx
    .select(personFields)
    .from(loans)
    .innerJoin(users, eq(users.id, borrowerId))
    .where(eq(bookId, id))
  return { ...book, borrower }
}

/** Something that can't be done, as this user has the book. */
export interface LentTo {
  lentTo: Person
}

/**
 * Expects details without problems. Without a `cover`, the book keeps its own one and its colors, null takes
 * it away. The open requests for a book end when it is no longer owned, which is refused while it is lent.
 * Returns nothing if the user has no such book.
 */
export async function changeBook(
  db: Database,
  owner: number,
  id: number,
  details: BookDetails & OwnDetails,
  cover?: FoundCover | null,
): Promise<Book | LentTo | undefined> {
  const newLook = cover !== undefined && lookOf(details, cover)
  return db.transaction(async (tx) => {
    const old = await lockBook(tx, owner, id)
    if (!old) return
    const { borrower } = old
    if (borrower && !details.owned) return { lentTo: borrower }
    const [book] = await tx
      .update(books)
      .set({ ...details, ...newLook })
      .where(isOwn(owner, id))
      .returning(bookFields)
    if (!details.owned) await tx.delete(borrowRequests).where(eq(borrowRequests.bookId, id))
    if (!borrower) return book
    // It may be thicker now, so the browser of the borrower finds a new place for it.
    if (details.pages !== old.pages) await tx.update(loans).set({ pose: null }).where(eq(bookId, id))
    return { ...book!, loan: { kind: 'lent', person: borrower } }
  })
}

/** Expects an opinion without problems. Returns nothing if the user has not borrowed this book. */
export async function changeOpinion(
  db: Database,
  borrower: number,
  id: number,
  opinion: Opinion,
): Promise<Book | undefined> {
  await db.update(loans).set(opinion).where(isBorrowed(borrower, id))
  return (await listBorrowed(db, borrower, borrower, id))[0]
}

/** This is refused while the book is lent. Returns false if the user has no such book. */
export const deleteBook = (db: Database, owner: number, id: number): Promise<boolean | LentTo> =>
  db.transaction(async (tx) => {
    const book = await lockBook(tx, owner, id)
    if (!book) return false
    if (book.borrower) return { lentTo: book.borrower }
    await tx.delete(books).where(isOwn(owner, id))
    return true
  })

/**
 * Saves the new places of the books on a user's shelf. It leaves out what is not there, as a book may have been
 * deleted in another window in the meantime. The places of all others still count then.
 */
export async function moveBooks(db: Database, user: number, moved: MovedBook[]): Promise<void> {
  // Always in the same order, so that two requests never wait for each other.
  const inOrder = moved.toSorted((a, b) => a.id - b.id)
  await db.transaction(async (tx) => {
    for (const { id, ...pose } of inOrder) {
      await tx.update(books).set({ pose }).where(isOwn(user, id))
      await tx.update(loans).set({ pose }).where(isBorrowed(user, id))
    }
  })
}
