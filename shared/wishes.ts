// What the backend and the browser tell each other about wishlists.
import type { BookDetails } from './books.ts'

/** A book on a wishlist, with what its owner and their friends see alike. */
export interface Wish extends Omit<BookDetails, 'isbn'> {
  id: number
  coverUrl: string | null
  /** The owner's own link, or otherwise the automatic one. */
  amazon: string
  thalia: string
}

/** On the user's own wishlist, where the ISBN tells editions apart that are the same otherwise. */
export interface OwnWish extends Wish {
  isbn: string | null
  /** The owner never learns that somebody is getting them a book. */
  gift?: never
}

/** Who is getting a book for its owner. It has no name if the user isn't a friend of theirs. */
export type Gift = { mine: true } | { mine: false; by: string | null }

/** On the wishlist of a friend. */
export interface FriendWish extends Wish {
  gift: Gift | null
}

/** The form for both links, as it was typed in. An empty text brings the automatic link back. */
export type LinksForm = Pick<Wish, 'amazon' | 'thalia'>

export const maxLink = 2000

/** How many books fit on a wishlist. */
export const maxWishes = 200
export const wishlistFull = `Your wishlist is full. It holds up to ${maxWishes} books.`
