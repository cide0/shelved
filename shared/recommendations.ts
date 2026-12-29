// What the backend and the browser tell each other about recommended books.
import type { BookDetails } from './books.ts'

/** A book that the user doesn't have yet. */
export interface Suggestion extends BookDetails {
  coverUrl: string | null
  /** Why it is here, for example "In Jonas’s top 5". */
  reason?: string
}

export interface FromFriends {
  books: Suggestion[]
  hasFriends: boolean
}
