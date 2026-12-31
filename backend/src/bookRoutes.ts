import { Router } from 'express'
import type { FormErrors } from '../../shared/accounts.ts'
import { isBookmark } from '../../shared/bookmarks.ts'
import {
  lentText,
  maxComment,
  maxPages,
  maxText,
  maxTimesRead,
  maxTopBooks,
  readings,
  readIsbn,
  shelfFull,
  type BookDetails,
  type BookForm,
  type DetailsForm,
  type MovedBook,
  type Opinion,
  type OwnBooks,
  type OwnDetails,
  type PageForm,
  type ProgressForm,
  type Reading,
} from '../../shared/books.ts'
import { bayAt, bayWith, type Pose } from '../../shared/shelf.ts'
import { cleanLines, isVisible } from '../../shared/text.ts'
import {
  addBook,
  changeBook,
  changeCover,
  changeOpinion,
  changeProgress,
  deleteBook,
  findBook,
  findReadable,
  listBooks,
  moveBooks,
  type PageChange,
} from './books.ts'
import { noBookmark } from './bookmarkRoutes.ts'
import { findCover, findCovers } from './covers.ts'
import type { Database } from './database.ts'
import { zoneOrUtc } from './days.ts'
import { findAtGoogle } from './editions.ts'
import { findOwnShelf } from './furnishing.ts'
import { isGoogleId } from './google.ts'
import { cleanText } from './library.ts'
import { searchBooks } from './search.ts'
import { listTopBooks, saveTopBooks } from './topBooks.ts'

export const notFound: { errors: FormErrors } = { errors: { form: 'This book is no longer on your shelf.' } }
/** The same for books that don't exist and for those that the user may not see. */
export const notThere: { errors: FormErrors } = { errors: { form: 'This book is no longer there.' } }

export const textOf = (value: unknown) => (typeof value === 'string' ? value : '')

/** Everything below /api/books. */
export function bookRoutes(db: Database): Router {
  const router = Router()

  router.get('/', async (_request, response) => {
    const { id } = response.locals.user!
    const [books, shelf, topBooks] = await Promise.all([listBooks(db, id, id), findOwnShelf(db, id), listTopBooks(db, id)])
    response.json({ books, shelf, topBooks } satisfies OwnBooks)
  })

  router.post('/', async (request, response) => {
    const { errors, book } = readForm(request.body ?? {})
    if (!book) return void response.status(400).json({ errors })
    const unboxed: unknown = request.body.cover ?? null
    if (!isIdOrNull(unboxed)) return void response.status(400).json({ errors: { form: notValid } })
    const cover = await findCover(book.isbn, book.googleId)
    const added = await addBook(db, response.locals.user!.id, book, zoneOrUtc(request.body.zone), cover, unboxed)
    if (added) return void response.status(201).json(added)
    response.status(409).json({ errors: { form: shelfFull } satisfies FormErrors })
  })

  // One moved book can move many others, so their places arrive together.
  router.put('/poses', async (request, response) => {
    const { id } = response.locals.user!
    const moved = readMovedBooks(request.body)
    if (!moved || !(await moveBooks(db, id, moved))) return void response.status(400).json({ errors: { form: notValid } })
    response.sendStatus(204)
  })

  // All of the favorite books in their order, whatever has changed.
  router.put('/top', async (request, response) => {
    const ids: unknown = request.body
    const isList = Array.isArray(ids) && ids.length <= maxTopBooks && ids.every(isId) && new Set(ids).size === ids.length
    if (!isList) return void response.status(400).json({ errors: { form: notValid } })
    if (await saveTopBooks(db, response.locals.user!.id, ids)) return void response.sendStatus(204)
    const form = 'One of these books is no longer on your shelf. Reload the page to see what is there.'
    response.status(409).json({ errors: { form } satisfies FormErrors })
  })

  // Only for the owner. To everybody else, also to the borrower, it is as if there was no such book.
  router.put('/:id', async (request, response) => {
    const owner = response.locals.user!.id
    const id = readId(request.params.id)
    const old = id && (await findBook(db, owner, id))
    if (!old) return void response.status(404).json(notFound)
    const { errors, book } = readForm(request.body ?? {})
    if (!book) return void response.status(400).json({ errors })
    const isSame = book.isbn === old.isbn
    // With the ISBN of another book, it is no longer the book at Google.
    const googleId = isSame || !book.isbn || !old.isbn ? old.googleId : null
    const cover = isSame ? undefined : ((await findCover(book.isbn, googleId)) ?? null)
    const changed = await changeBook(db, owner, old.id, { ...book, googleId }, zoneOrUtc(request.body.zone), cover)
    if (!changed) return void response.status(404).json(notFound)
    if (!('lentTo' in changed)) return void response.json(changed)
    const owned = lentText(changed.lentTo.username, 'change this')
    response.status(409).json({ errors: { owned } satisfies FormErrors })
  })

  // All that a borrower can change about a book.
  router.put('/:id/opinion', async (request, response) => {
    const id = readId(request.params.id)
    const { errors, opinion } = readOpinion(request.body ?? {}, await findPages(id, response.locals.user!.id))
    if (!opinion) return void response.status(400).json({ errors })
    const changed = id && (await changeOpinion(db, response.locals.user!.id, id, opinion, zoneOrUtc(request.body.zone)))
    if (changed) return void response.json(changed)
    response.status(404).json(notFound)
  })

  // The page or the bookmark of a book that the user is reading, whether it is their own or a borrowed one.
  router.put('/:id/progress', async (request, response) => {
    const user = response.locals.user!.id
    const id = readId(request.params.id)
    const { bookmark, isStart, zone, ...form }: Unknown<ProgressForm> & { zone?: unknown } = request.body ?? {}
    if (bookmark !== undefined && !isBookmark(bookmark)) return void response.status(400).json(noBookmark)
    const { page, wrong } = readPage(form, await findPages(id, user))
    if (wrong) return void response.status(400).json({ errors: { page: wrong } satisfies FormErrors })
    const change = { page, bookmark, isStart: isStart === true }
    const changed = id ? await changeProgress(db, user, id, change, zoneOrUtc(zone)) : 'gone'
    if (changed === 'gone') return void response.status(404).json(notFound)
    if (changed === 'no bookmark') return void response.status(400).json(noBookmark)
    if (typeof changed !== 'string') return void response.json(changed)
    response.status(409).json({ errors: { form: 'You are no longer reading this book.' } satisfies FormErrors })
  })

  /** How many pages a book has that the user can read, as far as that is known. */
  const findPages = async (id: number | undefined, user: number) =>
    (id && (await findReadable(db, user, id))?.pages) || null

  // An unboxed or own cover, or null for the original one.
  router.put('/:id/cover', async (request, response) => {
    const cover: unknown = request.body?.cover
    if (!isIdOrNull(cover)) return void response.status(400).json({ errors: { form: notValid } })
    const id = readId(request.params.id)
    const changed = id && (await changeCover(db, response.locals.user!.id, id, cover))
    if (changed) return void response.json(changed)
    response.status(404).json({ errors: { form: 'This book or cover is no longer there.' } satisfies FormErrors })
  })

  router.delete('/:id', async (request, response) => {
    const id = readId(request.params.id)
    const result = id && (await deleteBook(db, response.locals.user!.id, id))
    if (!result) return void response.status(404).json(notFound)
    if (result === true) return void response.sendStatus(204)
    const form = lentText(result.lentTo.username, 'delete it')
    response.status(409).json({ errors: { form } satisfies FormErrors })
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
    response.json(await findCovers([...new Set(isbns)]))
  })

  // The cover that the book gets when it is added.
  router.get('/cover', async (request, response) => {
    const { isbn, googleId } = request.query
    const cover = await findCover(readIsbn(textOf(isbn)) ?? null, isGoogleId(googleId) ? googleId : null)
    response.json(cover ? { url: cover.url, googleId: cover.googleId } : null)
  })

  // The browser asks for it when a book is taken off the shelf. Without an answer from Google, all of it is null.
  router.get('/:id/google', async (request, response) => {
    const id = readId(request.params.id)
    const book = id && (await findReadable(db, response.locals.user!.id, id))
    if (book) return void response.json(await findAtGoogle(book))
    response.status(404).json(notThere)
  })

  return router
}

export type Unknown<Fields> = { [Field in keyof Fields]?: unknown }

const isBetween = (value: unknown, min: number, max: number): value is number =>
  Number.isFinite(value) && (value as number) >= min && (value as number) <= max

/** Whether it is in a compartment, and not in a post or a board. */
function isInBay({ x, y }: Unknown<Pose>): boolean {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return false
  const { left, right, ceiling, board } = bayWith(bayAt({ x: x as number, y: y as number }))
  return isBetween(x, left, right) && isBetween(y, ceiling, board)
}

// The largest number that an id can have in the database.
export const isId = (id: unknown): id is number => Number.isInteger(id) && isBetween(id, 1, 2 ** 31 - 1)

const isIdOrNull = (id: unknown): id is number | null => id === null || isId(id)

export const readId = (text: string): number | undefined => {
  const id = /^\d{1,10}$/.test(text) ? Number(text) : 0
  return isId(id) ? id : undefined
}

/** Returns nothing if anything is wrong with one of them. Whether they are on the shelf is checked later. */
function readMovedBooks(list: unknown): MovedBook[] | undefined {
  if (!Array.isArray(list)) return
  const moved: MovedBook[] = []
  for (const entry of list) {
    const { id, x, y, angle }: Unknown<MovedBook> = entry ?? {}
    if (!isId(id) || !isInBay({ x, y }) || !isBetween(angle, -180, 180)) return
    moved.push({ id, x: x as number, y: y as number, angle })
  }
  return moved
}

// The forms never send this.
export const notValid = 'This request is not valid.'
const tooLong = (text: string, max: number) => (text.length > max ? `Use at most ${max} characters.` : undefined)
const hasErrors = (errors: FormErrors) => Object.values(errors).some(Boolean)
const isNumber = (value: unknown, min: number, max: number): value is number =>
  Number.isInteger(value) && (value as number) >= min && (value as number) <= max

/** Only takes over the fields that say what the book is, whatever else a browser sends. */
export function readDetails(form: Unknown<DetailsForm>): { errors: FormErrors; details?: BookDetails } {
  const title = cleanText(textOf(form.title))
  const author = cleanText(textOf(form.author))
  const isbnText = textOf(form.isbn).trim()
  const isbn = readIsbn(isbnText) ?? null
  const pagesText = textOf(form.pages).trim()
  const pages = pagesText ? (/^\d{1,4}$/.test(pagesText) ? Number(pagesText) : NaN) : null
  const { googleId = null } = form
  const isGoogleIdOrNull = googleId === null || isGoogleId(googleId)

  const errors: FormErrors = {
    title: isVisible(title) ? tooLong(title, maxText) : 'Enter a title.',
    author: isVisible(author) ? tooLong(author, maxText) : 'Enter an author.',
    isbn: isbnText && !isbn ? 'This is no valid ISBN. Check the digits.' : undefined,
    pages: pages === null || isNumber(pages, 1, maxPages) ? undefined : `Use a number from 1 to ${maxPages}.`,
    form: isGoogleIdOrNull ? undefined : notValid,
  }
  if (!isGoogleIdOrNull || hasErrors(errors)) return { errors }
  return { errors, details: { title, author, isbn, pages, googleId } }
}

/** The same for a book on the shelf, with what the user says about it. */
function readForm(form: Unknown<BookForm>): { errors: FormErrors; book?: BookDetails & OwnDetails & PageChange } {
  const { errors: wrongDetails, details } = readDetails(form)
  const { errors: wrongOpinion, opinion } = readOpinion(form, details?.pages ?? null)
  const errors = { ...wrongDetails, ...wrongOpinion }
  const { owned } = form
  if (typeof owned !== 'boolean') return { errors: { ...errors, form: notValid } }
  if (!details || !opinion) return { errors }
  return { errors, book: { ...details, owned, ...opinion } }
}

const isReadingOrNull = (value: unknown): value is Reading | null =>
  value === null || readings.some((reading) => reading === value)

/** The page that somebody is on in a book with so many pages. An empty field means the start of the book. */
function readPage(form: Unknown<PageForm>, pages: number | null): PageChange & { wrong?: string } {
  if (form.page === undefined) return {}
  const text = textOf(form.page).trim() || '0'
  const page = /^\d{1,4}$/.test(text) ? Number(text) : NaN
  if (isNumber(page, 0, pages ?? maxPages)) return { page }
  return { wrong: `Use a number from 0 to ${pages ?? maxPages}.` }
}

/** Only what a user can say about every book on their shelf. Wants to know how many pages the book has. */
function readOpinion(
  form: Unknown<Opinion & PageForm>,
  pages: number | null,
): { errors: FormErrors; opinion?: Opinion & PageChange } {
  const comment = cleanLines(textOf(form.comment))
  const wrongComment = tooLong(comment, maxComment)
  // The field is only there while the user is reading the book.
  const { page, wrong: wrongPage } = form.reading === 'now' ? readPage(form, pages) : {}
  const errors: FormErrors = { ...(wrongComment && { comment: wrongComment }), ...(wrongPage && { page: wrongPage }) }
  const { reading = null, timesRead, rating = null } = form
  const isRating = rating === null || (typeof rating === 'number' && isNumber(rating * 2, 1, 10))
  if (!isReadingOrNull(reading) || !isRating || !isNumber(timesRead, 0, maxTimesRead)) return { errors: { ...errors, form: notValid } }
  if (reading === 'wanted' && timesRead > 0) return { errors: { ...errors, form: notValid } }
  if (hasErrors(errors)) return { errors }
  return { errors, opinion: { reading, timesRead, rating, comment, ...(page !== undefined && { page }) } }
}
