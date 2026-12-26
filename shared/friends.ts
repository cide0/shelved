// What the backend and the browser tell each other about friends and notifications.
import type { User } from './accounts.ts'

/** What users see of each other. */
export type Person = Pick<User, 'id' | 'username' | 'picture'>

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
