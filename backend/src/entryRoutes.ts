import { Router, type Request, type Response } from 'express'
import type { FormErrors } from '../../shared/accounts.ts'
import { maxEntries, readEntry, type Entry, type EntryKind, type Quote } from '../../shared/entries.ts'
import { notFound, notThere, readId } from './bookRoutes.ts'
import { findReadable, isOnShelf, type ReadableBook } from './books.ts'
import type { Database } from './database.ts'
import { addEntry, changeEntry, deleteEntry, likeQuote, likesOf, listEntries, unlikeQuote } from './entries.ts'
import { listRatings } from './ratings.ts'

/**
 * Everything below /api/books/:book. Friends of the owner and of the borrower can read the quotes, like them
 * and see ratings. Everything else is only there for books on the user's own shelf, also for borrowed ones.
 */
export function entryRoutes(db: Database): Router {
  const router = Router({ mergeParams: true })

  /** Finds the book of a request, or answers that there is none. */
  async function findOnShelf(request: Request, response: Response): Promise<number | undefined> {
    const id = readId(String(request.params.book))
    if (id && (await isOnShelf(db, response.locals.user!.id, id))) return id
    response.status(404).json(notFound)
  }

  /** The same for a book that may also be on the shelf of a friend. */
  async function findToRead(request: Request, response: Response): Promise<ReadableBook | undefined> {
    const id = readId(String(request.params.book))
    const book = id && (await findReadable(db, response.locals.user!.id, id))
    if (book) return book
    response.status(404).json(notThere)
  }

  router.get('/entries', async (request, response) => {
    const book = await findToRead(request, response)
    if (book) response.json(await listEntries(db, book.id, response.locals.user!.id))
  })

  router.get('/ratings', async (request, response) => {
    const book = await findToRead(request, response)
    if (book) response.json(await listRatings(db, book, response.locals.user!.id))
  })

  // Two requests instead of one that switches, so that each of them can arrive twice.
  router.put('/quotes/:id/like', async (request, response) => {
    const book = await findToRead(request, response)
    if (!book) return
    const id = readId(request.params.id)
    const result = id ? await likeQuote(db, book.id, response.locals.user!.id, id) : 'gone'
    if (result === 'liked') return void response.sendStatus(204)
    const form = result === 'own' ? 'You can’t like your own quotes.' : 'This quote is no longer in the book.'
    response.status(result === 'own' ? 409 : 404).json({ errors: { form } satisfies FormErrors })
  })

  router.delete('/quotes/:id/like', async (request, response) => {
    const book = await findToRead(request, response)
    if (!book) return
    const id = readId(request.params.id)
    if (id) await unlikeQuote(db, book.id, response.locals.user!.id, id)
    response.sendStatus(204)
  })

  for (const kind of ['quote', 'note'] as const) {
    router.post(`/${kind}s`, async (request, response) => {
      const book = await findOnShelf(request, response)
      if (!book) return
      const { errors, entry } = readEntry(kind, request.body ?? {})
      if (!entry) return void response.status(400).json({ errors })
      const added = await addEntry(db, kind, book, response.locals.user!.id, entry)
      if (added) return void response.status(201).json(await withDetails(kind, added, response))
      const form = `This book already has ${maxEntries} ${kind}s, which is the most it can hold.`
      response.status(409).json({ errors: { form } satisfies FormErrors })
    })

    // For those of others it is the same as if they didn't exist.
    const gone: { errors: FormErrors } = { errors: { form: `This ${kind} is no longer in the book.` } }

    router.put(`/${kind}s/:id`, async (request, response) => {
      const book = await findOnShelf(request, response)
      if (!book) return
      const { errors, entry } = readEntry(kind, request.body ?? {})
      if (!entry) return void response.status(400).json({ errors })
      const id = readId(request.params.id)
      const changed = id && (await changeEntry(db, kind, book, response.locals.user!.id, id, entry))
      if (changed) return void response.json(await withDetails(kind, changed, response))
      response.status(404).json(gone)
    })

    router.delete(`/${kind}s/:id`, async (request, response) => {
      const book = await findOnShelf(request, response)
      if (!book) return
      const id = readId(request.params.id)
      const isDeleted = id && (await deleteEntry(db, kind, book, response.locals.user!.id, id))
      if (isDeleted) return void response.sendStatus(204)
      response.status(404).json(gone)
    })
  }

  return router

  /** A quote that was just saved was written by the user of the request. */
  async function withDetails(kind: EntryKind, entry: Entry, response: Response): Promise<Entry | Quote> {
    if (kind === 'note') return entry
    const { id, username, picture } = response.locals.user!
    return { ...entry, writer: { id, username, picture }, likes: await likesOf(db, entry.id) }
  }
}
