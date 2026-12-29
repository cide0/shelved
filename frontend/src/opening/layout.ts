// The size of a book that is taken off the shelf, and its way to the middle of the screen.
import type { CoverSize } from '../../../shared/books.ts'
import type { Pose } from '../../../shared/shelf.ts'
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

const limit = (value: number) => Math.min(1, Math.max(0, value))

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
 */
export function layoutFor(screenWidth: number, screenHeight: number, cover?: CoverSize | null): Layout {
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
  if (cover) {
    const shape = Math.min(shapes.max, Math.max(shapes.min, cover.width / cover.height))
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
  const closedSize = cover ? Math.min(largest, Math.max(minCoverWidth, cover.width * enlarged) / width) : largest
  const lift = low ? -36 : -28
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
    below: y + lift + (height * closedSize) / 2 + 26,
  }
}

/** The same when the book is as wide as its cover (0), as its pages (1), or in between. */
export function widened(layout: Layout, part: number): Layout {
  const { width, pageWidth } = layout
  return part && width !== pageWidth ? { ...layout, width: width + (pageWidth - width) * part } : layout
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

/** How far the user's eye is from the screen, for the perspective. */
export const viewDistance = 2400

/** How far the open book is moved to the right, as its fold ends in the middle of the screen. On phones, the page stays there. */
export const foldShift = ({ single, width }: Layout, cover: number): number => (single ? 0 : (width / 2) * cover)

/** By how many degrees the spine is turned while the cover opens. On phones, it folds away under the page. */
export const spineAngle = ({ single }: Layout, cover: number): number => (single ? -90 * limit((cover - 0.15) / 0.5) : 0)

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

/** Slow at both ends. */
export const ease = (part: number): number => (part < 0.5 ? 4 * part ** 3 : 1 - (2 - 2 * part) ** 3 / 2)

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

export const placingToCss = ({ x, y, size, depth, rotation }: Placing): string =>
  `translate3d(${x}px, ${y}px, 0) scale3d(${size}, ${size}, ${size}) translateZ(${depth}px) ${toCss(rotation)}`
