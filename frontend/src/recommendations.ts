import { reactive, shallowRef, type InjectionKey, type ShallowRef } from 'vue'
import type { ForYou, FromFriends, Genre, Suggestion, SuggestionDetails } from '../../shared/recommendations.ts'
import { patient } from './books.ts'
import { useSending } from './sending.ts'
import { call, user } from './session.ts'
import { addWish } from './wishes.ts'

export const loadForYou = (use: (found: ForYou) => void) => call('/recommendations/for-you', { signal: patient() }, use)

export const loadFromFriends = (use: (found: FromFriends) => void) => call('/recommendations/friends', undefined, use)

/** Hands over what is needed to show a book from close up. */
export const loadDetails = ({ title, author, isbn, googleId }: Suggestion, use: (details: SuggestionDetails) => void) => {
  const about = new URLSearchParams({ title, author, ...(isbn && { isbn }), ...(googleId && { googleId }) })
  return call(`/recommendations/details?${about}`, { signal: patient() }, use)
}

/** The books of a genre, which are there once they have been loaded. */
export function createGenre(genre: Genre) {
  const books = shallowRef<Suggestion[]>()
  const use = (found: { books: Suggestion[] }) => (books.value = found.books)
  const loading = reactive(useSending(() => call(`/recommendations/genres/${genre}`, { signal: patient() }, use)))
  return { books, loading }
}

const createWish = ({ title, author, isbn, pages, googleId }: Suggestion) =>
  reactive(
    useSending(() => addWish({ title, author, isbn: isbn ?? '', pages: String(pages ?? ''), googleId }, () => {})),
  )
const wishes = new Map<string, ReturnType<typeof createWish>>()

/**
 * Puts a recommended book on the wishlist. The same book can be in several sections, and it or the whole window can be
 * closed and opened again before the answer is here. So there is only one of these for each book, and it can't be added
 * twice. It is `done` once the book is on the wishlist.
 */
export function wishOf(book: Suggestion) {
  const name = JSON.stringify([user.value?.id, book.title, book.author]).toLowerCase()
  if (!wishes.has(name)) wishes.set(name, createWish(book))
  return wishes.get(name)!
}

/** When the books are loaded again, only those matter that are still being added, as they can be among them. */
export function forgetWishes() {
  for (const [name, { sending }] of wishes) if (!sending) wishes.delete(name)
}

/** The books of friends that the user has asked for since the window was opened. */
export const askedKey: InjectionKey<Set<Suggestion>> = Symbol('asked')

/** The one that was clicked last, until it is closed. If another one is still loading by then, it doesn't open any more. */
export const clickedKey: InjectionKey<ShallowRef<Suggestion | undefined>> = Symbol('clicked')
