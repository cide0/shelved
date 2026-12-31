import { randomInt } from 'node:crypto'
import { eq } from 'drizzle-orm'
import {
  exclusiveBookmarks,
  firstBookmark,
  type Bookmark,
  type ExclusiveBookmark,
  type OwnBookmarks,
} from '../../shared/bookmarks.ts'
import type { Database } from './database.ts'
import { users } from './schema.ts'

export async function findBookmarks(db: Database, user: number): Promise<OwnBookmarks> {
  const [found] = await db
    .select({ standard: users.bookmark, won: users.wonBookmarks })
    .from(users)
    .where(eq(users.id, user))
  return found ?? { standard: firstBookmark, won: [] }
}

const hasBookmark = ({ won }: OwnBookmarks, bookmark: Bookmark) =>
  bookmark === firstBookmark || won.includes(bookmark)

/** Returns nothing if the user has no such bookmark. They never lose one, so nothing has to be locked. */
export async function setStandard(db: Database, user: number, bookmark: Bookmark): Promise<OwnBookmarks | undefined> {
  const own = await findBookmarks(db, user)
  if (!hasBookmark(own, bookmark)) return
  await db.update(users).set({ bookmark }).where(eq(users.id, user))
  return { ...own, standard: bookmark }
}

/**
 * What is saved in a book when the user chooses a bookmark for it: null for their usual one, so that the book goes along
 * when they choose another one of these. Returns nothing if they have no such bookmark.
 */
export async function choiceFor(db: Database, user: number, bookmark: Bookmark): Promise<{ bookmark: Bookmark | null } | undefined> {
  const own = await findBookmarks(db, user)
  if (hasBookmark(own, bookmark)) return { bookmark: bookmark === own.standard ? null : bookmark }
}

/** Gives the user one that they don't have yet. Returns nothing if they have all. Expects that they are locked. */
export async function winBookmark(
  tx: Database,
  user: number,
  choose: (count: number) => number = randomInt,
): Promise<ExclusiveBookmark | undefined> {
  const { won } = await findBookmarks(tx, user)
  const missing = exclusiveBookmarks.filter((bookmark) => !won.includes(bookmark))
  if (!missing.length) return
  const bookmark = missing[choose(missing.length)]!
  await tx.update(users).set({ wonBookmarks: [...won, bookmark] }).where(eq(users.id, user))
  return bookmark
}
