import { onUnmounted } from 'vue'
import { isCalm } from '../device.ts'

/** Animations that end together with the component. */
export function useAnimations() {
  let gone = false
  onUnmounted(() => (gone = true))

  return {
    /** Draws every part from 0 to 1, or only the end if the user wants no big movements. `isOver` ends it early. */
    animate: (time: number, draw: (part: number) => void, isOver = () => false) =>
      new Promise<void>((resolve) => {
        if (isCalm()) {
          draw(1)
          return resolve()
        }
        const start = performance.now()
        const step = (now: number) => {
          if (gone) return
          if (isOver()) return resolve()
          const part = Math.min(1, Math.max(0, (now - start) / time))
          draw(part)
          if (part < 1) requestAnimationFrame(step)
          else resolve()
        }
        requestAnimationFrame(step)
      }),

    /** Calls `move` with the milliseconds since the last picture, until it returns false. */
    keepMoving: (move: (time: number) => boolean) => {
      let last = performance.now()
      const step = (now: number) => {
        const time = Math.min(40, Math.max(0, now - last))
        last = now
        if (!gone && move(time)) requestAnimationFrame(step)
      }
      requestAnimationFrame(step)
    },
  }
}
