import { ref, shallowRef } from 'vue'
import { shelfFull, type Book, type Loan } from '../../shared/books.ts'
import type { Borrowing } from '../../shared/friends.ts'
import { earning } from './coins.ts'
import { timeZone } from './device.ts'
import { call, json, user } from './session.ts'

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

/** Counts up when a book was lent or given back, or may have been by somebody else. The open shelf then loads its books again. */
export const loanNews = ref(0)
/** The same when it happened somewhere else, while the user may be busy. The shelf then waits for the right moment. */
export const distantLoanNews = ref(0)

export const answerBorrowRequest = (request: number, isLent: boolean) =>
  isLent
    ? earning(call(`/borrowing/requests/${request}/accept`, { method: 'POST' }, () => loanNews.value++))
    : call(`/borrowing/requests/${request}`, { method: 'DELETE' })

/**
 * Hands over the book as it is on the user's own shelf from then on. That of the borrower has another id. When this
 * happens on the shelf of a friend, it needs their id.
 */
export const giveBack = ({ id, loan }: Book, use: (book: Book) => void, friend?: number) => {
  const borrower = loan?.kind === 'lent' ? loan.person?.id : (friend ?? user.value?.id)
  return earning(call(`/borrowing/books/${id}/return`, json('POST', { borrower }), use))
}

/** Whether a book that was given back stays on the shelf of the borrower. Keeping it can mean that they have read it. */
export const keepReturned = (id: number, use: (book: Book) => void) =>
  earning(call(`/borrowing/returned/${id}`, json('PUT', { zone: timeZone() }), use))
export const removeReturned = (id: number, use: () => void) =>
  call(`/borrowing/returned/${id}`, { method: 'DELETE' }, use)

export const loanText = ({ kind, person }: Loan): string =>
  kind === 'lent'
    ? person ? `Lent to ${person.username}` : 'Lent out'
    : person ? `Borrowed from ${person.username}` : 'Borrowed'
