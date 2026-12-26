// The size of the shelf and where books can be on it, in its own pixels. y grows downwards.

export const shelf = {
  width: 1100,
  /** The inner sides of the posts. */
  left: 44,
  right: 1056,
  /** The compartments from top to bottom, each with its ceiling and the board that carries the books. */
  bays: [
    { ceiling: 28, board: 191 },
    { ceiling: 222, board: 385 },
    { ceiling: 416, board: 579 },
  ],
}

/**
 * The middle of a book and its angle. At 0 it stands upright, at 90 and -90 it lies flat. At 90, the
 * title, which runs from bottom to top, reads from left to right.
 */
export interface Pose {
  x: number
  y: number
  /** From -180 to 180. */
  angle: number
}
