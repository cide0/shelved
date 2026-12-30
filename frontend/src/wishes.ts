import type { Book, DetailsForm } from '../../shared/books.ts'
import type { Gift, LinksForm, OwnWish, Wish } from '../../shared/wishes.ts'
import { patient } from './books.ts'
import { earning } from './coins.ts'
import { call, json } from './session.ts'

/** Only a book on the wishlist of a friend says whether somebody is getting it. On the own one, `gift` is missing. */
export type ListedWish = Wish & { gift?: Gift | null }

export const giftText = (gift: Gift): string =>
  gift.mine ? 'You’re getting this' : `${gift.by ?? 'Another friend'} is getting this`

/** Without a friend, it is the user's own wishlist. If it is not for the user, the answer has a text for `shelf`. */
export const loadWishes = (friend: number | undefined, use: (wishes: ListedWish[]) => void) =>
  call(friend === undefined ? '/wishlist' : `/shelves/${friend}/wishlist`, undefined, use)

export const loadOwnWishes = (use: (wishes: OwnWish[]) => void) => call('/wishlist', undefined, use)

export const addWish = (form: DetailsForm, use: (wish: Wish) => void) =>
  call('/wishlist', { ...json('POST', form), signal: patient() }, use)

export const saveLinks = (id: number, form: LinksForm, use: (wish: Wish) => void) =>
  call(`/wishlist/${id}/links`, json('PUT', form), use)

export const deleteWish = (id: number) => call(`/wishlist/${id}`, { method: 'DELETE' })

/** Says that the user is getting this book for a friend, or takes it back. The friend can't see it. */
export const setGift = (friend: number, id: number, isGetting: boolean) =>
  call(`/shelves/${friend}/wishlist/${id}/gift`, { method: isGetting ? 'PUT' : 'DELETE' })

/** Puts the book on the user's own shelf. */
export const shelveWish = (id: number, use: (book: Book) => void) =>
  earning(call(`/wishlist/${id}/shelf`, { method: 'POST' }, use))
