// The shelf itself: its size, its type and its color, the decorations on it and the dog in front of it.
import { and, asc, eq, getTableColumns, isNotNull, sql, type SQL } from 'drizzle-orm'
import { decorationSizes, type DecorationKind, type MovedDecoration } from '../../shared/decorations.ts'
import { bedPlace, firstDog, type DogPlace } from '../../shared/dog.ts'
import {
  bayAt,
  bayWith,
  isOnShelf,
  withoutExtension,
  withTop,
  type Extension,
  type FurnishedShelf,
  type OwnShelf,
  type ShelfSize,
  type ShelfType,
  type SoldType,
} from '../../shared/shelf.ts'
import { prices, type Bought } from '../../shared/shop.ts'
import { findSize, lockUser } from './books.ts'
import { countCoins, takeCoins } from './coins.ts'
import type { Database } from './database.ts'
import { books, decorations, loans, users } from './schema.ts'

const lookFields = {
  type: users.shelfType,
  color: users.shelfColor,
  sections: users.sections,
  tops: users.tops,
  dog: users.dog,
}

const { ownerId, ...decorationFields } = getTableColumns(decorations)
const isOwn = (owner: number) => eq(ownerId, owner)
const listDecorations = (db: Database, where: SQL | undefined) =>
  db.select(decorationFields).from(decorations).where(where).orderBy(asc(decorations.id))

/** What a visitor sees. It says nothing about what else the owner has. */
export async function findLook(db: Database, owner: number): Promise<FurnishedShelf> {
  const [look] = await db.select(lookFields).from(users).where(eq(users.id, owner))
  const dog = look!.dog?.away ? null : look!.dog
  return { ...look!, dog, decorations: await listDecorations(db, and(isOwn(owner), isNotNull(decorations.place))) }
}

export async function findOwnShelf(db: Database, owner: number): Promise<OwnShelf> {
  const { ownedShelves: owned, sectionsAway, topsAway } = users
  const [shelf] = await db.select({ ...lookFields, owned, sectionsAway, topsAway }).from(users).where(eq(users.id, owner))
  return { ...shelf!, decorations: await listDecorations(db, isOwn(owner)) }
}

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

/** A small shelf on top. Returns nothing if there are too few coins. */
export const buyTop = (db: Database, owner: number): Promise<BoughtShelf | undefined> =>
  db.transaction(async (tx) => {
    await lockUser(tx, owner)
    if (!(await takeCoins(tx, owner, prices.top))) return
    await change(tx, owner, { tops: withTop(await findSize(tx, owner)) })
    return showBought(tx, owner)
  })

/** The numbers of all compartments with a decoration or a book in them. Borrowed books belong to somebody else. */
async function findUsed(tx: Database, owner: number): Promise<Set<number>> {
  const own = await tx.select({ pose: books.pose }).from(books).where(eq(books.ownerId, owner))
  const borrowed = await tx.select({ pose: loans.pose }).from(loans).where(eq(loans.borrowerId, owner))
  const placed = await listDecorations(tx, isOwn(owner))
  return new Set([
    ...[...own, ...borrowed].flatMap(({ pose }) => (pose ? [bayAt(pose)] : [])),
    ...placed.flatMap(({ place }) => (place ? [place.bay] : [])),
  ])
}

/** Takes an empty extension off the shelf, but the user keeps it. Returns a text if that is not possible. */
export const putExtensionAway = (db: Database, owner: number, kind: Extension): Promise<OwnShelf | string> =>
  db.transaction(async (tx) => {
    await lockUser(tx, owner)
    const { dog, sectionsAway, topsAway, ...shelf } = await findOwnShelf(tx, owner)
    const left = withoutExtension(kind, shelf, await findUsed(tx, owner))
    if (typeof left === 'string') return left
    await change(tx, owner, {
      ...left,
      ...(kind === 'section' ? { sectionsAway: sectionsAway + 1 } : { topsAway: topsAway + 1 }),
      // All of its bed stays in front of the shelf, also if it is put away.
      dog: dog && { ...dog, x: bedPlace(dog.x, left.sections) },
    })
    return findOwnShelf(tx, owner)
  })

/** Puts one back on the shelf for free. Returns nothing if none is put away. */
export const placeExtension = (db: Database, owner: number, kind: Extension): Promise<OwnShelf | undefined> =>
  db.transaction(async (tx) => {
    await lockUser(tx, owner)
    const { sectionsAway, topsAway, ...shelf } = await findOwnShelf(tx, owner)
    if (!(kind === 'section' ? sectionsAway : topsAway)) return
    await change(
      tx,
      owner,
      kind === 'section'
        ? { sections: shelf.sections + 1, sectionsAway: sectionsAway - 1 }
        : { tops: withTop(shelf), topsAway: topsAway - 1 },
    )
    return findOwnShelf(tx, owner)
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

/** It is put away at first, as only the browser knows where there is space. Returns nothing if there are too few coins. */
export const buyDecoration = (db: Database, owner: number, kind: DecorationKind): Promise<BoughtShelf | undefined> =>
  db.transaction(async (tx) => {
    await lockUser(tx, owner)
    if (!(await takeCoins(tx, owner, prices[kind]))) return
    await tx.insert(decorations).values({ ownerId: owner, kind })
    return showBought(tx, owner)
  })

/** Whoever already has one pays nothing, and nothing changes. Returns nothing if there are too few coins. */
export const buyDog = (db: Database, owner: number): Promise<BoughtShelf | undefined> =>
  db.transaction(async (tx) => {
    await lockUser(tx, owner)
    if (!(await findOwnShelf(tx, owner)).dog) {
      if (!(await takeCoins(tx, owner, prices.dog))) return
      await change(tx, owner, { dog: firstDog })
    }
    return showBought(tx, owner)
  })

/**
 * Moves the bed or puts it away. The dog keeps its name. Returns false if the user has none, or if a part of the bed
 * would not be in front of the shelf.
 */
export const moveDog = (db: Database, owner: number, { x, away }: DogPlace): Promise<boolean> =>
  db.transaction(async (tx) => {
    await lockUser(tx, owner)
    const shelf = await findOwnShelf(tx, owner)
    if (!shelf.dog || x !== bedPlace(x, shelf.sections)) return false
    await change(tx, owner, { dog: { ...shelf.dog, x, away } })
    return true
  })

/** An empty name takes the old one away. Returns nothing if the user has no dog. */
export const nameDog = (db: Database, owner: number, name: string): Promise<OwnShelf | undefined> =>
  db.transaction(async (tx) => {
    await lockUser(tx, owner)
    const { dog } = await findOwnShelf(tx, owner)
    if (!dog) return
    await change(tx, owner, { dog: { x: dog.x, away: dog.away, ...(name && { name }) } })
    return findOwnShelf(tx, owner)
  })

/** Whether all of it is in one compartment of a shelf of this size. */
function fits({ bay, x }: NonNullable<MovedDecoration['place']>, kind: DecorationKind, size: ShelfSize): boolean {
  const { left, right } = bayWith(bay)
  const half = decorationSizes[kind].width / 2
  return isOnShelf(bay, size) && x >= left + half && x <= right - half
}

/**
 * Saves the new places of decorations, all of them or none. Like for the books, the browser looks after what else is
 * there, and what the user doesn't have is left out. Returns false if one of the places is not on the shelf.
 */
export const moveDecorations = (db: Database, owner: number, moved: MovedDecoration[]): Promise<boolean> =>
  db.transaction(async (tx) => {
    // Two requests never wait for each other.
    await lockUser(tx, owner)
    const size = await findSize(tx, owner)
    const kinds = new Map((await listDecorations(tx, isOwn(owner))).map(({ id, kind }) => [id, kind]))
    const known = moved.filter(({ id }) => kinds.has(id))
    if (known.some(({ id, place }) => place && !fits(place, kinds.get(id)!, size))) return false
    for (const { id, place } of known) await tx.update(decorations).set({ place }).where(eq(decorations.id, id))
    return true
  })
