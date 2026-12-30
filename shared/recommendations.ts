// What the backend and the browser tell each other about recommended books.
import type { AtGoogle, BookDetails, CoverSize, TextPiece } from './books.ts'

/** A book that the user doesn't have yet. */
export interface Suggestion extends BookDetails {
  coverUrl: string | null
  /** Null without a cover, or when nobody knows it yet. */
  coverSize: CoverSize | null
  /** Those the book gets from its cover, like #7A5BD0. Null without one, or when they are not known in time. */
  colors: { spineColor: string; textColor: string } | null
  /** Why it is here, for example "Because you read “Momo”". */
  reason?: string
  /** What the readers at Hardcover think of it. Null when it is not there or nobody has rated it. */
  rating: ReaderRating | null
  /** The very book on the shelf of a friend, if it is recommended because of them. */
  onShelf?: { owner: number; book: number }
}

export interface ReaderRating {
  /** From 0.5 to 5, with one decimal place. */
  average: number
  /** How many readers have rated it. */
  count: number
}

/** What a recommended book needs to be shown as a closed book. The browser asks for it when the book is opened. */
export interface SuggestionDetails {
  coverUrl: string | null
  coverSize: CoverSize | null
  /** Colors like #7A5BD0. */
  spineColor: string
  textColor: string
  atGoogle: AtGoogle
  /** Only when Google Books has no summary. The address is that of the book at Hardcover. */
  atHardcover: { summary: TextPiece[]; url: string } | null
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

/** The same for moods. The readers there use others too, but far less often. */
export const moods = {
  adventurous: 'Adventurous',
  lighthearted: 'Lighthearted',
  funny: 'Funny',
  hopeful: 'Hopeful',
  relaxing: 'Relaxing',
  inspiring: 'Inspiring',
  emotional: 'Emotional',
  reflective: 'Reflective',
  sad: 'Sad',
  dark: 'Dark',
  mysterious: 'Mysterious',
  tense: 'Tense',
  challenging: 'Challenging',
  informative: 'Informative',
} as const
export type Mood = keyof typeof moods
