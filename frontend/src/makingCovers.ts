// The way to the page "Create a cover" and back, so that everything is as it was before.
import { shallowRef, watch } from 'vue'
import type { Router } from 'vue-router'
import type { FormErrors } from '../../shared/accounts.ts'
import type { OwnDetails } from '../../shared/books.ts'
import type { BoughtCover } from '../../shared/shop.ts'
import { user } from './session.ts'

/** Everything that the user has typed into the form for a book. */
export interface TypedBook {
  searchText: string
  title: string
  author: string
  /** Undefined until the user changes the field. */
  isbn: string | undefined
  pages: string
  own: OwnDetails
  list: 'shelf' | 'wishlist'
  cover?: BoughtCover
}

/** The form that waits while a cover is made for its book. The shelf at this address opens it again. */
export const waitingForm = shallowRef<{ address: string; book: TypedBook }>()

/** The book from the shelf that a cover was made for. The shelf takes it out again. */
export const waitingBook = shallowRef<number>()

// Somebody else may log in next.
watch(
  () => user.value?.id,
  () => {
    waitingForm.value = undefined
    waitingBook.value = undefined
  },
  { flush: 'sync' },
)

const address = '/create-cover'

/** The page is only loaded now. */
async function open(router: Router, book?: number): Promise<FormErrors | undefined> {
  try {
    await router.push({ path: address, query: book === undefined ? {} : { book } })
  } catch {
    return { form: 'The page can’t be loaded. Reload the page to try again.' }
  }
}

/** For a book on the own shelf. */
export const createCoverFor = (router: Router, book: number) => open(router, book)

/** For a book that is just being typed in. */
export async function createCoverForForm(router: Router, book: TypedBook): Promise<FormErrors | undefined> {
  waitingForm.value = { address: router.currentRoute.value.fullPath, book }
  const errors = await open(router)
  if (errors) waitingForm.value = undefined
  return errors
}

/** The form as it was, which is open again from now on. */
export function takeForm(): TypedBook | undefined {
  const { book } = waitingForm.value ?? {}
  waitingForm.value = undefined
  return book
}
