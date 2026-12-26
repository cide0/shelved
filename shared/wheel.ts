// The wheel of fortune: its prizes, and what the backend and the browser tell each other about it.

/** How big the celebration is. */
export type Tier = 'none' | 'common' | 'rare' | 'epic' | 'jackpot'

export interface Prize {
  id: string
  /** Compared to those of all others. Its field on the wheel is as wide as its share of them. */
  chance: number
  coins: number
  respins: number
  tier: Tier
}

const coins = (id: string, amount: number, chance: number, tier: Tier): Prize => ({ id, chance, coins: amount, respins: 0, tier })
const nothing = (id: string): Prize => ({ id, chance: 925, coins: 0, respins: 0, tier: 'none' })

/** The fields, clockwise from the top. The small ones are there twice, so that each big prize is between two of them. */
export const prizes: Prize[] = [
  coins('coins-500-a', 500, 1375, 'common'),
  coins('coins-7500', 7500, 400, 'jackpot'),
  nothing('nothing-a'),
  coins('coins-5000', 5000, 500, 'epic'),
  coins('coins-500-b', 500, 1375, 'common'),
  { id: 'respins', chance: 400, coins: 0, respins: 3, tier: 'rare' },
  nothing('nothing-b'),
  coins('coins-2500', 2500, 800, 'rare'),
]

export const allChances = prizes.reduce((sum, { chance }) => sum + chance, 0)

/** The spins of a user. */
export interface Spins {
  /** Milliseconds until the next free spin, or 0 if it is there. */
  wait: number
  /** Won spins, which are kept until they are used. */
  respins: number
}

/** What a spin has won, and what the user has from then on. The win is already part of it. */
export interface SpinResult extends Spins {
  prize: Prize['id']
  coins: number
}
