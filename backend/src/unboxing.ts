import { randomInt } from 'node:crypto'
import { desc, eq } from 'drizzle-orm'
import type { Design } from '../../shared/designs.ts'
import { unbox } from '../../shared/patterns.ts'
import { prices, type Bought, type OwnCover } from '../../shared/shop.ts'
import { coverFields, lockUser, showCover } from './books.ts'
import { countCoins, takeCoins } from './coins.ts'
import type { Database } from './database.ts'
import { books, covers } from './schema.ts'

/** All covers that a user has unboxed or made, the newest first. */
export async function listCovers(db: Database, owner: number): Promise<OwnCover[]> {
  const list = await db
    .select({ cover: coverFields, book: { id: books.id, title: books.title } })
    .from(covers)
    .leftJoin(books, eq(books.id, covers.bookId))
    .where(eq(covers.ownerId, owner))
    .orderBy(desc(covers.id))
  return list.map(({ cover, book }) => ({ ...showCover(cover), book }))
}

// A number from 0 to 1 like Math.random(), but one that nobody can work out from the ones before.
const steps = 2 ** 32
const random = () => randomInt(steps) / steps

interface NewCover extends Bought {
  cover: OwnCover
}

/** Expects that the coins are taken in the same transaction. */
async function addCover(tx: Database, owner: number, look: { pattern: string } | { design: Design }): Promise<NewCover> {
  const [cover] = await tx.insert(covers).values({ ownerId: owner, ...look }).returning(coverFields)
  return { cover: { ...showCover(cover!), book: null }, coins: await countCoins(tx, owner) }
}

/** Takes the coins and gives the user a pattern that they don't have yet, all at once. */
export const buyCover = (db: Database, owner: number): Promise<NewCover | 'too few coins' | 'all unboxed'> =>
  db.transaction(async (tx) => {
    await lockUser(tx, owner)
    const owned = (await listCovers(tx, owner)).flatMap((cover) => ('pattern' in cover ? [cover.pattern] : []))
    const pattern = unbox(owned, random)
    if (!pattern) return 'all unboxed'
    if (!(await takeCoins(tx, owner, prices.cover))) return 'too few coins'
    return addCover(tx, owner, { pattern: pattern.id })
  })

/** Takes the coins and saves a design that was checked, all at once. */
export const makeCover = (db: Database, owner: number, design: Design): Promise<NewCover | 'too few coins'> =>
  db.transaction(async (tx) => {
    await lockUser(tx, owner)
    if (!(await takeCoins(tx, owner, prices.design))) return 'too few coins'
    return addCover(tx, owner, { design })
  })
