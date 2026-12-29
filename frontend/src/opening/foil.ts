// Where the colors on the holo foil of ReadingTint are, on a book that is off the shelf.
import { computed, inject, onUnmounted, provide, shallowRef, watch, type InjectionKey, type Ref } from 'vue'
import { isCalm } from '../device.ts'
import { bands, light, type Layer } from './foilPicture.ts'
import type { Rotation } from './rotation.ts'

/** How far the two layers have moved from where they are on the shelf. After a whole band, all looks the same again. */
export interface Moved {
  bands: number
  light: number
}

export type Side = 'front' | 'spine' | 'back'

interface Foil {
  moved: Readonly<Ref<Moved>>
  /** Whether the colors on a side have to follow. Nobody can see it otherwise, and it is drawn before that changes. */
  isSeen: (side: Side) => boolean
  /** How far the book is pulled out of the shelf, from 0 to 1. */
  out: Readonly<Ref<number>>
}

const key: InjectionKey<Foil> = Symbol('foil')
export const useFoil = () => inject(key, undefined)

/** Where a layer is that has flowed for a while. */
export const flowed = ({ way, time }: Layer, passed: number) => (way * (1 - Math.cos((Math.PI * passed) / time))) / 2

/** How much each side faces the user, from -1 to 1. */
const facing = ([x, y, z, w]: Rotation) => {
  const front = 1 - 2 * (x * x + y * y)
  return { front, back: -front, spine: 2 * (w * y - x * z) }
}

/**
 * How far the colors move as the book is turned. It depends on how much the front, the spine and the top face the user,
 * so it never jumps, however the book is turned.
 */
export function tiltOf(rotation: Rotation): number {
  const [x, y, z, w] = rotation
  const { front, spine } = facing(rotation)
  const top = 2 * (y * z + w * x)
  return 0.5 * front - 0.9 * spine + 0.8 * top
}

/** The shortest way to the same look. */
const nearest = (bands: number) => bands - Math.round(bands)

/**
 * The time from one step of the colors to the next, in milliseconds. They are so soft that nobody sees that these are
 * fewer than those of the book itself, but a phone has to draw the sides again for each of them.
 */
const steps = { turning: 28, flowing: 48 }

/** The colors flow and follow the turning while `isResting`, and stay where they are otherwise. */
export function provideFoil(isResting: () => boolean, rotation: () => Rotation, out: Readonly<Ref<number>>) {
  const moved = shallowRef<Moved>({ bands: 0, light: 0 })
  // A little earlier than it can be seen.
  const seen = computed(() => {
    const { front, back, spine } = facing(rotation())
    return { front: front > -0.2, back: back > -0.2, spine: spine > -0.2 }
  })
  provide(key, { moved, isSeen: (side) => !isResting() || seen.value[side], out })

  /** Where everything was when the book came to rest, and when that was. */
  let before = moved.value
  let straight = 0
  let start = 0
  let last = 0
  let shown: Rotation | undefined
  let frame = 0
  function flow(now: number) {
    frame = requestAnimationFrame(flow)
    const isTurned = shown !== rotation()
    if ((!isTurned && isCalm()) || now - last < (isTurned ? steps.turning : steps.flowing)) return
    last = now
    shown = rotation()
    const passed = isCalm() ? 0 : Math.max(0, now - start)
    const tilt = tiltOf(shown) - straight
    moved.value = {
      bands: before.bands + tilt + flowed(bands, passed),
      light: before.light - 1.3 * tilt + flowed(light, passed),
    }
  }
  // At once, as the rotation may already be another one after that.
  watch(
    isResting,
    (isNow) => {
      cancelAnimationFrame(frame)
      if (isNow) {
        before = moved.value
        shown = rotation()
        straight = tiltOf(shown)
        start = last = performance.now()
        frame = requestAnimationFrame(flow)
      } else {
        const { bands, light } = moved.value
        moved.value = { bands: nearest(bands), light: nearest(light) }
      }
    },
    { flush: 'sync' },
  )
  onUnmounted(() => cancelAnimationFrame(frame))
}
