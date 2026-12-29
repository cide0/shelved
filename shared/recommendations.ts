// What the backend and the browser tell each other about recommended books.
import type { BookDetails } from './books.ts'

/** A book that the user doesn't have yet. */
export interface Suggestion extends BookDetails {
  coverUrl: string | null
  /** Why it is here, for example "Because you read “Momo”". */
  reason?: string
}

export interface ForYou {
  books: Suggestion[]
  /** Without a book that the user has read, there is nothing to start from. */
  hasRead: boolean
}

export interface FromFriends {
  books: Suggestion[]
  hasFriends: boolean
}

/** The languages in which books are recommended. */
export const bookLanguages = { en: 'English', de: 'German' } as const
export type BookLanguage = keyof typeof bookLanguages

/** The names that these genres have in the addresses of Hardcover, and what the user sees. */
export const genres = {
  fantasy: 'Fantasy',
  'science-fiction': 'Science Fiction',
  romance: 'Romance',
  thriller: 'Thriller',
  mystery: 'Mystery',
  crime: 'Crime',
  horror: 'Horror',
  'historical-fiction': 'Historical Fiction',
  'young-adult': 'Young Adult',
  classics: 'Classics',
  dystopian: 'Dystopian',
  humor: 'Humor',
  biography: 'Biography',
  history: 'History',
  science: 'Science',
  psychology: 'Psychology',
} as const
export type Genre = keyof typeof genres
