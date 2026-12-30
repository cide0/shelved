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

/** How the coin is turned right now, and how strongly it glows, from 0 to 1. */
export interface Wiggle {
  /** In degrees. */
  angle: number
  scale: number
  strength: number
}
let hasCanvas = false
let drawn: Wiggle | undefined

/**
 * While coins fly, a canvas over the page draws the coin that wiggles. If the coin on the page wiggled, phones would
 * have to draw a part of the page again for each picture, which is too slow for some.
 */
export const wiggleOnCanvas = (isOn: boolean) => void (hasCanvas = isOn)
/** What the canvas has to draw, if anything. The coin on the page is hidden meanwhile. */
export const drawnWiggle = () => drawn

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
      drawn = undefined
      strength = 0
      wiggling.value = false
      return
    }
    const turned = ((now - started) / turnTime) * Math.PI * 2
    // Not every turn is as wide as the one before, so that it stays lively when many coins arrive.
    const angle = 17 * strength * Math.sin(turned) * (0.8 + 0.2 * Math.cos(turned * 0.3))
    const scale = 1 + 0.14 * strength
    if (hasCanvas) {
      // One picture later, as the canvas may already have been drawn for this one.
      if (drawn) icon.style.visibility = 'hidden'
      drawn = { angle, scale, strength }
    } else {
      if (!isCalm()) {
        icon.style.rotate = `${angle.toFixed(2)}deg`
        icon.style.scale = `${scale.toFixed(3)}`
      }
      const glow = (blur: number) => `drop-shadow(0 0 ${(blur * strength).toFixed(2)}px var(--color-gold-bright))`
      icon.style.filter = `${glow(3)} ${glow(8)}`
    }
    picture = requestAnimationFrame(draw)
  }

  onBeforeUnmount(() => {
    cancelAnimationFrame(picture)
    drawn = undefined
  })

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
