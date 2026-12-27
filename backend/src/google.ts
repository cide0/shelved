// Searches Google Books: https://developers.google.com/books/docs/v1/using
import { maxPages, maxText, readIsbn, type Cover, type FoundBook } from '../../shared/books.ts'
import { cleanText, isSimilar, joinNames, searchWords } from './library.ts'
import { createMemory } from './memory.ts'
import { loadJson } from './outside.ts'

export const isGoogleId = (value: unknown): value is string =>
  typeof value === 'string' && /^[\w-]{12}$/.test(value)

// The address that Google gives for a small cover, without the parts for its own statistics. It is only 128 pixels wide.
const coverUrl = (id: string) =>
  `https://books.google.com/books/content?id=${id}&printsec=frontcover&img=1&zoom=1`

/**
 * The same cover with a width of 575 pixels, or nothing if this is no address from above. Google does not have it for all
 * books, and doesn't say so. The larger addresses that it gives itself stop working after a while.
 */
export const largeCoverUrl = (url: string): string | undefined =>
  /^https:\/\/books\.google\.com\/books\/content\?.*&zoom=1$/.test(url) ? url.replace(/1$/, '3') : undefined

/** Returns nothing when there is no key, and throws when Google does not answer. */
export async function searchGoogle(text: string, signal?: AbortSignal): Promise<FoundBook[] | undefined> {
  const isbn = readIsbn(text)
  if (isbn) {
    const books = await find(`isbn:${isbn}`, signal)
    // Some old books have no ISBN there, although Google finds them with it.
    return books?.some((book) => !book.isbn || book.isbn === isbn) === false ? [] : books
  }
  const words = searchWords(text)
  if (words.every((word) => word === '&')) return []
  const books = await find(questionOf(words), signal)
  // Google also has an answer for nonsense.
  return books?.some((book) => isSimilar(book, text)) === false ? [] : books
}

/** Google nearly ignores very short words. With "it king", it only finds "It" when that has to be in the title. */
function questionOf(words: string[]): string {
  const all = words.join(' ')
  const short = words.length < 3 && words.find((word) => /^\p{L}{1,2}$/u.test(word))
  if (!short) return all
  const [other] = words.filter((word) => word !== short)
  // Both, as it can also be a name, such as "Jo Nesbø".
  return other ? `(intitle:${short} ${other}) OR (${all})` : `intitle:${short}`
}

async function find(q: string, signal?: AbortSignal): Promise<FoundBook[] | undefined> {
  const answer = await ask('', { q, printType: 'books', maxResults: '20' }, signal)
  // Google wants its results to be shown as they are, so they are not sorted.
  if (answer) return readVolumes(answer).map(({ isbns, ...book }) => ({ ...book, isbn: isbns[0] ?? null }))
}

// Whether there is a cover for the id of a book, as far as a search has already told it.
const covers = createMemory<boolean>({ minutes: 60, max: 5000 })

/** Looks up the book itself, or else its ISBN. */
export async function findGoogleCover(isbn: string | null, id: string | null): Promise<Cover | undefined> {
  if (id) {
    const hasCover =
      covers.get(id) ?? hasThumbnail(await ask(`/${id}`, { fields: 'volumeInfo/imageLinks/thumbnail' }))
    return hasCover ? { url: coverUrl(id), googleId: id } : undefined
  }
  if (!isbn) return
  const answer = await ask('', { q: `isbn:${isbn}` })
  // As in the search, some old books have no ISBN.
  const found = readVolumes(answer).find(
    ({ coverUrl, isbns }) => coverUrl && (isbns.length === 0 || isbns.includes(isbn)),
  )
  return found && { url: found.coverUrl!, googleId: found.googleId }
}

// Google allows only a certain number of requests per day. After a refusal, it is left alone for a while.
let refusedUntil = 0

/** Asks for `/{id}`, or searches when there is no path. Returns nothing without a key. */
export async function ask(path: string, search: Record<string, string>, signal?: AbortSignal): Promise<unknown> {
  const key = process.env.GOOGLE_BOOKS_API_KEY
  if (!key || key === 'your-google-books-api-key') return
  if (Date.now() < refusedUntil) throw new Error('Google Books has refused to answer a short time ago')
  const url = new URL(`https://www.googleapis.com/books/v1/volumes${path}`)
  // Otherwise Google refuses servers when it does not know where they are.
  url.search = String(new URLSearchParams({ ...search, country: 'DE' }))
  try {
    return await loadJson(url, {
      hosts: ['www.googleapis.com'],
      headers: { 'X-goog-api-key': key },
      maxSize: 3_000_000,
      seconds: 6,
      signal,
    })
  } catch (error) {
    if ([403, 429].includes((error as Error).cause as number)) refusedUntil = Date.now() + 10 * 60_000
    throw error
  }
}

const list = (value: unknown): any[] => (Array.isArray(value) ? value : [])
const text = (value: unknown): string => (typeof value === 'string' ? cleanText(value) : '')
const hasThumbnail = (volume: any): boolean => Boolean(volume?.volumeInfo?.imageLinks?.thumbnail)

/** The answer comes from outside, so nothing in it is taken for granted. */
function readVolumes(answer: any) {
  return list(answer?.items).flatMap((volume) => {
    const info = volume?.volumeInfo
    const title = text(info?.title).slice(0, maxText)
    if (!title || !isGoogleId(volume.id)) return []
    const pages = info.pageCount
    const hasCover = hasThumbnail(volume)
    covers.set(volume.id, hasCover)
    return {
      title,
      author: joinNames(list(info.authors).map(text).filter(Boolean)),
      isbns: list(info.industryIdentifiers).flatMap((entry) => readIsbn(text(entry?.identifier)) ?? []),
      pages: Number.isInteger(pages) && pages > 0 && pages <= maxPages ? (pages as number) : null,
      year: Number(/^\d{4}/.exec(text(info.publishedDate))?.[0]) || null,
      googleId: volume.id as string,
      coverUrl: hasCover ? coverUrl(volume.id) : null,
    }
  })
}
