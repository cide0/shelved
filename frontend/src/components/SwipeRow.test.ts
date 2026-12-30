// Dragging a row sideways. The tests have no real animations, only how long one takes.
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import SwipeRow, { type SwipeAction } from './SwipeRow.vue'

enableAutoUnmount(afterEach)

const run = { left: vi.fn(), right: vi.fn() }
const right: SwipeAction = { text: 'Reading', icon: 'M0 0h9', color: 'accent', run: run.right }
const left: SwipeAction = { text: 'Remove', icon: 'M0 0h9', color: 'danger', run: run.left }
const clicked = vi.fn()
const vibrate = vi.fn()
let isPhone: boolean
let isCalm: boolean
let finish: () => void
const animate = vi.fn((_steps: { transform: string }[]) => ({ finished: new Promise<void>((resolve) => (finish = resolve)) }))

beforeEach(() => {
  isPhone = true
  isCalm = true
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('reduced-motion') ? isCalm : isPhone }))
  Object.assign(navigator, { vibrate })
  Element.prototype.setPointerCapture = vi.fn()
  Element.prototype.animate = animate as never
})
afterEach(() => {
  Reflect.deleteProperty(navigator, 'vibrate')
  Reflect.deleteProperty(Element.prototype, 'setPointerCapture')
  Reflect.deleteProperty(Element.prototype, 'animate')
  vi.clearAllMocks()
  vi.unstubAllGlobals()
})

function open(props: { left?: SwipeAction; right?: SwipeAction } = { left, right }) {
  const row = mount(SwipeRow, { attachTo: document.body, props, slots: { default: '<button>Momo</button>' } })
  const button = row.get('button').element
  button.addEventListener('click', clicked)
  const finger = (name: string, clientX = 0, clientY = 0, more: PointerEventInit = {}) =>
    button.dispatchEvent(
      new PointerEvent(name, { bubbles: true, pointerId: 1, pointerType: 'touch', isPrimary: true, clientX, clientY, ...more }),
    )
  return {
    row,
    button,
    finger,
    /** It starts to follow at 10 pixels. */
    async drag(...ways: number[]) {
      finger('pointerdown')
      for (const way of [Math.sign(ways[0]!) * 10, ...ways.map((way) => way + Math.sign(ways[0]!) * 10)]) finger('pointermove', way, 2)
      await flushPromises()
    },
    async letGo(name = 'pointerup') {
      finger(name)
      await flushPromises()
    },
    at: () => Number(/translateX\((.*)px\)/.exec(row.get<HTMLElement>('.mover').element.style.transform)?.[1] ?? 0),
    field: () => (row.find('.field').exists() ? row.get('.field').text() : undefined),
    isArmed: () => row.find('.armed').exists(),
  }
}

it.each([
  [1, 'Reading', run.right],
  [-1, 'Remove', run.left],
])('follows the finger, says what will happen and does it (%i)', async (direction, text, action) => {
  const { drag, letGo, at, field, isArmed, finger } = open()
  await drag(40 * direction)
  expect([at(), field(), isArmed()]).toEqual([40 * direction, text, false])
  finger('pointermove', 110 * direction)
  await flushPromises()
  expect([field(), isArmed()]).toEqual([text, true])
  expect(vibrate).toHaveBeenCalledExactlyOnceWith(10)
  expect(action).not.toHaveBeenCalled()
  await letGo()
  expect(action).toHaveBeenCalledOnce()
  expect([at(), field()]).toEqual([0, undefined])
})

it('does nothing below the threshold, also after going back there', async () => {
  const { drag, letGo, isArmed } = open()
  await drag(80)
  await letGo()
  await drag(120, 60)
  expect(isArmed()).toBe(false)
  await letGo()
  expect(run.right).not.toHaveBeenCalled()
})

it('has to be dragged further for a longer text', async () => {
  const width = vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get')
  width.mockImplementation(function (this: HTMLElement) {
    return this.textContent.trim() === 'Not reading' ? 110 : 88
  })
  const { drag, letGo, isArmed } = open({ left: { ...left, text: 'Not reading' }, right })
  await drag(-100)
  expect(isArmed()).toBe(false)
  await letGo()
  // The text of the other side does not count any more.
  await drag(-60, 100)
  expect(isArmed()).toBe(true)
  await letGo()
  await drag(100, -100)
  expect(isArmed()).toBe(false)
  await letGo()
  await drag(-110)
  expect(isArmed()).toBe(true)
  await letGo()
  expect([run.right, run.left].map(({ mock }) => mock.calls.length)).toEqual([1, 1])
  width.mockRestore()
})

it('changes to the other side without letting go', async () => {
  const { drag, letGo, field } = open()
  await drag(120, -130)
  expect(field()).toBe('Remove')
  await letGo()
  expect(run.right).not.toHaveBeenCalled()
  expect(run.left).toHaveBeenCalledOnce()
})

it('hardly moves in a direction that does nothing', async () => {
  const { drag, letGo, at, field } = open({ left })
  await drag(250)
  expect(at()).toBeGreaterThan(4)
  expect(at()).toBeLessThanOrEqual(8)
  expect(field()).toBeUndefined()
  await letGo()
  expect(at()).toBe(0)
  expect(vibrate).not.toHaveBeenCalled()
})

it('leaves scrolling to the browser', async () => {
  const { finger, letGo, at, field } = open()
  finger('pointerdown')
  finger('pointermove', 5, 12)
  finger('pointermove', 150, 12)
  await flushPromises()
  expect([at(), field()]).toEqual([0, undefined])
  await letGo()
  expect(run.right).not.toHaveBeenCalled()
})

it('goes back when the browser takes the finger away', async () => {
  const { drag, letGo, at } = open()
  await drag(150)
  await letGo('pointercancel')
  expect(at()).toBe(0)
  expect(run.right).not.toHaveBeenCalled()
})

it('ignores a second finger', async () => {
  const { drag, letGo, finger, at } = open()
  await drag(100)
  const before = at()
  const second = { pointerId: 2, isPrimary: false }
  finger('pointerdown', 0, 0, second)
  finger('pointermove', -200, 0, second)
  finger('pointerup', -200, 0, second)
  expect(at()).toBe(before)
  expect(run.right).not.toHaveBeenCalled()
  await letGo()
  expect(run.right).toHaveBeenCalledOnce()
})

it('is only for fingers on phones', async () => {
  const { drag, finger, at } = open()
  finger('pointerdown', 0, 0, { pointerType: 'mouse' })
  finger('pointermove', 50, 0, { pointerType: 'mouse' })
  finger('pointermove', 150, 0, { pointerType: 'mouse' })
  expect(at()).toBe(0)
  isPhone = false
  await drag(150)
  expect(at()).toBe(0)
})

it('a drag is no click, but a tap is one', async () => {
  const { drag, letGo, finger, button } = open()
  const click = () => button.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 }))
  await drag(40)
  await letGo()
  click()
  expect(clicked).not.toHaveBeenCalled()
  // The keyboard.
  button.click()
  expect(clicked).toHaveBeenCalledOnce()
  finger('pointerdown')
  finger('pointermove', 3, 3)
  finger('pointerup', 3, 3)
  click()
  expect(clicked).toHaveBeenCalledTimes(2)
})

it('still shows what it did while it goes back', async () => {
  isCalm = false
  const { row, drag, letGo, field, at } = open({ right })
  await drag(88)
  await letGo()
  await row.setProps({ left, right: undefined })
  expect(animate.mock.calls[0]![0].map(({ transform }) => transform)).toEqual(['translateX(88px)', 'none'])
  expect(field()).toBe('Reading')
  // Until it is back, it can't be dragged again.
  await drag(-60)
  expect(at()).toBe(0)
  finish()
  await flushPromises()
  expect(field()).toBeUndefined()
  await letGo()
  await drag(-60)
  expect(field()).toBe('Remove')
})

it('does nothing else than what it says', async () => {
  const { row, drag, letGo } = open()
  await drag(120)
  await row.setProps({ right: { ...right, text: 'Request' } })
  await letGo()
  await row.setProps({ right })
  await drag(120)
  await row.setProps({ right: undefined })
  await letGo()
  expect(run.right).not.toHaveBeenCalled()
})

it.each([true, false])('waits where it is if the row may leave the list, and only goes back if it stays (it leaves: %s)', async (isLeaving) => {
  isCalm = false
  let answer!: (isLeaving: boolean) => void
  const run = () => new Promise<boolean>((resolve) => (answer = resolve))
  const { drag, letGo, at, field } = open({ left: { ...left, leaves: true, run } })
  await drag(-88)
  await letGo()
  expect([at(), field()]).toEqual([-88, 'Remove'])
  // Nothing else can be done with it until then.
  await drag(-20)
  expect(at()).toBe(-88)
  answer(isLeaving)
  await flushPromises()
  expect(at()).toBe(isLeaving ? -88 : 0)
  expect(animate).toHaveBeenCalledTimes(isLeaving ? 0 : 1)
})
