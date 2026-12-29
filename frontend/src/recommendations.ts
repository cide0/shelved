import { reactive, shallowRef, type InjectionKey } from 'vue'
import type { ForYou, FromFriends, Genre, Suggestion } from '../../shared/recommendations.ts'
import { patient } from './books.ts'
import { useSending } from './sending.ts'
import { call } from './session.ts'

export const loadForYou = (use: (found: ForYou) => void) => call('/recommendations/for-you', { signal: patient() }, use)

export const loadFromFriends = (use: (found: FromFriends) => void) => call('/recommendations/friends', undefined, use)

/** The books of a genre, which are there once they have been loaded. */
export function createGenre(genre: Genre) {
  const books = shallowRef<Suggestion[]>()
  const use = (found: { books: Suggestion[] }) => (books.value = found.books)
  const loading = reactive(useSending(() => call(`/recommendations/genres/${genre}`, { signal: patient() }, use)))
  return { books, loading }
}

/** The books that have been put on the wishlist here, as the same one can be in several sections. */
export const addedKey: InjectionKey<Set<string>> = Symbol('added')
export const nameOf = ({ title, author }: Suggestion) => JSON.stringify([title, author]).toLowerCase()
