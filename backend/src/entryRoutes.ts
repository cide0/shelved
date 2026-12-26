import { Router, type Request, type Response } from 'express'
import type { FormErrors } from '../../shared/accounts.ts'
import { maxEntries, readEntry, type Entry, type EntryKind } from '../../shared/entries.ts'
import { notFound, readId } from './bookRoutes.ts'
import { findBook } from './books.ts'
import type { Database } from './database.ts'
import { addEntry, changeEntry, deleteEntry, listEntries } from './entries.ts'

/** Everything below /api/books/:book. All of it is only there for books on the user's own shelf. */
export function entryRoutes(db: Database): Router {
  const router = Router({ mergeParams: true })

  /** Finds the book of a request, or answers that there is none. */
  async function findOwn(request: Request, response: Response): Promise<number | undefined> {
    const id = readId(String(request.params.book))
    const book = id && (await findBook(db, response.locals.user!.id, id))
    if (book) return book.id
    response.status(404).json(notFound)
  }

  router.get('/entries', async (request, response) => {
    const book = await findOwn(request, response)
    if (book) response.json(await listEntries(db, book, response.locals.user!.id))
  })

  for (const kind of ['quote', 'note'] as const) {
    router.post(`/${kind}s`, async (request, response) => {
      const book = await findOwn(request, response)
      if (!book) return
      const { errors, entry } = readEntry(kind, request.body ?? {})
      if (!entry) return void response.status(400).json({ errors })
      const added = await addEntry(db, kind, book, response.locals.user!.id, entry)
      if (added) return void response.status(201).json(withWriter(kind, added, response))
      const form = `This book already has ${maxEntries} ${kind}s, which is the most it can hold.`
      response.status(409).json({ errors: { form } satisfies FormErrors })
    })

    // For those of others it is the same as if they didn't exist.
    const gone: { errors: FormErrors } = { errors: { form: `This ${kind} is no longer in the book.` } }

    router.put(`/${kind}s/:id`, async (request, response) => {
      const book = await findOwn(request, response)
      if (!book) return
      const { errors, entry } = readEntry(kind, request.body ?? {})
      if (!entry) return void response.status(400).json({ errors })
      const id = readId(request.params.id)
      const changed = id && (await changeEntry(db, kind, book, response.locals.user!.id, id, entry))
      if (changed) return void response.json(withWriter(kind, changed, response))
      response.status(404).json(gone)
    })

    router.delete(`/${kind}s/:id`, async (request, response) => {
      const book = await findOwn(request, response)
      if (!book) return
      const id = readId(request.params.id)
      const isDeleted = id && (await deleteEntry(db, kind, book, response.locals.user!.id, id))
      if (isDeleted) return void response.sendStatus(204)
      response.status(404).json(gone)
    })
  }

  return router
}

/** A quote that was just saved was written by the user of the request. */
function withWriter(kind: EntryKind, entry: Entry, response: Response) {
  if (kind === 'note') return entry
  const { id, username, picture } = response.locals.user!
  return { ...entry, writer: { id, username, picture } }
}
