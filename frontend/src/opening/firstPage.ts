// How everything on the first page of a book fits, however long the texts and however small the book: step by step,
// there is less space and the texts get smaller. Only then, texts are cut off.

export interface Step {
  /** Of the space between the texts and of the title, up to 1. */
  size: number
  /** Of the letters of the comment, up to 1. */
  comment: number
  /** If there is a limit, how many lines of the title and the comment are shown. */
  titleLines?: number
  commentLines?: number
}

/** What fits, and for which content. */
export interface Fit {
  content: string
  step: Step
}

const round = (value: number) => Math.round(value * 100) / 100

/** With all of the comment. The first step is how a page usually looks. */
export const wholeSteps: readonly Step[] = [
  // Texts that are already small do not get much smaller.
  ...Array.from({ length: 11 }, (_, i) => round(1 - i * 0.05)).map((size) => ({ size, comment: Math.max(0.78, size) })),
  { size: 0.4, comment: 0.74 },
  { size: 0.3, comment: 0.7 },
  // Letters of 12 pixels. Nobody likes to read smaller ones.
  { size: 0.2, comment: 0.667 },
  { size: 0.2, comment: 0.667, titleLines: 3 },
]

/** More lines than the highest page has room for. */
const mostLines = 48
/** With the beginning of the comment. */
export const cutSteps: readonly Step[] = [
  ...Array.from({ length: mostLines }, (_, i) => mostLines - i).map((commentLines) => ({
    size: 0.2,
    comment: 0.667,
    titleLines: commentLines > 3 ? 3 : 2,
    commentLines,
  })),
  { size: 0.2, comment: 0.667, titleLines: 1, commentLines: 1 },
]

/** The first step that fits, or the last one. Each one needs less room than the one before. */
function firstFitting(steps: readonly Step[], fits: (step: Step) => boolean): Step {
  let low = 0
  let high = steps.length - 1
  while (low < high) {
    const middle = (low + high) >> 1
    if (fits(steps[middle]!)) high = middle
    else low = middle + 1
  }
  return steps[low]!
}

/** Tries as few steps as possible, as the browser has to lay out the page for each of them. */
export function findStep(fits: (step: Step) => boolean): Step {
  const [usual, ...smaller] = wholeSteps
  if (fits(usual!)) return usual!
  return fits(smaller.at(-1)!) ? firstFitting(smaller, fits) : firstFitting(cutSteps, fits)
}
