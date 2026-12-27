// Makes the webp pictures for the app from out/still.png (and the frames of a moving part). Run by pack.sh.
import { createRequire } from 'node:module'
import { existsSync, statSync } from 'node:fs'
const sharp = createRequire('/app/')('sharp')
const [still, name, width, height, frames, part, delay = '80', animatedQuality = '80'] = process.argv.slice(2)
const source = `/w/out/${still}.png`
const { data, info } = await sharp(source).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
// Where the object is. Everything else is cut off.
let [left, top, right, bottom] = [info.width, info.height, 0, 0]
for (let y = 0; y < info.height; y++) for (let x = 0; x < info.width; x++) if (data[(y * info.width + x) * 4 + 3] > 12) {
  left = Math.min(left, x); right = Math.max(right, x + 1); top = Math.min(top, y); bottom = Math.max(bottom, y + 1)
}
const box = { left, top, width: right - left, height: bottom - top }
console.log('cut to', box, 'shape', (box.width / box.height).toFixed(4))
// Three times the size on the shelf
const size = { width: width * 3, height: height * 3 }
const shrink = async (picture) => sharp(await sharp(picture).extract(box).png().toBuffer()).resize({ ...size, fit: 'fill', kernel: 'lanczos3' })
const quality = { quality: 86, alphaQuality: 95, effort: 6, smartSubsample: true }
const write = async (picture, file) => { await picture.toFile(file); console.log(file, statSync(file).size) }
if (!frames) await write((await shrink(source)).webp(quality), `/w/out/${name}.webp`)
else {
  const [px, py, pw, ph] = part.split(',').map(Number)
  const w = Math.round(pw * info.width), h = Math.round(ph * info.height)
  const at = { left: Math.round(px * info.width), top: info.height - Math.round(py * info.height) - h }
  // The edges of the moving part fade into the still picture, so there is no seam
  const soft = 26
  const mask = Buffer.alloc(w * h)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const share = Math.min(1, Math.min(x, y, w - 1 - x, h - 1 - y) / soft)
    mask[y * w + x] = Math.round(share * share * (3 - 2 * share) * 255)
  }
  const pages = []
  for (let i = 0; ; i++) {
    const file = `/w/out/${frames}-${String(i).padStart(2, '0')}.png`
    if (!existsSync(file)) break
    const moving = await sharp(file).ensureAlpha().raw().toBuffer()
    // Mixed with the see-through share, so that a flame has nothing of the still one around it
    const whole = Buffer.from(data)
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const from = (y * w + x) * 4, to = ((at.top + y) * info.width + at.left + x) * 4, m = mask[y * w + x] / 255
      const a = moving[from + 3] * m, b = data[to + 3] * (1 - m), all = a + b
      for (const c of [0, 1, 2]) whole[to + c] = all ? Math.round((moving[from + c] * a + data[to + c] * b) / all) : 0
      whole[to + 3] = Math.round(all)
    }
    pages.push(await (await shrink(await sharp(whole, { raw: { width: info.width, height: info.height, channels: 4 } }).png().toBuffer())).png().toBuffer())
  }
  await write(sharp(pages, { join: { animated: true } }).webp({ ...quality, quality: Number(animatedQuality), loop: 0, delay: pages.map(() => Number(delay)), minSize: true }), `/w/out/${name}.webp`)
  // The first frame is the still picture, so both are the same
  await write(sharp(pages[0]).webp(quality), `/w/out/${name}-still.webp`)
}
