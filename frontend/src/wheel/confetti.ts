// Confetti, sparkling stars and coins that rain over the whole screen, all on one canvas.
import type { Tier } from '../../../shared/wheel.ts'
import { isCalm } from '../device.ts'
import { drawCoin, paint } from './coinPicture.ts'
import { clearCanvas, raiseLayer, track } from './layer.ts'

export interface Point {
  x: number
  y: number
}

/** Something that falls. */
interface Piece {
  start: number
  duration: number
  draw: (context: CanvasRenderingContext2D, ratio: number, passed: number) => void
}

const gravity = 520
const star = [[0.5, 0], [0.61, 0.39], [1, 0.5], [0.61, 0.61], [0.5, 1], [0.39, 0.61], [0, 0.5], [0.39, 0.39]] as const

export const confettiColors = {
  common: ['--color-accent', '--color-wheel-bright', '--color-gold-bright', '--color-text'],
  rare: ['--color-accent', '--color-wheel-bright', '--color-wheel-deep', '--color-gold-bright', '--color-text'],
  epic: ['--color-accent', '--color-gold', '--color-gold-bright', '--color-gold-shine', '--color-wheel-bright'],
  jackpot: ['--color-gold', '--color-gold-bright', '--color-gold-shine', '--color-gold-deep', '--color-text'],
  exclusive: ['--color-holo-pink', '--color-holo-violet', '--color-holo-ice', '--color-holo-lilac', '--color-holo-shine'],
} satisfies Partial<Record<Tier, string[]>>

const between = (min: number, max: number) => min + Math.random() * (max - min)

let context: CanvasRenderingContext2D | null | undefined
let pieces: Piece[] = []
let finish: (() => void) | undefined

/** Opens the canvas under everything else in the layer. */
export function openSky() {
  const layer = raiseLayer()
  context ??= document.createElement('canvas').getContext('2d')
  if (context) layer.prepend(context.canvas)
}

function add(count: number, create: (i: number) => Piece) {
  if (isCalm() || !context) return
  pieces.push(...Array.from({ length: count }, (_, i) => create(i)))
  if (finish) return
  void track(new Promise<void>((resolve) => (finish = resolve)))
  requestAnimationFrame(drawSky)
}

function drawSky(now: number) {
  const ratio = clearCanvas(context!)
  pieces = pieces.filter(({ start, duration }) => now - start <= duration)
  if (!pieces.length) {
    finish?.()
    finish = undefined
    return
  }
  for (const piece of pieces) if (now >= piece.start) piece.draw(context!, ratio, now - piece.start)
  requestAnimationFrame(drawSky)
}

/** Everything is gone with the next picture, for a new spin. */
export const clearSky = () => void (pieces = [])

interface Burst {
  /** How fast it is, compared to others. */
  power?: number
  /** The direction, which is up by default, and how far it spreads. Both in radians. */
  angle?: number
  spread?: number
  stars?: boolean
}

/** Bursts out of a point, falls down and tumbles. */
export function confetti(
  count: number,
  from: Point,
  colors: string[],
  { power = 1, angle = -Math.PI / 2, spread = Math.PI * 1.6, stars = false }: Burst = {},
) {
  add(count, (i) => {
    const direction = angle + (Math.random() - 0.5) * spread
    const speed = between(320, 820) * power
    const spin = (between(-900, 900) * Math.PI) / 180
    const duration = between(1600, 2800)
    const color = paint(`var(${colors[i % colors.length]})`)
    const isRound = i % 3 === 0
    return {
      start: performance.now() + Math.random() * 120,
      duration,
      draw(context, ratio, passed) {
        const time = passed / 1000
        // The air slows it down.
        const way = (speed * (1 - Math.exp(-2.2 * time))) / 2.2
        const x = from.x + Math.cos(direction) * way + Math.sin(time * 6 + i) * 12
        const y = from.y + Math.sin(direction) * way + gravity * time * time * 0.5
        const cos = Math.cos(spin * time)
        const sin = Math.sin(spin * time)
        const tumble = Math.cos(spin * time * 1.7)
        context.globalAlpha = Math.min(1, (1 - passed / duration) * 4)
        context.fillStyle = color
        context.setTransform(ratio * cos, ratio * sin, -ratio * sin * tumble, ratio * cos * tumble, x * ratio, y * ratio)
        context.beginPath()
        if (stars) for (const [x, y] of star) context.lineTo((x - 0.5) * 14, (y - 0.5) * 14)
        else if (isRound) context.arc(0, 0, 4.5, 0, Math.PI * 2)
        else context.rect(-4.5, -7, 9, 14)
        context.fill()
      },
    }
  })
}

/** How far down a coin is that starts slowly and then drops fast: the curve cubic-bezier(0.4, 0, 1, 1) of CSS. */
function fallen(part: number): number {
  let low = 0
  let high = 1
  for (let i = 0; i < 14; i++) {
    const middle = (low + high) / 2
    if (3 * (1 - middle) ** 2 * middle * 0.4 + 3 * (1 - middle) * middle ** 2 + middle ** 3 < part) low = middle
    else high = middle
  }
  const at = (low + high) / 2
  return 3 * (1 - at) * at ** 2 + at ** 3
}

export function coinRain(count: number) {
  add(count, () => {
    const duration = between(1300, 2300)
    const halfTurns = duration / between(260, 520)
    const x = Math.random() * window.innerWidth
    const drift = between(-60, 60)
    const size = between(0.7, 1.5)
    return {
      start: performance.now() + Math.random() * 1500,
      duration,
      draw(context, ratio, passed) {
        const part = passed / duration
        // Asking the window for its height would make the browser arrange the page for each coin.
        const y = -40 + (context.canvas.height / ratio + 80) * fallen(part)
        context.globalAlpha = 1
        drawCoin(context, ratio, x + drift * part, y, size, part * halfTurns)
      },
    }
  })
}
