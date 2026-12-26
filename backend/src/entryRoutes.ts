import { Router, type Request, type Response } from 'express'
import type { FormErrors } from '../../shared/accounts.ts'
import { maxEntries, readEntry, type Entry, type EntryKind, type Quote } from '../../shared/entries.ts'
import { notFound, notThere, readId } from './bookRoutes.ts'
import { findReadable, isWaiting, whileWriting, type ReadableBook } from './books.ts'
import type { Database } from './database.ts'
import { addEntry, changeEntry, deleteEntry, likeQuote, likesOf, listEntries, unlikeQuote } from './entries.ts'
import { listRatings } from './ratings.ts'

/**
 * Everything below /api/books/:book. Friends of the owner and of the borrower can read the quotes, like them
 * and see ratings. Everything else is only there for books on the user's own shelf, also for borrowed ones.
 */
export function entryRoutes(db: Database): Router {
  const router = Router({ mergeParams: true })

  /** Changes something in a book in which the user can write, or answers that there is none. */
  async function write<Result>(
    request: Request,
    response: Response,
    change: (tx: Database, book: number, writer: number) => Promise<Result>,
  ): Promise<{ result: Result } | undefined> {
    const id = readId(String(request.params.book))
    const writer = response.locals.user!.id
    const done = id && (await whileWriting(db, writer, id, async (tx) => ({ result: await change(tx, id, writer) })))
    if (done) return done
    if (id && (await isWaiting(db, writer, id))) {
      const form = 'This book was given back. Decide first if it stays on your shelf.'
      return void response.status(409).json({ errors: { form } satisfies FormErrors })
    }
    response.status(404).json(notFound)
  }

  /** Finds a book on the user's own shelf or on the one of a friend, or answers that there is none. */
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
      const { errors, entry } = readEntry(kind, request.body ?? {})
      if (!entry) return void response.status(400).json({ errors })
      const added = await write(request, response, (tx, book, writer) => addEntry(tx, kind, book, writer, entry))
      if (!added) return
      if (added.result) return void response.status(201).json(await withDetails(kind, added.result, response))
      const form = `This book already has ${maxEntries} ${kind}s, which is the most it can hold.`
      response.status(409).json({ errors: { form } satisfies FormErrors })
    })

    // For those of others it is the same as if they didn't exist.
    const gone: { errors: FormErrors } = { errors: { form: `This ${kind} is no longer in the book.` } }

    router.put(`/${kind}s/:id`, async (request, response) => {
      const { errors, entry } = readEntry(kind, request.body ?? {})
      if (!entry) return void response.status(400).json({ errors })
      const id = readId(request.params.id)
      const changed = await write(request, response, async (tx, book, writer) =>
        id ? changeEntry(tx, kind, book, writer, id, entry) : undefined,
      )
      if (!changed) return
      if (changed.result) return void response.json(await withDetails(kind, changed.result, response))
      response.status(404).json(gone)
    })

    router.delete(`/${kind}s/:id`, async (request, response) => {
      const id = readId(request.params.id)
      const deleted = await write(request, response, async (tx, book, user) =>
        id ? deleteEntry(tx, kind, book, user, id) : false,
      )
      if (!deleted) return
      if (deleted.result) return void response.sendStatus(204)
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
