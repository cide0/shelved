// The shop: what everything costs, and what the backend and the browser tell each other about it.

/** In coins. */
export const prices = { cover: 1000, spin: 3000, section: 2000, dark: 2000, plastic: 3000, plant: 2000, cactus: 2000, dog: 10_000 }

export const tooFewCoins = 'You don’t have enough coins.'

/** A cover that a user has unboxed. */
export interface UnboxedCover {
  id: number
  /** The id of its pattern, such as "mushrooms-forest-3". */
  pattern: string
}

/** The same in the collection of its owner. */
export interface OwnCover extends UnboxedCover {
  /** The book it is on. */
  book: { id: number; title: string } | null
}

/** What the user has after buying something. */
export interface Bought {
  coins: number
}
