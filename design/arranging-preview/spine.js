/* The rounded spine of a book. No other file is needed for this one, except spine.css.
 *
 * Seen from above, the spine is a circular arc. It bulges out by ROUND times the thickness of the book:
 *
 *      front cover  ____________
 *                 /                 depth of the bulge = ROUND * d
 *      spine     (     pages        d = thickness of the book
 *                 \____________
 *      back cover
 *
 * On the shelf a spine is one flat element with the class "rounded" (spine.css), which gives it curved ends and shading.
 * roundSpine() makes the 3D version. It cuts the same flat face into narrow strips and bends them along the arc.
 * Seen straight from the front, both look the same. So the 3D version also contains the flat face: with the class "flat" it shows
 * only that one, for the moment in which a book leaves or reaches the shelf, and nothing jumps when the strips take over.
 */
const ROUND = .24;
/* Points along the arc: x = across the spine from 0 to d, z = how far it bulges out there */
function spineArc(d, n = 11) {
  const half = d / 2, deep = d * ROUND, R = (half * half + deep * deep) / (2 * deep), A = Math.asin(half / R);
  return Array.from({ length: n + 1 }, (_, i) => { const t = -A + 2 * A * i / n; return { x: half + R * Math.sin(t), z: R * Math.cos(t) - (R - deep) }; });
}
/* face = the flat spine, d pixels wide, with everything on it (color or pattern, title). Returns a 3D group of the same size:
   place it where the flat spine would be, the bulge comes out towards its front. Its parents need transform-style: preserve-3d.
   --lap = how far the strips overlap. Set it to about 1.5px divided by the scale of the book, so no gaps show between them. */
function roundSpine(face, d) {
  const group = document.createElement('div'), p = spineArc(d); group.className = 'spine'; group.style.width = d + 'px';
  const whole = face.cloneNode(true); whole.classList.add('whole'); whole.style.transform = `translateZ(${d * ROUND}px)`; group.append(whole); face.style.setProperty('--dome', 0);
  for (let i = 0; i < p.length - 1; i++) {
    const a = p[i], b = p[i + 1], w = b.x - a.x, long = Math.hypot(w, b.z - a.z), turn = Math.asin((a.z - b.z) / long) * 180 / Math.PI, last = i === p.length - 2;
    const strip = document.createElement('div'), part = last ? face : face.cloneNode(true), inside = document.createElement('div');
    strip.className = 'slat'; strip.style.width = last ? w + 'px' : `calc(${w}px + var(--lap,1px))`; strip.style.transform = `translate3d(${a.x}px,0,${a.z}px) rotateY(${turn}deg) scaleX(${long / w})`;
    part.style.position = 'absolute'; part.style.top = '0'; part.style.left = -a.x + 'px'; part.style.width = d + 'px'; part.style.height = '100%'; strip.append(part);
    inside.className = 'slat inside'; inside.style.width = i ? `calc(${long}px + var(--lap,1px))` : long + 'px'; inside.style.transform = `translate3d(${b.x}px,0,${b.z}px) rotateY(${turn + 180}deg)`;
    group.append(strip, inside);
  }
  return group;
}
/* The outline of the pages seen from above or below, as a clip-path. The element reaches from the bulge to the other end and is d high. */
const roundPages = (d, gap = 3) => `polygon(${[...spineArc(d).map((p) => `${(d * ROUND - p.z + gap).toFixed(2)}px ${(p.x / d * 100).toFixed(2)}%`), '100% 100%', '100% 0'].join(',')})`;
