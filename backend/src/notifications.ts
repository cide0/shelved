import { and, desc, eq, inArray, isNull, max, ne, notInArray, sql } from 'drizzle-orm'
import { loanKinds, type AppNotification, type NewCount } from '../../shared/friends.ts'
import { personFields } from './accounts.ts'
import type { Database } from './database.ts'
import { tell } from './events.ts'
import { notifications, quoteOffs, users } from './schema.ts'

const maxNotifications = 100

/**
 * Adds a notification and tells the user, so it belongs in `telling`. Only the latest 100 of a user are kept, and all
 * requests that are still open.
 */
export async function notify(db: Database, notification: typeof notifications.$inferInsert): Promise<void> {
  await db.insert(notifications).values(notification)
  tell(db, notification.userId, loanKinds.includes(notification.kind) ? 'loans' : 'news')
  const isTheirs = eq(notifications.userId, notification.userId)
  const latest = db
    .select({ id: notifications.id })
    .from(notifications)
    .where(isTheirs)
    .orderBy(desc(notifications.id))
    .limit(maxNotifications)
  const isAnswered = and(isNull(notifications.requestId), isNull(notifications.borrowRequestId), ne(notifications.kind, 'quote_off_invite'))
  await db.delete(notifications).where(and(isTheirs, isAnswered, notInArray(notifications.id, latest)))
}

/** The newest ones come first. */
export async function listNotifications(db: Database, user: number): Promise<AppNotification[]> {
  const list = await db
    .select({
      id: notifications.id,
      kind: notifications.kind,
      person: personFields,
      bookTitle: notifications.bookTitle,
      borrowRequest: notifications.borrowRequestId,
      quoteOff: {
        id: quoteOffs.id,
        own: sql<number | null>`case when ${quoteOffs.challengerId} = ${user} then ${quoteOffs.challengerScore} else ${quoteOffs.opponentScore} end`,
        theirs: sql<number | null>`case when ${quoteOffs.challengerId} = ${user} then ${quoteOffs.opponentScore} else ${quoteOffs.challengerScore} end`,
      },
      seen: notifications.seen,
    })
    .from(notifications)
    // Null for those about nobody who still has an account.
    .leftJoin(users, eq(users.id, notifications.personId))
    .leftJoin(quoteOffs, eq(quoteOffs.id, notifications.quoteOffId))
    .where(eq(notifications.userId, user))
    .orderBy(desc(notifications.id))
  return list.map(({ seen, ...notification }) => ({ ...notification, isNew: !seen }))
}

export const countNew = (db: Database, user: number): Promise<number> =>
  db.$count(notifications, and(eq(notifications.userId, user), eq(notifications.seen, false)))

/** For the number at the profile button, which is asked for again and again. */
export async function findNew(db: Database, user: number): Promise<NewCount> {
  const isAboutLoan = and(eq(notifications.userId, user), inArray(notifications.kind, loanKinds))
  const [count, [latest]] = await Promise.all([
    countNew(db, user),
    db.select({ id: max(notifications.id) }).from(notifications).where(isAboutLoan),
  ])
  return { count, latestLoan: latest?.id ?? 0 }
}

/** Only those the user has really loaded. What arrived in the meantime stays new. */
export async function markSeen(db: Database, user: number, ids: number[]): Promise<void> {
  const isLoaded = and(eq(notifications.userId, user), eq(notifications.seen, false), inArray(notifications.id, ids))
  const seen = await db.update(notifications).set({ seen: true }).where(isLoaded).returning({ id: notifications.id })
  // The number also goes down on the other devices of the user.
  if (seen.length) tell(db, user)
}
