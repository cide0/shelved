import { onUnmounted, ref } from 'vue'
import type { FormErrors } from '../../shared/accounts.ts'

const pause = 5000

/**
 * Saves where things are, by their ids. One request follows the other, so that an older place never replaces a newer
 * one. If one fails, it is repeated until it works, or with the places that `undo` returns instead.
 */
export function useSavingMoves<Place>(
  send: (places: Map<number, Place>) => Promise<FormErrors | undefined>,
  undo = (places: Map<number, Place>) => places,
) {
  let waiting = new Map<number, Place>()
  let saving = false
  let closed = false
  onUnmounted(() => (closed = true))

  /** Whether the last try did not work. */
  const failed = ref(false)

  async function save(places: Map<number, Place>) {
    waiting = new Map([...waiting, ...places])
    if (saving) return
    saving = true
    while (waiting.size) {
      const sent = waiting
      waiting = new Map()
      failed.value = Boolean(await send(sent))
      if (!failed.value) continue
      if (closed) break
      // What has moved again since then is newer.
      const older = new Map([...sent].filter(([id]) => !waiting.has(id)))
      waiting = new Map([...undo(older), ...waiting])
      await new Promise((resolve) => setTimeout(resolve, pause))
      if (closed) break
    }
    saving = false
  }

  return { failed, save }
}
