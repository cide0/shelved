// The unboxed covers: how they are drawn on the books, and the collection of the user.
import { computed, shallowRef, watch } from 'vue'
import type { Book } from '../../shared/books.ts'
import type { CoverPart, Pattern } from '../../shared/patterns.ts'
import type { OwnCover, UnboxedCover } from '../../shared/shop.ts'
import { buying } from './coins.ts'
import { call, json, user } from './session.ts'
import { bookWidth } from './shelf.ts'

/** The code that draws the patterns. It is only loaded when a book has one, or when they are in a window. */
const code = shallowRef<typeof import('../../shared/patterns.ts')>()
export const patternCount = computed(() => code.value?.patternCount)

/** Returns whether they can be drawn. */
export async function loadPatterns(): Promise<boolean> {
  try {
    code.value ??= await import('../../shared/patterns.ts')
  } catch {
    // Without a connection, the books keep their original covers.
  }
  return Boolean(code.value)
}

const patterns = new Map<string, Pattern | undefined>()

/** The pattern of a cover, as soon as it can be drawn. */
export function patternOf(cover: Pick<UnboxedCover, 'pattern'> | undefined): Pattern | undefined {
  if (!cover) return
  if (!code.value) return void loadPatterns()
  const { pattern: id } = cover
  if (!patterns.has(id)) patterns.set(id, code.value.patternById(id))
  return patterns.get(id)
}

/** What decides about the drawing on a book. */
export type Covered = Pick<Book, 'cover' | 'pages' | 'height'>

/** Each drawing is only made once, and all places that show it share its address. */
const addresses = new Map<string, string>()

/** A part of the cover as a CSS image. `shape` is the width of the front divided by its height. */
export function drawingOf({ cover, pages, height }: Covered, part: CoverPart, shape = 2 / 3): string | undefined {
  const pattern = patternOf(cover)
  if (!pattern) return
  const { coverHeight, coverSvg } = code.value!
  const spine = Math.round((bookWidth(pages) / height) * coverHeight * 10) / 10
  const width = Math.round(shape * coverHeight)
  const key = [pattern.id, part, spine, part === 'spine' ? '' : width].join(' ')
  if (!addresses.has(key)) {
    const drawing = new Blob([coverSvg(pattern, part, spine, width)], { type: 'image/svg+xml' })
    addresses.set(key, `url("${URL.createObjectURL(drawing)}")`)
  }
  return addresses.get(key)
}

/** The colors of a book: those of its unboxed cover, or its own ones. */
export function colorsOf(book: Pick<Book, 'cover' | 'spineColor' | 'textColor'>): { ground: string; ink: string } {
  const pattern = patternOf(book.cover)
  return pattern ? { ground: pattern.label, ink: pattern.ink } : { ground: book.spineColor, ink: book.textColor }
}

/** The strongest color of a pattern, for the light behind a new cover. */
export function glowOf({ colorway }: Pattern): string {
  const strength = (color: string) => {
    const parts = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16))
    return Math.max(...parts) - Math.min(...parts)
  }
  return [...colorway.colors].sort((a, b) => strength(b) - strength(a))[0]!
}

/** All covers of the user, the newest first, as soon as they are loaded. */
export const collection = shallowRef<OwnCover[]>()
/** An answer that was on its way while something changed is out of date. */
let changes = 0

// Somebody else may log in next.
watch(
  () => user.value?.id,
  () => {
    changes++
    collection.value = undefined
  },
  { flush: 'sync' },
)

export function loadCollection() {
  const own = ++changes
  return call<OwnCover[]>('/covers', undefined, (covers) => {
    if (own === changes) collection.value = covers
  })
}

/** Buys a random cover. The backend draws it, and it is in the collection even if its answer gets lost. */
export const unboxCover = (use: (cover: OwnCover) => void) =>
  buying<{ cover: OwnCover }>('/covers', { method: 'POST' }, ({ cover }) => {
    changes++
    if (collection.value) collection.value = [cover, ...collection.value]
    else void loadCollection()
    use(cover)
  })

/** Puts an unboxed cover on a book, or its original one with null. */
export const wearCover = (book: number, cover: number | null, use: (book: Book) => void) =>
  call(`/books/${book}/cover`, json('PUT', { cover }), use)

/** The same books when only the first one of them has its cover, as each cover is on one book at a time. */
export const freeCoverOf = ({ id, cover }: Book, books: Book[]): Book[] =>
  books.map((other) => (cover && other.id !== id && other.cover?.id === cover.id ? { ...other, cover: undefined } : other))
