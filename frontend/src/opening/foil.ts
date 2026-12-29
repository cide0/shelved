// Where the colors on the holo foil of ReadingTint are, on a book that is off the shelf.
import { computed, inject, provide, ref, shallowRef, watch, type InjectionKey, type Ref } from 'vue'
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
  /**
   * Only then, the colors flow. Each layer that moves is a picture of its own for a browser, and there are so many on a
   * 3D book that phones can't move it smoothly at the same time. Otherwise, they are a part of the picture of each side.
   * The same goes for a side that nobody can see.
   */
  flowsOn: (side: Side) => boolean
  /** When they have started to. */
  start: number
  /** Without the flowing. */
  moved: Readonly<Ref<Moved>>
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

/** The colors flow and follow the turning while `isResting`, and stay where they are otherwise. */
export function provideFoil(isResting: () => boolean, rotation: () => Rotation, out: Readonly<Ref<number>>) {
  const flows = ref(false)
  const moved = shallowRef<Moved>({ bands: 0, light: 0 })
  // A little earlier than it can be seen.
  const seen = computed(() => {
    const { front, back, spine } = facing(rotation())
    return { front: front > -0.2, back: back > -0.2, spine: spine > -0.2 }
  })
  const foil: Foil = { flowsOn: (side) => flows.value && seen.value[side], start: 0, moved, out }
  provide(key, foil)

  let before = moved.value
  let straight = 0
  const turned = () => {
    const tilt = tiltOf(rotation()) - straight
    return { bands: before.bands + tilt, light: before.light - 1.3 * tilt }
  }
  // At once, as the rotation may already be another one after that.
  watch(
    isResting,
    (isNow) => {
      if (isNow) {
        before = moved.value
        straight = tiltOf(rotation())
        foil.start = performance.now()
      } else {
        const time = isCalm() ? 0 : performance.now() - foil.start
        const to = turned()
        moved.value = { bands: nearest(to.bands + flowed(bands, time)), light: nearest(to.light + flowed(light, time)) }
      }
      flows.value = isNow
    },
    { flush: 'sync' },
  )
  watch(rotation, () => flows.value && (moved.value = turned()), { flush: 'sync' })
}
