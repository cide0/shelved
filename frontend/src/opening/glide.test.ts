import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { stepsOf, useGlide } from './glide.ts'

const animate = vi.fn((_frames: Keyframe[], _options: KeyframeAnimationOptions) => ({
  currentTime: 0 as number | null,
  startTime: null as number | null,
  playbackRate: 1,
  finished: new Promise<void>(() => {}),
  cancel: vi.fn(),
}))
const animations = () => animate.mock.results.map(({ value }) => value as ReturnType<typeof animate>)

beforeEach(() => {
  animate.mockClear()
  Element.prototype.animate = animate as unknown as Element['animate']
})
afterEach(() => Reflect.deleteProperty(Element.prototype, 'animate'))

function setUp() {
  let end = 1
  const element = document.createElement('div')
  let glide!: ReturnType<typeof useGlide>
  const page = mount({
    setup() {
      glide = useGlide(900, () => [{ element, frames: stepsOf((part) => ({ opacity: part * end })) }])
      return () => null
    },
  })
  return { ...glide, page, changeEnd: (to: number) => (end = to) }
}

it('has evenly spaced steps, with both ends', () => {
  const steps = stepsOf((part) => part)
  expect([steps[0], steps[steps.length / 2 - 0.5], steps.at(-1)]).toEqual([0, 0.5, 1])
})

it('says how far it has come when it is stopped', async () => {
  const { glide, stop } = setUp()
  const way = glide(0, 1)
  await vi.waitFor(() => expect(animate).toHaveBeenCalled())
  animations()[0]!.currentTime = 450
  stop()
  expect(await way).toBe(0.5)
})

it('has nothing to do where it already is', async () => {
  const { glide } = setUp()
  expect([await glide(0, -1), await glide(1, 1)]).toEqual([0, 1])
  expect(animate).not.toHaveBeenCalled()
})

it('is as far on another way as on the one before', async () => {
  const { glide, aim, changeEnd, page } = setUp()
  aim()
  expect(animate).not.toHaveBeenCalled()
  void glide(1, -1)
  await vi.waitFor(() => expect(animate).toHaveBeenCalledOnce())
  changeEnd(0.4)
  aim()
  expect(animations()[0]!.cancel).toHaveBeenCalled()
  expect(animations()[1]).toMatchObject({ currentTime: 900, startTime: null, playbackRate: -1 })
  animations()[1]!.startTime = 7000
  aim()
  expect(animations()[2]).toMatchObject({ startTime: 7000, playbackRate: -1 })
  expect(animate.mock.lastCall![0].at(-1)).toEqual({ opacity: 0.4 })
  page.unmount()
  expect(animations()[2]!.cancel).toHaveBeenCalled()
})
