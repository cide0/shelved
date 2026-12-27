import { onUnmounted, ref } from 'vue'
import type { FormErrors } from '../../shared/accounts.ts'

const pause = 5000

const running = new Set<Promise<void>>()
/** Waits for the last moves of a shelf that was closed. The next change could overtake them otherwise. */
export const movesSaved = () => Promise.all(running)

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
  /** Those who want to know how the next request ends. */
  let asking: ((errors: FormErrors | undefined) => void)[] = []
  let endPause = () => {}
  onUnmounted(() => {
    closed = true
    endPause()
  })

  /** Whether the last try did not work. */
  const failed = ref(false)

  async function saveAll() {
    saving = true
    while (waiting.size) {
      const sent = waiting
      const told = asking
      waiting = new Map()
      asking = []
      const errors = await send(sent)
      failed.value = Boolean(errors)
      for (const tell of told) tell(errors)
      if (!errors) continue
      if (closed) break
      // What has moved again since then is newer.
      const older = new Map([...sent].filter(([id]) => !waiting.has(id)))
      waiting = new Map([...undo(older), ...waiting])
      await new Promise<void>((resolve) => {
        endPause = resolve
        setTimeout(resolve, pause)
      })
      if (closed) break
    }
    saving = false
  }

  /** Returns what was wrong with the first try. With `now`, it does not wait until a failed request is repeated. */
  function save(places: Map<number, Place>, now = false): Promise<FormErrors | undefined> {
    waiting = new Map([...waiting, ...places])
    const result = new Promise<FormErrors | undefined>((resolve) => asking.push(resolve))
    if (now) endPause()
    if (!saving) {
      const run = saveAll()
      running.add(run)
      void run.then(() => running.delete(run))
    }
    return result
  }

  return { failed, save }
}
