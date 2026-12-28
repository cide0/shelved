import { onUnmounted, ref } from 'vue'
import type { FormErrors } from '../../shared/accounts.ts'

const pause = 5000

/** One for each place where something is being saved right now, see `saveNow`. */
const running = new Set<() => Promise<FormErrors | undefined>>()
/**
 * Waits for all moves until now, also those of a shelf that was closed. The next change could overtake them otherwise.
 * Returns what is wrong if the next try to save them fails.
 */
export const movesSaved = async () => (await Promise.all([...running].map((saveNow) => saveNow()))).find(Boolean)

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
    running.add(saveNow)
    let last: FormErrors | undefined
    while (waiting.size) {
      const sent = waiting
      const told = asking
      waiting = new Map()
      asking = []
      const errors = await send(sent)
      failed.value = Boolean(errors)
      last = errors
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
    running.delete(saveNow)
    // They have asked during the last request, and nothing has moved since then.
    for (const tell of asking) tell(last)
    asking = []
  }

  /** For what is waiting or on its way, without waiting until a failed request is repeated. */
  function saveNow() {
    endPause()
    return new Promise<FormErrors | undefined>((resolve) => asking.push(resolve))
  }

  /** Returns what was wrong with the first try. With `now`, it does not wait until a failed request is repeated. */
  function save(places: Map<number, Place>, now = false): Promise<FormErrors | undefined> {
    waiting = new Map([...waiting, ...places])
    const result = new Promise<FormErrors | undefined>((resolve) => asking.push(resolve))
    if (now) endPause()
    if (!saving) void saveAll()
    return result
  }

  return { failed, save }
}
