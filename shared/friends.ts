// What the backend and the browser tell each other about friends and notifications.
import type { User } from './accounts.ts'
import type { Book } from './books.ts'
import type { FurnishedShelf } from './shelf.ts'

/** What users see of each other. */
export type Person = Pick<User, 'id' | 'username' | 'picture'>

const { compare } = new Intl.Collator('en')
/** From A to Z. */
export const byName = (a: Person, b: Person): number => compare(a.username, b.username)

/** What somebody thinks of a book. */
export interface Rating {
  person: Person
  /** 0.5 to 5, in halves. */
  stars: number
}

/** The shelf of a friend. */
export interface VisitedShelf {
  owner: Person
  books: Book[]
  shelf: FurnishedShelf
  /** The ids of the owner's favorite books, the best one first. */
  topBooks: number[]
  borrowing: Borrowing
}

/** What the visitor of a shelf can borrow there. It never says who else has asked for a book or has it. */
export interface Borrowing {
  /** The ids of the books that can be requested right now. */
  available: number[]
  /** The ids of those that the visitor has already asked for. */
  asked: number[]
  /** Whether the visitor's own shelf is full, so that they can't ask for more. */
  isShelfFull: boolean
}

export interface Friends {
  /** The user's own friend code, like "K7M4-2QXP". */
  code: string
  /** From A to Z. */
  friends: Person[]
}

/** What happened after a friend code was entered. */
export interface Asked {
  username: string
  /** The other one had already asked, so both are friends now. */
  areFriends: boolean
}

export type NotificationKind =
  | 'friend_request'
  | 'friend_accepted'
  | 'borrow_request'
  | 'borrow_accepted'
  | 'borrow_declined'
  /** Somebody else got the book. */
  | 'borrow_missed'
  /** The borrower gave the book back. */
  | 'book_returned'
  /** The owner marked it as given back. */
  | 'book_marked_returned'
  /** These two are about nobody, as the account of the other one is gone. */
  | 'borrower_deleted'
  | 'owner_deleted'
  | 'quote_off_invite'
  | 'quote_off_declined'
  /** Nobody answered the invitation in time. */
  | 'quote_off_expired'
  | 'quote_off_finished'

/** After these, the user's own shelf has other books, or others can be requested on the one of a friend. */
export const loanKinds: NotificationKind[] = [
  'borrow_accepted',
  'borrow_declined',
  'borrow_missed',
  'book_returned',
  'book_marked_returned',
  'borrower_deleted',
  'owner_deleted',
]

/** What an open page is told right away. After "loans", the books on its shelf may be different too. */
export type News = 'news' | 'loans'

export interface NewCount {
  /** How many notifications the user has not seen yet. */
  count: number
  /** The id of the latest one in `loanKinds`, or 0. With a higher one, the page has missed something about loans. */
  latestLoan: number
}

export interface AppNotification {
  id: number
  kind: NotificationKind
  /** The one who asked, answered or gave a book back. Null if their account is gone. */
  person: Person | null
  /** Only when it is about a book. */
  bookTitle: string | null
  /** The id of a request to borrow a book, as long as it is open. */
  borrowRequest: number | null
  /** Only when it is about a quote off. The scores are only there when it is finished. */
  quoteOff: { id: number; own: number | null; theirs: number | null } | null
  isNew: boolean
}
