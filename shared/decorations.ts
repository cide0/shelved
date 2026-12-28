// The decorations from the shop, which stand between the books.

/** In the order of the shop, by their prices. */
export const decorationKinds = [
  'candle',
  'hourglass',
  'plant',
  'cactus',
  'clock',
  'lavaLamp',
  'globe',
  'gramophone',
  'terrarium',
] as const
export type DecorationKind = (typeof decorationKinds)[number]

export const decorationNames: Record<DecorationKind, string> = {
  candle: 'Candle',
  hourglass: 'Hourglass',
  plant: 'Plant pot',
  cactus: 'Cactus',
  clock: 'Table clock',
  lavaLamp: 'Lava lamp',
  globe: 'Globe',
  gramophone: 'Gramophone',
  terrarium: 'R.I.P.',
}
/** In the pixels of the shelf. */
export const decorationSizes: Record<DecorationKind, { width: number; height: number }> = {
  candle: { width: 57, height: 81 },
  hourglass: { width: 57, height: 110 },
  plant: { width: 114, height: 124 },
  cactus: { width: 78, height: 131 },
  clock: { width: 95, height: 107 },
  lavaLamp: { width: 45, height: 137 },
  globe: { width: 86, height: 129 },
  gramophone: { width: 110, height: 139 },
  terrarium: { width: 155, height: 122 },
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
