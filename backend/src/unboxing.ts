import { randomInt } from 'node:crypto'
import { desc, eq } from 'drizzle-orm'
import { unbox } from '../../shared/patterns.ts'
import { prices, type OwnCover } from '../../shared/shop.ts'
import { lockUser } from './books.ts'
import { countCoins, takeCoins } from './coins.ts'
import type { Database } from './database.ts'
import { books, covers } from './schema.ts'

/** All covers that a user has unboxed, the newest first. */
export const listCovers = (db: Database, owner: number): Promise<OwnCover[]> =>
  db
    .select({ id: covers.id, pattern: covers.pattern, book: { id: books.id, title: books.title } })
    .from(covers)
    .leftJoin(books, eq(books.id, covers.bookId))
    .where(eq(covers.ownerId, owner))
    .orderBy(desc(covers.id))

// A number from 0 to 1 like Math.random(), but one that nobody can work out from the ones before.
const steps = 2 ** 32
const random = () => randomInt(steps) / steps

/** Takes the coins and gives the user a pattern that they don't have yet, all at once. */
export const buyCover = (
  db: Database,
  owner: number,
): Promise<{ cover: OwnCover; coins: number } | 'too few coins' | 'all unboxed'> =>
  db.transaction(async (tx) => {
    await lockUser(tx, owner)
    const pattern = unbox((await listCovers(tx, owner)).map(({ pattern }) => pattern), random)
    if (!pattern) return 'all unboxed'
    if (!(await takeCoins(tx, owner, prices.cover))) return 'too few coins'
    const [cover] = await tx
      .insert(covers)
      .values({ ownerId: owner, pattern: pattern.id })
      .returning({ id: covers.id, pattern: covers.pattern })
    return { cover: { ...cover!, book: null }, coins: await countCoins(tx, owner) }
  })
