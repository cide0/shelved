import { ref, shallowRef } from 'vue'
import type { FormErrors } from '../../shared/accounts.ts'
import type { Book, OwnDetails, Reading } from '../../shared/books.ts'
import { deleteBook, editBook, saveOpinion } from './books.ts'
import { giveBack, loanNews, type BorrowingHere } from './borrowing.ts'
import { user } from './session.ts'

const ownOf = ({ owned, reading, timesRead, rating, comment }: Book): OwnDetails => ({
  owned,
  reading,
  timesRead,
  rating,
  comment,
})

/**
 * What can be done with a book in the list without opening it, from its menu or by dragging its row. What the user says
 * about their own books is shown at once and saved after that. All actions return what went wrong, which is also in
 * `errors` until the next try.
 */
export function useBookActions(shelf: {
  /** The id of the friend whose shelf it is, or nothing on the own one. */
  friend?: number
  borrowing: BorrowingHere
  /** The book as the shelf shows it right now. */
  find: (id: number) => Book | undefined
  show: (book: Book) => void
  /** A book is gone for good. */
  remove: (id: number) => void
}) {
  const { friend, borrowing } = shelf
  /** What went wrong last, by the id of the book. */
  const errors = ref<Record<number, string>>({})
  /** The user's own copy of a book that was just given back here, until they have said whether they keep it. */
  const returned = shallowRef<Book>()

  const forget = (id: number) => void delete errors.value[id]
  function note(id: number, found: FormErrors | undefined) {
    if (found) errors.value[id] = Object.values(found)[0]!
    return found
  }

  /** What the user wants last for each book that is being saved. */
  const wanted = new Map<number, OwnDetails>()
  const savings = new Map<number, Promise<FormErrors | undefined>>()

  function send(book: Book, { owned, ...opinion }: OwnDetails, use: (book: Book) => void) {
    if (book.loan?.kind === 'borrowed') return saveOpinion(book.id, opinion, use)
    const { title, author, isbn, pages, googleId } = book
    const details = { title, author, isbn: isbn ?? '', pages: pages ? String(pages) : '', googleId }
    return editBook(book.id, { ...details, ...opinion, owned }, use)
  }

  /** One request follows the other, always with everything that the user wants by then. */
  async function save(id: number, saved: OwnDetails) {
    while (true) {
      const book = shelf.find(id)
      const own = wanted.get(id)!
      // It was deleted or given back in the meantime.
      if (!book) return
      let answer: Book | undefined
      const found = await send(book, own, (changed) => (answer = changed))
      const latest = wanted.get(id)!
      if (found) {
        const now = shelf.find(id)
        if (now) shelf.show({ ...now, ...saved })
        // The owner may have marked it as given back in the meantime.
        if (book.loan) loanNews.value++
        return note(id, found)
      }
      saved = own
      shelf.show({ ...answer!, ...(latest !== own && latest) })
      if (latest === own) return
    }
  }

  function change({ id }: Book, decide: (own: OwnDetails) => Partial<OwnDetails>): Promise<FormErrors | undefined> {
    const book = shelf.find(id)
    if (!book) return Promise.resolve(undefined)
    forget(id)
    const before = wanted.get(id) ?? ownOf(book)
    const own = { ...before, ...decide(before) }
    wanted.set(id, own)
    shelf.show({ ...book, ...own })
    let saving = savings.get(id)
    if (!saving) {
      saving = save(id, before).finally(() => {
        wanted.delete(id)
        savings.delete(id)
      })
      savings.set(id, saving)
    }
    return saving
  }

  /** The books of a friend about which something is on its way. */
  const asking = new Set<number>()
  async function once({ id }: Book, action: () => Promise<FormErrors | undefined>) {
    if (asking.has(id)) return
    asking.add(id)
    forget(id)
    const found = await action()
    asking.delete(id)
    return note(id, found)
  }

  const isFree = ({ id }: Book) => borrowing.isAvailable(id)
  const isAsked = (book: Book) => isFree(book) && borrowing.isAsked(book.id)

  return {
    errors,
    forget,

    // On the own shelf.

    /** After giving a book back, the user first says whether it stays. Until then, nothing about it can be changed. */
    canChange: (book: Book) => friend === undefined && !book.returnedFrom,
    /** A lent book stays the user's own, and a borrowed one is somebody else's. */
    canChangeOwned: (book: Book) => !book.loan,
    setOwned: (book: Book, owned: boolean) => change(book, () => ({ owned })),
    /** Nobody wants to read a book that they have already read. */
    canWant: (book: Book) => book.timesRead === 0,
    setReading: (book: Book, reading: Reading | null) => change(book, () => ({ reading })),
    /** Whoever has just read a book no longer reads it, and no longer wants to. */
    setTimesRead: (book: Book, timesRead: number) =>
      change(book, (own) => ({ timesRead, ...(timesRead > own.timesRead && { reading: null }) })),
    setRating: (book: Book, rating: number | null, comment: string) => change(book, () => ({ rating, comment })),
    /** Somebody else has a lent book, or it belongs to them. */
    canDelete: (book: Book) => !book.loan,
    remove: (book: Book) =>
      once(book, async () => {
        // What was changed just before still arrives, and not after the book is gone.
        await savings.get(book.id)
        const found = await deleteBook(book.id)
        if (!found) shelf.remove(book.id)
        return found
      }),

    // On the shelf of a friend.

    /** Whether it can be borrowed at all. */
    isFree,
    isAsked,
    /** A full shelf only stops new requests. */
    canAsk: (book: Book) => isFree(book) && !isAsked(book) && !borrowing.isShelfFull(),
    ask: (book: Book, isAsking: boolean) => once(book, () => borrowing.ask(book.id, isAsking)),
    /** Whether the user has this book, or it is their own one that the friend has. */
    canGiveBack: ({ loan }: Book) => friend !== undefined && loan?.person !== undefined && loan.person.id === user.value?.id,
    /** If the user had it, the copy that they get is in `returned` afterwards. The list then opens the menu with the question. */
    giveBack: (book: Book) =>
      once(book, async () => {
        const found = await giveBack(book, (own) => own.returnedFrom && (returned.value = own), friend)
        // The books here are out of date now, or already were.
        loanNews.value++
        return found
      }),
    returned,
  }
}

export type BookActions = ReturnType<typeof useBookActions>
