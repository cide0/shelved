import { onUnmounted, ref } from 'vue'
import { isCalm } from '../device.ts'

/** Pulls something out of the box with a finger, the mouse or the keyboard. It falls back if it is let go too early. */
export function useDraggingOut({ canDrag, fallBack, finish }: {
  canDrag: () => boolean
  fallBack: () => void
  /** Called once, when the rest happens by itself. */
  finish: () => void
}) {
  /** How far it is out, from 0 to 1. */
  const part = ref(0)
  let pointer: number | undefined
  let startY = 0
  /** Another movement ends the one before. */
  let moves = 0
  onUnmounted(() => moves++)

  /** Slows down towards the end. */
  function moveTo(end: number, time: number) {
    const own = ++moves
    const from = part.value
    const start = performance.now()
    return new Promise<void>((resolve) => {
      const step = (now: number) => {
        if (own !== moves) return
        const passed = isCalm() ? 1 : Math.min(1, Math.max(0, (now - start) / time))
        part.value = end + (from - end) * (1 - passed) ** 3
        if (passed < 1) requestAnimationFrame(step)
        else resolve()
      }
      step(start)
    })
  }

  function end() {
    pointer = undefined
    finish()
  }

  /** The way to the end in pixels of the screen. */
  const wayOf = (event: PointerEvent) => (event.currentTarget as HTMLElement).parentElement!.getBoundingClientRect().height * 0.45

  return {
    part,
    moveTo,
    listeners: {
      pointerdown(event: PointerEvent) {
        if (!canDrag() || pointer !== undefined || event.button) return
        event.preventDefault()
        pointer = event.pointerId
        moves++
        startY = event.clientY + part.value * wayOf(event)
        ;(event.currentTarget as HTMLElement).setPointerCapture(pointer)
      },
      pointermove(event: PointerEvent) {
        if (event.pointerId !== pointer) return
        part.value = Math.max(0, Math.min(1, (startY - event.clientY) / wayOf(event)))
        if (part.value === 1) end()
      },
      pointerup: letGo,
      pointercancel: letGo,
      keydown(event: KeyboardEvent) {
        if (!canDrag() || !['Enter', ' ', 'ArrowUp'].includes(event.key)) return
        event.preventDefault()
        // Not the key that has opened the box and is still held down.
        if (!event.repeat) end()
      },
    },
  }

  function letGo(event: PointerEvent) {
    if (event.pointerId !== pointer) return
    pointer = undefined
    if (part.value >= 0.5) return end()
    if (part.value > 0.02) fallBack()
    void moveTo(0, 260)
  }
}
