import { and, eq, gt, lte, ne, sql } from 'drizzle-orm'
import type { User } from '../../shared/accounts.ts'
import { isUnchanged, userFields, type CheckedLogin } from './accounts.ts'
import type { Database } from './database.ts'
import { endStreams } from './events.ts'
import { sessions, users } from './schema.ts'
import { createToken, hashToken } from './tokens.ts'

export const sessionDays = 30

const inThirtyDays = sql`now() + ${`${sessionDays} days`}::interval`

/** Returns the token for the cookie. */
export async function createSession(db: Database, userId: number): Promise<string> {
  const token = createToken()
  await db.insert(sessions).values({ tokenHash: hashToken(token), userId, expiresAt: inThirtyDays })
  return token
}

/**
 * The same after a login. Returns nothing if the password was changed since it was checked, as whoever knew the old one
 * is logged out then.
 */
export const startSession = (db: Database, checked: CheckedLogin): Promise<string | undefined> =>
  db.transaction(async (tx) => ((await isUnchanged(tx, checked)) ? createSession(tx, checked.user.id) : undefined))

/** Finds the user of a session. The 30 days start again, which is saved at most once an hour. */
export async function findSession(
  db: Database,
  token: string,
): Promise<{ user: User; renewed: boolean } | undefined> {
  const isSession = eq(sessions.tokenHash, hashToken(token))
  const [session] = await db
    .select({
      user: userFields,
      renewed: sql<boolean>`${sessions.expiresAt} < ${inThirtyDays} - interval '1 hour'`,
    })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(and(isSession, gt(sessions.expiresAt, sql`now()`)))
  if (session?.renewed) await db.update(sessions).set({ expiresAt: inThirtyDays }).where(isSession)
  return session
}

export async function deleteSession(db: Database, token: string): Promise<void> {
  await db.delete(sessions).where(eq(sessions.tokenHash, hashToken(token)))
}

/** Logs a user out everywhere apart from the browser with this token. */
export async function deleteOtherSessions(db: Database, userId: number, token: string): Promise<void> {
  await db
    .delete(sessions)
    .where(and(eq(sessions.userId, userId), ne(sessions.tokenHash, hashToken(token))))
}

export async function deleteExpiredSessions(db: Database): Promise<void> {
  const ended = await db.delete(sessions).where(lte(sessions.expiresAt, sql`now()`)).returning({ user: sessions.userId })
  for (const { user } of ended) endStreams(user)
}
