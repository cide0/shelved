import { and, eq, gt, lte, sql } from 'drizzle-orm'
import type { ResetLink } from '../../shared/accounts.ts'
import { setPassword } from './accounts.ts'
import type { Database } from './database.ts'
import { endStreams } from './events.ts'
import { resetLinks, sessions, users } from './schema.ts'
import { createToken, hashToken } from './tokens.ts'

const isValid = gt(resetLinks.expiresAt, sql`now()`)
const isLink = (token: string) => and(eq(resetLinks.tokenHash, hashToken(token)), isValid)

/** Creates a link for a new password. An older one for the same user stops working at once. */
export async function createResetLink(db: Database, userId: number): Promise<ResetLink | undefined> {
  const token = createToken()
  return db.transaction(async (tx) => {
    if ((await tx.$count(users, eq(users.id, userId))) === 0) return
    const [older] = await tx
      .delete(resetLinks)
      .where(eq(resetLinks.userId, userId))
      .returning({ isValid: sql<boolean>`${isValid}` })
    const link = { tokenHash: hashToken(token), expiresAt: sql`now() + interval '24 hours'` }
    await tx
      .insert(resetLinks)
      .values({ userId, ...link })
      // Another one was created at the same moment.
      .onConflictDoUpdate({ target: resetLinks.userId, set: link })
    return { token, replaced: older?.isValid ?? false }
  })
}

/** Returns the username of a link that still works. This does not use it up. */
export async function findResetLink(db: Database, token: string): Promise<string | undefined> {
  const [found] = await db
    .select({ username: users.username })
    .from(resetLinks)
    .innerJoin(users, eq(users.id, resetLinks.userId))
    .where(isLink(token))
  return found?.username
}

/**
 * Sets a new password and logs the user out everywhere. Returns the username, or nothing when the
 * link does not work. Expects a password without problems.
 */
export async function useResetLink(
  db: Database,
  token: string,
  password: string,
): Promise<string | undefined> {
  const user = await db.transaction(async (tx) => {
    // Of two simultaneous tries, only one can delete the link.
    const [link] = await tx
      .delete(resetLinks)
      .where(isLink(token))
      .returning({ userId: resetLinks.userId })
    if (!link) return
    await setPassword(tx, link.userId, password)
    await tx.delete(sessions).where(eq(sessions.userId, link.userId))
    const [user] = await tx
      .select({ id: users.id, username: users.username })
      .from(users)
      .where(eq(users.id, link.userId))
    return user
  })
  if (user) endStreams(user.id)
  return user?.username
}

export async function deleteExpiredResetLinks(db: Database): Promise<void> {
  await db.delete(resetLinks).where(lte(resetLinks.expiresAt, sql`now()`))
}
