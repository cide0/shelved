// Everything that the browser needs to show a recommended book as a closed book.
import type { AtGoogle, BookDetails } from '../../shared/books.ts'
import type { SuggestionDetails } from '../../shared/recommendations.ts'
import { quietColors } from './colors.ts'
import { findCover } from './covers.ts'
import { findAtGoogle } from './editions.ts'
import { findDescription, findIds } from './hardcover.ts'
import { logFailure, within } from './outside.ts'

/** What is not there in time is left out. The answer is remembered for the next time. */
const inTime = <Answer>(answer: Promise<Answer>, seconds: number): Promise<Answer | undefined> =>
  within(seconds, answer).catch((error: Error) => {
    logFailure('Something about a recommended book could not be found', error)
    return undefined
  })

const nothing: AtGoogle = { summary: null, summaryId: null, previewId: null }

/** All of it together takes 14 seconds at most. */
export async function findDetails(book: BookDetails): Promise<SuggestionDetails> {
  const [cover, texts] = await Promise.all([inTime(findCover(book.isbn, book.googleId), 12), findTexts(book)])
  const { spineColor, textColor } = cover ?? quietColors
  return { coverUrl: cover?.url ?? null, coverSize: cover?.coverSize ?? null, spineColor, textColor, ...texts }
}

async function findTexts(book: BookDetails): Promise<Pick<SuggestionDetails, 'atGoogle' | 'atHardcover'>> {
  const atGoogle = (await inTime(findAtGoogle(book), 8)) ?? nothing
  if (atGoogle.summary) return { atGoogle, atHardcover: null }
  const describe = async () => findDescription((await findIds([book]))[0]!)
  return { atGoogle, atHardcover: (await inTime(describe(), 6)) ?? null }
}
