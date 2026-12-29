// What is in an open book. A spread is what is seen at once: two pages, or a single one on phones.
// Spread 0 shows the first page. On computers, the inside of the cover is to its left.
import type { Entry, EntryKind, Quote } from '../../../shared/entries.ts'

/** A page with quotes or notes. */
export interface EntriesPage {
  kind: EntryKind
  entries: ShownEntry[]
  /** The first page of its section has the heading, the last one the button for adding. */
  starts: boolean
  ends: boolean
  rights?: Rights
}

/**
 * What the user can do with the quotes in a book: nothing in the one of a friend, everything in their own one, and
 * in a borrowed one they can write, but not delete the quotes of others.
 */
export type Rights = 'none' | 'own' | 'all'

export interface ShownEntry {
  entry: Entry
  /** Of the text. It is only below 1 if the entry would be higher than the page. */
  size: number
}

/** Until the quotes and notes are there, a page says that they are loaded or that this has failed. */
export type Page = 'cover' | 'first' | 'empty' | 'loading' | 'failed' | EntriesPage

/** What the user can do on a page. */
export interface PageEvents {
  turn: [direction: 1 | -1]
  /** Without an entry, it is a new one. */
  write: [kind: EntryKind, entry?: Entry]
  remove: [kind: EntryKind, entry: Entry]
  /** Sets the user's like, or takes it back. */
  like: [quote: Quote]
  /** Shows who likes a quote. */
  likers: [quote: Quote]
  /** Shows who rated the book. */
  raters: []
  /** Shows all of a long comment. */
  comment: []
  /** Loads the quotes and notes again. */
  retry: []
}

/** The pages in their order. */
export const pagesOf = (sections: EntriesPage[] | 'loading' | 'failed'): Page[] => ['first', ...[sections].flat()]

/** The heights of everything in a section. */
export interface Measured {
  heading: number
  entries: number[]
  /** The button for adding, and what is above it without entries. */
  end: number
  /** Finds the size of the text with which an entry is not higher than this, if there is one. */
  shrink: (index: number, room: number) => { size: number; height: number }
}

/** Fills pages with as many entries as fit. `room` is the height of a page. */
export function fillPages(kind: EntryKind, entries: readonly Entry[], measured: Measured, room: number): EntriesPage[] {
  let page: EntriesPage = { kind, entries: [], starts: true, ends: false }
  const pages = [page]
  let used = measured.heading
  const fits = (height: number) => used + height <= room + 0.5
  function startPage() {
    page = { kind, entries: [], starts: false, ends: false }
    pages.push(page)
    used = 0
  }

  entries.forEach((entry, i) => {
    const whole = { size: 1, height: measured.entries[i]! }
    // Never right after the heading, as a page with nothing else would look like a section without entries.
    if (page.entries.length && !fits(whole.height)) startPage()
    // If even the smallest letters are too high, the page scrolls.
    const shown = fits(whole.height) ? whole : measured.shrink(i, room - used)
    page.entries.push({ entry, size: shown.size })
    used += shown.height
  })
  if (page.entries.length && !fits(measured.end)) startPage()
  page.ends = true
  return pages
}

export const lastSpread = (pages: readonly Page[], single: boolean): number =>
  single ? pages.length - 1 : Math.floor(pages.length / 2)

/** The page at a number. After the last one, the paper is empty. */
const pageAt = (pages: readonly Page[], index: number): Page => (index < 0 ? 'cover' : (pages[index] ?? 'empty'))

export const rightPage = (pages: readonly Page[], spread: number, single: boolean): Page =>
  pageAt(pages, single ? spread : 2 * spread)

/** For a single page, this is only the back of the paper, which is seen while it turns. */
export const leftPage = (pages: readonly Page[], spread: number, single: boolean): Page =>
  single ? 'empty' : pageAt(pages, 2 * spread - 1)

/** The spread with the same page after a phone was turned or a window got another size. */
export function sameSpread(spread: number, wasSingle: boolean, single: boolean): number {
  if (wasSingle === single) return spread
  return single ? 2 * spread : Math.ceil(spread / 2)
}

/** A place in a book that can be found again after the pages were filled anew. Without an id, it is the end of a section. */
export interface Bookmark {
  kind: EntryKind
  id?: number
}

/** The first entry of a spread. The first page of a book has none. */
export function bookmarkAt(pages: readonly Page[], spread: number, single: boolean): Bookmark | undefined {
  const [page] = [leftPage(pages, spread, single), rightPage(pages, spread, single)].filter((page) => typeof page === 'object')
  return page && { kind: page.kind, id: page.entries[0]?.entry.id }
}

export function spreadWith(pages: readonly Page[], { kind, id }: Bookmark, single: boolean): number | undefined {
  const index = pages.findIndex(
    (page) =>
      typeof page === 'object' &&
      page.kind === kind &&
      (id === undefined ? page.ends : page.entries.some(({ entry }) => entry.id === id)),
  )
  return index < 0 ? undefined : single ? index : Math.ceil(index / 2)
}
