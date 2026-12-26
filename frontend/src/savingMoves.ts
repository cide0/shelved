import { onUnmounted, ref } from 'vue'
import { saveMoves } from './books.ts'
import type { Poses } from './standing.ts'

const pause = 5000

/** Saves where the books are. One request follows the other, so that an older place never replaces a newer one. */
export function useSavingMoves() {
  let waiting: Poses = new Map()
  let saving = false
  let closed = false
  onUnmounted(() => (closed = true))

  /** Whether the last try did not work. It is repeated until it does. */
  const failed = ref(false)

  async function save(poses: Poses) {
    waiting = new Map([...waiting, ...poses])
    if (saving) return
    saving = true
    while (waiting.size) {
      const sent = waiting
      waiting = new Map()
      failed.value = Boolean(await saveMoves([...sent].map(([id, pose]) => ({ id, ...pose }))))
      if (!failed.value) continue
      if (closed) break
      // What has moved again since then is newer.
      waiting = new Map([...sent, ...waiting])
      await new Promise((resolve) => setTimeout(resolve, pause))
      if (closed) break
    }
    saving = false
  }

  return { failed, save }
}
