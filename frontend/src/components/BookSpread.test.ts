// The rim of the cover around the pages of an open book.
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { Book } from '../../../shared/books.ts'
import { emptyDesign } from '../../../shared/designs.ts'
import { loadDesigns } from '../covers.ts'
import { layoutFor } from '../opening/layout.ts'
import BookSpread from './BookSpread.vue'

enableAutoUnmount(afterEach)
// jsdom can't make an address for a drawing.
beforeEach(() => void vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:drawing'))
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const plain: Book = {
  id: 1,
  title: 'Momo',
  author: 'Michael Ende',
  isbn: null,
  pages: 200,
  googleId: null,
  owned: true,
  reading: null,
  timesRead: 0,
  rating: null,
  comment: '',
  coverUrl: null,
  coverSize: null,
  spineColor: '#7A5BD0',
  textColor: '#FFFFFF',
  height: 140,
  pose: { x: 100, y: 121, angle: 0 },
}
const design = { ...emptyDesign(), front: { base: '#112233', items: [] }, back: { base: '#AABBCC', items: [] } }

const colorsAt = async (book: Book, [width, height]: [number, number], cover: number, position: number) => {
  vi.stubGlobal('matchMedia', () => ({ matches: false }))
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} })
  await loadDesigns()
  const layout = layoutFor(width, height)
  const spread = mount(BookSpread, {
    props: { book, pages: ['first', 'empty', 'empty'], ratings: [], width: 30, scale: 3, layout, cover, position, textSize: 1 },
  })
  await flushPromises()
  const colorOf = (side: string) => {
    const half = spread.find<HTMLElement>(`.half.${side}`)
    return half.exists() ? half.element.style.getPropertyValue('--book') : undefined
  }
  return { left: colorOf('left'), right: colorOf('right') }
}

const computer: [number, number] = [1440, 900]
const phone: [number, number] = [390, 844]

it.each([
  ['while it opens', 0.4, 0],
  ['when it is open', 1, 0],
  ['while a page turns', 1, 0.5],
])('has the color of the back around the right pages %s', async (_, cover, position) => {
  const book = { ...plain, cover: { id: 5, design } }
  // The left side has no color of its own, so it keeps the one of the front.
  expect(await colorsAt(book, computer, cover, position)).toEqual({ left: cover < 1 ? undefined : '', right: '#AABBCC' })
  expect(await colorsAt(book, phone, cover, position)).toEqual({ left: undefined, right: '#AABBCC' })
})

it('has the color of the book without an own cover', async () => {
  expect((await colorsAt(plain, phone, 1, 0)).right).toBe('#7A5BD0')
})
