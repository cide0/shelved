import { nextTick, ref } from 'vue'
import type { FormErrors } from '../../shared/accounts.ts'

/** What everything has that is sent to the backend with its own button: it runs once at a time. */
export function useSending(action: () => Promise<FormErrors | undefined>) {
  const sending = ref(false)
  /** Whether the last try worked. */
  const done = ref(false)
  const errors = ref<FormErrors>({})

  async function send(event?: Event) {
    if (sending.value) return
    const form = event?.currentTarget as HTMLElement | undefined
    const focused = document.activeElement as HTMLElement | null
    sending.value = true
    done.value = false
    errors.value = {}
    const found = await action()
    sending.value = false
    done.value = !found
    errors.value = found ?? {}
    await nextTick()
    form?.querySelector<HTMLElement>('[aria-invalid]')?.focus()
    // A button loses the focus while it is disabled.
    if (document.activeElement === document.body) focused?.focus()
  }

  return { sending, done, errors, send }
}
