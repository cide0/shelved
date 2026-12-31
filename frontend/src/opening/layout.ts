// The size of a book that is taken off the shelf, and its way to the middle of the screen.
import type { CoverSize } from '../../../shared/books.ts'
import type { Pose } from '../../../shared/shelf.ts'
import { bookmarkSize } from '../bookmarks.ts'
import type { OnScreen } from '../shelf.ts'
import { combine, toCss, turnAround, turnSideways, type Rotation } from './rotation.ts'
import { barelyTurned } from './sheet.ts'
import { bulgeOf } from './spineArc.ts'

export interface Layout {
  /** Shows one page at a time. */
  single: boolean
  /** A phone that is held sideways. */
  low: boolean
  /** Of the cover, and usually also of a page. */
  width: number
  /** Pages are wider than a slim cover if nobody could read on them otherwise. */
  pageWidth: number
  height: number
  /** The middle of the open book on the screen. */
  x: number
  y: number
  /** How many lines of the title fit on a plain cover, above two lines with the author. */
  titleLines: number
  /** Around the text on a page. */
  padding: number
  /** How big the closed book is compared to the open one, and how much higher it is. */
  closedSize: number
  lift: number
  /** Where the buttons below the closed book start. */
  below: number
}

/** Covers outside of these shapes get stripes in the color of the book, as nobody could read on such pages. */
const shapes = { min: 0.55, max: 1 }
/** Narrower pages have no room for the buttons of a quote. */
const minPageWidth = 288
/** How many pixels of the screen one of the picture may get before it looks blurry. */
const enlarged = 1.25
/** But the title on a very small picture should still be readable. */
const minCoverWidth = 200
/** Left and right of the open book together, so that it stays beside the X. */
const besides = 160

/**
 * With the size of a `cover`, the book has the same shape. If the picture is too small for the screen, the closed book
 * is smaller too. The pages are still as large as they can be.
 *
 * What is below the closed book usually has enough room. If more is there, its height is given as `rows`, and the closed
 * book makes room for it. On a phone that is held sideways, it is always a single row.
 */
export function layoutFor(screenWidth: number, screenHeight: number, cover?: CoverSize | null, rows = 0): Layout {
  const low = screenHeight < 500
  const single = low || screenWidth < 760
  let width: number
  let height: number
  let y = screenHeight / 2
  if (low) {
    height = screenHeight - 28
    width = Math.min(screenWidth - besides, 480)
  } else if (single) {
    width = Math.min(screenWidth - 32, 460)
    height = Math.min(screenHeight - 168, width * 1.62)
    // Between the X at the top and the rows below the closed book.
    y = 68 + (screenHeight - 68 - 84) / 2
  } else {
    width = Math.min((screenWidth - besides) / 2, 500)
    height = Math.min(screenHeight - 120, width * 1.46)
    width = Math.min(width, height * 0.74)
  }
  const usualWidth = width
  // Held sideways, a plain cover would be as wide as its pages, and leave no room beside it for the rating.
  const proportions = cover ?? (rows && low ? { width: 2, height: 3 } : undefined)
  if (proportions) {
    const shape = Math.min(shapes.max, Math.max(shapes.min, proportions.width / proportions.height))
    // A slim cover may be higher than other books, as far as there is room.
    if (!low) height = single ? screenHeight - 168 : screenHeight - 120
    width = Math.min(width, height * shape)
    height = width / shape
  }
  // The pages on a phone that is held sideways are so low that they need all of the width.
  const pageWidth = Math.round(Math.max(width, low ? usualWidth : Math.min(usualWidth, minPageWidth)))
  width = Math.round(width)
  height = Math.round(height)
  // Small phones need the space for up to three rows below it.
  const largest = low ? 0.74 : single && screenHeight < 700 ? 0.8 : 0.86
  let closedSize = cover ? Math.min(largest, Math.max(minCoverWidth, cover.width * enlarged) / width) : largest
  let lift = low ? -36 : -28
  let gap = 26
  if (rows && !low) {
    gap = 18
    // Below the X on phones. On wider screens, the X is beside the book.
    const top = single ? 72 : 40
    const bottom = screenHeight - 8 - rows - gap
    const half = (height * closedSize) / 2
    // It moves up first, and only gets smaller if that is not enough.
    if (y + lift + half > bottom) {
      closedSize = Math.min(closedSize, (bottom - top) / height)
      lift = bottom - (height * closedSize) / 2 - y
    }
  }
  return {
    single,
    low,
    width,
    pageWidth,
    height,
    x: screenWidth / 2,
    y,
    // The sizes of both texts are in BookFront.
    titleLines: Math.floor((height * 0.86 - width * 0.14) / (width * 0.114)),
    padding: single ? 26 : 38,
    closedSize,
    lift,
    below: y + lift + (height * closedSize) / 2 + gap,
  }
}

/** How wide the bookmark is that sticks out of the book. Its head fits above the closed book, which may be drawn smaller. */
export function bookmarkWidth({ y, lift, width: bookWidth, height, closedSize }: Layout): number {
  const { width, head } = bookmarkSize
  const room = y + lift - (height * closedSize) / 2 - 8
  const onScreen = Math.min(72, bookWidth * closedSize * 0.2, (room * width) / head)
  return Math.max(24, onScreen) / closedSize
}
/** From the middle of the cover to that of the bookmark, as a part of the width. */
export const bookmarkAcross = 0.14
/** How far below the front of the book it is. The cover itself is a bit thicker than nothing. */
export const bookmarkDepth = (at: number, thickness: number): number => 5 + at * (thickness - 10)

/** The same when the book is as wide as its cover (0), as its pages (1), or in between. */
export function widened(layout: Layout, part: number): Layout {
  const { width, pageWidth } = layout
  return part && width !== pageWidth ? { ...layout, width: width + (pageWidth - width) * part } : layout
}

/** For a cover whose shape is only known when its book is already on the screen. Everything else is the same in both. */
export function layoutBetween(from: Layout, to: Layout, part: number): Layout {
  const mix = (key: 'width' | 'height' | 'closedSize' | 'lift' | 'below') => from[key] + (to[key] - from[key]) * part
  return {
    ...to,
    width: mix('width'),
    height: mix('height'),
    closedSize: mix('closedSize'),
    lift: mix('lift'),
    below: mix('below'),
  }
}

/** A closed book is turned by this many degrees, so that a part of its spine stays visible. */
const restAngle = 28
export const restRotation = turnSideways(restAngle)
/** The same from behind, for the back. */
export const backRotation = turnSideways(180 - restAngle)

/** Where the 3D book is: its middle from the middle of the layout, and its one size for width and height. */
export interface Placing {
  x: number
  y: number
  size: number
  /** How far it is moved back, so that the side that faces the user is not enlarged by the perspective. */
  depth: number
  rotation: Rotation
  /** While it still has the shape of its picture in a list, one of the two is less than 1. */
  stretch?: { x: number; y: number }
}

/** For a book that is turned sideways by this many degrees. */
function depthAt(degrees: number, { width }: Layout, thickness: number): number {
  const radians = (degrees * Math.PI) / 180
  return -(Math.sin(radians) * (width / 2 + bulgeOf(thickness)) + (Math.cos(radians) * thickness) / 2)
}

/** The closed book in the middle, turned in any direction. */
export const closedPlacing = (layout: Layout, thickness: number, rotation = restRotation): Placing => ({
  x: 0,
  y: layout.lift,
  size: layout.closedSize,
  depth: depthAt(restAngle, layout, thickness),
  rotation,
})

/** By how many pixels the cover of the open book stands out beside the pages. */
const rim = 8

/**
 * How much bigger the cover is than the pages of the open book. It is one number for both directions, so the cover can
 * be the enlarged front of the closed book, with every letter at the same place.
 */
export const coverSizeOf = ({ width }: Layout): number => (width + rim) / width

/** How far the cover of the open book is above its pages. Browsers would mix them up otherwise. */
export const coverLift = 1

/** Seen straight from the front, exactly where the cover is when it opens. The pages below it begin at the same fold. */
export const frontPlacing = (layout: Layout, thickness: number): Placing => {
  const size = coverSizeOf(layout)
  return {
    x: rim / 2,
    y: 0,
    size,
    depth: depthAt(0, layout, thickness) + coverLift / size,
    rotation: turnSideways(barelyTurned),
  }
}

/** Mixes everything but the rotation, which needs its own way. */
export function placingBetween(from: Placing, to: Placing, part: number, rotation: Rotation): Placing {
  const mix = (a: number, b: number) => a + (b - a) * part
  return {
    x: mix(from.x, to.x),
    y: mix(from.y, to.y),
    size: mix(from.size, to.size),
    depth: mix(from.depth, to.depth),
    rotation,
  }
}

/** A book on the shelf, as it is on the screen. */
export interface Spot {
  x: number
  y: number
  height: number
  angle: number
}

export const spotOf = ({ x, y, angle }: Pose, height: number, { left, top, scale }: OnScreen): Spot => ({
  x: left + x * scale,
  y: top + y * scale,
  height: height * scale,
  angle,
})

/** From how many pixels away the book is seen. */
export const viewDistance = 2400

/** Slow at both ends. */
export const ease = (part: number): number => (part < 0.5 ? 4 * part ** 3 : 1 - (2 - 2 * part) ** 3 / 2)

const limit = (value: number) => Math.min(1, Math.max(0, value))

export interface Flight extends Placing {
  /** How far it is pulled out, from 0 to 1. Until then, only its spine can be seen. */
  out: number
  /** How far it is on its way to the middle, from 0 to 1. */
  arrived: number
}

/**
 * The way from the shelf (0) to the middle (1). The book is pulled out in the angle it has on the shelf and
 * only then turns straight.
 */
export function flightAt(part: number, spot: Spot, layout: Layout, thickness: number): Flight {
  const out = limit(part / 0.3)
  const arrived = ease(limit((part - 0.22) / 0.78))
  const mix = (from: number, to: number) => from + (to - from) * arrived
  const tilt = (spot.angle * Math.PI) / 180
  const pulled = spot.height * 0.1 * ease(out)
  const angle = mix(90, restAngle)
  return {
    x: mix(spot.x + Math.sin(tilt) * pulled - layout.x, 0),
    y: mix(spot.y - Math.cos(tilt) * pulled - layout.y, layout.lift),
    size: mix((spot.height / layout.height) * (1 + 0.1 * ease(out) * (1 - arrived)), layout.closedSize),
    depth: depthAt(angle, layout, thickness),
    rotation: combine(turnAround(0, 0, 1, spot.angle * (1 - arrived)), turnSideways(angle)),
    out,
    arrived,
  }
}

/** The same, but a book from a list sets off sooner and lands more gently, as nothing has to be pulled out first. */
const glide = (part: number): number => ease(part ** 0.75)

/**
 * The same from a picture of its cover in a list. The book lies there with its front to the user and has exactly the
 * place and the shape of the picture, so nothing can be seen of its spine. It gets its own shape on the way.
 */
export function flightFrom(
  part: number,
  picture: Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>,
  layout: Layout,
  thickness: number,
): Flight {
  const arrived = glide(part)
  const mix = (from: number, to: number) => from + (to - from) * arrived
  const angle = mix(0, restAngle)
  const [across, along] = [picture.width / layout.width, picture.height / layout.height]
  const size = Math.max(across, along)
  return {
    x: mix(picture.left + picture.width / 2 - layout.x, 0),
    y: mix(picture.top + picture.height / 2 - layout.y, layout.lift),
    size: mix(size, layout.closedSize),
    stretch: { x: mix(across / size, 1), y: mix(along / size, 1) },
    depth: depthAt(angle, layout, thickness),
    rotation: turnSideways(angle),
    out: 1,
    arrived,
  }
}

/** With a `distance`, it is seen from there, straight on. Otherwise, the element around it has to say so. */
export const placingToCss = (
  { x, y, size, depth, rotation, stretch = { x: 1, y: 1 } }: Placing,
  distance?: number,
): string =>
  `translate3d(${x}px, ${y}px, 0) ${distance ? `perspective(${distance}px) ` : ''}scale3d(${size * stretch.x}, ${size * stretch.y}, ${size}) translateZ(${depth}px) ${toCss(rotation)}`
