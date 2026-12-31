// The small plates on which the number of the page is, one below the other: enamel with a rim of metal, as on the bookmarks.
// make.sh cuts them apart. BookmarkLook shows one of them on each bookmark.
import { Sheet, clamp, color, cover, distance, fbm, step, times } from '../kit.js'

const gold = color('#e9b95c'), silver = color('#cfd6e2')
const plates = [['#2a1470', gold], ['#0d1f6b', gold], ['#0b3a35', gold], ['#650d1c', gold], ['#141a45', silver]]
const [width, height] = [42, 21]
const middle = (i) => 26 + i * 52

export default function draw() {
  const paths = plates.map((_, i) => { const c = new Path2D(); c.roundRect(30 - width / 2, middle(i) - height / 2, width, height, height / 2); return c })
  const shapes = paths.map((path) => cover((c) => c.fill(path)))
  const sheet = new Sheet(cover((c) => paths.forEach((path) => c.fill(path))), 3)
  plates.forEach(([hex, metal], i) => {
    const far = distance(shapes[i]), enamel = color(hex)
    sheet.lay(shapes[i], (x, y, k) => {
      const d = far[k]
      if (d < 1.9) return { height: 2.6 + 1.5 * Math.sqrt(clamp(1 - ((d - 0.95) / 1) ** 2)), color: metal, metal: 1, rough: 0.22 }
      // A thin line of metal runs around in the enamel
      if (d > 2.7 && d < 3.05) return { height: 2.75, color: metal, metal: 1, rough: 0.25 }
      return { height: 2.5 + 0.25 * step(3, 9, d), color: times(enamel, 0.8 + 0.4 * fbm(x / 7, y / 7)), metal: 0, rough: 0.12 }
    })
  })
  return sheet.maps()
}
