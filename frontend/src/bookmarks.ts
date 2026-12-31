// The bookmarks of the user, and the one that sticks out of each book that somebody is reading.
import { computed, ref, shallowRef, watch, type InjectionKey } from 'vue'
import type { FormErrors } from '../../shared/accounts.ts'
import {
  bookmarkNames,
  firstBookmark,
  placeInBook,
  type Bookmark,
  type ExclusiveBookmark,
  type OwnBookmarks,
} from '../../shared/bookmarks.ts'
import type { Book, ProgressForm } from '../../shared/books.ts'
import { loanNews } from './borrowing.ts'
import { saveProgress } from './books.ts'
import { call, json, user } from './session.ts'

const pictures = import.meta.glob<string>('./assets/bookmarks/*.webp', { eager: true, query: '?url', import: 'default' })
export const pictureOf = (bookmark: Bookmark): string => pictures[`./assets/bookmarks/${bookmark}.webp`]!

/** How the digits of a font are: the widest one, and how far their middle is below that of the line. In parts of its size. */
const fonts = {
  playfair: { family: "'Playfair Display'", weight: 800, digit: 0.6, below: 0.06 },
  cinzel: { family: 'Cinzel', weight: 700, digit: 0.6, below: -0.05 },
  garamond: { family: "'EB Garamond'", weight: 700, digit: 0.53, below: 0.045 },
  josefin: { family: "'Josefin Sans'", weight: 700, digit: 0.54, below: -0.085 },
  grenze: { family: "'Grenze Gotisch'", weight: 700, digit: 0.5, below: 0.075 },
  caveat: { family: 'Caveat', weight: 700, digit: 0.45, below: 0.065 },
  fredoka: { family: 'Fredoka', weight: 500, digit: 0.56, below: 0.025 },
  bebas: { family: "'Bebas Neue'", weight: 400, digit: 0.4, below: -0.05 },
  pacifico: { family: 'Pacifico', weight: 400, digit: 0.52, below: 0.125 },
}
/** How the number got there, as shadows. */
const [engraved, gilded, painted] = [
  '0 0.035em 0.01em rgb(255 255 255 / 55%), 0 -0.02em 0.03em rgb(0 0 0 / 32%)',
  '0 0.045em 0.06em rgb(0 0 0 / 65%), 0 -0.015em 0.01em rgb(255 250 225 / 70%)',
  'none',
]
/**
 * Every picture has its own place for the number of the page (see design/bookmarks): its middle, the room for the digits
 * and the largest size of the font, in the units of `bookmarkSize`. And how the number looks there, for pageNumber.css.
 */
const places: Record<
  Bookmark,
  { x: number; y: number; wide: number; high: number; font: keyof typeof fonts; ink: string; made: string }
> = {
  classic: { x: 30, y: 91, wide: 30, high: 16, font: 'playfair', ink: '#f7d180', made: gilded },
  phoenix: { x: 30, y: 100, wide: 27.6, high: 17, font: 'cinzel', ink: '#4a0a08', made: engraved },
  moonlight: { x: 30, y: 130, wide: 30, high: 17, font: 'josefin', ink: '#1a2466', made: engraved },
  koi: { x: 30, y: 138, wide: 33, high: 18, font: 'garamond', ink: '#f7da92', made: gilded },
  raven: { x: 30, y: 93, wide: 32, high: 19, font: 'grenze', ink: '#1b2050', made: engraved },
  dragon: { x: 40, y: 118, wide: 28, high: 18, font: 'grenze', ink: '#0d3a30', made: engraved },
  blossom: { x: 28.4, y: 113, wide: 32, high: 22, font: 'caveat', ink: '#7c1f45', made: painted },
  aurora: { x: 30, y: 103, wide: 31, high: 17, font: 'josefin', ink: '#14406e', made: engraved },
  clockwork: { x: 30, y: 99, wide: 27, high: 17.5, font: 'bebas', ink: '#1c1a2a', made: painted },
  toadstool: { x: 30, y: 166, wide: 31, high: 17, font: 'pacifico', ink: '#43200d', made: painted },
  dachshund: { x: 30, y: 83, wide: 30, high: 14, font: 'fredoka', ink: '#3b1d08', made: engraved },
}
/** For pageNumber.css, which also needs `--digits`. */
export function numberOf(bookmark: Bookmark) {
  const { x, y, wide, high, font, ink, made } = places[bookmark]
  const { family, weight, digit, below } = fonts[font]
  return {
    '--x': x,
    '--y': y,
    '--wide': wide,
    '--high': high,
    '--font': family,
    '--weight': weight,
    '--digit': digit,
    '--below': below,
    '--ink': ink,
    '--made': made,
  }
}

/** Of every picture, and how much of it sticks out of a book. */
export const bookmarkSize = { width: 60, height: 260, head: 75 }

/** Those of the user, as soon as the backend has said it. */
export const ownBookmarks = shallowRef<OwnBookmarks>()
// Somebody else may log in next.
watch(() => user.value?.id, () => (ownBookmarks.value = undefined), { flush: 'sync' })

export const loadBookmarks = () => call<OwnBookmarks>('/bookmarks', undefined, (own) => (ownBookmarks.value = own))

/** All that the user can use. */
export const usable = computed<Bookmark[]>(() =>
  (Object.keys(bookmarkNames) as Bookmark[]).filter(
    (bookmark) => bookmark === firstBookmark || ownBookmarks.value?.won.includes(bookmark),
  ),
)

/** It is used in all books that have none of their own. The shelf behind the window then shows it too. */
export async function saveStandard(bookmark: Bookmark) {
  const errors = await call<OwnBookmarks>('/bookmarks/standard', json('PUT', { bookmark }), (own) => {
    ownBookmarks.value = own
    loanNews.value++
  })
  return errors
}

export function addWon(bookmark: ExclusiveBookmark) {
  const own = ownBookmarks.value
  if (own && !own.won.includes(bookmark)) ownBookmarks.value = { ...own, won: [...own.won, bookmark] }
}

export interface InBook {
  bookmark: Bookmark
  /** From 0 at the start of the book to 1 at its end. For friends, it is only roughly right. */
  at: number
  /** Only for whoever is reading the book. */
  page?: number
}

/** The bookmark in a book, if somebody is reading it. */
export function inBook({ reading, bookmark, page, progress, pages }: Book): InBook | undefined {
  if (reading !== 'now' || !bookmark) return
  return { bookmark, at: page === undefined ? (progress ?? 0) : placeInBook(page, pages), page }
}

/** How long the user can go on changing the page until it is saved. */
const pause = 600

/** The pages and bookmarks of the books on the own shelf, which can be changed in several places. */
export function useProgress(shelf: {
  /** The book as the shelf shows it right now. */
  find: (id: number) => Book | undefined
  show: (book: Book) => void
}) {
  /** The pages that are not saved yet, by the id of the book. */
  const wanted = ref<Record<number, number>>({})
  /** What went wrong last. */
  const errors = ref<Record<number, string>>({})
  const timers = new Map<number, ReturnType<typeof setTimeout>>()
  const savings = new Map<number, Promise<FormErrors | undefined>>()

  /** One request for a book follows the other. */
  function save(id: number, form: ProgressForm): Promise<FormErrors | undefined> {
    const saving = (savings.get(id) ?? Promise.resolve(undefined)).then(async () => {
      const found = await saveProgress(id, form, ({ page, bookmark }) => {
        const book = shelf.find(id)
        if (book) shelf.show({ ...book, page, bookmark })
      })
      if (found) errors.value[id] = Object.values(found)[0]!
      return found
    })
    savings.set(id, saving)
    return saving
  }

  async function saveWanted(id: number) {
    clearTimeout(timers.get(id))
    timers.delete(id)
    const page = wanted.value[id]
    if (page === undefined) return
    const found = await save(id, { page: String(page) })
    // Otherwise, the user has already gone on.
    if (wanted.value[id] === page) delete wanted.value[id]
    return found
  }

  return {
    errors,
    pageOf: ({ id, page = 0 }: Pick<Book, 'id' | 'page'>) => wanted.value[id] ?? page,
    /** Shows it at once. It is saved as soon as the user stops for a moment. */
    turnTo({ id }: Book, page: number) {
      delete errors.value[id]
      wanted.value[id] = page
      clearTimeout(timers.get(id))
      timers.set(id, setTimeout(() => saveWanted(id), pause))
    },
    /** For whatever closes: doesn't wait any longer. */
    finish: ({ id }: Book) => saveWanted(id),
    /** The page as it was typed in. If they start there, it doesn't count as read today. */
    async setPage({ id }: Book, page: string, isStart: boolean) {
      await saveWanted(id)
      delete errors.value[id]
      return save(id, { page, isStart })
    },
    async setBookmark({ id }: Book, bookmark: Bookmark) {
      delete errors.value[id]
      return save(id, { bookmark })
    },
  }
}

export type Progress = ReturnType<typeof useProgress>

/** ShelfPage has it on the own shelf. */
export const bookProgress: InjectionKey<Progress> = Symbol()
