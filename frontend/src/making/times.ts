// When everything happens while a cover is made, in seconds, and how it speeds up and slows down.

export const clamp = (value: number, min = 0, max = 1) => Math.min(max, Math.max(min, value))
/** How much of the time between two moments is over, from 0 to 1. */
export const part = (time: number, from: number, to: number) => clamp((time - from) / (to - from))
export const mix = (from: number, to: number, share: number) => from + (to - from) * share
export const smooth = (share: number) => share * share * (3 - 2 * share)
export const slowing = (share: number) => 1 - (1 - share) ** 3
export const hurrying = (share: number) => share ** 3
/** Up and down again. */
export const hill = (share: number) => Math.sin(clamp(share) * Math.PI)

/** How long some of it takes. */
export const lengths = { cut: 0.28, roll: 0.85, stamp: 0.3, press: 0.15 }

/** `shapes` is how many the part with the most of them has. Each one is stamped after the one below it. */
export function timesOf(shapes: number) {
  const stamps = 2.3
  const label = stamps + shapes * lengths.stamp
  const join = label + 0.55
  const flip = join + 0.5
  const glue = flip + 0.65
  const lower = glue + 0.45
  const close = lower + 0.35
  const show = close + 0.7
  // From `ready` on, the finished book can be turned.
  return { firstCut: 0.3, secondCut: 0.68, spread: 0.98, roll: 1.25, stamps, label, join, flip, glue, lower, close, show, ready: show + 1, end: show + 1.5 }
}
export type Times = ReturnType<typeof timesOf>

/** What happens at a moment, to be read. The finished book needs no words. */
export function stepAt(times: Times, time: number): string {
  const steps: [from: number, text: string][] = [
    [times.show, ''],
    [times.glue - 0.15, 'Gluing in the pages'],
    [times.join, 'Joining the cover'],
    [times.stamps - 0.1, 'Stamping your design'],
    [times.roll - 0.1, 'Rolling on the colors'],
  ]
  return steps.find(([from]) => from <= time)?.[1] ?? 'Cutting the boards'
}
