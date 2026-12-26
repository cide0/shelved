import { shallowRef } from 'vue'
import { shelfFull } from '../../shared/books.ts'
import type { Borrowing } from '../../shared/friends.ts'
import { call } from './session.ts'

/** What the user can borrow on the shelf of a friend, and has already asked for. */
export function useBorrowing() {
  const known = shallowRef<Borrowing>({ available: [], asked: [], isShelfFull: false })

  /** Sends a request, or takes it back. Both also count if the button is gone before the answer is here. */
  async function ask(book: number, isAsking: boolean) {
    const errors = await call(`/borrowing/books/${book}`, { method: isAsking ? 'PUT' : 'DELETE' })
    // The shelf has become full in the meantime, which the button shows by itself.
    if (errors?.form === shelfFull) return void (known.value = { ...known.value, isShelfFull: true })
    if (errors) return errors
    const others = known.value.asked.filter((other) => other !== book)
    known.value = { ...known.value, asked: isAsking ? [...others, book] : others }
  }

  return {
    set: (borrowing: Borrowing) => (known.value = borrowing),
    /** Only these books have the button. */
    isAvailable: (book: number) => known.value.available.includes(book),
    isAsked: (book: number) => known.value.asked.includes(book),
    isShelfFull: () => known.value.isShelfFull,
    ask,
  }
}

export type BorrowingHere = ReturnType<typeof useBorrowing>

export const answerBorrowRequest = (request: number, isLent: boolean) =>
  isLent
    ? call(`/borrowing/requests/${request}/accept`, { method: 'POST' })
    : call(`/borrowing/requests/${request}`, { method: 'DELETE' })
