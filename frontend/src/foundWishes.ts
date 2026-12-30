import { ref } from 'vue'
import type { FormErrors } from '../../shared/accounts.ts'
import type { FoundBook } from '../../shared/books.ts'
import type { SwipeAction } from './components/SwipeRow.vue'
import { addWish, deleteWish, loadOwnWishes } from './wishes.ts'

/** Also in the label of a book that is on the wishlist. */
export const gift =
  'M4 7.5h16a1 1 0 0 1 1 1V11a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8.5a1 1 0 0 1 1-1zM5 12v8.5h14V12M12 7.5v13M12 7.5C10.5 2.5 5.5 2.5 6.7 7.5M12 7.5c1.5-5 6.5-5 5.3 0'
const trash = 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13M10.25 11v5M13.75 11v5'

/** Exactly what the backend compares, so that every edition is a book of its own. */
const keyOf = ({ title, author, isbn }: Pick<FoundBook, 'title' | 'author' | 'isbn'>) => JSON.stringify([title, author, isbn])

/**
 * Which of the books that a search has found are on the user's wishlist. Changes are shown at once and saved after that,
 * also when the window is closed in the meantime.
 */
export function useFoundWishes() {
  /** The books that are on the wishlist for the user. */
  const wished = ref(new Set<string>())
  /** The ids of those that the backend has there. */
  const ids = new Map<string, number>()
  const errors = ref(new Map<string, string>())
  const savings = new Map<string, Promise<void>>()
  /** What was on the wishlist before only matters for books that the user has not changed since. */
  const changed = new Set<string>()

  let isLoaded = false
  /** Only asks the backend the first time. Without an answer, a book that is already there can still not be added twice. */
  async function load() {
    if (isLoaded) return
    isLoaded = true
    const found = await loadOwnWishes((list) => {
      for (const wish of list) {
        const key = keyOf(wish)
        if (changed.has(key)) continue
        ids.set(key, wish.id)
        wished.value.add(key)
      }
    })
    if (found) isLoaded = false
  }

  async function remove(key: string): Promise<FormErrors | undefined> {
    const id = ids.get(key)!
    const found = await deleteWish(id)
    let isGone = !found
    // It may already have been removed in another window.
    if (found) await loadOwnWishes((list) => (isGone = list.every((wish) => wish.id !== id)))
    if (!isGone) return found
    ids.delete(key)
  }

  /** One request follows the other, until the backend has what the user wants by then. */
  async function save(key: string, { title, author, isbn, pages, googleId }: FoundBook) {
    const form = { title, author, isbn: isbn ?? '', pages: String(pages ?? ''), googleId }
    while (wished.value.has(key) !== ids.has(key)) {
      const found = ids.has(key) ? await remove(key) : await addWish(form, ({ id }) => ids.set(key, id))
      // After a mistake, everything is as before. If the user has already gone back to that, they need no text about it.
      if (!found || wished.value.has(key) === ids.has(key)) continue
      if (ids.has(key)) wished.value.add(key)
      else wished.value.delete(key)
      errors.value.set(key, Object.values(found)[0]!)
    }
  }

  function change(book: FoundBook, isWished: boolean) {
    const key = keyOf(book)
    changed.add(key)
    errors.value.delete(key)
    if (isWished) wished.value.add(key)
    else wished.value.delete(key)
    if (!savings.has(key)) savings.set(key, save(key, book).finally(() => savings.delete(key)))
  }

  const has = (book: FoundBook) => wished.value.has(keyOf(book))
  return {
    load,
    has,
    /** What went wrong last with this book. */
    errorOf: (book: FoundBook) => errors.value.get(keyOf(book)),
    forgetErrors: () => errors.value.clear(),
    /** What dragging the row of a book does. A direction that would change nothing is missing. */
    swipes: (book: FoundBook): { left?: SwipeAction; right?: SwipeAction } =>
      has(book)
        ? { left: { text: 'Remove', icon: trash, color: 'danger', run: () => change(book, false) } }
        : { right: { text: 'Wishlist', icon: gift, color: 'accent', run: () => change(book, true) } },
    /** Waits until everything is saved. */
    settled: () => Promise.all(savings.values()),
  }
}

export type FoundWishes = ReturnType<typeof useFoundWishes>
