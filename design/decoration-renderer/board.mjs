// node board.mjs <picture.png>...  Shows pictures next to the plant and the cactus in their real size and 2.5 times larger: out/board.png
// Run by board.sh in the shelved-dev image.
import { createRequire } from 'node:module'
const sharp = createRequire('/app/')('sharp')
const pictures = process.argv.slice(2).map((one) => { const [file, width, height] = one.split(':'); return { file: `/w/${file}`, width: +width, height: +height } })
const all = [{ file: '/a/plant.webp', width: 114, height: 124 }, ...pictures, { file: '/a/cactus.webp', width: 78, height: 131 }]
const parts = []
for (const [zoom, bottom] of [[1, 160], [2.5, 540]]) {
  let left = 20
  for (const { file, width, height } of all) {
    const w = Math.round(width * zoom), h = Math.round(height * zoom)
    parts.push({ input: await sharp(file).resize(w, h, { fit: 'contain', background: '#0000' }).toBuffer(), left, top: bottom - h })
    left += w + 14
  }
}
const oak = await sharp('/a/oak.jpg').resize(1700, 600, { fit: 'cover' }).modulate({ brightness: 0.75 }).toBuffer()
await sharp(oak).composite(parts).png().toFile('/w/out/board.png')
