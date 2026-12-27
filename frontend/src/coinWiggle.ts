// The coin in the menu bar glows and turns left and right while coins arrive.
import { onBeforeUnmount, ref } from 'vue'
import { isCalm } from './device.ts'

/** For how many milliseconds a coin that arrives keeps it going. Many soon after each other are one movement. */
const holdTime = 130
/** How fast it gets going, and how softly it calms down. */
const riseTime = 50
const calmTime = 210
/** How long it takes to turn left and right once. */
const turnTime = 240

export function useCoinWiggle(findIcon: () => SVGElement | null | undefined) {
  const wiggling = ref(false)
  let arrived = 0
  let started = 0
  let last = 0
  /** From 0, where it is still, to 1. */
  let strength = 0
  let picture = 0

  function draw(now: number) {
    const icon = findIcon()
    const isHeld = now - arrived < holdTime
    strength += (Number(isHeld) - strength) * (1 - Math.exp((last - now) / (isHeld ? riseTime : calmTime)))
    last = now
    if (!icon || (!isHeld && strength < 0.01)) {
      icon?.removeAttribute('style')
      strength = 0
      wiggling.value = false
      return
    }
    const turned = ((now - started) / turnTime) * Math.PI * 2
    // Not every turn is as wide as the one before, so that it stays lively when many coins arrive.
    const angle = 17 * strength * Math.sin(turned) * (0.8 + 0.2 * Math.cos(turned * 0.3))
    if (!isCalm()) {
      icon.style.rotate = `${angle.toFixed(2)}deg`
      icon.style.scale = `${(1 + 0.14 * strength).toFixed(3)}`
    }
    const glow = (blur: number) => `drop-shadow(0 0 ${(blur * strength).toFixed(2)}px var(--color-gold-bright))`
    icon.style.filter = `${glow(3)} ${glow(8)}`
    picture = requestAnimationFrame(draw)
  }

  onBeforeUnmount(() => cancelAnimationFrame(picture))

  return {
    wiggling,
    /** A coin has arrived. */
    wiggle() {
      arrived = performance.now()
      if (wiggling.value) return
      wiggling.value = true
      started = last = arrived
      picture = requestAnimationFrame(draw)
    },
  }
}
