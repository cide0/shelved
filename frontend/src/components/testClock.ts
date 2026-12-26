import { vi } from 'vitest'

/**
 * Vue ignores a click on something that was drawn in the same millisecond, and only a test is that fast. With
 * this, every look at the clock is later than the one before.
 */
export function letTimePass() {
  let now = 0
  vi.spyOn(Date, 'now').mockImplementation(() => ++now)
}
