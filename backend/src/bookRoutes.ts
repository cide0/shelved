import { setTimeout as sleep } from 'node:timers/promises'
import { Router } from 'express'
import type { FormErrors } from '../../shared/accounts.ts'
import {
  maxComment,
  maxPages,
  maxText,
  maxTimesRead,
  readIsbn,
  type BookDetails,
  type BookForm,
  type OwnDetails,
} from '../../shared/books.ts'
import { addBook, listBooks } from './books.ts'
import { findCover, findCovers } from './covers.ts'
import type { Database } from './database.ts'
import { isGoogleId } from './google.ts'
import { cleanText } from './library.ts'
import { searchBooks } from './search.ts'

const textOf = (value: unknown) => (typeof value === 'string' ? value : '')

/** Everything below /api/books. */
export function bookRoutes(db: Database): Router {
  const router = Router()

  router.get('/', async (_request, response) => {
    response.json(await listBooks(db, response.locals.user!.id))
  })

  router.post('/', async (request, response) => {
    const { errors, book } = readForm(request.body ?? {})
    if (!book) return void response.status(400).json({ errors })
    // A slow service does not keep the user waiting. The book then has no cover.
    const cover = await Promise.race([findCover(book.isbn, book.googleId), sleep(12_000, undefined)])
    response.status(201).json(await addBook(db, response.locals.user!.id, book, cover))
  })

  router.get('/search', async (request, response) => {
    const text = textOf(request.query.q).trim().slice(0, 200)
    if (!text) return void response.json({ books: [], incomplete: false })
    // The user has typed on or closed the page, so nobody needs the answer any longer.
    const controller = new AbortController()
    response.on('close', () => controller.abort())
    try {
      const result = await searchBooks(text, controller.signal)
      if (result) return void response.json(result)
      const form = 'The book search can’t be reached right now. Try again in a moment, or type the book in.'
      response.status(503).json({ errors: { form } satisfies FormErrors })
    } catch (error) {
      if (!controller.signal.aborted) throw error
    }
  })

  // The covers for the list of results, which does not wait for them. It has up to 20 books from Google
  // Books and 30 from the library.
  router.get('/covers', async (request, response) => {
    const isbns = textOf(request.query.isbns).split(',').slice(0, 50).flatMap((isbn) => readIsbn(isbn) ?? [])
    try {
      response.json(await findCovers([...new Set(isbns)]))
    } catch (error) {
      console.error(`Covers could not be found: ${(error as Error).message}`)
      response.json({})
    }
  })

  // The cover that the book gets when it is added.
  router.get('/cover', async (request, response) => {
    const { isbn, googleId } = request.query
    const cover = await findCover(readIsbn(textOf(isbn)) ?? null, isGoogleId(googleId) ? googleId : null)
    response.json(cover ? { url: cover.url, googleId: cover.googleId } : null)
  })

  return router
}

type Unknown<Form> = { [Field in keyof Form]?: unknown }

/** Only takes over the fields of the form, whatever else a browser sends. */
function readForm(form: Unknown<BookForm>): { errors: FormErrors; book?: BookDetails & OwnDetails } {
  const title = cleanText(textOf(form.title))
  const author = cleanText(textOf(form.author))
  const isbnText = textOf(form.isbn).trim()
  const isbn = readIsbn(isbnText) ?? null
  const pagesText = textOf(form.pages).trim()
  const pages = pagesText ? (/^\d{1,4}$/.test(pagesText) ? Number(pagesText) : NaN) : null
  const comment = textOf(form.comment)
    .replace(/\r\n?/g, '\n')
    .replace(/[^\P{Cc}\n]/gu, '')
    .trim()
  const { googleId = null, owned, timesRead, rating = null } = form

  const tooLong = (text: string, max: number) => (text.length > max ? `Use at most ${max} characters.` : undefined)
  // Letters, numbers, punctuation and symbols can be seen, but for example no zero-width spaces.
  const isVisible = (text: string) => /[\p{L}\p{N}\p{P}\p{S}]/u.test(text)
  const isNumber = (value: unknown, min: number, max: number): value is number =>
    Number.isInteger(value) && (value as number) >= min && (value as number) <= max

  const errors: FormErrors = {
    title: isVisible(title) ? tooLong(title, maxText) : 'Enter a title.',
    author: isVisible(author) ? tooLong(author, maxText) : 'Enter an author.',
    isbn: isbnText && !isbn ? 'This is no valid ISBN. Check the digits.' : undefined,
    pages: pages === null || isNumber(pages, 1, maxPages) ? undefined : `Use a number from 1 to ${maxPages}.`,
    comment: tooLong(comment, maxComment),
  }
  const isGoogleIdOrNull = googleId === null || isGoogleId(googleId)
  const isRating = rating === null || isNumber(rating, 1, 5)
  if (!isGoogleIdOrNull || !isRating || typeof owned !== 'boolean' || !isNumber(timesRead, 0, maxTimesRead)) {
    // The form never sends this.
    return { errors: { ...errors, form: 'This request is not valid.' } }
  }
  if (Object.values(errors).some(Boolean)) return { errors }
  return { errors, book: { title, author, isbn, pages, googleId, owned, timesRead, rating, comment } }
}
