import type { Book, DetailsForm } from '../../shared/books.ts'
import type { LinksForm, OwnWish, Wish } from '../../shared/wishes.ts'
import { patient } from './books.ts'
import { earning } from './coins.ts'
import { call, json } from './session.ts'

/** Without a friend, it is the user's own wishlist. If it is not for the user, the answer has a text for `shelf`. */
export const loadWishes = (friend: number | undefined, use: (wishes: Wish[]) => void) =>
  call(friend === undefined ? '/wishlist' : `/shelves/${friend}/wishlist`, undefined, use)

export const loadOwnWishes = (use: (wishes: OwnWish[]) => void) => call('/wishlist', undefined, use)

export const addWish = (form: DetailsForm, use: (wish: Wish) => void) =>
  call('/wishlist', { ...json('POST', form), signal: patient() }, use)

export const saveLinks = (id: number, form: LinksForm, use: (wish: Wish) => void) =>
  call(`/wishlist/${id}/links`, json('PUT', form), use)

export const deleteWish = (id: number) => call(`/wishlist/${id}`, { method: 'DELETE' })

/** Puts the book on the user's own shelf. */
export const shelveWish = (id: number, use: (book: Book) => void) =>
  earning(call(`/wishlist/${id}/shelf`, { method: 'POST' }, use))
