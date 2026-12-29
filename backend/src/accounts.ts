import { and, eq, gt, isNotNull, lte, sql } from 'drizzle-orm'
import type { User } from '../../shared/accounts.ts'
import type { BookLanguage } from '../../shared/recommendations.ts'
import type { Database } from './database.ts'
import { hashPassword, isPassword } from './passwords.ts'
import { resetLinks, signUps, users } from './schema.ts'

/** The columns of a user that may leave the backend. The password hash is not one of them. */
export const userFields = {
  id: users.id,
  username: users.username,
  isAdmin: users.isAdmin,
  picture: users.pictureVersion,
  bookLanguage: users.bookLanguage,
}

/** What users see of each other. */
export const personFields = {
  id: users.id,
  username: users.username,
  picture: users.pictureVersion,
}

// Characters that nobody can see. Only the one that joins several emoji to a single one is left between them.
const emoji = String.raw`\p{Extended_Pictographic}`
const joined = String.raw`(?<=${emoji}[\u{FE0F}\u{1F3FB}-\u{1F3FF}]?)\u200D(?=${emoji})`
const hidden = new RegExp(String.raw`(?!${joined})[\p{Cc}\p{Cf}]`, 'gu')

/** Every username from outside goes through this first. Otherwise, two different names could look the same. */
export const cleanUsername = (value: unknown): string =>
  typeof value === 'string' ? value.normalize('NFC').replace(hidden, '').trim() : ''

export function usernameProblem(username: string): string | undefined {
  // Letters, numbers, punctuation and symbols can be seen, but for example no zero-width spaces.
  if (!/[\p{L}\p{N}\p{P}\p{S}]/u.test(username)) return 'Enter a username.'
  if ([...username].length > 30) return 'Use at most 30 characters.'
}

export function passwordProblem(password: string): string | undefined {
  if ([...password].length < 8) return 'Use at least 8 characters.'
  // Only protects the server.
  if (password.length > 1000) return 'Use at most 1000 characters.'
}

const hasUsername = (username: string) => eq(sql`lower(${users.username})`, sql`lower(${username})`)

/**
 * What the wrong passwords for a name are counted for: the account, so that a new name does not give
 * new tries, or the name itself when there is no such account. The database makes it lower case, as
 * JavaScript does that differently for letters like "İ".
 */
export async function accountKey(db: Database, who: string | number): Promise<string> {
  if (typeof who === 'number') return `id ${who}`
  const id = sql`select 'id ' || ${users.id} from ${users} where ${hasUsername(who)}`
  const { rows } = await db.execute<{ key: string }>(
    sql`select coalesce((${id}), 'name ' || lower(${who})) as key`,
  )
  return rows[0]!.key
}

/** All users from A to Z, whatever their upper and lower case. */
export async function listUsers(db: Database): Promise<User[]> {
  const list = await db.select(userFields).from(users)
  // Not sorted by the database, as its order depends on how it was set up.
  const { compare } = new Intl.Collator('en')
  return list.sort((a, b) => compare(a.username, b.username))
}

export const isTaken = async (db: Database, username: string): Promise<boolean> =>
  (await db.$count(users, hasUsername(username))) > 0

const accountsPerHour = 5
const anHourAgo = sql`now() - interval '1 hour'`

/** Expects a username and a password without problems. */
export async function createAccount(
  db: Database,
  { username, password, network }: { username: string; password: string; network: string },
): Promise<User | 'taken' | 'limit'> {
  const passwordHash = await hashPassword(password)
  return db.transaction(async (tx) => {
    // Sign-ups from the same connection wait here for each other, so that each one counts all others.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`sign-up ${network}`}))`)
    const recent = and(eq(signUps.network, network), gt(signUps.createdAt, anHourAgo))
    if ((await tx.$count(signUps, recent)) >= accountsPerHour) return 'limit'

    // The unique index decides when two people choose the same name at the same time.
    const [user] = await tx
      .insert(users)
      .values({ username, passwordHash })
      .onConflictDoNothing()
      .returning(userFields)
    if (!user) return 'taken'
    await tx.insert(signUps).values({ network })
    return user
  })
}

/** Addresses are not kept longer than the limit needs them. */
export async function deleteOldSignUps(db: Database): Promise<void> {
  await db.delete(signUps).where(lte(signUps.createdAt, anHourAgo))
}

export interface CheckedLogin {
  user: User
  /** What the password was checked with. It may be another one a moment later, see isUnchanged. */
  passwordHash: string
}

/** `who` is a username or, for somebody who is already logged in, their id: the name can change in the meantime. */
export async function checkLogin(
  db: Database,
  who: string | number,
  password: string,
): Promise<CheckedLogin | undefined> {
  const [found] = await db
    .select({ user: userFields, passwordHash: users.passwordHash })
    .from(users)
    .where(typeof who === 'number' ? eq(users.id, who) : hasUsername(who))
  if (await isPassword(password, found?.passwordHash)) return found
}

/** Whether the user still has the password that was checked. It cannot change any more until the transaction ends. */
export async function isUnchanged(tx: Database, { user, passwordHash }: CheckedLogin): Promise<boolean> {
  const [found] = await tx
    .select({ passwordHash: users.passwordHash })
    .from(users)
    .where(eq(users.id, user.id))
    .for('no key update')
  return found?.passwordHash === passwordHash
}

/** Expects a username without problems. */
export async function setUsername(db: Database, id: number, username: string): Promise<User | 'taken'> {
  try {
    const [user] = await db.update(users).set({ username }).where(eq(users.id, id)).returning(userFields)
    return user!
  } catch (error) {
    // The unique index refused it. The own name in another upper and lower case is no problem for it.
    const cause = (error as Error).cause as { code?: string } | undefined
    if (cause?.code === '23505') return 'taken'
    throw error
  }
}

/** Expects a password without problems. A reset link from before stops working. */
export async function setPassword(db: Database, id: number, password: string): Promise<void> {
  const passwordHash = await hashPassword(password)
  await db.update(users).set({ passwordHash }).where(eq(users.id, id))
  await db.delete(resetLinks).where(eq(resetLinks.userId, id))
}

/** Expects a picture from shrinkPicture. It replaces the old one. */
export async function setPicture(db: Database, id: number, picture: Uint8Array): Promise<User> {
  const [user] = await db.update(users).set({ picture }).where(eq(users.id, id)).returning(userFields)
  return user!
}

export async function setBookLanguage(db: Database, id: number, bookLanguage: BookLanguage): Promise<User> {
  const [user] = await db.update(users).set({ bookLanguage }).where(eq(users.id, id)).returning(userFields)
  return user!
}

export async function findPicture(db: Database, id: number) {
  const [found] = await db
    .select({ picture: users.picture, version: users.pictureVersion })
    .from(users)
    .where(and(eq(users.id, id), isNotNull(users.picture)))
  return found
}

const isAdmin = eq(users.isAdmin, true)

/** Creates the admin when there is none yet. Otherwise the settings change nothing. */
export async function createAdmin(
  db: Database,
  settings: { username?: string; password?: string },
  log: (message: string) => void = console.log,
): Promise<void> {
  if ((await db.$count(users, isAdmin)) > 0) return
  const fail = (reason: string) => log(`There is no admin account yet, and none was created: ${reason}`)

  const username = cleanUsername(settings.username)
  const password = settings.password ?? ''
  const wrongUsername = usernameProblem(username)
  if (wrongUsername) return fail(`ADMIN_USERNAME cannot be used. ${wrongUsername}`)
  const wrongPassword = passwordProblem(password)
  if (wrongPassword) return fail(`ADMIN_PASSWORD cannot be used. ${wrongPassword}`)
  if (password === 'your-admin-password') {
    return fail('ADMIN_PASSWORD is still the example from .env.example. Set your own password.')
  }

  const passwordHash = await hashPassword(password)
  const result = await db.transaction(async (tx) => {
    // Two apps can start at the same time, for example during a deploy.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext('admin'))`)
    if ((await tx.$count(users, isAdmin)) > 0) return 'exists'
    const created = await tx
      .insert(users)
      .values({ username, passwordHash, isAdmin: true })
      .onConflictDoNothing()
      .returning({ id: users.id })
    return created.length > 0 ? 'created' : 'taken'
  })
  if (result === 'created') log('Created the admin account.')
  if (result === 'taken') fail('Another user already has the name in ADMIN_USERNAME. Set another one.')
}
