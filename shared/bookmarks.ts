// The bookmarks that stick out of the books that somebody is reading. The pictures are in frontend/src/assets/bookmarks.

/** Everybody has this one from the start. */
export const firstBookmark = 'classic'

/** Those that can only be won on the wheel of fortune, each of them once. */
export const exclusiveBookmarks = [
  'phoenix',
  'moonlight',
  'koi',
  'cathedral',
  'dragon',
  'blossom',
  'aurora',
  'clockwork',
  'toadstool',
  'cat',
] as const

export type ExclusiveBookmark = (typeof exclusiveBookmarks)[number]
export type Bookmark = typeof firstBookmark | ExclusiveBookmark

export const bookmarkNames: Record<Bookmark, string> = {
  classic: 'Classic',
  phoenix: 'Phoenix',
  moonlight: 'Moonlight',
  koi: 'Koi Pond',
  cathedral: 'Cathedral',
  dragon: 'Dragon',
  blossom: 'Cherry Blossom',
  aurora: 'Northern Lights',
  clockwork: 'Clockwork',
  toadstool: 'Toadstool House',
  cat: 'Curious Cat',
}

export const isBookmark = (value: unknown): value is Bookmark => typeof value === 'string' && Object.hasOwn(bookmarkNames, value)

/** The bookmarks of a user. */
export interface OwnBookmarks {
  /** The one in every book for which they have not chosen another one. */
  standard: Bookmark
  /** Those that they have won, the first one first. */
  won: ExclusiveBookmark[]
}

/**
 * How far a page is in its book, from 0 to 1. If nobody knows how many pages the book has, it has about 300, or a few
 * more than have been read.
 */
export const placeInBook = (page: number, pages: number | null): number =>
  Math.min(1, page / (pages ?? Math.max(300, page * 1.25)))

/** What friends learn of it: only roughly where the bookmark is, so that nobody can work out the page. */
export const roughPlace = (page: number, pages: number | null): number => Math.round(placeInBook(page, pages) * 10) / 10
