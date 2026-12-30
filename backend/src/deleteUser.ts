import { and, eq, inArray, ne, or } from 'drizzle-orm'
import type { Database } from './database.ts'
import { endStreams, tell, telling } from './events.ts'
import { notify } from './notifications.ts'
import { findUnpaid, forgetRounds } from './quoteOffs.ts'
import { books, friendships, loans, notifications, users } from './schema.ts'

const loansOf = (db: Database, user: number) =>
  db
    .select({ title: books.title, owner: books.ownerId, borrower: loans.borrowerId })
    .from(loans)
    .innerJoin(books, eq(books.id, loans.bookId))
    .where(or(eq(books.ownerId, user), eq(loans.borrowerId, user)))
    .orderBy(books.id)

/** All others who see this user in their list of friends or in a notification. */
async function knownTo(tx: Database, user: number): Promise<number[]> {
  const { firstId, secondId } = friendships
  const isFriend = or(and(eq(firstId, user), eq(secondId, users.id)), and(eq(secondId, user), eq(firstId, users.id)))
  const [friends, told] = await Promise.all([
    tx.select({ id: users.id }).from(users).innerJoin(friendships, isFriend),
    tx.select({ id: notifications.userId }).from(notifications).where(and(eq(notifications.personId, user), ne(notifications.userId, user))),
  ])
  return [...friends, ...told].map(({ id }) => id)
}

/**
 * Deletes a user with everything that belongs to them. Whoever has lent them a book or borrowed one from them gets
 * to know. The admin stays, and the answer is false then.
 */
export async function deleteUser(db: Database, id: number): Promise<boolean> {
  while (true) {
    const isDeleted = await telling(db, async (tx) => {
      const everyone = new Set([
        id,
        ...(await loansOf(tx, id)).flatMap(({ owner, borrower }) => [owner, borrower]),
        ...(await findUnpaid(tx, id)),
      ])
      // All at once and by their ids, like everywhere else, so that two of them can delete their accounts at the same
      // time. From here on, no book can be lent to or by this user, or given back.
      const locked = await tx
        .select({ id: users.id })
        .from(users)
        .where(inArray(users.id, [...everyone]))
        .orderBy(users.id)
        .for('no key update')
      const list = await loansOf(tx, id)
      // While this was waiting, a book was lent to or by somebody who is not locked yet.
      if (list.some(({ owner, borrower }) => !everyone.has(owner) || !everyone.has(borrower))) return
      // The same for a quote off that was finished in the meantime.
      if ((await findUnpaid(tx, id)).some((other) => !everyone.has(other))) return
      const others = await knownTo(tx, id)
      const [account] = await tx.select({ isAdmin: users.isAdmin }).from(users).where(eq(users.id, id))
      if (!account || account.isAdmin) return false
      others.push(...(await forgetRounds(tx, id)))
      const deleted = await tx
        .delete(users)
        .where(and(eq(users.id, id), eq(users.isAdmin, false)))
        .returning({ id: users.id })
      if (!deleted.length) return false
      for (const other of others) tell(tx, other)
      for (const { title, owner, borrower } of list) {
        const isOwner = owner === id
        const kind = isOwner ? 'owner_deleted' : 'borrower_deleted'
        await notify(tx, { userId: isOwner ? borrower : owner, kind, bookTitle: title })
      }
      return true
    })
    if (isDeleted) endStreams(id)
    if (isDeleted !== undefined) return isDeleted
  }
}
