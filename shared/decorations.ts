// The decorations from the shop, which stand between the books.

export const decorationKinds = ['plant', 'cactus', 'fireplace'] as const
export type DecorationKind = (typeof decorationKinds)[number]

export const decorationNames: Record<DecorationKind, string> = { plant: 'Plant pot', cactus: 'Cactus', fireplace: 'Fireplace' }
/** In the pixels of the shelf. */
export const decorationSizes: Record<DecorationKind, { width: number; height: number }> = {
  plant: { width: 114, height: 124 },
  cactus: { width: 78, height: 131 },
  fireplace: { width: 154, height: 127 },
}

/** Decorations always stand upright on a board. */
export interface DecorationPlace {
  /** The number of the compartment, see shelf.ts. */
  bay: number
  /** The middle of the decoration. */
  x: number
}

export interface Decoration {
  id: number
  kind: DecorationKind
  /** Null while it is put away, which only its owner gets to know. */
  place: DecorationPlace | null
}

/** The new place of a decoration, or null to put it away. */
export type MovedDecoration = Pick<Decoration, 'id' | 'place'>
