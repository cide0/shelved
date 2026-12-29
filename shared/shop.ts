// The shop: what everything costs, and what the backend and the browser tell each other about it.
import type { Design } from './designs.ts'

/** In coins. */
export const prices = {
  cover: 1000,
  design: 2500,
  spin: 3000,
  section: 3000,
  top: 1500,
  dark: 2000,
  plastic: 3000,
  candle: 1000,
  hourglass: 1500,
  plant: 2000,
  cactus: 2000,
  clock: 2500,
  lavaLamp: 3000,
  globe: 3500,
  gramophone: 5000,
  terrarium: 8000,
  dog: 10_000,
}

export const tooFewCoins = 'You don’t have enough coins.'

/** A cover that a user has unboxed. */
export interface UnboxedCover {
  id: number
  /** The id of its pattern, such as "mushrooms-forest-3". */
  pattern: string
}

/** A cover that a user has made. */
export interface MadeCover {
  id: number
  design: Design
}

/** Both of them cost coins, and can be put on any book of their owner. */
export type BoughtCover = UnboxedCover | MadeCover

/** The same in the collection of its owner. */
export type OwnCover = BoughtCover & {
  /** The book it is on. */
  book: { id: number; title: string } | null
}

/** What the user has after buying something. */
export interface Bought {
  coins: number
}
