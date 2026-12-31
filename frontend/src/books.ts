import { shallowRef } from 'vue'
import { earning } from './coins.ts'
import { timeZone } from './device.ts'
import { json, call } from './session.ts'
import type { Pose } from '../../shared/shelf.ts'
import type { AtGoogle, Book, BookForm, Cover, MovedBook, Opinion, OwnBooks, PageForm, ProgressForm, SearchResult } from '../../shared/books.ts'

/** Books that were added while the user visited a friend. The own shelf shows them as new. */
export const addedOnVisit = shallowRef<Book[]>([])

/** Hands over the books of the user, and how their shelf looks. */
export const loadBooks = (use: (own: OwnBooks) => void) => call('/books', undefined, use)

// The backend may have to wait for several outside services.
export const patient = (signal?: AbortSignal): AbortSignal => {
  const timeout = AbortSignal.timeout(40_000)
  return signal ? AbortSignal.any([signal, timeout]) : timeout
}

export const searchBooks = (text: string, signal: AbortSignal, use: (result: SearchResult) => void) =>
  call(`/books/search?${new URLSearchParams({ q: text })}`, { signal: patient(signal) }, use)

/** Hands over the address of the cover for each ISBN that has one. */
export const loadCovers = (isbns: string[], use: (covers: Record<string, string>) => void) =>
  call(`/books/covers?isbns=${isbns}`, { signal: patient() }, use)

/** Hands over the cover that a book gets when it is added, or null. */
export const loadCover = (isbn: string | null, googleId: string | null, use: (cover: Cover | null) => void) => {
  const search = new URLSearchParams({ ...(isbn && { isbn }), ...(googleId && { googleId }) })
  return call(`/books/cover?${search}`, { signal: patient() }, use)
}

/** Hands over the summary of a book and whether it has a preview, as far as Google Books answers. */
export const loadAtGoogle = (id: number, use: (found: AtGoogle) => void) =>
  call(`/books/${id}/google`, { signal: patient() }, use)

// This also says where the user is, as the day on which they start to read a book is saved.
export const addBook = (form: BookForm, use: (book: Book) => void) =>
  earning(call('/books', { ...json('POST', { ...form, zone: timeZone() }), signal: patient() }, use))

/** Saves all of them or none. It also arrives if the page is closed or reloaded right after a move. */
export const saveMoves = (poses: Map<number, Pose>) => {
  const moved: MovedBook[] = [...poses].map(([id, pose]) => ({ id, ...pose }))
  return call('/books/poses', { ...json('PUT', moved), keepalive: true })
}

// Both also say where the user is, for the days on which they start and finish a book, and as a book that they have read
// counts for the year there.
export const editBook = (id: number, form: BookForm, use: (book: Book) => void) =>
  earning(call(`/books/${id}`, { ...json('PUT', { ...form, zone: timeZone() }), signal: patient() }, use))

/** All that can be changed about a borrowed book. */
export const saveOpinion = (id: number, opinion: Opinion & PageForm, use: (book: Book) => void) =>
  earning(call(`/books/${id}/opinion`, json('PUT', { ...opinion, zone: timeZone() }), use))

/** The page or the bookmark of a book that the user is reading. Enough pages for the goal of the day are paid at once. */
export const saveProgress = (id: number, form: ProgressForm, use: (book: Book) => void) =>
  earning(call(`/books/${id}/progress`, json('PUT', { ...form, zone: timeZone() }), use))

export const deleteBook = (id: number) => call(`/books/${id}`, { method: 'DELETE' })

/** How an ISBN is shown, with its usual hyphen. */
export const isbnText = (isbn: string): string => `ISBN ${isbn.slice(0, 3)}-${isbn.slice(3)}`
