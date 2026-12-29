import { expect, it, vi } from 'vitest'
import { cutSteps, findStep, wholeSteps, type Step } from './firstPage.ts'

const order = [...wholeSteps, ...cutSteps]

it('leaves a page as it is if everything fits', () => {
  const fits = vi.fn(() => true)
  expect(findStep(fits)).toEqual({ size: 1, comment: 1 })
  expect(fits).toHaveBeenCalledTimes(1)
})

it('finds the first step that fits, without trying many of them', () => {
  for (const wanted of order) {
    const fits = vi.fn((step: Step) => order.indexOf(step) >= order.indexOf(wanted))
    expect(findStep(fits)).toBe(wanted)
    expect(fits.mock.calls.length).toBeLessThanOrEqual(8)
  }
})

it('never cuts off a comment that fits with small letters, even if it would not fit with the button below it', () => {
  const smallest = wholeSteps.at(-1)!
  expect(findStep((step) => step === smallest || (step.commentLines ?? Infinity) < 5)).toBe(smallest)
})

it('keeps the letters of the comment readable', () => {
  // 1.125rem is the usual size.
  for (const { comment } of order) expect(comment * 18).toBeGreaterThanOrEqual(12)
})

it('ends with the smallest page if nothing fits', () => {
  expect(findStep(() => false)).toMatchObject({ titleLines: 1, commentLines: 1 })
})
