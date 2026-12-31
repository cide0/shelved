import type { Tier } from '../../../shared/wheel.ts'
import { isCalm } from '../device.ts'
import { coinRain, confetti, confettiColors, openSky } from './confetti.ts'
import { centerOf } from './flyingCoins.ts'
import { flash } from './layer.ts'
import { play } from './sounds.ts'

/** How many milliseconds a win is celebrated at least, before the wheel can be turned again. */
const times: Record<Tier, number> = { none: 2600, common: 2300, rare: 3000, epic: 5300, jackpot: 7800, exclusive: 8600 }
/** How long "Big win!", "Jackpot!" and a won bookmark stay on the wheel. */
export const bannerTime: Partial<Record<Tier, number>> = { epic: 4000, jackpot: 6500, exclusive: 7300 }

export const showTime = (tier: Tier) =>
  new Promise<void>((resolve) => setTimeout(resolve, isCalm() ? 600 : times[tier]))

function shake(element: Element, strength: number) {
  if (isCalm()) return
  const at = (x: number, y: number, rest = '') => ({ transform: `translate(${x * strength}px, ${y * strength}px) ${rest}` })
  const frames = [
    at(0, 0),
    at(-1, 0.5, 'rotate(-0.6deg)'),
    at(1, -0.5, 'rotate(0.6deg)'),
    at(-0.5, 1 / 3),
    at(0.5, 0),
    at(0, 0),
  ]
  element.animate(frames, { duration: 450, easing: 'ease-out' })
}

/** Everything a win brings with it, apart from the coins and what the overlay itself shows. */
export function celebrate(tier: Tier, panel: Element, wheel: Element) {
  play(tier)
  if (tier === 'none') return
  openSky()
  const from = centerOf(wheel)
  const colors = confettiColors[tier]
  if (tier === 'common') return confetti(34, from, colors, { power: 0.7 })
  if (tier === 'rare') {
    shake(wheel, 4)
    return confetti(90, from, colors)
  }

  const isJackpot = tier !== 'epic'
  flash(isJackpot ? 0.9 : 0.6)
  shake(panel, isJackpot ? 10 : 7)
  confetti(isJackpot ? 160 : 110, from, colors, { power: 1.2 })
  // Two more from the corners at the bottom.
  const corner = { spread: 0.7, power: 1.5 }
  confetti(50, { x: 0, y: window.innerHeight }, colors, { ...corner, angle: -Math.PI / 3 })
  confetti(50, { x: window.innerWidth, y: window.innerHeight }, colors, { ...corner, angle: (-Math.PI * 2) / 3 })
  if (tier === 'exclusive') setTimeout(() => confetti(110, from, colors, { stars: true, power: 1.3 }), 2100)
  else coinRain(isJackpot ? 70 : 36)
  if (isJackpot) setTimeout(() => confetti(80, from, colors, { stars: true, power: 1.1 }), 900)
}
