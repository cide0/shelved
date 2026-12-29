import { mount } from '@vue/test-utils'
import { afterEach, expect, it, vi } from 'vitest'
import { defineComponent, h, ref, shallowRef } from 'vue'
import { flowed, provideFoil, tiltOf, useFoil } from './foil.ts'
import { bands, light, placeIn } from './foilPicture.ts'
import { combine, turnAround, turnSideways } from './rotation.ts'

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

it('only moves the colors of a resting book, and keeps them where they are after that', async () => {
  vi.useFakeTimers()
  vi.stubGlobal('matchMedia', () => ({ matches: false }))
  const isResting = ref(false)
  const rotation = shallowRef(turnSideways(0))
  let foil!: NonNullable<ReturnType<typeof useFoil>>
  const Inner = defineComponent(() => ((foil = useFoil()!), () => null))
  const page = mount(defineComponent(() => (provideFoil(() => isResting.value, () => rotation.value, ref(1)), () => h(Inner))))
  rotation.value = turnSideways(30)
  await vi.advanceTimersByTimeAsync(200)
  expect(foil.moved.value).toEqual({ bands: 0, light: 0 })

  isResting.value = true
  expect([foil.isSeen('front'), foil.isSeen('back')]).toEqual([true, false])
  await vi.advanceTimersByTimeAsync(3000)
  const flowing = foil.moved.value
  expect(flowing.bands).toBeLessThan(-0.05)
  rotation.value = turnSideways(60)
  await vi.advanceTimersByTimeAsync(50)
  expect(Math.abs(foil.moved.value.bands - flowing.bands)).toBeGreaterThan(0.1)

  isResting.value = false
  const last = foil.moved.value
  expect([foil.isSeen('front'), foil.isSeen('back')]).toEqual([true, true])
  rotation.value = turnSideways(0)
  await vi.advanceTimersByTimeAsync(1000)
  expect(foil.moved.value).toBe(last)
  page.unmount()
})

it('moves a little with each small turn in any direction', () => {
  for (let degrees = 0; degrees < 360; degrees += 5) {
    const before = combine(turnAround(1, 0, 0, degrees), turnSideways(degrees))
    const after = combine(turnAround(1, 0, 0, degrees + 1), turnSideways(degrees + 1))
    expect(Math.abs(tiltOf(after) - tiltOf(before))).toBeLessThan(0.06)
  }
})

it.each([bands, light])('flows to its end and back again', (layer) => {
  expect(flowed(layer, 0)).toBeCloseTo(0)
  expect(flowed(layer, layer.time)).toBeCloseTo(layer.way)
  expect(flowed(layer, 2 * layer.time)).toBeCloseTo(0)
})

it.each([bands, light])('looks the same again after a whole band', (layer) => {
  const place = placeIn(layer, 0.3, 0.4, 0.2)
  expect(placeIn(layer, 0.3, 0.4 + layer.period, 0.2)).toBeCloseTo(place)
  expect(placeIn(layer, 0.3, 0.4, 1.2)).toBeCloseTo(place)
  // It moves down with the layer.
  expect(placeIn(layer, 0.3, 0.4 + 0.1 * layer.period, 0.3)).toBeCloseTo(place)
})
