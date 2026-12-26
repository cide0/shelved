// What is in an open book. A spread is what is seen at once: two pages, or a single one on phones.
// Spread 0 shows the first page. On computers, the inside of the cover is to its left.
import type { Book } from '../../../shared/books.ts'

export type Page = 'cover' | 'first' | 'empty'

/** The pages in their order. Parts with several pages just add more of them. */
export const pagesOf = (_book: Book): Page[] => ['first', 'empty']

export const lastSpread = (pages: readonly Page[], single: boolean): number =>
  single ? pages.length - 1 : Math.floor(pages.length / 2)

/** The page at a number. After the last one, the paper is empty. */
const pageAt = (pages: readonly Page[], index: number): Page => (index < 0 ? 'cover' : (pages[index] ?? 'empty'))

export const rightPage = (pages: readonly Page[], spread: number, single: boolean): Page =>
  pageAt(pages, single ? spread : 2 * spread)

/** For a single page, this is only the back of the paper, which is seen while it turns. */
export const leftPage = (pages: readonly Page[], spread: number, single: boolean): Page =>
  single ? 'empty' : pageAt(pages, 2 * spread - 1)

/** The spread with the same page after a phone was turned or a window got another size. */
export function sameSpread(spread: number, wasSingle: boolean, single: boolean): number {
  if (wasSingle === single) return spread
  return single ? 2 * spread : Math.ceil(spread / 2)
}
