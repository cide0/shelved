import { and, desc, eq, isNull } from 'drizzle-orm'
import { noOwnDetails, type Book, type BookDetails } from '../../shared/books.ts'
import { maxWishes, type OwnWish, type Wish } from '../../shared/wishes.ts'
import { insertBook, lockUser, lookOf } from './books.ts'
import type { FoundCover } from './covers.ts'
import type { Database } from './database.ts'
import { wishes } from './schema.ts'
import { automaticLinks } from './shops.ts'

/** What the owner and their friends get. */
function show(wish: typeof wishes.$inferSelect): Wish {
  const { id, title, author, pages, coverUrl, googleId, amazonLink, thaliaLink } = wish
  const { amazon, thalia } = automaticLinks(wish)
  return { id, title, author, pages, coverUrl, googleId, amazon: amazonLink ?? amazon, thalia: thaliaLink ?? thalia }
}

/** With the newest books at the top. */
const findWishes = (db: Database, owner: number) =>
  db.select().from(wishes).where(eq(wishes.ownerId, owner)).orderBy(desc(wishes.id))

/** The wishlist of a user, as their friends get it. */
export const listWishes = async (db: Database, owner: number): Promise<Wish[]> => (await findWishes(db, owner)).map(show)

export const listOwnWishes = async (db: Database, owner: number): Promise<OwnWish[]> =>
  (await findWishes(db, owner)).map((wish) => ({ ...show(wish), isbn: wish.isbn }))

/**
 * Expects details without problems. A book that is already there isn't added again, as somebody may click twice while its
 * cover is still being looked for. Returns nothing if the wishlist is full.
 */
export const addWish = (
  db: Database,
  owner: number,
  details: BookDetails,
  cover: FoundCover | undefined,
): Promise<Wish | undefined> =>
  db.transaction(async (tx) => {
    await lockUser(tx, owner)
    const { title, author, isbn } = details
    const isSame = and(eq(wishes.title, title), eq(wishes.author, author), isbn ? eq(wishes.isbn, isbn) : isNull(wishes.isbn))
    const [known] = await tx.select().from(wishes).where(and(eq(wishes.ownerId, owner), isSame)).limit(1)
    if (known) return show(known)
    if ((await tx.$count(wishes, eq(wishes.ownerId, owner))) >= maxWishes) return
    const [wish] = await tx
      .insert(wishes)
      .values({ ...details, ...lookOf(details, cover), ownerId: owner })
      .returning()
    return show(wish!)
  })

/** Only finds a wish of this user. */
const isOwn = (owner: number, id: number) => and(eq(wishes.id, id), eq(wishes.ownerId, owner))

export const findWish = async (db: Database, owner: number, id: number): Promise<BookDetails | undefined> =>
  (await db.select().from(wishes).where(isOwn(owner, id)))[0]

/** Null brings the automatic link back. Returns nothing if the user has no such wish. */
export async function saveLinks(
  db: Database,
  owner: number,
  id: number,
  links: { amazonLink: string | null; thaliaLink: string | null },
): Promise<Wish | undefined> {
  const [wish] = await db.update(wishes).set(links).where(isOwn(owner, id)).returning()
  return wish && show(wish)
}

/** Returns false if the user has no such wish. */
export async function deleteWish(db: Database, owner: number, id: number): Promise<boolean> {
  const deleted = await db.delete(wishes).where(isOwn(owner, id)).returning({ id: wishes.id })
  return deleted.length > 0
}

/** Turns a wish into a book on the shelf. With the second click of a double click, it is already gone. */
export const shelveWish = (db: Database, owner: number, id: number): Promise<Book | 'gone' | 'full'> =>
  db.transaction(async (tx) => {
    await lockUser(tx, owner)
    // Locked too, as it could be deleted in another window at the same moment.
    const [wish] = await tx.select().from(wishes).where(isOwn(owner, id)).for('update')
    if (!wish) return 'gone'
    const { title, author, isbn, pages, googleId, coverUrl, coverSize, spineColor, textColor } = wish
    const details = { title, author, isbn, pages, googleId, coverUrl, coverSize, spineColor, textColor }
    const book = await insertBook(tx, owner, { ...details, ...noOwnDetails })
    if (!book) return 'full'
    await tx.delete(wishes).where(isOwn(owner, id))
    return book
  })
