// What the backend and the browser tell each other about the quotes and notes in a book.
import type { FormErrors } from './accounts.ts'
import { maxPages } from './books.ts'
import type { Person } from './friends.ts'
import { cleanLines, isVisible } from './text.ts'

export type EntryKind = 'quote' | 'note'

/** A note. Only its writer ever gets it. */
export interface Entry {
  id: number
  /** The page of the real book it belongs to. */
  page: number
  text: string
}

export interface Quote extends Entry {
  /** Null if the account is gone. */
  writer: Person | null
  /** Everybody who likes it, from A to Z. */
  likes: Person[]
}

export interface Entries {
  quotes: Quote[]
  notes: Entry[]
}

/** The form for both, as it was typed in. */
export interface EntryForm {
  text: string
  page: string
}

export const maxEntryText = 500

/** How many quotes a book can have, and how many notes of each user. */
export const maxEntries = 200

/** By page number, and on the same page in the order in which they were added. */
export const byPage = (a: Entry, b: Entry): number => a.page - b.page || a.id - b.id

/** Checks the form, whatever a browser sends. */
export function readEntry(
  kind: EntryKind,
  form: { [Field in keyof EntryForm]?: unknown },
): { errors: FormErrors; entry?: Omit<Entry, 'id'> } {
  const text = typeof form.text === 'string' ? cleanLines(form.text) : ''
  const typedPage = typeof form.page === 'string' ? form.page.trim() : ''
  const page = /^\d+$/.test(typedPage) ? Number(typedPage) : undefined

  const errors: FormErrors = {}
  if (!isVisible(text)) errors.text = `Write the ${kind} first.`
  else if (text.length > maxEntryText) errors.text = `Use at most ${maxEntryText} characters.`
  if (page === undefined) errors.page = 'Enter the page number, for example 42.'
  else if (page < 1 || page > maxPages) errors.page = `Use a number from 1 to ${maxPages}.`

  return errors.text || errors.page || page === undefined ? { errors } : { errors, entry: { text, page } }
}
