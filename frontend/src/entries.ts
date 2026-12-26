import type { Entries, Entry, EntryForm, EntryKind } from '../../shared/entries.ts'
import type { Rating } from '../../shared/friends.ts'
import { call, json } from './session.ts'

export const loadEntries = (book: number, use: (entries: Entries) => void) =>
  call(`/books/${book}/entries`, undefined, use)

/** Those of the user and their friends for this book, in whatever edition. */
export const loadRatings = (book: number, use: (ratings: Rating[]) => void) =>
  call(`/books/${book}/ratings`, undefined, use)

/** Without an `id`, it is a new one. */
export const saveEntry = (book: number, kind: EntryKind, id: number | undefined, form: EntryForm, use: (saved: Entry) => void) =>
  call(`/books/${book}/${kind}s${id ? `/${id}` : ''}`, json(id ? 'PUT' : 'POST', form), use)

export const deleteEntry = (book: number, kind: EntryKind, id: number) =>
  call(`/books/${book}/${kind}s/${id}`, { method: 'DELETE' })

export const saveLike = (book: number, quote: number, isLiked: boolean) =>
  call(`/books/${book}/quotes/${quote}/like`, { method: isLiked ? 'PUT' : 'DELETE' })
