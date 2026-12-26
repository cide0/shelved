// The shelf itself: its sections, its type and its color.
import { eq, sql } from 'drizzle-orm'
import type { OwnShelf, ShelfLook, ShelfType, SoldType } from '../../shared/shelf.ts'
import { prices, type Bought } from '../../shared/shop.ts'
import { lockUser } from './books.ts'
import { countCoins, takeCoins } from './coins.ts'
import type { Database } from './database.ts'
import { users } from './schema.ts'

const lookFields = { type: users.shelfType, color: users.shelfColor, sections: users.sections }

/** What a visitor sees. It says nothing about what else the owner has. */
export const findLook = async (db: Database, owner: number): Promise<ShelfLook> =>
  (await db.select(lookFields).from(users).where(eq(users.id, owner)))[0]!

export const findOwnShelf = async (db: Database, owner: number): Promise<OwnShelf> =>
  (await db.select({ ...lookFields, owned: users.ownedShelves }).from(users).where(eq(users.id, owner)))[0]!

const change = (db: Database, owner: number, fields: Partial<typeof users.$inferInsert>) =>
  db.update(users).set(fields).where(eq(users.id, owner))

type BoughtShelf = Bought & { shelf: OwnShelf }
const showBought = async (tx: Database, owner: number): Promise<BoughtShelf> => ({
  coins: await countCoins(tx, owner),
  shelf: await findOwnShelf(tx, owner),
})

/** Returns nothing if there are too few coins. */
export const buySection = (db: Database, owner: number): Promise<BoughtShelf | undefined> =>
  db.transaction(async (tx) => {
    await lockUser(tx, owner)
    if (!(await takeCoins(tx, owner, prices.section))) return
    await tx.update(users).set({ sections: sql`${users.sections} + 1` }).where(eq(users.id, owner))
    return showBought(tx, owner)
  })

/** Also puts it in use. Whoever already has it pays nothing. Returns nothing if there are too few coins. */
export const buyType = (db: Database, owner: number, type: SoldType): Promise<BoughtShelf | undefined> =>
  db.transaction(async (tx) => {
    await lockUser(tx, owner)
    const { owned } = await findOwnShelf(tx, owner)
    const isNew = !owned.includes(type)
    if (isNew && !(await takeCoins(tx, owner, prices[type]))) return
    await change(tx, owner, { shelfType: type, ownedShelves: isNew ? [...owned, type] : owned })
    return showBought(tx, owner)
  })

/** Returns nothing if the user does not have this type. */
export const changeType = (db: Database, owner: number, type: ShelfType): Promise<OwnShelf | undefined> =>
  db.transaction(async (tx) => {
    await lockUser(tx, owner)
    const { owned } = await findOwnShelf(tx, owner)
    if (type !== 'oak' && !owned.includes(type)) return
    await change(tx, owner, { shelfType: type })
    return findOwnShelf(tx, owner)
  })

/** Returns nothing if the user has no plastic shelf. */
export const changeColor = (db: Database, owner: number, color: string): Promise<OwnShelf | undefined> =>
  db.transaction(async (tx) => {
    await lockUser(tx, owner)
    if (!(await findOwnShelf(tx, owner)).owned.includes('plastic')) return
    await change(tx, owner, { shelfColor: color })
    return findOwnShelf(tx, owner)
  })
