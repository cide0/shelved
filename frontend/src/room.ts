import type { InjectionKey } from 'vue'
import type { FormErrors } from '../../shared/accounts.ts'
import type { Book } from '../../shared/books.ts'

/** Finds out before a book is saved if there is room for it. Only the browser can tell. */
export interface RoomCheck {
  /** For one more book with this many pages. */
  forNew: (pages: number | null) => Promise<FormErrors | undefined>
  /** For a book that gets another number of pages. */
  forEdited: (book: Book, pages: number | null) => FormErrors | undefined
}

/** ShelfPage has it. */
export const roomCheck: InjectionKey<RoomCheck> = Symbol()
