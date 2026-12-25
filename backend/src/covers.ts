// Finds the cover of a book at Open Library, and otherwise at Google Books. No address of a picture
// ever comes from a browser.
import { setTimeout as sleep } from 'node:timers/promises'
import type { Cover } from '../../shared/books.ts'
import { coverColors, type SpineColors } from './colors.ts'
import { findGoogleCover } from './google.ts'
import { createMemory } from './memory.ts'
import { loadFile, loadJson } from './outside.ts'
import { readPixels } from './pictures.ts'

export interface FoundCover extends Cover, SpineColors {}

// Open Library: https://openlibrary.org/developers/api and https://openlibrary.org/dev/docs/api/covers

// The number of the cover for each ISBN, or null when there is none.
const openLibraryIds = createMemory<string | null>({ minutes: 24 * 60, max: 5000 })

/** The address with the number, as only those with an ISBN are limited to 100 for each visitor. */
const openLibraryUrl = (id: string, size: 'M' | 'L') => `https://covers.openlibrary.org/b/id/${id}-${size}.jpg`

/** Small covers for a list of books, as far as Open Library has them. Throws when it does not answer. */
export async function findCovers(isbns: string[]): Promise<Record<string, string>> {
  await lookUp(isbns.filter((isbn) => openLibraryIds.get(isbn) === undefined))
  return Object.fromEntries(
    isbns.flatMap((isbn) => {
      const id = openLibraryIds.get(isbn)
      return id ? [[isbn, openLibraryUrl(id, 'M')]] : []
    }),
  )
}

// Open Library allows one question per second.
let turn: Promise<unknown> = Promise.resolve()

async function lookUp(isbns: string[]): Promise<void> {
  if (isbns.length === 0) return
  const myTurn = turn
  turn = myTurn.then(() => sleep(1000, undefined, { ref: false }))
  await myTurn
  const url = new URL('https://openlibrary.org/api/books')
  url.search = String(
    new URLSearchParams({ bibkeys: isbns.map((isbn) => `ISBN:${isbn}`).join(), format: 'json' }),
  )
  const answer = (await loadJson(url, { hosts: ['openlibrary.org'], maxSize: 1_000_000, seconds: 6 })) as any
  for (const isbn of isbns) {
    const address = String(answer?.[`ISBN:${isbn}`]?.thumbnail_url)
    const [, id = null] = /^https:\/\/covers\.openlibrary\.org\/b\/id\/(\d{1,12})-S\.jpg$/.exec(address) ?? []
    openLibraryIds.set(isbn, id)
  }
}

async function findOpenLibraryCover(isbn: string | null): Promise<Cover | undefined> {
  if (!isbn) return
  await lookUp(openLibraryIds.get(isbn) === undefined ? [isbn] : [])
  const id = openLibraryIds.get(isbn)
  if (id) return { url: openLibraryUrl(id, 'L'), googleId: null }
}

const found = createMemory<Promise<FoundCover | undefined>>({ minutes: 60, max: 500 })

/**
 * Finds the cover of a book together with its colors. The browser asks for it as soon as the details of
 * a book are open, so it is already here when the book is added.
 */
export function findCover(isbn: string | null, googleId: string | null): Promise<FoundCover | undefined> {
  const key = `${isbn} ${googleId}`
  const known = found.get(key)
  if (known) return known
  const search = searchCover(isbn, googleId, () => found.delete(key))
  found.set(key, search)
  return search
}

async function searchCover(isbn: string | null, googleId: string | null, failed: () => void) {
  for (const find of [() => findOpenLibraryCover(isbn), () => findGoogleCover(isbn, googleId)]) {
    try {
      const cover = await find()
      const colors = cover && (await loadColors(cover.url))
      if (colors) return { ...cover, ...colors }
    } catch (error) {
      console.error(`A cover could not be loaded: ${(error as Error).message}`)
      // Another try may work later.
      failed()
    }
  }
}

/** Loads the picture only for this moment. Returns nothing when it is no real cover. */
async function loadColors(url: string): Promise<SpineColors | undefined> {
  const hosts = ['covers.openlibrary.org', 'archive.org', '.archive.org', 'books.google.com']
  const pixels = await readPixels(await loadFile(url, { hosts, maxSize: 5_000_000 }))
  return pixels && coverColors(pixels)
}
