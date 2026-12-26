import { and, desc, eq, inArray, isNull, notInArray } from 'drizzle-orm'
import type { AppNotification } from '../../shared/friends.ts'
import { personFields } from './accounts.ts'
import type { Database } from './database.ts'
import { notifications, users } from './schema.ts'

const maxNotifications = 100

/** Adds a notification. Only the latest 100 of a user are kept, and all requests that are still open. */
export async function notify(db: Database, notification: typeof notifications.$inferInsert): Promise<void> {
  await db.insert(notifications).values(notification)
  const isTheirs = eq(notifications.userId, notification.userId)
  const latest = db
    .select({ id: notifications.id })
    .from(notifications)
    .where(isTheirs)
    .orderBy(desc(notifications.id))
    .limit(maxNotifications)
  const isAnswered = and(isNull(notifications.requestId), isNull(notifications.borrowRequestId))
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
      seen: notifications.seen,
    })
    .from(notifications)
    // Null for those about nobody who still has an account.
    .leftJoin(users, eq(users.id, notifications.personId))
    .where(eq(notifications.userId, user))
    .orderBy(desc(notifications.id))
  return list.map(({ seen, ...notification }) => ({ ...notification, isNew: !seen }))
}

export const countNew = (db: Database, user: number): Promise<number> =>
  db.$count(notifications, and(eq(notifications.userId, user), eq(notifications.seen, false)))

/** Only those the user has really loaded. What arrived in the meantime stays new. */
export async function markSeen(db: Database, user: number, ids: number[]): Promise<void> {
  await db
    .update(notifications)
    .set({ seen: true })
    .where(and(eq(notifications.userId, user), inArray(notifications.id, ids)))
}
