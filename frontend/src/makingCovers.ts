// The way to the page "Create a cover" and back, so that everything is as it was before.
import { shallowRef, watch } from 'vue'
import type { Router } from 'vue-router'
import type { FormErrors } from '../../shared/accounts.ts'
import { user } from './session.ts'

/** The book from the shelf that a cover was made for. The shelf takes it out again. */
export const waitingBook = shallowRef<number>()

// Somebody else may log in next.
watch(
  () => user.value?.id,
  () => (waitingBook.value = undefined),
  { flush: 'sync' },
)

/** For a book on the own shelf. The page is only loaded now. */
export async function createCoverFor(router: Router, book: number): Promise<FormErrors | undefined> {
  try {
    await router.push({ path: '/create-cover', query: { book } })
  } catch {
    return { form: 'The page can’t be loaded. Reload the page to try again.' }
  }
}
