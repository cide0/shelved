// Measures the covers of the books that were saved before the app did this when a book is added. It runs once after each
// start, and also gets the ones that could not be reached the last time.
import { and, eq, isNotNull, isNull } from 'drizzle-orm'
import { heightFor } from '../../shared/books.ts'
import { withHeight } from '../../shared/shelf.ts'
import { loadCover } from './covers.ts'
import type { Database } from './database.ts'
import { books, loans, wishes } from './schema.ts'

export async function measureCovers(db: Database): Promise<void> {
  const lists = await Promise.all(
    [books, wishes].map((table) =>
      db
        .selectDistinct({ url: table.coverUrl })
        .from(table)
        .where(and(isNotNull(table.coverUrl), isNull(table.coverSize))),
    ),
  )
  // One after the other, so that no service gets many questions at once.
  for (const url of new Set(lists.flat().map(({ url }) => url!))) {
    try {
      const cover = await loadCover(url)
      if (cover) await save(db, url, { coverUrl: cover.url, coverSize: cover.coverSize })
    } catch (error) {
      console.error(`A cover could not be measured: ${(error as Error).message}`)
    }
  }
}

type Measured = { coverUrl: string; coverSize: NonNullable<typeof books.$inferSelect.coverSize> }

const save = (db: Database, url: string, cover: Measured) =>
  db.transaction(async (tx) => {
    await tx.update(wishes).set(cover).where(and(eq(wishes.coverUrl, url), isNull(wishes.coverSize)))
    const height = heightFor(cover.coverSize)
    const old = await tx
      .select({ id: books.id, height: books.height, pose: books.pose })
      .from(books)
      .where(and(eq(books.coverUrl, url), isNull(books.coverSize)))
      .orderBy(books.id)
      .for('update')
    for (const { id, height: before, pose } of old) {
      // They stay where they are on both shelves. The browser moves what is in the way now.
      const growth = height - before
      await tx
        .update(books)
        .set({ ...cover, height, pose: pose && withHeight(pose, growth) })
        .where(eq(books.id, id))
      const [loan] = await tx.select({ pose: loans.pose }).from(loans).where(eq(loans.bookId, id)).for('update')
      if (loan?.pose) await tx.update(loans).set({ pose: withHeight(loan.pose, growth) }).where(eq(loans.bookId, id))
    }
  })
