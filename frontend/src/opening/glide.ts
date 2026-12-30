import { nextTick, onUnmounted, ref } from 'vue'

/** A part of a book that comes from a list, and how it looks in evenly spaced steps of its way. */
export interface Moving {
  element: Element
  frames: Keyframe[]
}

const steps = 60
/** Close enough to each other that nobody sees that the browser goes straight from one to the next. */
export const stepsOf = <Look>(look: (part: number) => Look): Look[] =>
  Array.from({ length: steps + 1 }, (_, i) => look(i / steps))

/**
 * The way of a book from a list and back. The browser knows all of it from the start and draws it on its own, so no
 * script runs and nothing is drawn anew in between. It stays smooth on slow phones, also while something else loads.
 */
export function useGlide(time: number, moving: () => Moving[]) {
  /** Until `land`, the parts look like in their animations, whatever their styles say. */
  const isGliding = ref(false)
  let running: Animation[] = []
  let stop = () => {}

  function run(set: (animation: Animation) => void) {
    const before = running
    running = moving().map(({ element, frames }) => {
      const animation = element.animate(frames, { duration: time, fill: 'both' })
      set(animation)
      return animation
    })
    // It is also refused when the animation is replaced.
    running[0]!.finished.then(() => stop(), () => {})
    before.forEach((animation) => animation.cancel())
  }
  const end = () => running.splice(0).forEach((animation) => animation.cancel())
  onUnmounted(end)

  return {
    isGliding,

    /** Goes on from any part of the way to its end, or with -1 back to its start. Returns how far it has come. */
    async glide(from: number, direction: 1 | -1): Promise<number> {
      if (from === (direction > 0 ? 1 : 0)) return from
      isGliding.value = true
      await nextTick()
      return new Promise((resolve) => {
        stop = () => resolve(Math.min(1, Math.max(0, Number(running[0]?.currentTime ?? 0) / time)))
        run((animation) => {
          animation.playbackRate = direction
          animation.currentTime = from * time
        })
      })
    },
    stop: () => stop(),

    /** The way is another one now, but the book is as far on it as before. */
    aim() {
      if (!running.length) return
      const { startTime, currentTime, playbackRate } = running[0]!
      run((animation) => {
        animation.playbackRate = playbackRate
        // It may not have set off yet.
        if (startTime === null) animation.currentTime = currentTime
        else animation.startTime = startTime
      })
    },

    /** From now on, the styles count again. */
    async land() {
      isGliding.value = false
      await nextTick()
      end()
    },
  }
}
