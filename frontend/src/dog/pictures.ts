// The three pictures with all poses of the dog. One has the dog on the floor, one the dog while it turns, and one the
// bed, also with the dog in it. Their numbers come from design/shelf-decorations/dog.json.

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
  bed: { width: 420, height: 200, columns: 6, rows: 5, base: 54 },
} satisfies Record<string, Sheet>

/** What the dog does, with the number of its first picture. It always looks to the right. */
export const floorPoses = { stand: 0, hop: 1, look: 4, near: 8, go: 12, walk: 16, idle: 32, pet: 40 }
/**
 * All pictures of its turn from the right to the left, one for each frame of most screens. The first one comes right
 * after `stand`, and the last one right before `stand` in the other direction, also in the colors of the fur.
 */
export const turnPictures = 84
export const bedPoses = { empty: 0, wake: 1, rise: 6, sleep: 12, purr: 18 }

/** Where a picture is on its sheet. */
export const positionOf = ({ columns, rows }: Sheet, picture: number) =>
  `${((picture % columns) / (columns - 1)) * 100}% ${(Math.floor(picture / columns) / (rows - 1)) * 100}%`
