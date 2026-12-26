// Where the round handle and the button of a picked book are. They keep their size at every zoom, so
// everything in here is in the pixels of the screen, except the pose and the size of the book.
import type { Pose } from '../../shared/shelf.ts'
import { bounds, corners, type Size } from './arrange/geometry.ts'
import { belowBoard, type OnScreen } from './shelf.ts'

/** From the end of the book to the middle of the handle. */
const stemLength = 46
/** Half of the handle and some space around it. */
const knobRoom = 34
const buttonHeight = 48
const margin = 12

/** 1 = the handle is at the upper end of the book, -1 = at its lower end. */
export type End = 1 | -1

interface Screen {
  width: number
  height: number
  /** Where the part with the shelf starts. */
  top: number
}

const centerOf = (pose: Pose, { left, top, scale }: OnScreen) => ({
  x: left + pose.x * scale,
  y: top + pose.y * scale,
})

function alongBook(size: Size, pose: Pose, onScreen: OnScreen, distance: number) {
  const { x, y } = centerOf(pose, onScreen)
  const radians = (pose.angle * Math.PI) / 180
  const far = (size.height / 2) * onScreen.scale + distance
  return (end: End) => ({ x: x + Math.sin(radians) * far * end, y: y - Math.cos(radians) * far * end })
}

/** The upper end, unless the handle is outside of the screen there and not at the lower end. */
export function handleEnd(size: Size, pose: Pose, onScreen: OnScreen, screen: Screen): End {
  const at = alongBook(size, pose, onScreen, stemLength)
  const isVisible = (end: End) => {
    const { x, y } = at(end)
    return x > 28 && x < screen.width - 28 && y > 28 && y < screen.height - 28
  }
  return !isVisible(1) && isVisible(-1) ? -1 : 1
}

export function handlePlace(size: Size, pose: Pose, onScreen: OnScreen, end: End) {
  const from = alongBook(size, pose, onScreen, 0)(end)
  const to = alongBook(size, pose, onScreen, stemLength)(end)
  return { ...to, stem: { ...from, length: stemLength, angle: Math.atan2(to.y - from.y, to.x - from.x) } }
}

/** The upper edge of the button: below the board, or above the book if there is no room. */
export function buttonTop(size: Size, pose: Pose, onScreen: OnScreen, screen: Screen, end: End): number {
  const { top, bottom } = bounds(corners(size, pose))
  const toScreen = (y: number) => onScreen.top + y * onScreen.scale
  const handle = handlePlace(size, pose, onScreen, end)
  const middle = centerOf(pose, onScreen).y

  let y = Math.max(belowBoard(pose, onScreen), toScreen(bottom)) + margin
  if (handle.y > middle + 20) y = Math.max(y, handle.y + knobRoom)
  if (y + buttonHeight + 8 > screen.height) {
    y = toScreen(top) - margin - buttonHeight
    if (handle.y < middle - 20) y = Math.min(y, handle.y - knobRoom - buttonHeight)
  }
  return Math.min(screen.height - margin - buttonHeight, Math.max(screen.top + 4, y))
}
