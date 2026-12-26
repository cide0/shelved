// What the backend and the browser tell each other about friends and notifications.
import type { User } from './accounts.ts'
import type { Book } from './books.ts'

/** What users see of each other. */
export type Person = Pick<User, 'id' | 'username' | 'picture'>

const { compare } = new Intl.Collator('en')
/** From A to Z. */
export const byName = (a: Person, b: Person): number => compare(a.username, b.username)

/** What somebody thinks of a book. */
export interface Rating {
  person: Person
  /** 1 to 5. */
  stars: number
}

/** The shelf of a friend. */
export interface VisitedShelf {
  owner: Person
  books: Book[]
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

export type NotificationKind = 'friend_request' | 'friend_accepted'

export interface AppNotification {
  id: number
  kind: NotificationKind
  /** The one who asked or accepted. */
  person: Person
  isNew: boolean
}
