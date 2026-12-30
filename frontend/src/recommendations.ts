import { computed, reactive, ref, shallowRef, type InjectionKey, type ShallowRef } from 'vue'
import type { BookDetails } from '../../shared/books.ts'
import type { ForYou, FromFriends, Suggestion, SuggestionDetails } from '../../shared/recommendations.ts'
import type { Wish } from '../../shared/wishes.ts'
import { patient } from './books.ts'
import { useSending } from './sending.ts'
import { call, user } from './session.ts'
import { addWish, deleteWish, loadOwnWishes } from './wishes.ts'

export const loadForYou = (use: (found: ForYou) => void) => call('/recommendations/for-you', { signal: patient() }, use)

export const loadFromFriends = (use: (found: FromFriends) => void) => call('/recommendations/friends', undefined, use)

/** Hands over what is needed to show a book from close up. */
export const loadDetails = ({ title, author, isbn, googleId }: Suggestion, use: (details: SuggestionDetails) => void) => {
  const about = new URLSearchParams({ title, author, ...(isbn && { isbn }), ...(googleId && { googleId }) })
  return call(`/recommendations/details?${about}`, { signal: patient() }, use)
}

/** A book on the wishlist of a friend, which is shown like a recommended one. */
export const suggestionOf = ({ title, author, pages, googleId, coverUrl, thalia }: Wish): Suggestion => ({
  title,
  author,
  pages,
  googleId,
  coverUrl,
  // Friends only get it as a part of the automatic link. Without it, many books would lose their cover on the own wishlist.
  isbn: /EAN(97[89]\d{10})$/.exec(thalia)?.[1] ?? null,
  coverSize: null,
  colors: null,
  rating: null,
})

/** The books of a genre or with a mood, which are there once they have been loaded. */
export function createPopular(kind: 'genres' | 'moods', name: string) {
  const books = shallowRef<Suggestion[]>()
  const use = (found: { books: Suggestion[] }) => (books.value = found.books)
  const loading = reactive(useSending(() => call(`/recommendations/${kind}/${name}`, { signal: patient() }, use)))
  return { books, loading }
}

/** Puts a book on the wishlist, or takes it off again. */
function createWish({ title, author, isbn, pages, googleId }: BookDetails) {
  const form = { title, author, isbn: isbn ?? '', pages: String(pages ?? ''), googleId }
  /** Only while it is on the wishlist. */
  const id = ref<number>()
  let isChanged = false
  const { sending, errors, send } = useSending(async () => {
    isChanged = true
    if (id.value === undefined) return addWish(form, (wish) => (id.value = wish.id))
    const errors = await deleteWish(id.value)
    if (!errors) id.value = undefined
    return errors
  })
  /** For a book that was already there, unless the user has clicked since. */
  const found = (known: number) => {
    if (!isChanged) id.value = known
  }
  return reactive({ sending, errors, send, found, isAdded: computed(() => id.value !== undefined) })
}
const wishes = new Map<string, ReturnType<typeof createWish>>()

/**
 * For a recommended book, or one on the wishlist of a friend. The same book can be in several sections, and it or the
 * whole window can be closed and opened again before the answer is here. So there is only one of these for each book, and
 * it can't be added twice.
 */
export function wishOf(book: BookDetails) {
  const name = JSON.stringify([user.value?.id, book.title, book.author]).toLowerCase()
  if (!wishes.has(name)) wishes.set(name, createWish(book))
  return wishes.get(name)!
}

/** When the books are loaded again, only those matter that are still being added, as they can be among them. */
export function forgetWishes() {
  for (const [name, { sending }] of wishes) if (!sending) wishes.delete(name)
}

/** Recommended books are never on the wishlist yet, but those that a friend wants can be, also as another edition. */
export const findOwnWishes = () => loadOwnWishes((own) => own.forEach((wish) => wishOf(wish).found(wish.id)))

/** The books of friends that the user has asked for since the window was opened. */
export const askedKey: InjectionKey<Set<Suggestion>> = Symbol('asked')

/** The one that was clicked last, until it is closed. If another one is still loading by then, it doesn't open any more. */
export const clickedKey: InjectionKey<ShallowRef<Suggestion | undefined>> = Symbol('clicked')
