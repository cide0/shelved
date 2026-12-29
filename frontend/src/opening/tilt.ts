// How far the colors on the holo foil of ReadingTint have moved, as the 3D book is turned.
import type { InjectionKey, Ref } from 'vue'
import type { Rotation } from './rotation.ts'

/** In bands of color. Each side of the 3D book moves its own foil by it, as a CSS variable on the book would make the
 * browser work out the style of everything on it again, with every step. */
export const tiltKey: InjectionKey<Readonly<Ref<number>>> = Symbol('tilt')

/**
 * By itself, the foil only moves while the book is off the shelf. It starts from how it looks there when the book is
 * taken off, and goes back to that when `isGoingBack`, so that nothing jumps.
 */
export const driftKey: InjectionKey<{ start: number; isGoingBack: Readonly<Ref<boolean>> }> = Symbol('drift')

/**
 * It depends on how much the front, the spine and the top face the user, so it never jumps, however the book is turned.
 * It is 0 while only the spine can be seen, as on the shelf, where the foil has to look the same.
 */
export function tiltOf([x, y, z, w]: Rotation): number {
  const front = 1 - 2 * (x * x + y * y)
  const spine = 2 * (w * y - x * z)
  const top = 2 * (y * z + w * x)
  return 0.5 * front + 0.9 * (1 - spine) + 0.8 * top
}

/** The front is seen straight on when the cover opens, and the colors move on with it. */
export const tiltOpen = (cover: number): number => 1.4 + 0.8 * cover
