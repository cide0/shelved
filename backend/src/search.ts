import type { FoundBook, SearchResult } from '../../shared/books.ts'
import { searchGoogle } from './google.ts'
import { searchLibrary } from './library.ts'
import { createMemory } from './memory.ts'

const answers = createMemory<SearchResult>({ minutes: 60, max: 500 })

// As soon as one service has found books, the other one only gets this much more time.
const patience = 2500

/**
 * Asks Google Books and the German National Library at the same time. Google's books come first, in their
 * own order and never changed, as Google wants it. Returns nothing when nobody answers.
 */
export async function searchBooks(text: string, signal: AbortSignal): Promise<SearchResult | undefined> {
  const key = text.toLowerCase()
  const known = answers.get(key)
  if (known) return known

  const late = new AbortController()
  let timer: NodeJS.Timeout | undefined
  let incomplete = false
  const ask = async (service: string, search: (signal: AbortSignal) => Promise<FoundBook[] | undefined>) => {
    try {
      const books = await search(AbortSignal.any([signal, late.signal]))
      if (books?.length) timer ??= setTimeout(() => late.abort(new Error('It took too long')), patience)
      return books
    } catch (error) {
      signal.throwIfAborted()
      console.error(`${service} could not be searched: ${(error as Error).message}`)
      incomplete = true
    }
  }
  const [atGoogle, inLibrary] = await Promise.all([
    ask('Google Books', (signal) => searchGoogle(text, signal)),
    ask('The German National Library', async (signal) => {
      const answer = await searchLibrary(text, signal)
      incomplete ||= answer.incomplete
      return answer.books
    }),
  ])
  clearTimeout(timer)
  if (!atGoogle && !inLibrary) return

  // The same edition is only shown once, unless only the library knows how many pages it has.
  const isNew = ({ isbn, pages }: FoundBook) =>
    !isbn || !atGoogle?.some((other) => other.isbn === isbn && (other.pages || !pages))
  const books = [...(atGoogle ?? []), ...(inLibrary ?? []).filter(isNew)]
  const result = { books, incomplete }
  if (!incomplete) answers.set(key, result)
  return result
}
