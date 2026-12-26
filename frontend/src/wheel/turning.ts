import { fieldAt } from './fields.ts'
import { play } from './sounds.ts'

// First a little back, then round and round, slowing down.
const windUpTime = 380
const windUpDegrees = 14
const spinTime = 6200

// The pointer is knocked aside by each peg, and a spring pulls it back.
const kick = 700
const stiffness = 520
const damping = 38
const maxSwing = 24

interface Turn {
  from: number
  to: number
  /** Draws the wheel at an angle, and the pointer swung aside by some degrees. */
  draw: (angle: number, swing: number) => void
  /** Ends it early, when nobody sees the wheel any more. */
  isOver: () => boolean
}

/** Turns the wheel, with a tick for each peg. In a tab in the background it stands still, and goes on at its end. */
export function turnWheel({ from, to, draw, isOver }: Turn): Promise<void> {
  play('whoosh')
  const back = from - windUpDegrees
  let field = fieldAt(-from)
  let lastTick = 0
  let swing = 0
  let speed = 0

  return new Promise((resolve) => {
    let start: number | undefined
    let before: number | undefined
    function step(now: number) {
      if (isOver()) return resolve()
      start ??= now
      const passed = now - start
      const time = now - (before ?? now - 16)
      before = now
      const windUp = Math.min(1, passed / windUpTime)
      const part = Math.min(1, Math.max(0, passed - windUpTime) / spinTime)
      const angle =
        windUp < 1
          ? from - windUpDegrees * (0.5 - 0.5 * Math.cos(Math.PI * windUp))
          : back + (to - back) * (1 - (1 - part) ** 4)

      const current = fieldAt(-angle)
      if (current !== field) {
        field = current
        speed = Math.min(speed + kick, kick * 1.2)
        if (now - lastTick > 28) {
          lastTick = now
          play('tick')
        }
      }
      // In small steps, so that a slow picture does not make it jump.
      for (let left = Math.min(time, 64) / 1000; left > 0; left -= 0.004) {
        const seconds = Math.min(left, 0.004)
        speed += (-stiffness * swing - damping * speed) * seconds
        swing += speed * seconds
      }
      const isStill = part === 1 && Math.abs(swing) <= 0.2 && Math.abs(speed) <= 4
      // Eases into its furthest swing instead of hitting it, so many quick pegs don't make it shake there.
      draw(angle, isStill ? 0 : maxSwing * Math.tanh(swing / maxSwing))
      if (isStill) resolve()
      else requestAnimationFrame(step)
    }
    requestAnimationFrame(step)
  })
}
