import { expect, it } from 'vitest'
import { buttonTop, handleEnd, handlePlace } from './controls.ts'

const size = { width: 40, height: 140 }
const upright = { x: 500, y: 315, angle: 0 }
const onScreen = { left: 0, top: 100, scale: 1 }
const screen = { width: 1000, height: 900, top: 90 }

it('puts the handle above the end of the book, also when it is tilted', () => {
  expect(handlePlace(size, upright, onScreen, 1)).toMatchObject({ x: 500, y: 415 - 70 - 46 })
  const { x, y } = handlePlace(size, { ...upright, angle: 90 }, onScreen, 1)
  expect([x, y]).toEqual([616, expect.closeTo(415)])
})

it('uses the other end if there is no room on the screen', () => {
  expect(handleEnd(size, upright, onScreen, screen)).toBe(1)
  expect(handleEnd(size, upright, { ...onScreen, top: -200 }, screen)).toBe(-1)
})

it('puts the button below the board, or above the book and the handle if there is no room', () => {
  expect(buttonTop(size, upright, onScreen, screen, 1)).toBe(100 + 385 + 7 + 12)
  const low = { ...screen, height: 530 }
  expect(buttonTop(size, upright, onScreen, low, 1)).toBeLessThanOrEqual(299 - 24 - 48)
})
