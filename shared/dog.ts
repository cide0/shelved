// The dog bed with the wiener dog, which stands on the floor in front of the shelf.
import { shelfWidth } from './shelf.ts'

/** Only the place of the bed is known. Where the dog walks is up to each browser. */
export interface DogPlace {
  /** The middle of the bed, in the pixels of the shelf. */
  x: number
  /** Whether bed and dog are put away. They keep their place for later. */
  away: boolean
}

export interface Dog extends DogPlace {
  /** Missing as long as the owner has given it none. */
  name?: string
}

export const maxDogName = 30

export const bedWidth = 420
/** Where a new bed stands. */
export const firstDog: Dog = { x: 850, away: false }

/** The closest place where all of the bed is in front of a shelf with this many sections. */
export const bedPlace = (x: number, sections: number): number =>
  Math.min(shelfWidth(sections) - bedWidth / 2, Math.max(bedWidth / 2, x))
