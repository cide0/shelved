import { and, eq, gte, sql } from 'drizzle-orm'
import type { Book } from '../../shared/books.ts'
import type { Database } from './database.ts'
import { areSameBook } from './editions.ts'
import { earnings, users } from './schema.ts'

// Everything here expects that the user is locked, so that nothing is paid twice for two requests at the same time.

/** How many coins users earn for what they do. */
const amounts = { added: 500, read: 1000, rated: 300, quote: 200, lent: 500 }

type Earning = typeof earnings.$inferSelect
/** What a book is, as long as nobody changes it. */
type Named = Pick<Book, 'id' | 'title' | 'author' | 'isbn'>

export const countCoins = async (db: Database, user: number): Promise<number> =>
  (await db.select({ coins: users.coins }).from(users).where(eq(users.id, user)))[0]?.coins ?? 0

export const pay = (tx: Database, user: number, amount: number) =>
  tx.update(users).set({ coins: sql`${users.coins} + ${amount}` }).where(eq(users.id, user))

/** Takes coins for something that is bought in the same transaction. Returns false if there are not enough. */
export async function takeCoins(tx: Database, user: number, price: number): Promise<boolean> {
  const paid = await tx
    .update(users)
    .set({ coins: sql`${users.coins} - ${price}` })
    .where(and(eq(users.id, user), gte(users.coins, price)))
    .returning({ id: users.id })
  return paid.length > 0
}

/** Every quote earns coins. */
export const earnQuote = (tx: Database, user: number) => pay(tx, user, amounts.quote)

/** Whether it is about this book, or about another edition of it. */
export const isSame = (earning: Pick<Earning, 'bookId' | 'title' | 'author' | 'isbn'>, { id, ...book }: Named) =>
  earning.bookId === id ||
  (earning.isbn !== null && earning.isbn === book.isbn) ||
  // For titles without any letters, such as "!!!", which have nothing else to compare.
  (earning.title === book.title && earning.author === book.author) ||
  areSameBook(earning, book)

/** From now on, this book earns nothing for it. Returns false if that was already so, also for another edition. */
export async function remember(
  tx: Database,
  user: number,
  action: Earning['action'],
  { id, title, author, isbn }: Named,
  friend: number | null = null,
): Promise<boolean> {
  const book = { id, title, author, isbn }
  const before = await tx
    .select()
    .from(earnings)
    .where(and(eq(earnings.userId, user), eq(earnings.action, action)))
  if (before.some((earning) => earning.friendId === friend && isSame(earning, book))) return false
  await tx.insert(earnings).values({ userId: user, action, bookId: id, title, author, isbn, friendId: friend })
  return true
}

/** Pays for the first time. A book that is lent earns coins once with each friend. */
export async function earn(tx: Database, user: number, action: Earning['action'], book: Named, friend?: number): Promise<void> {
  if (await remember(tx, user, action, book, friend)) await pay(tx, user, amounts[action])
}

/** Pays for what a user says about a book for the first time. */
export async function earnOpinion(
  tx: Database,
  user: number,
  old: Pick<Book, 'timesRead' | 'rating'>,
  book: Book,
): Promise<void> {
  if (old.timesRead === 0 && book.timesRead > 0) await earn(tx, user, 'read', book)
  if (old.rating === null && book.rating !== null) await earn(tx, user, 'rated', book)
}

/** What the old book has earned also counts for the new one, which is the same with another name, or a copy. */
export async function keepEarnings(tx: Database, user: number, old: Named, { id, title, author, isbn }: Named): Promise<void> {
  const list = (await tx.select().from(earnings).where(eq(earnings.userId, user))).filter((earning) => isSame(earning, old))
  // Several editions can have earned the same.
  const byKind = new Map(list.map(({ action, friendId }) => [`${action} ${friendId}`, { action, friendId }]))
  if (!byKind.size) return
  const book = { userId: user, bookId: id, title, author, isbn }
  await tx.insert(earnings).values([...byKind.values()].map((kind) => ({ ...book, ...kind })))
}
