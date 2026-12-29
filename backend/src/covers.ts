// Finds the cover of a book at Hardcover, otherwise at Open Library, and then at Google Books. No address of a picture
// ever comes from a browser.
import { setTimeout as sleep } from 'node:timers/promises'
import type { Cover, CoverSize } from '../../shared/books.ts'
import { coverColors, type SpineColors } from './colors.ts'
import { findGoogleCover, largeCoverUrl } from './google.ts'
import { findHardcoverCovers, isTiny } from './hardcover.ts'
import { createMemory } from './memory.ts'
import { loadFile, loadJson, logFailure, within } from './outside.ts'
import { openCover, showTheSame } from './pictures.ts'

interface LoadedCover extends SpineColors {
  url: string
  coverSize: CoverSize
}
export type FoundCover = Cover & LoadedCover

// Open Library: https://openlibrary.org/developers/api and https://openlibrary.org/dev/docs/api/covers

// The number of the cover for each ISBN, or null when there is none.
const openLibraryIds = createMemory<string | null>({ minutes: 24 * 60, max: 5000 })

/** The address with the number, as only those with an ISBN are limited to 100 for each visitor. */
const openLibraryUrl = (id: string, size: 'M' | 'L') => `https://covers.openlibrary.org/b/id/${id}-${size}.jpg`

/** Small covers for a list of books, as far as Hardcover or Open Library have them. */
export async function findCovers(isbns: string[]): Promise<Record<string, string>> {
  const failed = (error: unknown) => logFailure('Covers could not be found', error)
  const atHardcover = (await findHardcoverCovers(isbns).catch(failed)) ?? new Map<string, null>()
  const sharp = isbns.flatMap((isbn) => {
    const cover = atHardcover.get(isbn)
    return cover && !isTiny(cover.size) ? [[isbn, cover.url]] : []
  })
  const urls: Record<string, string> = Object.fromEntries(sharp)
  Object.assign(urls, await findOpenLibraryCovers(isbns.filter((isbn) => !urls[isbn])).catch(failed))
  // The very small ones are still better than none.
  for (const isbn of isbns) {
    const url = urls[isbn] ?? atHardcover.get(isbn)?.url
    if (url) urls[isbn] = url
  }
  return urls
}

/** The same only from Open Library. Throws when it does not answer. */
export async function findOpenLibraryCovers(isbns: string[]): Promise<Record<string, string>> {
  await lookUp(isbns.filter((isbn) => openLibraryIds.get(isbn) === undefined))
  return Object.fromEntries(
    isbns.flatMap((isbn) => {
      const id = openLibraryIds.get(isbn)
      return id ? [[isbn, openLibraryUrl(id, 'M')]] : []
    }),
  )
}

// Google's daily limit is shared with the search, so each answer is kept for a day. Null when there is no cover.
const googleCovers = createMemory<Cover | null>({ minutes: 24 * 60, max: 5000 })

/** The same from Google Books, for the few that the others don't have. Leaves out what can't be found right now. */
export async function findGoogleCovers(isbns: string[]): Promise<Record<string, Cover>> {
  const found = await Promise.all(
    isbns.map(async (isbn): Promise<[string, Cover][]> => {
      try {
        let cover = googleCovers.get(isbn)
        if (cover === undefined) {
          cover = (await findGoogleCover(isbn, null)) ?? null
          googleCovers.set(isbn, cover)
        }
        return cover ? [[isbn, cover]] : []
      } catch (error) {
        logFailure('A cover could not be found', error)
        return []
      }
    }),
  )
  return Object.fromEntries(found.flat())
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
  // Many at once take longer, as for a list of recommended books.
  const seconds = isbns.length > 50 ? 12 : 6
  const answer = (await loadJson(url, { hosts: ['openlibrary.org'], maxSize: 1_000_000, seconds })) as any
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

async function findHardcoverCover(isbn: string | null): Promise<Cover | undefined> {
  const cover = isbn && (await findHardcoverCovers([isbn])).get(isbn)
  if (cover) return { url: cover.url, googleId: null }
}

const found = createMemory<Promise<FoundCover | undefined>>({ minutes: 60, max: 500 })

/**
 * Finds the cover of a book together with its colors. The browser asks for it as soon as the details of
 * a book are open, so it is already here when the book is added. It never takes longer than 11 seconds, and the book
 * then has no cover.
 */
export function findCover(isbn: string | null, googleId: string | null): Promise<FoundCover | undefined> {
  const key = `${isbn} ${googleId}`
  const known = found.get(key)
  if (known) return known
  const search = searchCover(isbn, googleId).then(({ cover, isComplete }) => {
    // Another try may work later, but not at once.
    if (!isComplete && cover) found.set(key, search, 5)
    else if (!isComplete) found.delete(key)
    return cover
  })
  found.set(key, search)
  return search
}

async function searchCover(isbn: string | null, googleId: string | null) {
  const end = Date.now() + 11_000
  let tiny: FoundCover | undefined
  let isComplete = true
  for (const find of [findHardcoverCover, findOpenLibraryCover, findGoogleCover]) {
    const search = async (): Promise<FoundCover | undefined> => {
      const cover = await find(isbn, googleId)
      const loaded = cover && (await loadCover(cover.url))
      return loaded && { ...cover, ...loaded }
    }
    try {
      const left = (end - Date.now()) / 1000
      const cover = await within(find === findHardcoverCover ? 6 : left, search())
      if (cover && (find !== findHardcoverCover || !isTiny(cover.coverSize))) return { cover, isComplete }
      // Only if the others have none.
      tiny ??= cover
    } catch (error) {
      logFailure('A cover could not be loaded', error)
      isComplete = false
      if (Date.now() >= end) break
    }
  }
  return { cover: tiny, isComplete }
}

const colorsByUrl = createMemory<Promise<SpineColors | null>>({ minutes: 24 * 60, max: 5000 })

/** The colors that a book with this cover gets, or null when they can't be found right now. */
export function findColors(url: string): Promise<SpineColors | null> {
  const known = colorsByUrl.get(url)
  if (known) return known
  const search = loadCover(url).then(
    (cover) => (cover ? { spineColor: cover.spineColor, textColor: cover.textColor } : null),
    (error: unknown) => {
      logFailure('The colors of a cover could not be found', error)
      colorsByUrl.delete(url)
      return null
    },
  )
  colorsByUrl.set(url, search)
  return search
}

const hosts = ['assets.hardcover.app', 'covers.openlibrary.org', 'archive.org', '.archive.org', 'books.google.com']
const load = (url: string) => loadFile(url, { hosts, maxSize: 5_000_000 })

/**
 * Loads the picture only for this moment, to find out its size and its colors. The address is the one of the sharpest
 * version. Returns nothing when it is no real cover, and throws when it can't be reached.
 */
export async function loadCover(url: string): Promise<LoadedCover | undefined> {
  const largeUrl = largeCoverUrl(url)
  const [file, largeFile] = await Promise.all([load(url), largeUrl && load(largeUrl).catch(() => undefined)])
  const cover = await openCover(file)
  if (!cover) return
  const colors = coverColors(cover.pixels)
  const large = largeFile && (await openCover(largeFile))
  // For some books, Google only has the small one, and answers with a part of any page instead.
  if (large && isSameShape(large.size, cover.size) && (await showTheSame(file, largeFile))) {
    return { url: largeUrl!, coverSize: large.size, ...colors }
  }
  return { url, coverSize: cover.size, ...colors }
}

/** The small ones of Google are sometimes cut a little differently. */
const isSameShape = (one: CoverSize, other: CoverSize) =>
  Math.abs((one.width * other.height) / (one.height * other.width) - 1) < 0.12
