// Turns an uploaded file into the small picture that is saved with a user.
import sharp from 'sharp'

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

/** Returns the picture as a small square WebP, or the text that says why the file cannot be used. */
export function shrinkPicture(file: Buffer): Promise<Buffer | string> {
  const result = queue.then(() => shrink(file))
  queue = result
  return result
}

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
