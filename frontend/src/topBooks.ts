// The five favorite books of a user, as ids in their order.
import { reactive, ref } from 'vue'
import { useSending } from './sending.ts'
import { call, json } from './session.ts'

/** It also arrives if the page is closed right after a change. */
const saveTopBooks = (ids: number[]) => call('/books/top', { ...json('PUT', ids), keepalive: true })

/** Calls `changed` when an answer with the shelf that is still on its way is out of date. */
export function useTopBooks(changed: () => void) {
  /** Shows every change at once. */
  const ids = ref<number[]>([])
  let saved: number[] = []

  const saving = reactive(
    useSending(async () => {
      while (true) {
        const list = ids.value
        const errors = await saveTopBooks(list)
        changed()
        if (errors) {
          ids.value = saved
          return errors
        }
        saved = list
        // Otherwise there was another change in the meantime.
        if (ids.value === list) return
      }
    }),
  )

  return {
    ids,
    saving,
    /** Takes over what the backend knows, unless something newer is being saved. */
    show(list: number[]) {
      if (!saving.sending) ids.value = saved = list
    },
    change(list: number[]) {
      ids.value = list
      changed()
      void saving.send()
    },
  }
}
