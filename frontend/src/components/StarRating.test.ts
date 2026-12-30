// The stars are 220 pixels wide here and start at the left edge, so each half is 22 pixels wide.
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import StarRating from './StarRating.vue'

enableAutoUnmount(afterEach)

beforeEach(() => {
  Element.prototype.setPointerCapture = vi.fn()
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 220, 44))
})
afterEach(() => {
  Reflect.deleteProperty(Element.prototype, 'setPointerCapture')
  vi.restoreAllMocks()
})

function open(modelValue: number | null = null) {
  const page = mount(StarRating, {
    attachTo: document.body,
    props: { modelValue, 'onUpdate:modelValue': (stars: number | null) => page.setProps({ modelValue: stars }) },
  })
  const send = async (name: string, x: number, y = 20, more: PointerEventInit = {}) => {
    const options = { bubbles: true, pointerId: 1, pointerType: 'touch', isPrimary: true, clientX: x, clientY: y, ...more }
    page.get('.stars').element.dispatchEvent(new PointerEvent(name, options))
    await nextTick()
  }
  return {
    page,
    finger: send,
    mouse: (name: string, x: number) => send(name, x, 20, { pointerType: 'mouse' }),
    /** The way of a click with the mouse or a finger, through the label. Those of the keyboard have no detail. */
    async click(stars: number, detail = 1) {
      const input = page.get(`input[value="${stars}"]`).element
      const target = detail ? input.closest('label')! : input
      target.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail }))
      await nextTick()
    },
    rating: () => page.props('modelValue'),
    shown: () => ({
      full: page.findAll('.full').length,
      half: page.findAll('.star').findIndex((star) => star.classes('half')),
      number: page.get('.number').text(),
    }),
    checked: () => page.get<HTMLInputElement>('input:checked').attributes('aria-label'),
  }
}

it.each([
  [null, { full: 0, half: -1, number: '' }],
  [0.5, { full: 0, half: 0, number: '0.5' }],
  [3.5, { full: 3, half: 3, number: '3.5' }],
  [4, { full: 4, half: -1, number: '4' }],
])('shows %s as stars and as a number', (rating, expected) => {
  const { page, shown } = open(rating)
  expect(shown()).toEqual(expected)
  expect(page.findAll('.part')).toHaveLength(expected.half < 0 ? 0 : 1)
  // The outline is always the one of the whole star.
  expect(page.findAll('path:not(.part)')).toHaveLength(5)
})

it('takes a click on a half, and another one on the same half takes it back', async () => {
  const { click, rating, checked } = open()
  expect(checked()).toBe('No rating')
  await click(3.5)
  expect([rating(), checked()]).toEqual([3.5, '3.5 stars'])
  await click(4)
  expect([rating(), checked()]).toEqual([4, '4 stars'])
  await click(4)
  expect([rating(), checked()]).toEqual([null, 'No rating'])
})

it('shows what a click of the mouse would give', async () => {
  const { mouse, click, rating, shown } = open(2)
  await mouse('pointermove', 80)
  expect([shown().number, rating()]).toEqual(['2', 2])
  await mouse('pointermove', 90)
  expect([shown().number, rating()]).toEqual(['2.5', 2])
  await mouse('pointerleave', 230)
  expect(shown().number).toBe('2')
  // After the rating was taken back, the stars stay empty until the mouse is on another half.
  await mouse('pointermove', 80)
  await click(2)
  await mouse('pointermove', 82)
  expect([shown().number, rating()]).toEqual(['', null])
  await mouse('pointermove', 215)
  expect([shown().number, rating()]).toEqual(['5', null])
})

it('follows a finger, and takes what is under it when it is lifted', async () => {
  const { finger, rating, shown } = open(1)
  await finger('pointerdown', 30)
  await finger('pointermove', 34)
  expect(shown().number).toBe('1')
  await finger('pointermove', 120)
  expect([shown().number, rating()]).toEqual(['3', 1])
  await finger('pointermove', 140, 90)
  expect([shown().number, rating()]).toEqual(['3.5', 1])
  await finger('pointerup', 145, 90)
  expect([shown().number, rating()]).toEqual(['3.5', 3.5])
})

it('stays between half a star and five when the finger leaves the stars', async () => {
  const { finger, rating } = open()
  for (const [x, stars] of [[-60, 0.5], [400, 5]] as const) {
    await finger('pointerdown', 100)
    await finger('pointermove', x)
    await finger('pointerup', x)
    expect(rating()).toBe(stars)
  }
})

it('does not take the rating back by sliding, but by a tap or the keyboard afterwards', async () => {
  const { finger, click, rating } = open(3.5)
  const slide = async () => {
    await finger('pointerdown', 140)
    await finger('pointermove', 180)
    await finger('pointermove', 140)
    await finger('pointerup', 140)
    // Some browsers send this too.
    await click(3.5)
    expect(rating()).toBe(3.5)
  }
  await slide()
  await click(3.5, 0)
  expect(rating()).toBeNull()

  await click(3.5, 0)
  await slide()
  await finger('pointerdown', 140)
  await finger('pointerup', 140)
  await click(3.5)
  expect(rating()).toBeNull()
})

it('leaves scrolling to the browser', async () => {
  const { finger, rating, shown } = open(2)
  await finger('pointerdown', 140)
  await finger('pointermove', 145, 40)
  await finger('pointermove', 200, 40)
  expect(shown().number).toBe('2')
  await finger('pointercancel', 200, 40)
  expect(rating()).toBe(2)
})

it('has the rating from before when the browser takes the finger away', async () => {
  const { finger, rating, shown } = open(2)
  await finger('pointerdown', 140)
  await finger('pointermove', 200)
  expect(shown().number).toBe('5')
  await finger('pointercancel', 200)
  expect([shown().number, rating()]).toEqual(['2', 2])
})

it('ignores a second finger', async () => {
  const { finger, rating, shown } = open()
  await finger('pointerdown', 100)
  await finger('pointermove', 140)
  const second = { pointerId: 2, isPrimary: false }
  await finger('pointerdown', 10, 20, second)
  await finger('pointermove', 60, 20, second)
  await finger('pointerup', 60, 20, second)
  expect([shown().number, rating()]).toEqual(['3.5', null])
  await finger('pointerup', 140)
  expect(rating()).toBe(3.5)
})
