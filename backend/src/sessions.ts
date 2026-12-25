import { createHash, randomBytes } from 'node:crypto'
import { and, eq, gt, lte, ne, sql } from 'drizzle-orm'
import type { User } from '../../shared/accounts.ts'
import { userFields } from './accounts.ts'
import type { Database } from './database.ts'
import { sessions, users } from './schema.ts'

export const sessionDays = 30

const inThirtyDays = sql`now() + ${`${sessionDays} days`}::interval`

const hash = (token: string) => createHash('sha256').update(token).digest('hex')

/** Returns the token for the cookie. */
export async function createSession(db: Database, userId: number): Promise<string> {
  const token = randomBytes(32).toString('base64url')
  await db.insert(sessions).values({ tokenHash: hash(token), userId, expiresAt: inThirtyDays })
  return token
}

/** Finds the user of a session. The 30 days start again, which is saved at most once an hour. */
export async function findSession(
  db: Database,
  token: string,
): Promise<{ user: User; renewed: boolean } | undefined> {
  const isSession = eq(sessions.tokenHash, hash(token))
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
  await db.delete(sessions).where(eq(sessions.tokenHash, hash(token)))
}

/** Logs a user out everywhere apart from the browser with this token. */
export async function deleteOtherSessions(db: Database, userId: number, token: string): Promise<void> {
  await db
    .delete(sessions)
    .where(and(eq(sessions.userId, userId), ne(sessions.tokenHash, hash(token))))
}

export async function deleteExpiredSessions(db: Database): Promise<void> {
  await db.delete(sessions).where(lte(sessions.expiresAt, sql`now()`))
}
