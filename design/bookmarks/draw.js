// Draws the bookmarks: node design/bookmarks/draw.js writes them to frontend/src/assets/bookmarks. Each one is 60 wide
// and 260 high. Only the first 75 stick out of a book, so that part has to say which one it is.
import { writeFileSync } from 'node:fs'

const folder = new URL('../../frontend/src/assets/bookmarks/', import.meta.url)
const n = (value) => +value.toFixed(2)
const range = (count) => Array.from({ length: count }, (_, i) => i)
/** The same numbers every time. */
function dice(seed) {
  return (min = 0, max = 1) => {
    seed = (seed * 16807) % 2147483647
    return min + (seed / 2147483647) * (max - min)
  }
}
const at = (x, y, radius, degrees) => {
  const angle = ((degrees - 90) * Math.PI) / 180
  return [n(x + radius * Math.cos(angle)), n(y + radius * Math.sin(angle))]
}
const path = (d, look) => `<path d="${d}" ${look}/>`
const circle = (x, y, r, look) => `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" ${look}/>`
const line = (look, width) => `fill="none" stroke="${look}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"`
const gradient = (id, colors, upright = true) =>
  `<linearGradient id="${id}" x1="0" y1="0" x2="${upright ? 0 : 1}" y2="${upright ? 1 : 0}">${colors
    .map((color, i) => `<stop offset="${n(i / (colors.length - 1))}" stop-color="${color}"/>`)
    .join('')}</linearGradient>`
const glow = (id, color, middle = 0.9) =>
  `<radialGradient id="${id}"><stop offset="0" stop-color="${color}" stop-opacity="${middle}"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></radialGradient>`
const star = (x, y, size, look) =>
  path(
    `M${n(x)} ${n(y - size)}Q${n(x)} ${n(y)} ${n(x + size)} ${n(y)}Q${n(x)} ${n(y)} ${n(x)} ${n(y + size)}Q${n(x)} ${n(y)} ${n(x - size)} ${n(y)}Q${n(x)} ${n(y)} ${n(x)} ${n(y - size)}Z`,
    look,
  )
/** The light on the left edge and the shade on the right one, which make it look like a real thing. */
const depth = `<linearGradient id="depth" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stop-color="#fff" stop-opacity=".3"/><stop offset=".14" stop-color="#fff" stop-opacity="0"/><stop offset=".8" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".34"/></linearGradient>`

/** Everything in `inside` is cut off at the outline. `over` may stand out of it. */
function bookmark(name, { outline, defs = '', inside, edge, over = '', under = '', edgeWidth = 1.6 }) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 60 260" width="60" height="260"><defs>${depth}${defs}<clipPath id="shape"><path d="${outline}"/></clipPath></defs>${under}<g clip-path="url(#shape)">${inside}<rect width="60" height="260" fill="url(#depth)"/></g>${path(outline, line(edge, edgeWidth))}${over}</svg>`
  writeFileSync(new URL(`${name}.svg`, folder), `${svg}\n`)
}

/* The one that everybody has: blocks that seem to stand out, in the purple of the app. */
{
  const cubes = range(24).flatMap((row) =>
    range(7).map((column) => {
      const x = column * 10.4 + (row % 2 ? 5.2 : 0) - 5.2
      const y = 4 + row * 9 * 1.2
      const [w, h] = [5.2, 3.6]
      const lit = (row * 5 + column * 3) % 7 === 0
      return (
        path(`M${n(x)} ${n(y)}l${w} ${h}l${-w} ${h}l${-w} ${-h}Z`, `fill="${lit ? '#F1E9FF' : '#B69CFF'}"`) +
        path(`M${n(x - w)} ${n(y + h)}l${w} ${h}v7.2l${-w} ${-h}Z`, `fill="${lit ? '#8E6CF0' : '#7054C6'}"`) +
        path(`M${n(x + w)} ${n(y + h)}l${-w} ${h}v7.2l${w} ${-h}Z`, `fill="${lit ? '#4F36A0' : '#3B2F63'}"`)
      )
    }),
  )
  const outline = 'M7 18Q7 9 16 9H44Q53 9 53 18V252L30 238L7 252Z'
  bookmark('classic', {
    outline,
    inside: `<rect width="60" height="260" fill="#573CA9"/>${cubes.join('')}${path('M10.5 19Q10.5 12.5 17 12.5H43Q49.5 12.5 49.5 19V245.5L30 233.8L10.5 245.5Z', line('#1F022F', 1.1))}`,
    edge: '#1F022F',
    over: `${circle(30, 24, 7.2, 'fill="#1F022F"')}${circle(30, 24, 5, line('#D9C2FF', 1.8))}${path('M30 24C24 12 26 3 30 1.5C34 3 36 12 30 24', line('#D9C2FF', 2.2))}`,
  })
}

/* Feathers of fire that get hotter to the bottom, with flames at the top. */
{
  const colors = ['#5E0B1E', '#8F1220', '#C4231C', '#E8461A', '#F77A1C', '#FDB02E', '#FFDF6B']
  const feathers = range(22).flatMap((row) => {
    const back = 21 - row
    const y = 28 + back * 11
    const color = colors[Math.min(6, Math.floor((back / 22) * 7))]
    const next = colors[Math.min(6, Math.floor((back / 22) * 7) + 1)]
    return range(5).map((column) => {
      const x = column * 13 + (back % 2 ? 6.5 : 0) - 2
      return (
        path(`M${n(x - 8)} ${n(y - 8)}Q${n(x - 8.5)} ${n(y + 9)} ${n(x)} ${n(y + 17)}Q${n(x + 8.5)} ${n(y + 9)} ${n(x + 8)} ${n(y - 8)}Z`, `fill="${color}" stroke="${next}" stroke-width=".9"`) +
        path(`M${n(x)} ${n(y - 6)}V${n(y + 14)}M${n(x)} ${n(y + 8)}l-4-5M${n(x)} ${n(y + 8)}l4-5M${n(x)} ${n(y + 2)}l-4-5M${n(x)} ${n(y + 2)}l4-5`, line(next, 0.7))
      )
    })
  })
  const outline =
    'M7 62C5 48 1 42 6 27C9 35 13 36 14 30C16 20 11 13 19 5C20 14 25 17 27 11C28 7 28 3 32 0C32 9 41 12 41 21C41 27 45 27 46 21C51 27 58 40 53 62V214C53 230 42 236 39 246C37 252 34 255 30 260C26 255 23 252 21 246C18 236 7 230 7 214Z'
  bookmark('phoenix', {
    outline,
    defs: gradient('fire', ['#FFF1A8', '#FDB02E', '#F0571B', '#A5151E']) + glow('heat', '#FFF6C2', 1),
    inside: `<rect width="60" height="260" fill="#5E0B1E"/>${feathers.join('')}${path('M0 0H60V40Q50 52 45 66Q38 54 30 74Q22 54 15 66Q10 52 0 40Z', 'fill="url(#fire)"')}${path('M17 58C10 45 19 39 21 27C25 33 27 32 29 22C33 31 38 32 38 40C41 38 41 35 41 32C47 43 45 52 41 58Q36 48 30 62Q24 48 17 58Z', 'fill="#FFE27A"')}${path('M25 50C22 43 28 40 29 33C33 39 36 42 34 50Q32 45 30 54Q28 45 25 50Z', 'fill="#FFFBE0"')}${circle(30, 226, 30, 'fill="url(#heat)"')}`,
    edge: '#4A0716',
  })
}

/* A night sky under a crescent moon. */
{
  const roll = dice(77)
  const stars = range(46).map(() => circle(roll(8, 52), roll(62, 206), roll(0.35, 1), `fill="#FFF6D8" opacity="${n(roll(0.45, 1))}"`))
  const figure = [[17, 88], [27, 97], [24, 112], [39, 119], [45, 105], [39, 119], [35, 137], [19, 147]]
  const outline = 'M7 70C7 57 15 49 30 49C45 49 53 57 53 70V232L30 256L7 232Z'
  const cloud = (y, color, shift) =>
    path(`M-4 ${y + 60}V${y}${range(6).map((i) => `q6 ${-9 - ((i + shift) % 3) * 3} 12 0`).join('')}V${y + 60}Z`, `fill="${color}"`)
  bookmark('moonlight', {
    outline,
    defs:
      gradient('night', ['#0B1238', '#1B1F5E', '#43307F', '#8A4C8F']) + gradient('gold', ['#FFF3C4', '#FFD75E', '#C58A1D']) + glow('shine', '#FFE9A8', 0.75),
    under: circle(30, 28, 30, 'fill="url(#shine)" opacity=".3"'),
    inside: `<rect y="40" width="60" height="220" fill="url(#night)"/>${stars.join('')}${path(`M${figure.map((point) => point.join(' ')).join('L')}`, line('#C9D0FF', 0.6))}${figure.map(([x, y]) => star(x, y, 3.4, 'fill="#FFFFFF"')).join('')}${star(16, 172, 4.4, 'fill="#FFE9A8"')}${path('M50 64L34 77', line('#FFE9A8', 1))}${star(33, 78, 3.6, 'fill="#FFF6D8"')}${cloud(200, '#B277AE', 0)}${cloud(213, '#D9A3BE', 1)}${cloud(228, '#F6D3D3', 2)}`,
    edge: '#E4AE39',
    over: `${path('M39 3.5A25.5 25.5 0 1 0 54 38A21 21 0 1 1 39 3.5Z', 'fill="url(#gold)" stroke="#8A5A0E" stroke-width="1.3" stroke-linejoin="round"')}${circle(17, 25, 2.3, 'fill="#C58A1D" opacity=".55"')}${circle(14, 34, 1.5, 'fill="#C58A1D" opacity=".55"')}${circle(23, 43, 2, 'fill="#C58A1D" opacity=".5"')}${star(42, 21, 6, 'fill="#FFF3C4" stroke="#8A5A0E" stroke-width=".7"')}`,
  })
}

/* Two koi below a breaking wave. */
{
  const waves = range(26).flatMap((row) =>
    range(5).map((column) => {
      const [x, y] = [column * 15 + (row % 2 ? 7.5 : 0), 58 + row * 8]
      return [7.4, 5, 2.6].map((r, i) => circle(x, y + 6, r, `fill="${['#0E5A72', '#137A8C', '#0E5A72'][i]}" stroke="#4FC0C4" stroke-width=".55"`)).join('')
    }),
  )
  const koi = (transform, spots) =>
    `<g transform="${transform}">${path('M-9 5Q-19 9-17 18Q-10 15-5 9ZM9 5Q19 9 17 18Q10 15 5 9Z', 'fill="#FFE7D6" opacity=".92" stroke="#F3A27C" stroke-width=".6"')}${path('M0 38Q-13 48-10 60Q-3 56 1 46Q6 55 14 54Q12 44 3 38Z', 'fill="#FFE7D6" opacity=".94" stroke="#F3A27C" stroke-width=".6"')}${path('M0-18C10-18 12-4 10 8C8 22 5 32 1 42C-4 32-8 22-10 8C-12-4-10-18 0-18Z', 'fill="#FFFaf2" stroke="#D95A2B" stroke-width=".8"')}${spots}${path('M0-4V32', line('#D95A2B', 0.8))}${circle(-5.5, -9, 1.3, 'fill="#16202A"')}${circle(5.5, -9, 1.3, 'fill="#16202A"')}${path('M-3-17Q-7-21-9-19M3-17Q7-21 9-19', line('#D95A2B', 0.8))}</g>`
  const pad = (x, y, r, turn) =>
    `<g transform="translate(${x} ${y}) rotate(${turn})">${path(`M0 0L${r} -3A${r} ${r} 0 1 0 ${r} 3Z`, 'fill="#3F9A5E" stroke="#1E6B45" stroke-width=".9"')}${path(`M0 0L${-r + 2} 0M0 0L-3 ${r - 3}M0 0L-3 ${3 - r}`, line('#8ED09A', 0.7))}</g>`
  const outline = 'M7 60C3 38 9 17 28 7C38 2 50 5 56 15C49 13 44 15 42 19C49 19 55 24 56 32C50 29 45 30 43 34C49 38 53 46 53 58V240Q53 254 39 254H21Q7 254 7 240Z'
  bookmark('koi', {
    outline,
    defs: gradient('sea', ['#1BA0AE', '#0B5F7C', '#083B5C']),
    inside: `<rect width="60" height="260" fill="#0E5A72"/>${waves.join('')}${path('M0 0H60V60Q48 70 38 60Q28 50 18 62Q9 70 0 60Z', 'fill="url(#sea)"')}${path('M12 60C10 42 16 25 34 17M20 57C19 45 24 34 37 28M29 54C29 48 32 43 40 41', line('#8FE3DF', 1.7))}${path('M0 61Q9 71 18 63Q28 51 38 61Q48 71 60 61', line('#F4FFFD', 3))}${koi('translate(25 102) rotate(16)', `${path('M-9-4C-9-16 0-19 6-15C8-8 0-2-9-4Z', 'fill="#EE5A24"')}${path('M9 8C6 18-6 17-8 12C-4 6 5 3 9 8Z', 'fill="#EE5A24"')}${path('M-4 26Q0 22 4 26L1 36Z', 'fill="#EE5A24"')}`)}${koi('translate(36 204) rotate(196) scale(.92)', `${path('M-6-16C2-19 10-14 9-6C2-3-6-7-6-16Z', 'fill="#1F2530"')}${path('M-10 4C-4 0 3 6 2 14C-4 17-9 13-10 4Z', 'fill="#EE5A24"')}${path('M7 14Q0 18 1 28Q6 24 7 14Z', 'fill="#1F2530"')}`)}${pad(13, 158, 10, 20)}${pad(49, 146, 7.5, 160)}${pad(14, 240, 9, 250)}${circle(12, 156, 3.4, 'fill="#FF9DBB"')}${circle(12, 156, 1.5, 'fill="#FFE27A"')}`,
    edge: '#062C45',
    over: `${range(5).map((i) => circle([52, 57, 47, 58, 51][i], [6, 21, 24, 39, 41][i], [1.5, 1.3, 1.1, 1.2, 1][i], 'fill="#F4FFFD" stroke="#0B5F7C" stroke-width=".5"')).join('')}`,
  })
}

/* A window of a cathedral. */
{
  const jewels = ['#C8102E', '#1746A2', '#F2B632', '#0F8A5F', '#7B2FBE', '#E8622C', '#1E9BD1', '#D94F8C']
  const lead = 'stroke="#15121C" stroke-width="1.5" stroke-linejoin="round"'
  const rose = range(12).map((i) => {
    const [a, b] = [at(30, 40, 17, i * 30), at(30, 40, 17, i * 30 + 30)]
    const [c, d] = [at(30, 40, 7, i * 30), at(30, 40, 7, i * 30 + 30)]
    return path(`M${c}L${a}A17 17 0 0 1 ${b}L${d}A7 7 0 0 0 ${c}Z`, `fill="${jewels[(i * 3) % 8]}" ${lead}`)
  })
  const panes = range(7).map((row) => {
    const y = 66 + row * 27
    const j = (i) => jewels[(row * 3 + i) % 8]
    return [
      [`M6 ${y}H30V${y + 13.5}L18 ${y}Z`, 0], [`M6 ${y}L18 ${y + 13.5}L6 ${y + 27}Z`, 1], [`M6 ${y + 27}L18 ${y + 13.5}L30 ${y + 27}Z`, 2],
      [`M54 ${y}L42 ${y + 13.5}L54 ${y + 27}Z`, 3], [`M30 ${y + 27}L42 ${y + 13.5}L54 ${y + 27}Z`, 4], [`M30 ${y}L42 ${y + 13.5}L54 ${y}Z`, 5],
      [`M6 ${y}L18 ${y + 13.5}L30 ${y}Z`, 6], [`M30 ${y}L42 ${y + 13.5}L30 ${y + 27}L18 ${y + 13.5}Z`, 7],
    ].map(([d, i]) => path(d, `fill="${j(i)}" ${lead}`)).join('') + circle(30, y + 13.5, 5, `fill="#FFF3C4" ${lead}`)
  })
  const outline = 'M7 254V46C8 26 19 10 30 1C41 10 52 26 53 46V254Z'
  bookmark('cathedral', {
    outline,
    defs: glow('sun', '#FFF6D0', 0.85) + gradient('stone', ['#8B8597', '#4C4658']),
    inside: `<rect width="60" height="260" fill="#1746A2"/>${path('M30 0L8 40L30 22L52 40Z', `fill="#F2B632" ${lead}`)}${path('M8 40L13 66H7ZM52 40L47 66H53Z', `fill="#0F8A5F" ${lead}`)}${rose.join('')}${circle(30, 40, 7, `fill="#FFF3C4" ${lead}`)}${star(30, 40, 5, 'fill="#C8102E"')}${panes.join('')}<ellipse cx="22" cy="60" rx="34" ry="62" fill="url(#sun)" opacity=".5"/><ellipse cx="38" cy="190" rx="34" ry="52" fill="url(#sun)" opacity=".34"/>`,
    edge: '#15121C',
    edgeWidth: 5,
    over: path(outline, line('url(#stone)', 2.6)),
  })
}

/* A dragon that looks out of the book. */
{
  const scales = range(25).flatMap((row) => {
    const back = 24 - row
    const y = 62 + back * 8.2
    return range(6).map((column) => {
      const x = column * 11 + (back % 2 ? 5.5 : 0)
      const color = ['#0B4A3B', '#0F6B4F', '#17885F', '#0F6B4F'][(back + column * 2) % 4]
      return (
        path(`M${n(x - 6)} ${n(y - 5)}V${n(y)}Q${n(x - 5.5)} ${n(y + 7)} ${n(x)} ${n(y + 10)}Q${n(x + 5.5)} ${n(y + 7)} ${n(x + 6)} ${n(y)}V${n(y - 5)}Z`, `fill="${color}" stroke="#062A22" stroke-width=".8"`) +
        path(`M${n(x - 3)} ${n(y)}Q${n(x - 2.5)} ${n(y + 4)} ${n(x)} ${n(y + 6)}`, line('#5FD39A', 0.9))
      )
    })
  })
  const spikes = (side) => range(9).map((i) => {
    const y = 76 + i * 18
    const x = side < 0 ? 8.5 : 51.5
    return path(`M${x} ${y}L${x + side * 8} ${y + 3}L${x} ${y + 12}Z`, 'fill="#E4AE39" stroke="#6B4308" stroke-width="1" stroke-linejoin="round"')
  }).join('')
  const outline = 'M9 74C6 60 8 45 12 35L30 17L48 35C52 45 54 60 51 74V222C51 238 37 243 30 260C23 243 9 238 9 222Z'
  bookmark('dragon', {
    outline,
    defs: gradient('horn', ['#FFF3C4', '#E4AE39', '#8A5A0E']) + gradient('face', ['#1FA36F', '#0F6B4F', '#0B4A3B']) + `<radialGradient id="eye"><stop offset="0" stop-color="#FFF38A"/><stop offset=".55" stop-color="#FFB21E"/><stop offset="1" stop-color="#D9480F"/></radialGradient>`,
    under: `${path('M17 38C6 32 3 17 8 1C13 14 22 20 26 27ZM43 38C54 32 57 17 52 1C47 14 38 20 34 27Z', 'fill="url(#horn)" stroke="#6B4308" stroke-width="1.3" stroke-linejoin="round"')}${path('M8 18Q11 17 13 15M10 25Q14 24 17 21M52 18Q49 17 47 15M50 25Q46 24 43 21', line('#8A5A0E', 1))}${spikes(-1)}${spikes(1)}`,
    inside: `<rect width="60" height="260" fill="#0B4A3B"/>${scales.join('')}${path('M0 0H60V60L46 71L30 80L14 71L0 60Z', 'fill="url(#face)" stroke="#062A22" stroke-width="1.2"')}${path('M30 17L35 32L30 62L25 32Z', 'fill="#5FD39A" stroke="#062A22" stroke-width=".9"')}${path('M10 41Q19 38 26 50Q17 56 11 50ZM50 41Q41 38 34 50Q43 56 49 50Z', 'fill="url(#eye)" stroke="#062A22" stroke-width="1.5"')}${path('M18.5 42Q21.5 47 18.5 52.5Q16 47 18.5 42ZM41.5 42Q44 47 41.5 52.5Q38.5 47 41.5 42Z', 'fill="#12070A"')}${circle(16.5, 45, 1, 'fill="#fff"')}${circle(39.5, 45, 1, 'fill="#fff"')}${path('M8 38Q19 32 27 46M52 38Q41 32 33 46', line('#062A22', 2.4))}${path('M25 70Q27 66 28 71M35 70Q33 66 32 71', line('#062A22', 1.6))}`,
    edge: '#062A22',
  })
}

/* A branch of a cherry tree. */
{
  const flower = (x, y, r, turn = 0, color = '#FFC4D6') =>
    `<g transform="translate(${x} ${y}) rotate(${turn}) scale(${n(r / 10)})">${range(5).map((i) => `<g transform="rotate(${i * 72})">${path('M0 0C-7-3-7-11-2.2-11.5L0-9.5L2.2-11.5C7-11 7-3 0 0Z', `fill="${color}" stroke="#D9628A" stroke-width=".7" stroke-linejoin="round"`)}${path('M0-2V-6', line('#D9628A', 0.7))}${circle(0, -6.6, 0.8, 'fill="#F2B632"')}</g>`).join('')}${circle(0, 0, 1.7, 'fill="#B3123F"')}</g>`
  const roll = dice(5)
  const petals = range(20).map(() => `<g transform="translate(${n(roll(10, 50))} ${n(roll(150, 246))}) rotate(${n(roll(0, 360))})">${path('M0-3.2Q3.2 0 0 3.2Q-3.2 0 0-3.2Z', `fill="${roll() > 0.5 ? '#FF9DBB' : '#FFFFFF'}"`)}</g>`)
  const outline = 'M7 40Q7 32 15 32H45Q53 32 53 40V244Q53 252 45 252Q30 243 15 252Q7 252 7 244Z'
  bookmark('blossom', {
    outline,
    defs: gradient('dawn', ['#FFF3EC', '#FFD9DF', '#F7A8C0', '#C46A9B']),
    inside: `<rect width="60" height="260" fill="url(#dawn)"/>${circle(40, 206, 17, 'fill="#FFF8E4" opacity=".7"')}${path('M-2 176C14 168 25 150 22 126C20 106 34 98 33 74C32.5 62 30 52 30 36M22 130C32 128 41 119 44 106M32 86C22 84 15 78 13 70M16 158C28 160 38 156 46 146', line('#5B3142', 3))}${path('M22 130C32 128 41 119 44 106M32 86C22 84 15 78 13 70', line('#8A5165', 1))}${petals.join('')}${flower(14, 72, 9, 10)}${flower(45, 104, 10, 40, '#FFFFFF')}${flower(20, 118, 8, 20)}${flower(43, 76, 7, 60, '#FF9DBB')}${flower(46, 144, 9, 15)}${flower(25, 142, 6.5, 50, '#FFFFFF')}${flower(12, 168, 8.5, 33, '#FF9DBB')}${flower(34, 62, 5.5, 5, '#FFFFFF')}`,
    edge: '#A83E68',
    over: `${flower(9.5, 43, 7.5, 20, '#FF9DBB')}${flower(50.5, 42, 7.5, 50, '#FFFFFF')}${flower(30, 26, 21.5, 0)}`,
  })
}

/* Northern lights above a forest, in a piece of ice. */
{
  const roll = dice(19)
  const curtain = (color, shift, opacity) =>
    range(30).map((i) => {
      const x = i * 2 + 1
      const top = 62 + shift + 14 * Math.sin(i / 3.3 + shift)
      return `<rect x="${x - 1}" y="${n(top)}" width="2.3" height="${n(46 + 12 * Math.sin(i / 2 + shift))}" fill="url(#${color})" opacity="${n(opacity * (0.65 + 0.35 * Math.sin(i * 1.9)))}"/>`
    }).join('')
  const pine = (x, y, size, color) =>
    range(4).map((i) => path(`M${x} ${n(y - size * (1 - i * 0.2))}L${n(x + size * (0.13 + i * 0.06))} ${n(y - size * (0.62 - i * 0.19))}H${n(x - size * (0.13 + i * 0.06))}Z`, `fill="${color}"`)).join('')
  const outline = 'M7 50L16 22L30 1L42 14L53 44V236L40 256H20L7 236Z'
  bookmark('aurora', {
    outline,
    defs: gradient('sky', ['#050B2A', '#0B1D4D', '#123A63', '#1E5B73']) + ['green:#5CFFB0', 'cyan:#4FD8FF', 'violet:#C07BFF'].map((pair) => {
      const [id, color] = pair.split(':')
      return `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${color}" stop-opacity="0"/><stop offset=".65" stop-color="${color}"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></linearGradient>`
    }).join('') + gradient('ice', ['#FFFFFF', '#BDF0FF', '#69B8E8']),
    inside: `<rect width="60" height="260" fill="url(#sky)"/>${range(40).map(() => circle(roll(8, 52), roll(56, 170), roll(0.3, 0.9), 'fill="#fff"')).join('')}${curtain('violet', 0, 0.8)}${curtain('green', 24, 1)}${curtain('cyan', 58, 0.75)}${path('M0 196L12 172L20 184L34 158L46 180L52 172L60 186V260H0Z', 'fill="#2B4E7E"')}${path('M12 172L16 178L13 181L10 178ZM34 158L41 171L36 169L33 174L28 169Z', 'fill="#EAF8FF"')}${path('M0 214Q30 200 60 212V260H0Z', 'fill="#DDF3FF"')}${pine(14, 224, 34, '#0A2B3C')}${pine(46, 222, 40, '#0A2B3C')}${pine(29, 232, 28, '#123F4E')}${path('M0 232Q30 224 60 234V260H0Z', 'fill="#F7FDFF"')}${path('M0 0H60V46L42 60L30 52L17 61L0 52Z', 'fill="url(#ice)"')}${path('M30 1L25 26L7 50L17 61L25 26L30 52L38 27L30 1M38 27L42 14M38 27L53 44L42 60L38 27M16 22L25 26', line('#FFFFFF', 1.2))}${path('M25 26L30 52L38 27L30 1Z', 'fill="#fff" opacity=".45"')}${path('M7 50L16 22L25 26Z', 'fill="#4FA3DC" opacity=".45"')}${path('M38 27L53 44L42 60Z', 'fill="#3E86C8" opacity=".5"')}`,
    edge: '#0B2C57',
  })
}

/* The inside of a clock. */
{
  const gear = (x, y, r, teeth, color, turn = 0, spokes = 5) => {
    const points = range(teeth * 4).map((i) => at(x, y, i % 4 === 1 || i % 4 === 2 ? r : r * 0.84, turn + ((i - 0.5) * 360) / (teeth * 4)))
    return `${path(`M${points.map((point) => point.join(' ')).join('L')}Z`, `fill="${color}" stroke="#3A2208" stroke-width="1" stroke-linejoin="round"`)}${circle(x, y, r * 0.64, 'fill="#2A1A0E" stroke="#3A2208" stroke-width=".8"')}${range(spokes).map((i) => path(`M${n(x)} ${n(y)}L${at(x, y, r * 0.68, turn + (i * 360) / spokes).join(' ')}`, line(color, r * 0.15))).join('')}${circle(x, y, r * 0.24, `fill="${color}" stroke="#3A2208" stroke-width=".8"`)}${circle(x, y, r * 0.09, 'fill="#3A2208"')}`
  }
  const outline = 'M7 50H53V240Q53 253 40 253H20Q7 253 7 240Z'
  const rivets = [60, 96, 132, 168, 204, 240].flatMap((y) => [10.5, 49.5].map((x) => circle(x, y, 1.5, 'fill="#FFE9A8" stroke="#6B4308" stroke-width=".6"')))
  bookmark('clockwork', {
    outline,
    defs: gradient('brass', ['#FFE9A8', '#D9A03A', '#8A5A14'], false) + gradient('copper', ['#F4B58A', '#B8622F']) + gradient('steel', ['#EDF1F5', '#8C97A5']),
    inside: `<rect width="60" height="260" fill="url(#brass)"/><rect x="14" y="58" width="32" height="188" rx="6" fill="#1E130B" stroke="#6B4308" stroke-width="1.4"/><clipPath id="window"><rect x="14.7" y="58.7" width="30.6" height="186.6" rx="5.4"/></clipPath><g clip-path="url(#window)">${gear(40, 82, 17, 16, 'url(#copper)', 4)}${gear(17, 104, 14, 13, 'url(#steel)', 9)}${gear(38, 126, 15.5, 15, 'url(#brass)', 2, 6)}${gear(18, 152, 16, 15, 'url(#copper)', 0)}${gear(42, 174, 14, 13, 'url(#steel)', 6)}${gear(20, 200, 17, 16, 'url(#brass)', 5, 6)}${gear(42, 224, 14, 13, 'url(#copper)', 3)}${gear(17, 238, 11, 11, 'url(#steel)', 0)}</g>${rivets.join('')}`,
    edge: '#3A2208',
    over: `${gear(30, 29, 28, 18, 'url(#brass)', 0, 6)}${circle(30, 29, 18, 'fill="#FFF8E4" stroke="#6B4308" stroke-width="1.6"')}${range(12).map((i) => path(`M${at(30, 29, i % 3 ? 15 : 13, i * 30).join(' ')}L${at(30, 29, 16.2, i * 30).join(' ')}`, line('#3A2208', i % 3 ? 0.9 : 1.7))).join('')}${path('M30 29L30 17.5M30 29L38.5 34', line('#3A2208', 2.2))}${path('M30 34L30 15', line('#C8102E', 0.8))}${circle(30, 29, 2.2, 'fill="#C8102E"')}`,
  })
}

/* A toadstool in which somebody lives. */
{
  const outline = 'M15 48H45C43 84 46 112 51 140C55 168 55 200 53 226Q52 252 30 252Q8 252 7 226C5 200 5 168 9 140C14 112 17 84 15 48Z'
  const cap = 'M1 48C-1 20 14 1 30 1C46 1 61 20 59 48C59 55 50 58 30 58C10 58 1 55 1 48Z'
  const glass = (x, y, w, h) => `<rect x="${x - w / 2}" y="${y}" width="${w}" height="${h}" rx="${w / 2}" fill="url(#lamp)" stroke="#6B4308" stroke-width="1.7"/>${path(`M${x} ${y}V${y + h}M${x - w / 2} ${y + h * 0.55}H${x + w / 2}`, line('#6B4308', 1.1))}`
  const blade = (x, height, lean, color) => path(`M${x - 2.2} 256Q${x - 1} ${256 - height / 2} ${x + lean} ${256 - height}Q${x + 2} ${256 - height / 2} ${x + 2.2} 256Z`, `fill="${color}"`)
  const small = (x, y, size, color) => `${path(`M${x - size * 0.2} ${y}V${y - size * 0.7}H${x + size * 0.2}V${y}Z`, 'fill="#FFF3DC" stroke="#8A6A4A" stroke-width=".6"')}${path(`M${x - size * 0.65} ${y - size * 0.6}Q${x} ${y - size * 1.7} ${x + size * 0.65} ${y - size * 0.6}Z`, `fill="${color}" stroke="#5E0B1E" stroke-width=".7"`)}`
  bookmark('toadstool', {
    outline,
    defs: gradient('stem', ['#D9C3A0', '#FFF6E2', '#F3E2C2']) + `<radialGradient id="cap" cx=".36" cy=".25" r=".9"><stop offset="0" stop-color="#FF7A5C"/><stop offset=".45" stop-color="#DB2525"/><stop offset="1" stop-color="#86101F"/></radialGradient><radialGradient id="lamp"><stop offset="0" stop-color="#FFF9C9"/><stop offset="1" stop-color="#FFB931"/></radialGradient>${glow('light', '#FFD75E', 0.7)}`,
    inside: `<rect width="60" height="260" fill="url(#stem)"/>${range(9).map((i) => path(`M${10 + i * 5} 48Q${12 + i * 4.5} 130 ${6 + i * 6} 256`, line('#DCC59E', 0.8))).join('')}${circle(30, 90, 17, 'fill="url(#light)"')}${glass(30, 80, 13, 19)}${circle(22, 132, 13, 'fill="url(#light)"')}${glass(22, 124, 9, 14)}${path('M20 238V206Q20 193 31 193Q42 193 42 206V238Z', 'fill="#9A5B2C" stroke="#4A2A12" stroke-width="1.8"')}${path('M25.5 197V238M31 193V238M36.5 197V238', line('#6E3D1A', 1))}${circle(38, 217, 1.7, 'fill="#FFD75E" stroke="#4A2A12" stroke-width=".6"')}${circle(31, 206, 3.6, 'fill="url(#lamp)" stroke="#4A2A12" stroke-width="1.1"')}${path('M56 236C42 228 53 214 45 202C38 190 50 178 43 164C38 154 45 146 42 138', line('#3F8A4A', 1.7))}${[[45, 202], [48, 190], [43, 166], [46, 178], [43, 146], [49, 218]].map(([x, y], i) => path(`M${x} ${y}q${i % 2 ? 7 : -7}-6 ${i % 2 ? 6 : -6} 3Z`, 'fill="#5FB35F" stroke="#2D6B38" stroke-width=".5"')).join('')}${range(15).map((i) => blade(4 + i * 3.8, 12 + ((i * 7) % 11), (i % 3) * 2 - 2, ['#2D6B38', '#4FA052', '#7CC46A'][i % 3])).join('')}${small(13, 247, 9, '#F2B632')}${small(47, 249, 8, '#E86A92')}`,
    edge: '#6B4A2A',
    over: `${path('M8 53Q30 66 52 53Q44 61 30 61Q16 61 8 53Z', 'fill="#C9AE84"')}${path(cap, 'fill="url(#cap)" stroke="#5E0B1E" stroke-width="1.6"')}${[[20, 17, 5.8], [40, 13, 4], [44, 31, 6.8], [27, 36, 5], [10, 36, 4.6], [31, 6, 2.3], [54, 43, 3], [15, 50, 2.6], [38, 49, 3]].map(([x, y, r]) => `<ellipse cx="${x}" cy="${y}" rx="${r}" ry="${n(r * 0.86)}" fill="#FFF8EC" stroke="#F0CFC0" stroke-width=".7"/>`).join('')}${path('M6 36C7 21 14 10 22 6', line('#FFD2C4', 1.5))}`,
  })
}

/* A black cat that looks over the edge of the page. */
{
  const roll = dice(31)
  const paw = (x, y, turn, size) => `<g transform="translate(${n(x)} ${n(y)}) rotate(${turn}) scale(${size})" fill="#FFD75E"><ellipse cy="2.5" rx="3.6" ry="3"/>${[[-4, -1.5], [-1.5, -4], [1.5, -4], [4, -1.5]].map(([a, b]) => circle(a, b, 1.3, '')).join('')}</g>`
  const paws = range(7).map((i) => paw(i % 2 ? 40 : 21, 108 + i * 18, i % 2 ? 14 : -12, 0.95))
  const fur = range(90).map(() => {
    const [x, y] = [roll(8, 52), roll(84, 246)]
    return path(`M${n(x)} ${n(y)}l${n(roll(-1, 1))} 4`, line('#3A3550', 0.6))
  })
  const outline = 'M7 74C3 62 2 44 5 32L7 3Q8 0 11 3L22 16Q30 13 38 16L49 3Q52 0 53 3L55 32C58 44 57 62 53 74V228Q53 254 30 254Q7 254 7 228Z'
  bookmark('cat', {
    outline,
    defs: gradient('coat', ['#2B2740', '#191627', '#0F0D19']) + `<radialGradient id="iris"><stop offset="0" stop-color="#F3FF9A"/><stop offset=".6" stop-color="#A5E04A"/><stop offset="1" stop-color="#3E8F3A"/></radialGradient>`,
    inside: `<rect width="60" height="260" fill="url(#coat)"/>${fur.join('')}${path('M9 22L10 8L19 18Q12 20 9 22ZM51 22L50 8L41 18Q48 20 51 22Z', 'fill="#E58AA0"')}${paws.join('')}${path('M7 76Q30 90 53 76V84Q30 98 7 84Z', 'fill="#C8102E" stroke="#6E0A1C" stroke-width=".9"')}${path('M46 254C58 236 40 230 42 214', line('#453F60', 0))}`,
    edge: '#6E6696',
    edgeWidth: 1.3,
    over: `<ellipse cx="17.5" cy="37" rx="9" ry="9.5" fill="url(#iris)" stroke="#07060C" stroke-width="1.5"/><ellipse cx="42.5" cy="37" rx="9" ry="9.5" fill="url(#iris)" stroke="#07060C" stroke-width="1.5"/><ellipse cx="18.5" cy="37.5" rx="4.2" ry="7.5" fill="#07060C"/><ellipse cx="41.5" cy="37.5" rx="4.2" ry="7.5" fill="#07060C"/>${circle(16.5, 33.5, 2.2, 'fill="#fff"')}${circle(39.5, 33.5, 2.2, 'fill="#fff"')}${circle(20.5, 41, 1, 'fill="#fff"')}${circle(43.5, 41, 1, 'fill="#fff"')}${path('M27 49.5H33L30 53.5Z', 'fill="#F29BB0" stroke="#07060C" stroke-width=".6"')}${path('M30 53.5V56M30 56Q26.5 60.5 22.5 57M30 56Q33.5 60.5 37.5 57', line('#8F86B8', 1.3))}${path('M19 51L4 48M19 54L3 55.5M41 51L56 48M41 54L57 55.5', line('#E9E5F7', 0.8))}${circle(30, 92, 6, 'fill="#FFD75E" stroke="#8A5A0E" stroke-width="1.1"')}${path('M25 90.5H35M30 93.5V97', line('#8A5A0E', 1.2))}${circle(28, 88.5, 1.2, 'fill="#FFF8DC"')}`,
  })
}
