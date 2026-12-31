import { shelfFull, type Book } from '../../shared/books.ts'
import type { BookActions } from './bookActions.ts'
import type { SwipeAction } from './components/SwipeRow.vue'

const openBook = 'M12 6.5C10 5 7 4.5 3 4.5v13.5c4 0 7 .5 9 2 2-1.5 5-2 9-2V4.5c-4 0-7 .5-9 2zm0 0V20'
/** Also in the label of a book that the user has asked for. */
export const sent = 'M12 15V3.5M7.5 8 12 3.5 16.5 8M4 14.5v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4'
const arrowBack = 'M9 14.5l-5-5 5-5M4 9.5h10.5a5.5 5.5 0 0 1 0 11H11'

type Swipes = { left?: SwipeAction; right?: SwipeAction }

/**
 * What dragging the row of a book does in the list. A direction that would change nothing is missing. `start` is for a
 * book that the user is reading from now on.
 */
export function bookSwipes(book: Book, actions: BookActions, isVisit: boolean, start: (book: Book) => void): Swipes {
  if (!isVisit) {
    if (!actions.canChange(book)) return {}
    return book.reading === 'now'
      ? { left: { text: 'Not reading', icon: `${openBook}M4 21.5 20 2.5`, color: 'plain', run: () => actions.setReading(book, null) } }
      : { right: { text: 'Reading', icon: openBook, color: 'accent', run: () => start(book) } }
  }

  // The friend may also have a book of the user, which only the menu gives back.
  if (book.loan?.kind === 'lent' && actions.canGiveBack(book)) {
    return { left: { text: 'Given back', icon: arrowBack, color: 'accent', run: () => actions.giveBack(book) } }
  }
  if (actions.isAsked(book)) {
    return { left: { text: 'Take back', icon: arrowBack, color: 'plain', run: () => actions.ask(book, false) } }
  }
  if (!actions.canAsk(book)) return {}
  async function ask() {
    await actions.ask(book, true)
    // The shelf of the user has become full in the meantime. The menu would say so by itself.
    if (actions.isFree(book) && !actions.isAsked(book) && !actions.canAsk(book)) actions.errors.value[book.id] = shelfFull
  }
  return { right: { text: 'Request', icon: sent, color: 'accent', run: ask } }
}
