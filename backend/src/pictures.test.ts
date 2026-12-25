import { crc32 } from 'node:zlib'
import sharp from 'sharp'
import { describe, expect, it } from 'vitest'
import { shrinkPicture } from './pictures.ts'

const wrongFile = 'This file can’t be used. Choose a JPEG, PNG or WebP picture.'
const colors = { red: { r: 255, g: 0, b: 0 }, green: { r: 0, g: 255, b: 0 }, blue: { r: 0, g: 0, b: 255 } }

/** A picture made of stripes from left to right. */
function stripes(names: (keyof typeof colors)[], width: number, height: number) {
  const stripe = width / names.length
  return sharp({ create: { width, height, channels: 3, background: 'white' } }).composite(
    names.map((name, index) => ({
      input: { create: { width: stripe, height, channels: 3 as const, background: colors[name] } },
      left: index * stripe,
      top: 0,
    })),
  )
}

const plain = (width = 300, height = 200) => stripes(['red'], width, height)

async function shrunk(file: Buffer): Promise<Buffer> {
  const picture = await shrinkPicture(file)
  if (typeof picture === 'string') throw new Error(picture)
  return picture
}

/** Which color a place of the picture has. */
async function colorAt(picture: Buffer, left: number, top: number) {
  const place = sharp(picture).extract({ left, top, width: 1, height: 1 }).removeAlpha()
  const values = [...(await place.raw().toBuffer())]
  return Object.keys(colors)[values.indexOf(Math.max(...values))]
}

describe('shrinkPicture', () => {
  it.each(['jpeg', 'png', 'webp'] as const)('makes a small square WebP out of %s', async (format) => {
    const picture = await shrunk(await plain().toFormat(format).toBuffer())
    expect(await sharp(picture).metadata()).toMatchObject({ format: 'webp', width: 256, height: 256 })
    expect(await colorAt(picture, 128, 128)).toBe('red')
    expect(picture.length).toBeLessThan(20_000)
  })

  it('keeps the middle of the picture', async () => {
    const picture = await shrunk(await stripes(['red', 'green', 'blue'], 900, 300).png().toBuffer())
    for (const left of [4, 128, 251]) expect(await colorAt(picture, left, 128)).toBe('green')
  })

  it('makes small pictures bigger, so that all have the same size', async () => {
    const picture = await shrunk(await plain(20, 10).png().toBuffer())
    expect(await sharp(picture).metadata()).toMatchObject({ width: 256, height: 256 })
  })

  it('turns photos the right way', async () => {
    // Phones save a photo as the sensor sees it. 6 means: turn it to the right by a quarter.
    const file = await stripes(['red', 'blue'], 600, 300).withMetadata({ orientation: 6 }).jpeg().toBuffer()
    const picture = await shrunk(file)
    for (const left of [10, 245]) {
      expect(await colorAt(picture, left, 10)).toBe('red')
      expect(await colorAt(picture, left, 245)).toBe('blue')
    }
  })

  it('removes the place and everything else that is not the picture', async () => {
    const file = await plain()
      .withExif({ IFD0: { Make: 'Phone maker' }, IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '52/1 31/1 0/1' } })
      .withXmp('<x:xmpmeta xmlns:x="adobe:ns:meta/"><secret/></x:xmpmeta>')
      .withIccProfile('p3')
      .jpeg()
      .toBuffer()
    expect(file.toString('latin1')).toMatch(/Exif[^]*Phone maker/)
    const picture = await shrunk(file)
    const { exif, xmp, icc, iptc, orientation } = await sharp(picture).metadata()
    expect([exif, xmp, icc, iptc, orientation]).toEqual(Array(5).fill(undefined))
    expect(picture.toString('latin1')).not.toMatch(/EXIF|XMP|ICCP|Phone maker|secret/)
  })

  it('uses only the first picture of an animation', async () => {
    const frames = [await plain().png().toBuffer(), await stripes(['blue'], 300, 200).png().toBuffer()]
    const file = await sharp(frames, { join: { animated: true } }).webp().toBuffer()
    expect((await sharp(file).metadata()).pages).toBe(2)
    const picture = await shrunk(file)
    expect((await sharp(picture).metadata()).pages).toBeUndefined()
    expect(await colorAt(picture, 128, 128)).toBe('red')
  })

  it('accepts photos with a harmless mistake, as some phones make them', async () => {
    const file = await plain().jpeg({ mozjpeg: false }).toBuffer()
    // The end of the spectral selection, which has to be 63 in a normal JPEG.
    const scan = file.indexOf(Buffer.from([0xff, 0xda]))
    file[scan + 2 + file.readUInt16BE(scan + 2) - 2] = 0
    expect(await colorAt(await shrunk(file), 128, 128)).toBe('red')
  })

  it.each(['gif', 'tiff', 'avif'] as const)('refuses %s', async (format) => {
    expect(await shrinkPicture(await plain().toFormat(format).toBuffer())).toBe(wrongFile)
  })

  it.each([
    ['nothing', ''],
    ['a text', 'This is not a picture.'],
    // Could load other files or take endless time.
    ['SVG', '<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"><rect width="9" height="9"/></svg>'],
    ['a web page', '<!doctype html><script>alert(1)</script>'],
  ])('refuses %s', async (_name, content) => {
    expect(await shrinkPicture(Buffer.from(content))).toBe(wrongFile)
  })

  it('refuses a picture that ends too early or is damaged', async () => {
    for (const format of ['jpeg', 'png', 'webp'] as const) {
      const file = await stripes(['red', 'green', 'blue'], 900, 600).toFormat(format).toBuffer()
      expect(await shrinkPicture(file.subarray(0, file.length / 2))).toBe(wrongFile)
      expect(await shrinkPicture(file.subarray(0, 20))).toBe(wrongFile)
    }
  })

  it('refuses a picture with more than 50 megapixels before it unpacks it', async () => {
    const largest = sharp({ create: { width: 8000, height: 6250, channels: 3, background: 'red' } })
    expect(typeof (await shrinkPicture(await largest.jpeg().toBuffer()))).toBe('object')

    // Only the first bytes say how large it is, so a tiny file can claim to be huge.
    const file = await plain(10, 10).png().toBuffer()
    file.writeUInt32BE(8000, 16)
    file.writeUInt32BE(6251, 20)
    file.writeUInt32BE(crc32(file.subarray(12, 29)), 29)
    expect(await shrinkPicture(file)).toBe('This picture is too large. Use at most 50 megapixels.')
  })

  it('works through many pictures one after the other, also after a wrong one', async () => {
    const good = await plain().png().toBuffer()
    const results = await Promise.all([good, Buffer.from('wrong'), good, good].map(shrinkPicture))
    expect(results.map((result) => typeof result)).toEqual(['object', 'string', 'object', 'object'])
  })
})
