// Coins of the user that fly to the balance in the menu bar, which counts them as they land.
import { drawnWiggle, wiggleOnCanvas } from '../coinWiggle.ts'
import { formatCoins, landCoins } from '../coins.ts'
import { isCalm } from '../device.ts'
import { clinkLandings, clinkTwice, prepareClinks, spill } from './clinks.ts'
import { drawCoin, drawWiggle, prepareCoin } from './coinPicture.ts'
import type { Point } from './confetti.ts'
import { clearCanvas, layerEmpty, raiseLayer, removeAfter, showFor, stayOnTop, track } from './layer.ts'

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
  /** How many milliseconds after the first coin it starts. */
  after: number
  duration: number
  burst: Point
  /** How far beside the balance the curve bends up to it. */
  bend: number
  halfTurns: number
}
interface Shower {
  /** When the first coin starts. */
  start: number
  from: Point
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
/** For the coin in the balance. */
let coinContext: CanvasRenderingContext2D | null | undefined
/** When a coin was last flying. */
let lastFlight = 0
let finish: (() => void) | undefined
/** The middle of the coin in the balance. If the balance is gone, they fly on to where it was. */
let to: Point

function drawFlight({ from }: Shower, { burst, bend, halfTurns }: Flight, part: number, ratio: number) {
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
    // It arrives from below, or from the left, and so never crosses the number next to the coin. On phones, the
    // balance is at the bottom, and it arrives from above.
    const half = mix(y, to.y, 0.5)
    const isLow = to.y > window.innerHeight / 2
    const middle = { x: to.x + bend, y: isLow ? Math.min(to.y - 90, half) : Math.max(to.y + 90, half) }
    x = mix(mix(x, middle.x, on), mix(middle.x, to.x, on), on)
    y = mix(mix(y, middle.y, on), mix(middle.y, to.y, on), on)
    size = mix(1.15, 0.6, on)
  }
  context!.globalAlpha = part === 1 ? 0.4 : Math.min(1, part * 16)
  drawCoin(context!, ratio, x, y, size, part * halfTurns)
}

function drawCoins(now: number) {
  const ratio = clearCanvas(context!)
  for (const shower of showing) {
    shower.flights = shower.flights.filter((flight) => {
      const part = (now - shower.start - flight.after) / flight.duration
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

/**
 * Shows the coin in the balance while it wiggles. It has a small canvas of its own, as it goes on after the last coin has
 * landed, and to show the large one takes phones much longer.
 */
function openCoin(layer: HTMLElement) {
  coinContext ??= document.createElement('canvas').getContext('2d')
  if (!coinContext) return
  coinContext.canvas.className = 'coin'
  layer.append(coinContext.canvas)
  lastFlight = performance.now()
  if (finish) return
  // Without the last picture of the flight before, as the balance may have moved since.
  coinContext.canvas.width = 0
  void track(new Promise<void>((resolve) => (finish = resolve)))
  wiggleOnCanvas(true)
  requestAnimationFrame(drawBalanceCoin)
}

function drawBalanceCoin(now: number) {
  const { canvas } = coinContext!
  const wiggle = drawnWiggle()
  if (wiggle) {
    Object.assign(canvas.style, { left: `${to.x}px`, top: `${to.y}px` })
    drawWiggle(coinContext!, wiggle)
  }
  if (showing.length) lastFlight = now
  // It only starts after the first coin has landed.
  if (wiggle || now - lastFlight < 200) return void requestAnimationFrame(drawBalanceCoin)
  wiggleOnCanvas(false)
  canvas.remove()
  finish?.()
  finish = undefined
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

/** Goes up whenever the balance may have another place on the screen, apart from a change of its number. */
let moves = 0
for (const change of ['scroll', 'resize']) window.addEventListener(change, () => moves++, { capture: true, passive: true })

/** The coin and the number of a balance, which are all that changes in it. */
const partsOf = (balance: HTMLElement) =>
  [balance.querySelector('svg')!, balance.querySelector('svg + span')!.firstChild as Text] as const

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
  const [copiedCoin, copiedNumber] = partsOf(copy)
  let last: HTMLElement | undefined
  let parts = partsOf(real)
  let movesSeen = 0
  function follow() {
    // It is only looked for again when it is gone, as this happens with every picture.
    const now = last?.isConnected ? last : findBalance()
    if (now) {
      if (now !== last) parts = partsOf(now)
      const [coin, number] = parts
      const isLonger = copiedNumber.data.length !== number.data.length
      if (copiedNumber.data !== number.data) copiedNumber.data = number.data
      // Measuring it makes the browser arrange the page once more, so that only happens when it can be somewhere else.
      // All digits are equally wide.
      if (moves !== movesSeen || now !== last || isLonger) {
        const { left, top, width, height } = now.getBoundingClientRect()
        to = centerOf(coin)
        Object.assign(copy.style, { left: `${left}px`, top: `${top}px`, width: `${width}px`, height: `${height}px` })
        last = now
        movesSeen = moves
      }
      if (copiedCoin.style.cssText !== coin.style.cssText) copiedCoin.style.cssText = coin.style.cssText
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
    // The canvas with the coin has to stay above it, as the coin in the copy is hidden while it wiggles.
    letGo: () => removeAfter(copy, [{ opacity: 1 }, { opacity: 0 }], { duration: 400, delay: 500, easing: 'ease-in' }),
  }
}

/** For a request that may bring coins, so that not everything has to be made in the moment when they start. */
export function prepareFlight() {
  const coin = findBalance()?.querySelector('svg')
  if (!coin || isCalm()) return
  prepareCoin(coin)
  prepareClinks()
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

/** To show all that is new on the page takes the browser a moment. This ends when it is done with the first picture. */
const firstPicture = () =>
  new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))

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
  showAmount(amount, from, coin)

  const flights = Array.from({ length: count }, (_, i): Flight => {
    const angle = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.3
    const reach = (45 + Math.random() * 85) * spread
    const duration = flightTime + Math.random() * 250
    return {
      after: (i * launchTime) / count,
      duration,
      burst: { x: from.x + Math.cos(angle) * reach, y: from.y + Math.sin(angle) * reach },
      bend: 20 - Math.random() * 150,
      halfTurns: duration / (280 + Math.random() * 220),
    }
  })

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
      const shower: Shower = { start: Infinity, from, flights, land }
      showing.push(shower)
      const { copy, letGo } = liftBalance(balance)
      layer.append(copy)
      openCoin(layer)
      layer.append(context!.canvas)
      copy.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, easing: 'ease-out' })
      // Otherwise, the first coins would skip the part of their flight in which the browser is still busy.
      void firstPicture().then(() => {
        const start = (shower.start = performance.now())
        void spill(Math.min(count, 6))
        void clinkLandings(
          flights.map(({ after, duration }) => start + after + duration),
          Math.min(count, Math.round(30 * Math.max(1, launchTime / 1800))),
        )
      })
    }),
  )
}
