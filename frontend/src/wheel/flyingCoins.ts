// Coins of the user that fly up to the balance in the menu bar, which counts them as they land.
import { formatCoins, landCoins } from '../coins.ts'
import { isCalm } from '../device.ts'
import { clinkLandings, clinkTwice, spill } from './clinks.ts'
import { drawCoin, prepareCoin } from './coinPicture.ts'
import type { Point } from './confetti.ts'
import { clearCanvas, layerEmpty, raiseLayer, showFor, stayOnTop, track } from './layer.ts'

const flightTime = 1050
/** The part of the flight in which a coin bursts out of the place where it starts. */
const burstPart = 0.28
/** For wins on the wheel, from this amount on: how many coins fly, and for how many milliseconds they keep starting. */
const showers = [
  [7500, 220, 6500],
  [5000, 140, 3400],
  [2500, 90, 2200],
  [0, 30, 900],
] as const

interface Size {
  count: number
  launchTime: number
}
/** What the user gets every day is no jackpot: 6 coins for a quote, 8 for a new book and 12 for one they have read. */
function handful(amount: number): Size {
  const count = Math.min(amount, 30, Math.round(4 + amount / 125))
  return { count, launchTime: count * 60 }
}

interface Flight {
  start: number
  duration: number
  burst: Point
  /** How far beside the balance the curve bends up to it. */
  bend: number
  halfTurns: number
}
interface Shower {
  from: Point
  to: Point
  flights: Flight[]
  /** Called for each coin that lands. */
  land: () => void
}

const findBalance = () => document.querySelector<HTMLElement>('[data-balance]')

export function centerOf(element: Element): Point {
  const { left, top, width, height } = element.getBoundingClientRect()
  return { x: left + width / 2, y: top + height / 2 }
}

const mix = (a: number, b: number, part: number) => a + (b - a) * part

let context: CanvasRenderingContext2D | null | undefined
let showing: Shower[] = []

function drawFlight({ from, to }: Shower, { burst, bend, halfTurns }: Flight, part: number, ratio: number) {
  let { x, y } = burst
  let size: number
  if (part <= burstPart) {
    const out = 1 - (1 - part / burstPart) ** 2
    x = mix(from.x, x, out)
    y = mix(from.y, y, out)
    size = mix(0.3, 1.15, out)
  } else {
    // It stays at the top of the burst for a moment, and then gets pulled in along a curve.
    const on = ((part - burstPart) / (1 - burstPart)) ** 1.7
    // It arrives from below, or from the left, and so never crosses the number next to the coin.
    const middle = { x: to.x + bend, y: Math.max(to.y + 90, mix(y, to.y, 0.5)) }
    x = mix(mix(x, middle.x, on), mix(middle.x, to.x, on), on)
    y = mix(mix(y, middle.y, on), mix(middle.y, to.y, on), on)
    size = mix(1.15, 0.6, on)
  }
  context!.globalAlpha = part === 1 ? 0.4 : Math.min(1, part * 16)
  drawCoin(context!, ratio, x, y, size, part * halfTurns)
}

function drawCoins(now: number) {
  const ratio = clearCanvas(context!)
  const coin = findBalance()?.querySelector('svg')
  for (const shower of showing) {
    // The balance gets wider as it counts up. If it is gone, they fly on to where it was.
    if (coin) shower.to = centerOf(coin)
    shower.flights = shower.flights.filter((flight) => {
      const part = (now - flight.start) / flight.duration
      // The last picture shows it exactly in the middle of the coin in the balance.
      if (part >= 0) drawFlight(shower, flight, Math.min(1, part), ratio)
      if (part >= 1) shower.land()
      return part < 1
    })
  }
  showing = showing.filter(({ flights }) => flights.length)
  if (showing.length) requestAnimationFrame(drawCoins)
  else context!.canvas.remove()
}

/** "+500" rises where the coins come from. */
function showAmount(amount: number, { x, y }: Point, coin: Element) {
  const label = document.createElement('div')
  label.className = 'amount'
  label.append(coin.cloneNode(true), `+${formatCoins(amount)}`)
  label.style.left = `${x}px`
  label.style.top = `${y}px`
  const frames = [
    { opacity: 0, transform: 'translate(-50%, -30%) scale(0.6)' },
    { opacity: 1, transform: 'translate(-50%, -90%) scale(1.1)', offset: 0.2 },
    { opacity: 1, transform: 'translate(-50%, -130%) scale(1)', offset: 0.7 },
    { opacity: 0, transform: 'translate(-50%, -170%) scale(1)' },
  ]
  showFor(label, frames, { duration: 1600, easing: 'ease-out' })
}

/**
 * The balance is below the open overlay, so a copy of it lies exactly over the real one while coins land in it. It
 * follows the real one with every picture, as that gets wider, its coin wiggles, and it moves with the window.
 */
function liftBalance(real: HTMLElement): { copy: HTMLElement; letGo: () => void } {
  const copy = real.cloneNode(true) as HTMLElement
  delete copy.dataset.balance
  // The real one is the button.
  copy.inert = true
  copy.classList.add('balance')
  function follow() {
    const now = findBalance()
    if (now) {
      const { left, top, width, height } = now.getBoundingClientRect()
      Object.assign(copy.style, { left: `${left}px`, top: `${top}px`, width: `${width}px`, height: `${height}px` })
      if (copy.textContent !== now.textContent) copy.replaceChildren(...now.cloneNode(true).childNodes)
      copy.querySelector('svg')!.style.cssText = now.querySelector('svg')!.style.cssText
    }
    if (!copy.isConnected) return
    stayOnTop()
    requestAnimationFrame(follow)
  }
  // Once the copy is on the page, and always after the coins of the same picture have landed.
  requestAnimationFrame(follow)
  follow()
  return {
    copy,
    letGo: () => showFor(copy, [{ opacity: 1 }, { opacity: 0 }], { duration: 400, delay: 500, easing: 'ease-in' }),
  }
}

/** Lets won coins fly from the wheel to the balance, which already contains them. Ends when the last one has landed. */
export function flyCoins(amount: number, wheel: Element): Promise<void> {
  const [, count, launchTime] = showers.find(([least]) => amount >= least)!
  return fly(amount, centerOf(wheel), { count, launchTime })
}

/** The same for all other coins. They start in the middle of the screen if nobody knows a better place. */
export async function flyEarned(amount: number, place?: Point) {
  const coin = findBalance()?.querySelector('svg')
  if (!coin) return landCoins(amount)
  if (!isCalm()) prepareCoin(coin)
  const { clientWidth, clientHeight } = document.documentElement
  const { x, y } = place ?? { x: clientWidth / 2, y: clientHeight / 2 }
  // Not so close to the edge that the amount would be cut off.
  const within = (value: number, margin: number, size: number) => Math.max(margin, Math.min(value, size - margin))
  await fly(amount, { x: within(x, 60, clientWidth), y: within(y, 60, clientHeight) }, handful(amount))
  await layerEmpty()
}

function fly(amount: number, from: Point, { count, launchTime }: Size): Promise<void> {
  const balance = findBalance()
  context ??= isCalm() ? undefined : document.createElement('canvas').getContext('2d')
  if (isCalm() || !balance || !context) {
    landCoins(amount)
    clinkTwice()
    return Promise.resolve()
  }

  const coin = balance.querySelector('svg')!
  const layer = raiseLayer()
  // More coins spread wider.
  const spread = 1 + Math.min(count, 90) / 90
  spill(Math.min(count, 6))
  showAmount(amount, from, coin)

  const flights = Array.from({ length: count }, (_, i): Flight => {
    const angle = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.3
    const reach = (45 + Math.random() * 85) * spread
    const duration = flightTime + Math.random() * 250
    return {
      start: performance.now() + (i * launchTime) / count,
      duration,
      burst: { x: from.x + Math.cos(angle) * reach, y: from.y + Math.sin(angle) * reach },
      bend: 20 - Math.random() * 150,
      halfTurns: duration / (280 + Math.random() * 220),
    }
  })
  void clinkLandings(
    flights.map(({ start, duration }) => start + duration),
    Math.min(count, Math.round(30 * Math.max(1, launchTime / 1800))),
  )

  // Each coin brings the same, and the last one the rest.
  const share = Math.floor(amount / count)
  let landed = 0
  return track(
    new Promise((resolve) => {
      function land() {
        landed++
        landCoins(landed === count ? amount - share * (count - 1) : share)
        if (landed < count) return
        letGo()
        resolve()
      }
      if (!showing.length) requestAnimationFrame(drawCoins)
      showing.push({ from, to: centerOf(coin), flights, land })
      const { copy, letGo } = liftBalance(balance)
      layer.append(copy, context!.canvas)
      copy.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, easing: 'ease-out' })
    }),
  )
}
