import { reactive, shallowRef, type InjectionKey, type ShallowRef } from 'vue'
import type { ForYou, FromFriends, Genre, Suggestion, SuggestionDetails } from '../../shared/recommendations.ts'
import { patient } from './books.ts'
import { useSending } from './sending.ts'
import { call } from './session.ts'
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

const nameOf = ({ title, author }: Suggestion) => JSON.stringify([title, author]).toLowerCase()

/**
 * Puts recommended books on the wishlist. The same book can be in several sections, and can be closed and opened again
 * before the answer is here, so there is only one of these for each book. It is `done` once the book is on the wishlist.
 */
export function useWishing() {
  const createWish = ({ title, author, isbn, pages, googleId }: Suggestion) =>
    reactive(
      useSending(() => addWish({ title, author, isbn: isbn ?? '', pages: String(pages ?? ''), googleId }, () => {})),
    )
  const wishes = new Map<string, ReturnType<typeof createWish>>()
  return (book: Suggestion) => {
    const name = nameOf(book)
    if (!wishes.has(name)) wishes.set(name, createWish(book))
    return wishes.get(name)!
  }
}
export const wishingKey: InjectionKey<ReturnType<typeof useWishing>> = Symbol('wishing')

/** The one that was clicked last. If another one is still loading by then, it doesn't open any more. */
export const clickedKey: InjectionKey<ShallowRef<Suggestion | undefined>> = Symbol('clicked')
