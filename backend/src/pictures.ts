// Opens all pictures that come from outside: profile pictures and covers of books.
import sharp from 'sharp'
import type { CoverSize } from '../../shared/books.ts'

// The content decides which format a file has. Only these three can be opened: the others are rare or
// can do more than show pixels, such as SVG.
sharp.block({ operation: ['VipsForeignLoad'] })
sharp.unblock({
  operation: ['VipsForeignLoadJpegBuffer', 'VipsForeignLoadPngBuffer', 'VipsForeignLoadWebpBuffer'],
})
// It would keep opened pictures in memory, but each one is only needed once.
sharp.cache(false)

const size = 256
// More than the cameras of most phones have. A picture of this size can need 500 MB while it is shrunk.
const maxPixels = 50_000_000

// One picture after the other, so that several large ones together do not fill up the memory.
let queue: Promise<unknown> = Promise.resolve()

function inTurn<Result>(open: () => Promise<Result>): Promise<Result> {
  const result = queue.then(open)
  queue = result
  return result
}

/** Returns the picture as a small square WebP, or the text that says why the file cannot be used. */
export const shrinkPicture = (file: Buffer): Promise<Buffer | string> => inTurn(() => shrink(file))

export interface OpenedCover {
  /** Those of a much smaller version of it. */
  pixels: Uint8ClampedArray
  /** Of the picture itself. */
  size: CoverSize
}

/** Returns nothing when the file is no cover. */
export const openCover = (file: Buffer): Promise<OpenedCover | undefined> =>
  inTurn(async () => {
    try {
      const { width, height } = await sharp(file, { limitInputPixels: maxPixels }).metadata()
      // Some services answer with an empty picture when they have none.
      if (width < 30 || height < 30) return
      const pixels = await sharp(file, { failOn: 'error', limitInputPixels: maxPixels })
        .resize(100, 100, { fit: 'inside' })
        .toColorspace('srgb')
        .flatten({ background: 'white' })
        .ensureAlpha()
        .raw()
        .timeout({ seconds: 10 })
        .toBuffer()
      return { pixels: new Uint8ClampedArray(pixels), size: { width, height } }
    } catch {
      return
    }
  })

/** Whether two files show the same, no matter how large they are. Expects that both can be opened. */
export const showTheSame = (one: Buffer, other: Buffer): Promise<boolean> =>
  inTurn(async () => {
    const [a, b] = await Promise.all(
      [one, other].map((file) =>
        sharp(file, { limitInputPixels: maxPixels })
          .resize(16, 24, { fit: 'fill' })
          .flatten({ background: 'white' })
          .greyscale()
          .raw()
          .timeout({ seconds: 10 })
          .toBuffer(),
      ),
    )
    const difference = a!.reduce((sum, value, i) => sum + Math.abs(value - b![i]!), 0) / a!.length
    return difference < 20
  })

async function shrink(file: Buffer): Promise<Buffer | string> {
  try {
    // Only reads how large the picture says it is.
    const { width, height } = await sharp(file, { limitInputPixels: false }).metadata()
    if (width * height > maxPixels) return 'This picture is too large. Use at most 50 megapixels.'
    // Photos of some phones have small mistakes, which are only warnings. sharp turns a photo the right
    // way, converts its colors for the web and leaves out all metadata, such as the place.
    return await sharp(file, { autoOrient: true, failOn: 'error', limitInputPixels: maxPixels })
      .resize(size, size)
      .webp()
      .timeout({ seconds: 10 })
      .toBuffer()
  } catch {
    return 'This file can’t be used. Choose a JPEG, PNG or WebP picture.'
  }
}
