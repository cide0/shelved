// The three pictures with all poses of the dog. One has the dog on the floor, one the dog while it turns, and one the
// dog in its bed, which is a picture of its own. Their numbers come from design/shelf-decorations/dog.json.

export interface Sheet {
  /** Of one pose, in the pixels of the shelf. */
  width: number
  height: number
  columns: number
  rows: number
  /** How far the paws, or the front edge of the bed, are above the lower edge of a pose. */
  base: number
}

export const sheets = {
  floor: { width: 380, height: 210, columns: 7, rows: 7, base: 39 },
  turn: { width: 380, height: 210, columns: 7, rows: 12, base: 39 },
  // Only the dog and its shadow. The bed is always the same picture behind it, so it is still while the dog moves.
  inBed: { width: 374, height: 154, columns: 7, rows: 17, base: 7 },
} satisfies Record<string, Sheet>
/** The empty bed. */
export const bedSize = { width: 420, height: 200, base: 54 }

/** What the dog does, with the number of its first picture. It always looks to the right. */
export const floorPoses = { stand: 0, hop: 1, look: 4, near: 8, go: 12, walk: 16, idle: 32, pet: 40 }
/**
 * All pictures of its turn from the right to the left, one for each frame of most screens. The first one comes right
 * after `stand`, and the last one right before `stand` in the other direction, also in the colors of the fur.
 */
export const turnPictures = 84
/** From this one on, it only straightens, so when it goes on, the first steps can take over. */
export const turnEnd = 74
/**
 * In its bed, the dog goes from one of these to the next through all pictures in between, one for nearly each frame.
 * They start with its breath: at 0, it has breathed in, and at `sleep` out. `stand` is like the one on the floor. After
 * it comes the way from `look` to `purr`, where it wags its tail in a circle of pictures.
 */
export const bedPoses = { sleep: 5, look: 33, stand: 73, purr: 93 }
export const purrPictures = 24

/**
 * How the three pictures of the jump have to be moved and turned, and how far they have to lean, so that the body is where
 * it is in `stand`. With that, one can fade into the other, and the dog is turned as a whole.
 */
export const hopFits = [
  { x: -14, y: 10, turn: 15, lean: 11 },
  { x: -2, y: 6, turn: 3, lean: 0 },
  { x: 8, y: 0, turn: -11, lean: -12 },
]

/** Where a picture is on its sheet. */
export const positionOf = ({ columns, rows }: Sheet, picture: number) =>
  `${((picture % columns) / (columns - 1)) * 100}% ${(Math.floor(picture / columns) / (rows - 1)) * 100}%`
