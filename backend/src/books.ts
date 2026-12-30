import { randomInt } from 'node:crypto'
import { and, asc, desc, eq, exists, getTableColumns, isNotNull, isNull, or } from 'drizzle-orm'
import {
  bookHeights,
  heightFor,
  maxBooks,
  type Book,
  type BookDetails,
  type Loan,
  type MovedBook,
  type Opinion,
  type OwnDetails,
} from '../../shared/books.ts'
import type { Person } from '../../shared/friends.ts'
import { bayAt, isOnShelf, plainShelf, type ShelfSize } from '../../shared/shelf.ts'
import type { BoughtCover } from '../../shared/shop.ts'
import { personFields } from './accounts.ts'
import { earn, earnOpinion, keepEarnings, remember } from './coins.ts'
import { plainColors, type SpineColors } from './colors.ts'
import type { FoundCover } from './covers.ts'
import type { Database } from './database.ts'
import { tell, telling } from './events.ts'
import { mayVisit } from './friends.ts'
import { countRead } from './readBooks.ts'
import { saveRead, startRead } from './reads.ts'
import { books, borrowRequests, covers, loans, users } from './schema.ts'

const { ownerId, addedAt, returnedFrom, ...bookFields } = getTableColumns(books)
const { bookId, borrowerId, ...loanFields } = getTableColumns(loans)
export const coverFields = { id: covers.id, pattern: covers.pattern, design: covers.design }

/** Each cover has either a pattern or a design, and the browser only gets the one it has. */
export const showCover = ({ id, pattern, design }: Omit<typeof covers.$inferSelect, 'ownerId' | 'bookId'>): BoughtCover =>
  design ? { id, design } : { id, pattern: pattern! }

/** The books on the shelf of a user, as this viewer may see them: first their own ones, then the borrowed ones. */
export async function listBooks(db: Database, owner: number, viewer: number): Promise<Book[]> {
  const [own, borrowed] = await Promise.all([
    db
      .select({ book: bookFields, returnedFrom, cover: coverFields, borrower: personFields })
      .from(books)
      .leftJoin(covers, eq(covers.bookId, books.id))
      .leftJoin(loans, eq(bookId, books.id))
      .leftJoin(users, eq(users.id, borrowerId))
      .where(eq(ownerId, owner))
      .orderBy(asc(books.id)),
    listBorrowed(db, owner, viewer),
  ])
  const shown = own.map(({ book, returnedFrom, cover, borrower }) => ({
    ...book,
    ...(cover && { cover: showCover(cover) }),
    ...(borrower && { loan: showLoan('lent', borrower, owner, viewer) }),
    ...(returnedFrom && viewer === owner && { returnedFrom }),
  }))
  return [...shown, ...borrowed]
}

/** The same book as on the shelf of its owner, but nothing that the owner says about it. */
async function listBorrowed(db: Database, borrower: number, viewer: number, id?: number): Promise<Book[]> {
  const list = await db
    .select({ book: bookFields, cover: coverFields, own: loanFields, lender: personFields })
    .from(loans)
    .innerJoin(books, eq(books.id, bookId))
    .innerJoin(users, eq(users.id, ownerId))
    .leftJoin(covers, eq(covers.bookId, books.id))
    .where(and(eq(borrowerId, borrower), id === undefined ? undefined : eq(bookId, id)))
    .orderBy(asc(bookId))
  return list.map(({ book, cover, own, lender }) => {
    const loan = showLoan('borrowed', lender, borrower, viewer)
    return { ...book, ...(cover && { cover: showCover(cover) }), ...own, owned: false, loan }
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
  coverSize: cover?.coverSize ?? null,
  ...colorsOf(cover),
})

/**
 * Two books that arrive at the same time are counted one after the other, and coins are only paid once. It always
 * comes before the lock of a book, so that two requests never wait for each other.
 */
export const lockUser = (tx: Database, id: number) =>
  tx.select({ id: users.id }).from(users).where(eq(users.id, id)).for('no key update')

/**
 * Expects details without problems. The user may have a cover for it that is `unboxed` or their own. Returns nothing if
 * the shelf is full. The time zone says on which day they have started to read it.
 */
export const addBook = (
  db: Database,
  owner: number,
  details: BookDetails & OwnDetails,
  zone: string,
  cover: FoundCover | undefined,
  unboxed?: number | null,
): Promise<Book | undefined> =>
  db.transaction(async (tx) => {
    await lockUser(tx, owner)
    const book = await insertBook(tx, owner, { ...details, ...lookOf(details, cover) })
    if (book) await startRead(tx, owner, zone, book)
    const worn = book && unboxed && (await putOn(tx, owner, book.id, unboxed))
    return worn ? { ...book, cover: worn } : book
  })

/**
 * Puts an unboxed or own cover on a book, which takes both away from what they were together with. Expects that the user and
 * the book are locked. Returns nothing if the user has no such cover.
 */
async function putOn(tx: Database, owner: number, book: number, id: number): Promise<BoughtCover | undefined> {
  const isOwnCover = and(eq(covers.id, id), eq(covers.ownerId, owner))
  if ((await tx.$count(covers, isOwnCover)) === 0) return
  await tx.update(covers).set({ bookId: null }).where(eq(covers.bookId, book))
  const [worn] = await tx.update(covers).set({ bookId: book }).where(isOwnCover).returning(coverFields)
  return worn && showCover(worn)
}

export const findSize = async (db: Database, owner: number): Promise<ShelfSize> =>
  (await db.select({ sections: users.sections, tops: users.tops }).from(users).where(eq(users.id, owner)))[0] ?? plainShelf

/** Borrowed books count too, and so do those that are lent to others. */
export const isShelfFull = async (db: Database, owner: number): Promise<boolean> =>
  (await db.$count(books, eq(ownerId, owner))) + (await db.$count(loans, eq(borrowerId, owner))) >=
  maxBooks(await findSize(db, owner))

const randomHeight = () => randomInt(bookHeights.min, bookHeights.max + 1)

/** Expects that the user is locked, and pays them. Returns nothing if the shelf is full. */
export async function insertBook(
  tx: Database,
  owner: number,
  book: BookDetails & OwnDetails & ReturnType<typeof lookOf>,
): Promise<Book | undefined> {
  if (await isShelfFull(tx, owner)) return
  const [added] = await tx
    .insert(books)
    .values({ ...book, ownerId: owner, height: book.coverSize ? heightFor(book.coverSize) : randomHeight() })
    .returning(bookFields)
  await earn(tx, owner, 'added', added!)
  // Whoever has already read it earns nothing for that, also not later.
  if (added!.timesRead > 0) await remember(tx, owner, 'read', added!)
  if (added!.rating !== null) await earn(tx, owner, 'rated', added!)
  return added
}

/** Only finds a book of this user, and not one they have borrowed. */
const isOwn = (owner: number, id: number) => and(eq(books.id, id), eq(ownerId, owner))

export const findBook = async (db: Database, owner: number, id: number): Promise<Book | undefined> =>
  (await db.select(bookFields).from(books).where(isOwn(owner, id)))[0]

/** The user still has to say whether they keep a book they gave back. Until then, it stays as it is. */
const isDecided = isNull(returnedFrom)

/** Whether this user can write in a book, which is one of their own or a borrowed one. */
export async function mayWrite(db: Database, user: number, id: number): Promise<boolean> {
  if ((await db.$count(books, and(isOwn(user, id), isDecided))) > 0) return true
  return (await db.$count(loans, isBorrowed(user, id))) > 0
}

/** Whether this user has given a book back and still has to say whether they keep it. Also knows it by its old id. */
export const isWaiting = async (db: Database, user: number, id: number): Promise<boolean> =>
  (await db.$count(
    books,
    and(eq(ownerId, user), or(eq(returnedFrom, id), and(eq(books.id, id), isNotNull(returnedFrom)))),
  )) > 0

/** Runs while the book can neither be given back nor deleted, or returns nothing if the user can't write in it. */
export const whileWriting = <Result>(
  db: Database,
  user: number,
  id: number,
  action: (tx: Database) => Promise<Result>,
): Promise<Result | undefined> =>
  db.transaction(async (tx) => {
    await lockUser(tx, user)
    // This also counts two that arrive at the same time one after the other.
    await tx.select({ id: books.id }).from(books).where(eq(books.id, id)).for('update')
    if (await mayWrite(tx, user, id)) return action(tx)
  })

export const isBorrowed = (borrower: number, id: number) => and(eq(bookId, id), eq(borrowerId, borrower))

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
  const [book] = await tx
    .select(bookFields)
    .from(books)
    .where(and(isOwn(owner, id), isDecided))
    .for('update')
  if (!book) return
  // Not together with the lock, as that could still miss somebody who got the book while this was waiting.
  const [borrower] = await tx
    .select(personFields)
    .from(loans)
    .innerJoin(users, eq(users.id, borrowerId))
    .where(eq(bookId, id))
  return { book, borrower }
}

/** Puts an unboxed or own cover on a book, or its original one with null. Returns nothing if one of them is not there. */
export const changeCover = (
  db: Database,
  owner: number,
  id: number,
  cover: number | null,
): Promise<Book | undefined> =>
  telling(db, async (tx) => {
    await lockUser(tx, owner)
    const found = await lockBook(tx, owner, id)
    if (!found) return
    if (cover === null) await tx.update(covers).set({ bookId: null }).where(eq(covers.bookId, id))
    else if (!(await putOn(tx, owner, id, cover))) return
    if (found.borrower) tell(tx, found.borrower.id, 'loans')
    return (await listBooks(tx, owner, owner)).find((book) => book.id === id)
  })

/** Something that can't be done, as this user has the book. */
export interface LentTo {
  lentTo: Person
}

/**
 * Expects details without problems. Without a `cover`, the book keeps its original one and its colors, null takes
 * it away. The open requests for a book end when it is no longer owned, which is refused while it is lent.
 * Returns nothing if the user has no such book. The time zone says on which day they have read it.
 */
export async function changeBook(
  db: Database,
  owner: number,
  id: number,
  details: BookDetails & OwnDetails,
  zone: string,
  cover?: FoundCover | null,
): Promise<Book | LentTo | undefined> {
  const newLook = cover !== undefined && {
    ...lookOf(details, cover),
    ...(cover && { height: heightFor(cover.coverSize) }),
  }
  return telling(db, async (tx) => {
    await lockUser(tx, owner)
    const found = await lockBook(tx, owner, id)
    if (!found) return
    const { book: old, borrower } = found
    if (borrower && !details.owned) return { lentTo: borrower }
    const [book] = await tx
      .update(books)
      .set({ ...details, ...newLook })
      .where(isOwn(owner, id))
      .returning(bookFields)
    const isRenamed = book!.title !== old.title || book!.author !== old.author || book!.isbn !== old.isbn
    if (isRenamed) await keepEarnings(tx, owner, old, book!)
    await earnOpinion(tx, owner, old, book!)
    await countRead(tx, owner, zone, old.timesRead, book!)
    await saveRead(tx, owner, zone, old, book!)
    if (!details.owned) {
      const ended = await tx.delete(borrowRequests).where(eq(borrowRequests.bookId, id)).returning({ id: borrowRequests.id })
      // Their notifications are gone.
      if (ended.length) tell(tx, owner)
    }
    const [cover] = await tx.select(coverFields).from(covers).where(eq(covers.bookId, id))
    const shown = { ...book!, ...(cover && { cover: showCover(cover) }) }
    if (!borrower) return shown
    // The borrower sees none of the rest.
    if (isRenamed || details.pages !== old.pages || newLook) tell(tx, borrower.id, 'loans')
    // It may have another size now, so the browser of the borrower finds a new place for it.
    if (details.pages !== old.pages || book!.height !== old.height) await tx.update(loans).set({ pose: null }).where(eq(bookId, id))
    return { ...shown, loan: { kind: 'lent', person: borrower } }
  })
}

/** Expects an opinion without problems. Returns nothing if the user has not borrowed this book. */
export const changeOpinion = (
  db: Database,
  borrower: number,
  id: number,
  opinion: Opinion,
  zone: string,
): Promise<Book | undefined> =>
  db.transaction(async (tx) => {
    // From here on, the book can't be given back.
    await lockUser(tx, borrower)
    const [old] = await tx.select(loanFields).from(loans).where(isBorrowed(borrower, id))
    if (!old) return
    await tx.update(loans).set(opinion).where(isBorrowed(borrower, id))
    const [book] = await listBorrowed(tx, borrower, borrower, id)
    await earnOpinion(tx, borrower, old, book!)
    await countRead(tx, borrower, zone, old.timesRead, book!)
    await saveRead(tx, borrower, zone, old, book!)
    return book
  })

/** This is refused while the book is lent. Returns false if the user has no such book. */
export const deleteBook = (db: Database, owner: number, id: number): Promise<boolean | LentTo> =>
  telling(db, async (tx) => {
    await lockUser(tx, owner)
    const found = await lockBook(tx, owner, id)
    if (!found) return false
    if (found.borrower) return { lentTo: found.borrower }
    // The notifications about its requests go with it.
    if ((await tx.$count(borrowRequests, eq(borrowRequests.bookId, id))) > 0) tell(tx, owner)
    await tx.delete(books).where(isOwn(owner, id))
    return true
  })

/** Finds the copy of a book that this user has given back, as long as they have not said whether they keep it. */
export async function findReturned(db: Database, user: number, id: number): Promise<number | undefined> {
  const [copy] = await db
    .select({ id: books.id })
    .from(books)
    .where(and(eq(ownerId, user), eq(returnedFrom, id)))
    .orderBy(desc(books.id))
    .limit(1)
  return copy?.id
}

/**
 * Saves the new places of the books on a user's shelf. It leaves out what is not there, as a book may have been
 * deleted in another window in the meantime. The places of all others still count then. Returns false, and saves nothing,
 * if one of the places is not on the shelf.
 */
export async function moveBooks(db: Database, user: number, moved: MovedBook[]): Promise<boolean> {
  // Always in the same order, so that two requests never wait for each other.
  const inOrder = moved.toSorted((a, b) => a.id - b.id)
  return db.transaction(async (tx) => {
    // The extension that a book goes to can't be put away in the meantime.
    await lockUser(tx, user)
    const size = await findSize(tx, user)
    if (moved.some((pose) => !isOnShelf(bayAt(pose), size))) return false
    for (const { id, ...pose } of inOrder) {
      const own = await tx.update(books).set({ pose }).where(isOwn(user, id)).returning({ id: books.id })
      if (own.length) continue
      const borrowed = await tx.update(loans).set({ pose }).where(isBorrowed(user, id)).returning({ id: bookId })
      // It may just have been given back, while this browser still knows it by its old id.
      const copy = borrowed.length ? undefined : await findReturned(tx, user, id)
      if (copy) await tx.update(books).set({ pose }).where(eq(books.id, copy))
    }
    return true
  })
}
