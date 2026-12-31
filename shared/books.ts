// What the backend and the browser tell each other about books.
import type { Bookmark } from './bookmarks.ts'
import type { Person } from './friends.ts'
import type { OwnShelf, Pose, ShelfSize } from './shelf.ts'
import type { BoughtCover } from './shop.ts'

/** What a book is, no matter who has it. */
export interface BookDetails {
  title: string
  /** Several authors are separated by commas. */
  author: string
  /** Always 13 digits without hyphens. */
  isbn: string | null
  pages: number | null
  /** The book at Google Books, if its details or its cover come from there. */
  googleId: string | null
}

export interface FoundBook extends BookDetails {
  year: number | null
  /** Only filled in when the cover is already known. */
  coverUrl: string | null
}

export interface SearchResult {
  books: FoundBook[]
  /** Whether a service could not be asked, so that there may be more books. */
  incomplete: boolean
}

export interface Cover {
  url: string
  /** The book at Google Books, if the cover comes from there. */
  googleId: string | null
}

/** How many pixels the picture of a cover has. */
export interface CoverSize {
  width: number
  height: number
}

/** The heights that a book can have, in the pixels of the shelf, where a compartment is 163 high. */
export const bookHeights = { min: 110, max: 152 }

/**
 * How high a book with this cover is on the shelf. All of them are equally wide from the front, so a slim cover makes a
 * high book, and a square one a low book.
 */
export const heightFor = ({ width, height }: CoverSize): number =>
  Math.min(bookHeights.max, Math.max(bookHeights.min, Math.round((92 * height) / width)))

/** A part of a text in which everything looks the same. A line break is "\n". */
export interface TextPiece {
  text: string
  bold?: boolean
  italic?: boolean
}

/** What Google Books has about a book. The summary and the preview can come from different editions of it. */
export interface AtGoogle {
  summary: TextPiece[] | null
  /** The edition at Google Books that the summary comes from. */
  summaryId: string | null
  /** The edition with preview pages that the app may show. */
  previewId: string | null
}

/** What a book can be for its reader: they are reading it right now, or want to read it for the first time. */
export const readings = ['now', 'wanted'] as const
export type Reading = (typeof readings)[number]

/** What a user can say about every book on their shelf, also about a borrowed one. */
export interface Opinion {
  /** Any number of books can be read or wanted at the same time. A book that was already read can't be wanted. */
  reading: Reading | null
  timesRead: number
  /** 0.5 to 5 stars, in halves. */
  rating: number | null
  comment: string
}

/** Only in the forms: the page as it was typed in, which counts while the book is being read. Without it, it stays. */
export interface PageForm {
  page?: string
}

/** What a user can say about a book of their own. */
export interface OwnDetails extends Opinion {
  owned: boolean
}

/** What a book has when the user says nothing else about it. */
export const noOwnDetails: OwnDetails = { owned: true, reading: null, timesRead: 0, rating: null, comment: '' }

/** The form for adding a book to the wishlist, with the texts as they were typed in. The backend finds the cover. */
export interface DetailsForm {
  title: string
  author: string
  isbn: string
  pages: string
  googleId: string | null
}

/** The same for a book on the shelf. */
export interface BookForm extends DetailsForm, OwnDetails, PageForm {
  /** The id of an unboxed or own cover for a new book. */
  cover?: number | null
}

/** Where a lent book is. It is on two shelves then: lent on the one of its owner, borrowed on the one of the borrower. */
export interface Loan {
  kind: 'lent' | 'borrowed'
  /** Who has it, or whose book it is. Only these two get to know it, and nobody else who sees the book. */
  person?: Person
}

/** A book on a shelf. On the shelf of a borrower, the opinion and the place are theirs. */
export interface Book extends BookDetails, OwnDetails {
  id: number
  coverUrl: string | null
  /** Null without a cover, or as long as nobody has measured it. */
  coverSize: CoverSize | null
  /** Colors like #7A5BD0. */
  spineColor: string
  textColor: string
  /** On the shelf, in its pixels. It fits the original cover, or is random without one. */
  height: number
  /** Null until the browser has found a place for it. */
  pose: Pose | null
  /**
   * The page that its reader is on, which only they get to know. It is kept when they stop reading, and is back at 0 when
   * they have read the book.
   */
  page?: number
  /** Only for friends of the reader, while they are reading: roughly how far they are, from 0 to 1. */
  progress?: number
  /** The one of its reader. Friends only get it while there is one in the book. */
  bookmark?: Bookmark
  /** Only while an unboxed or own cover is on the book. It hides the original one, which stays as it is. */
  cover?: BoughtCover
  /** Only while the book is lent. */
  loan?: Loan
  /**
   * Only after the user has given a borrowed book back, until they have said whether it stays on their shelf: the id
   * it had until then. Nothing in it can be changed so far, and nobody else gets to know this.
   */
  returnedFrom?: number
}

/** The user's own shelf. */
export interface OwnBooks {
  books: Book[]
  shelf: OwnShelf
  /** The ids of the user's favorite books, the best one first. */
  topBooks: number[]
}

/** A change of the page or the bookmark of a book that the user is reading. What is missing stays. */
export interface ProgressForm extends PageForm {
  bookmark?: Bookmark
  /** They start on this page, so nothing up to it counts as read today. */
  isStart?: boolean
}

/** The new place of a book. */
export interface MovedBook extends Pose {
  id: number
}

/** For the title and for the author. */
export const maxText = 300
export const maxPages = 9999
export const maxTimesRead = 99
export const maxComment = 500
export const maxTopBooks = 5

/** How many books fit on a shelf of this size. */
export const maxBooks = ({ sections, tops }: ShelfSize): number =>
  50 + 25 * sections + 10 * tops.reduce((sum, length) => sum + length, 0)
export const shelfFull = 'Your shelf is full.'

/** Why the owner of a book can't do this right now, for example "delete it". */
export const lentText = (borrower: string, action: string): string =>
  `This book is lent to ${borrower}. You can ${action} after it has been given back.`

/** Returns the 13 digits of an ISBN, however it is written, or nothing when it is none. */
export function readIsbn(text: string): string | undefined {
  const isbn = text.replace(/^\s*ISBN(-1[03])?:?/i, '').replace(/[\s\p{Pd}]/gu, '').toUpperCase()
  if (/^\d{9}[\dX]$/.test(isbn)) {
    const sum = [...isbn].reduce((sum, digit, i) => sum + (10 - i) * (digit === 'X' ? 10 : Number(digit)), 0)
    if (sum % 11) return
    const start = `978${isbn.slice(0, 9)}`
    return start + ((10 - (weigh(start) % 10)) % 10)
  }
  if (/^97[89]\d{10}$/.test(isbn) && weigh(isbn) % 10 === 0) return isbn
}

const weigh = (digits: string) =>
  [...digits].reduce((sum, digit, i) => sum + Number(digit) * (i % 2 ? 3 : 1), 0)
