// The unboxed and own covers: how they are drawn on the books, and the collection of the user.
import { computed, shallowRef, watch } from 'vue'
import type { Book } from '../../shared/books.ts'
import type { CoverFont, Design } from '../../shared/designs.ts'
import type { CoverPart, Pattern } from '../../shared/patterns.ts'
import type { BoughtCover, OwnCover } from '../../shared/shop.ts'
import { buying } from './coins.ts'
import type { Lettering } from './designs/text.ts'
import { call, json, user } from './session.ts'
import { bookWidth } from './shelf.ts'
import { titleColors, type Place, type TitleColors } from './spineColors.ts'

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

/** The same for own covers. */
const designCode = shallowRef<typeof import('./designs/drawing.ts')>()

export async function loadDesigns(): Promise<boolean> {
  try {
    designCode.value ??= await import('./designs/drawing.ts')
  } catch {
    // As above.
  }
  return Boolean(designCode.value)
}

const patterns = new Map<string, Pattern | undefined>()

/** The pattern of an unboxed cover, as soon as it can be drawn. */
export function patternOf(cover: BoughtCover | undefined): Pattern | undefined {
  if (!cover || !('pattern' in cover)) return
  if (!code.value) return void loadPatterns()
  const { pattern: id } = cover
  if (!patterns.has(id)) patterns.set(id, code.value.patternById(id))
  return patterns.get(id)
}

/** The design of an own cover, as soon as it can be drawn. */
function designOf(cover: BoughtCover | undefined): Design | undefined {
  if (!cover || !('design' in cover)) return
  if (!designCode.value) return void loadDesigns()
  return cover.design
}

/** What users see below a cover. */
export const nameOf = (cover: BoughtCover): string | undefined =>
  'design' in cover ? 'Own cover' : patternOf(cover)?.name

/** What decides about the drawing on a book. */
export type Covered = Pick<Book, 'cover' | 'pages' | 'height'>

/** Each drawing is only made once, and all places that show it share its address. */
const addresses = new Map<string, string>()

function addressOf(key: string, draw: () => string): string {
  if (!addresses.has(key)) {
    const drawing = new Blob([draw()], { type: 'image/svg+xml' })
    addresses.set(key, `url("${URL.createObjectURL(drawing)}")`)
  }
  return addresses.get(key)!
}

/** The height of a cover in drawing units, as in shared/patterns.ts, which is not always loaded. */
const coverHeight = 240
/** How thick a book is in the same units. */
export const spineOf = ({ pages, height }: Pick<Book, 'pages' | 'height'>): number =>
  Math.round((bookWidth(pages) / height) * coverHeight * 10) / 10

/**
 * A part of the cover as a CSS image. `shape` is the width of the front divided by its height. The title on an own cover
 * is not part of it, see `letteringOf`.
 */
export function drawingOf({ cover, ...size }: Covered, part: CoverPart, shape = 2 / 3): string | undefined {
  const spine = spineOf(size)
  const width = Math.round(shape * coverHeight)
  const more = [part, spine, part === 'spine' ? '' : width]
  const design = designOf(cover)
  if (design) {
    // The other parts of it change nothing.
    const key = [JSON.stringify(design[part]), ...more].join(' ')
    return addressOf(key, () => designCode.value!.designSvg(design, part, spine, width / coverHeight))
  }
  const pattern = patternOf(cover)
  if (!pattern) return
  return addressOf([pattern.id, ...more].join(' '), () => code.value!.coverSvg(pattern, part, spine, width))
}

/** The title and the author on an own cover. Other covers have none. */
export function letteringOf(
  book: Covered & Pick<Book, 'title'> & Partial<Pick<Book, 'author'>>,
  part: 'front' | 'spine',
): Lettering | undefined {
  const design = designOf(book.cover)
  if (!design || !book.title) return
  const { frontLettering, spineLettering } = designCode.value!
  const { title, author = '' } = book
  if (part === 'front') return frontLettering(design, { title, author })
  return spineLettering(design, title, spineOf(book))
}

/** The font of an own cover, which the summary on the back has too. */
export function fontOf(cover: BoughtCover | undefined): CoverFont | undefined {
  const design = designOf(cover)
  return design && designCode.value!.fontOf(design)
}

/** The colors of a part of a book: those of its unboxed or own cover, or the ones of the book. */
export function colorsOf(
  book: Pick<Book, 'cover' | 'spineColor' | 'textColor'>,
  part: CoverPart = 'front',
): { ground: string; ink: string } {
  const design = designOf(book.cover)
  if (design) return { ground: design[part].base, ink: designCode.value!.inkFor(design[part].base) }
  const pattern = patternOf(book.cover)
  return pattern ? { ground: pattern.label, ink: pattern.ink } : { ground: book.spineColor, ink: book.textColor }
}

/** The colors of the title at a place on the spine. An own cover has them in `letteringOf`. */
export function titleColorsOf(book: Covered & Pick<Book, 'spineColor' | 'textColor'>, place: Place): TitleColors {
  const pattern = patternOf(book.cover)
  if (!pattern) return { ink: book.textColor }
  const spine = spineOf(book)
  const svg = () => code.value!.coverSvg(pattern, 'spine', spine)
  return titleColors({ id: `${pattern.id} ${spine}`, svg, colors: pattern.colorway.colors }, place)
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
/** How many of them are unboxed, and whether these are all there are. */
export const unboxedCount = computed(() => collection.value?.filter((cover) => 'pattern' in cover).length)
export const isAllUnboxed = computed(() => patternCount.value !== undefined && unboxedCount.value === patternCount.value)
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

/** It is in the collection even if the answer gets lost. */
const buyingCover = (path: string, options: RequestInit, use: (cover: OwnCover) => void) =>
  buying<{ cover: OwnCover }>(path, options, ({ cover }) => {
    changes++
    if (collection.value) collection.value = [cover, ...collection.value]
    else void loadCollection()
    use(cover)
  })

/** Buys a random cover. The backend draws it. */
export const unboxCover = (use: (cover: OwnCover) => void) => buyingCover('/covers', { method: 'POST' }, use)

/** Buys a cover that the user has designed. */
export const makeCover = (design: Design, use: (cover: OwnCover) => void) =>
  buyingCover('/covers/designs', json('POST', { design }), use)

/** Puts an unboxed or own cover on a book, or its original one with null. */
export const wearCover = (book: number, cover: number | null, use: (book: Book) => void) =>
  call<Book>(`/books/${book}/cover`, json('PUT', { cover }), (worn) => {
    // Otherwise it could be chosen again until the collection is loaded the next time.
    changes++
    collection.value = collection.value?.map((own) => {
      if (own.id === cover) return { ...own, book: { id: worn.id, title: worn.title } }
      return own.book?.id === book ? { ...own, book: null } : own
    })
    use(worn)
  })

/** The same books when only the first one of them has its cover, as each cover is on one book at a time. */
export const freeCoverOf = ({ id, cover }: Book, books: Book[]): Book[] =>
  books.map((other) => (cover && other.id !== id && other.cover?.id === cover.id ? { ...other, cover: undefined } : other))
