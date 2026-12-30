import type { FormErrors } from '../../shared/accounts.ts'
import type { Progress, QuoteOff, Ranked, Rival } from '../../shared/quoteOffs.ts'
import { earning } from './coins.ts'
import { timeZone } from './device.ts'
import { call, json } from './session.ts'

export const loadRivals = (use: (rivals: Rival[]) => void) =>
  call(`/quote-offs?zone=${encodeURIComponent(timeZone())}`, undefined, use)

export const loadLeaders = (use: (leaders: Ranked[]) => void) => call('/quote-offs/leaderboard', undefined, use)

export const loadRound = (id: number, use: (round: QuoteOff) => void) => call(`/quote-offs/${id}`, undefined, use)

/** Loads a round that should be opened, or begins it. */
export type Opening = (use: (round: QuoteOff) => void) => Promise<FormErrors | undefined>

/** The time for the first quote begins at once. */
export const challengeFriend = (friend: number, use: (round: QuoteOff) => void) =>
  call('/quote-offs', json('POST', { friend, zone: timeZone() }), use)

export const askNext = (id: number, use: (progress: Progress) => void) =>
  call(`/quote-offs/${id}/next`, { method: 'POST' }, use)

/** Without a book, the time was over. */
export const answerQuote = (id: number, quote: number, book: number | null, use: (progress: Progress) => void) =>
  call(`/quote-offs/${id}/answer`, json('POST', { quote, book }), use)

/** For the moment in which the result appears. The first time, it pays the coins. */
export const seeResult = (id: number) => earning(call(`/quote-offs/${id}/seen`, { method: 'POST' }))

export const acceptInvitation = (id: number, use?: (round: QuoteOff) => void) =>
  call(`/quote-offs/${id}/accept`, { method: 'POST' }, use)

export const declineInvitation = (id: number) => call(`/quote-offs/${id}/invitation`, { method: 'DELETE' })

export const outcomeOf = ({ own, theirs }: { own: number; theirs: number }): 'won' | 'lost' | 'tied' =>
  own > theirs ? 'won' : own < theirs ? 'lost' : 'tied'

/** Such as "Jan 4", or "Jan 4, 3:14 PM" when less than two days are left, as the time matters then. */
export const deadlineOf = (time: string): string => {
  const isSoon = Date.parse(time) - Date.now() < 2 * 24 * 60 * 60_000
  const text = new Date(time).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    ...(isSoon && { hour: 'numeric', minute: '2-digit' }),
  })
  // Stays in one line on phones.
  return text.replace(/\s/g, '\u00a0')
}
