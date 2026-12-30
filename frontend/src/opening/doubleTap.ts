// Two quick taps with a finger on the same element of a page, for example on a quote.
import { isPhone } from '../device.ts'

/** Whether one event came soon after the other, at most this many pixels away. */
const isClose = (from: PointerEvent, to: PointerEvent, way: number) =>
  to.timeStamp - from.timeStamp <= 350 && Math.hypot(to.clientX - from.clientX, to.clientY - from.clientY) <= way

/**
 * Listeners for the element. They only watch, so everything else that a finger does there stays as it is.
 * `use` gets the event that ends the second tap.
 */
export function useDoubleTap(use: (event: PointerEvent) => void) {
  let start: PointerEvent | undefined
  let first: PointerEvent | undefined

  return {
    pointerdown(event: PointerEvent) {
      const isOnButton = (event.target as Element).closest('button, a')
      // A second finger is not primary, and ends the tap of the first one.
      const canTap = isPhone() && event.pointerType !== 'mouse' && event.isPrimary && !isOnButton
      start = canTap ? event : undefined
      if (!canTap) first = undefined
    },
    // A finger that turns or scrolls the page never gets here, as the book or the browser has taken it over.
    pointerup(event: PointerEvent) {
      const [tap, before] = [start, first]
      start = first = undefined
      if (!tap || !isClose(tap, event, 10)) return
      if (before && isClose(before, tap, 30)) use(event)
      else first = tap
    },
  }
}
