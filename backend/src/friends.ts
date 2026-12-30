import { and, eq, exists, inArray, or, type SQL } from 'drizzle-orm'
import type { PgColumn } from 'drizzle-orm/pg-core'
import { byName, type Asked, type Person } from '../../shared/friends.ts'
import { personFields } from './accounts.ts'
import type { Database } from './database.ts'
import { tell, telling } from './events.ts'
import { notify } from './notifications.ts'
import { endRoundBetween } from './quoteOffs.ts'
import { books, borrowRequests, friendRequests, friendships, users, wishes } from './schema.ts'
import { createFriendCode } from './tokens.ts'

/** The code as others see it, like "K7M4-2QXP". */
const showCode = (code: string) => `${code.slice(0, 4)}-${code.slice(4)}`

/** What somebody typed in. Upper and lower case, spaces and hyphens don't matter. */
export const cleanCode = (value: unknown): string =>
  typeof value === 'string' ? value.replace(/[\s\p{Pd}]/gu, '').toUpperCase() : ''

export async function findCode(db: Database, user: number): Promise<string> {
  const [found] = await db.select({ code: users.friendCode }).from(users).where(eq(users.id, user))
  return showCode(found!.code)
}

/** The old code stops working at once. Requests that were already sent stay. */
export async function renewCode(db: Database, user: number): Promise<string> {
  const friendCode = createFriendCode()
  await db.update(users).set({ friendCode }).where(eq(users.id, user))
  return showCode(friendCode)
}

/** Expects a code from cleanCode. */
export async function findByCode(db: Database, code: string): Promise<Person | undefined> {
  if (!/^[0-9A-Z]{8}$/.test(code)) return
  const [found] = await db.select(personFields).from(users).where(eq(users.friendCode, code))
  return found
}

export const isPair = (a: number, b: number) =>
  and(eq(friendships.firstId, Math.min(a, b)), eq(friendships.secondId, Math.max(a, b)))

const isRequest = (from: number, to: number) =>
  and(eq(friendRequests.fromId, from), eq(friendRequests.toId, to))

/** All friends of a user from A to Z. */
export async function listFriends(db: Database, user: number): Promise<Person[]> {
  const list = await db
    .select(personFields)
    .from(friendships)
    .innerJoin(
      users,
      or(
        and(eq(friendships.firstId, user), eq(users.id, friendships.secondId)),
        and(eq(friendships.secondId, user), eq(users.id, friendships.firstId)),
      ),
    )
  return list.sort(byName)
}

/** Whether a user may see the shelf of this owner right now: it is their own or the one of a friend. */
export function mayVisit(db: Database, user: number, owner: PgColumn): SQL | undefined {
  const isFriend = or(
    and(eq(friendships.firstId, user), eq(friendships.secondId, owner)),
    and(eq(friendships.secondId, user), eq(friendships.firstId, owner)),
  )
  return or(eq(owner, user), exists(db.select({ id: friendships.firstId }).from(friendships).where(isFriend)))
}

/**
 * Whatever happens between the same two users waits here for each other, so that for example two
 * requests in both directions see each other. Returns false if one of the accounts is gone.
 */
export async function lockPair(tx: Database, a: number, b: number): Promise<boolean> {
  const locked = await tx
    .select({ id: users.id })
    .from(users)
    .where(inArray(users.id, [a, b]))
    .orderBy(users.id)
    .for('no key update')
  return locked.length === 2
}

/** Turns an open request into a friendship. Returns false if there is none. */
async function befriend(tx: Database, from: number, to: number): Promise<boolean> {
  // This also deletes its notification.
  const deleted = await tx.delete(friendRequests).where(isRequest(from, to)).returning({ id: friendRequests.id })
  if (deleted.length === 0) return false
  await tx.insert(friendships).values({ firstId: Math.min(from, to), secondId: Math.max(from, to) })
  await notify(tx, { userId: from, kind: 'friend_accepted', personId: to })
  tell(tx, to)
  return true
}

/** Sends a friend request, or returns what is wrong as a text. */
export async function askFriend(db: Database, user: number, other: Person): Promise<Asked | string> {
  if (other.id === user) return 'This is your own code.'
  const { username } = other
  return telling(db, async (tx) => {
    if (!(await lockPair(tx, user, other.id))) return unknownCode
    if ((await tx.$count(friendships, isPair(user, other.id))) > 0) {
      return `You and ${username} are already friends.`
    }
    if (await befriend(tx, other.id, user)) return { username, areFriends: true }
    const [request] = await tx
      .insert(friendRequests)
      .values({ fromId: user, toId: other.id })
      .onConflictDoNothing()
      .returning({ id: friendRequests.id })
    if (!request) return `You have already asked ${username}.`
    await notify(tx, { userId: other.id, kind: 'friend_request', personId: user, requestId: request.id })
    return { username, areFriends: false }
  })
}

export const unknownCode = 'Nobody has this friend code.'

/** Returns whether both are friends now, also if they already were. */
export const acceptRequest = (db: Database, user: number, from: number): Promise<boolean> =>
  telling(db, async (tx) => {
    if (!(await lockPair(tx, user, from))) return false
    return (await befriend(tx, from, user)) || (await tx.$count(friendships, isPair(user, from))) > 0
  })

/** Nobody is told about it, and the other one can ask again. */
export async function declineRequest(db: Database, user: number, from: number): Promise<void> {
  const deleted = await db.delete(friendRequests).where(isRequest(from, user)).returning({ id: friendRequests.id })
  // Only the user's own pages, where the notification is gone.
  if (deleted.length) tell(db, user)
}

/**
 * There is no notification about this either. The open requests for each other's books, their gifts for each
 * other and their quote off end with it.
 */
export const removeFriend = (db: Database, user: number, friend: number): Promise<void> =>
  telling(db, async (tx) => {
    await lockPair(tx, user, friend)
    const deleted = await tx.delete(friendships).where(isPair(user, friend)).returning({ id: friendships.firstId })
    // The list of friends is another one now, and the notifications about the requests are gone.
    if (deleted.length) for (const id of [user, friend]) tell(tx, id)
    await endRoundBetween(tx, user, friend)
    for (const [from, owner] of [[user, friend], [friend, user]] as const) {
      const theirBooks = tx.select({ id: books.id }).from(books).where(eq(books.ownerId, owner))
      await tx
        .delete(borrowRequests)
        .where(and(eq(borrowRequests.userId, from), inArray(borrowRequests.bookId, theirBooks)))
      await tx.update(wishes).set({ gifterId: null }).where(and(eq(wishes.gifterId, from), eq(wishes.ownerId, owner)))
    }
  })
