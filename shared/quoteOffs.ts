// What the backend and the browser tell each other about quote offs: two friends guess from which books six quotes are.
import type { Book } from './books.ts'
import type { Person } from './friends.ts'

/** How many quotes come from each of the two shelves. */
export const quotesPerShelf = 3
export const quotesPerRound = 2 * quotesPerShelf
/** How many seconds there are for each quote. */
export const secondsPerQuote = 30
/** How long an invitation stays open, and a challenge that isn't finished. */
export const daysToAccept = 5
/** How long the friend can play after they have accepted. */
export const daysToPlay = 1

export const rewards = { win: 1000, tie: 500, perfect: 500 }

/** A book to choose, always with its original cover. */
export type ChoiceBook = Pick<Book, 'title' | 'author' | 'coverUrl' | 'spineColor' | 'textColor'>

/** A quote that the user is done with. Books are places in the list of the round. */
export interface GuessedQuote {
  text: string
  /** The book it is from. */
  right: number
  /** What the user has chosen, or null if the time was over. */
  chosen: number | null
  /** The same for the friend, only when the round is finished. */
  theirs?: number | null
}

export interface QuoteOffResult {
  own: number
  theirs: number
  /** What the user gets for it, as soon as they see the result. */
  coins: number
  /** False if the user would have got coins, but had already earned those of the day with this friend. */
  isPaid: boolean
}

/** Where a round is, for the user who looks at it. */
export interface Progress {
  id: number
  /** "play" is their turn, and "wait" the one of the friend, who may still have to accept. */
  state: 'play' | 'invited' | 'wait' | 'finished'
  guessed: GuessedQuote[]
  /** The quote that the user has to guess right now, and how many milliseconds are left for it. */
  current: { text: string; left: number } | null
  result: QuoteOffResult | null
  /** Only when the round is finished. It has a shorter list of books then, with other places. */
  books?: ChoiceBook[]
}

export interface QuoteOff extends Progress {
  /** Null if the account is gone. */
  friend: Person | null
  /** From A to Z. */
  books: ChoiceBook[]
  /** Whether the user has already earned their coins of today with this friend. */
  isPaidToday: boolean
}

/** A friend in the list of the game. */
export interface Rival {
  person: Person
  /** The open round with them. */
  round: { id: number; state: 'play' | 'invited' | 'wait' | 'challenging'; until: string } | null
  /** Why there can't be a new round, if there are too few quotes. */
  missing: string | null
  /** Whether the user has already earned their coins of today with them. */
  isPaidToday: boolean
  /** The last finished round, or an older one if the user hasn't seen its result yet. They get their coins with it. */
  last: { id: number; own: number; theirs: number; isSeen: boolean } | null
}

export interface Score {
  wins: number
  losses: number
  ties: number
}

/** Somebody in the leaderboard, with everybody the user knows whom they have played against. */
export interface Ranked extends Score {
  person: Person
  against: (Score & { person: Person })[]
}

export const playedRounds = ({ wins, losses, ties }: Score): number => wins + losses + ties
/** From 0 to 1. A tie is played, but not won. */
export const winRate = (score: Score): number => (playedRounds(score) ? score.wins / playedRounds(score) : 0)
