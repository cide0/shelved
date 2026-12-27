import { describe, expect, it, vi } from 'vitest'
import { emptyDesign } from '../../../shared/designs.ts'
import type { CoverPart } from '../../../shared/patterns.ts'
import { useDesigning, type CoveredBook } from './designing.ts'
import { backLettering, frontLettering, spineLettering } from './text.ts'

vi.mock('./reach.ts', () => ({ reachOf: () => ({ x: -20, y: -20, width: 40, height: 40 }) }))

const long = 'The Extraordinarily Long and Winding Title of a Book about Nearly Everything in the World and Beyond'
const book: CoveredBook = {
  title: long,
  author: 'Michael Ende',
  spine: 40,
  summary: { text: `${long} `.repeat(20), googleId: 'abc' },
}

/** Adds as many shapes as there is room for. */
function fill(part: CoverPart, on: CoveredBook) {
  const designing = useDesigning(emptyDesign(), () => on)
  designing.show(part)
  for (let i = 0; i < 5; i++) designing.add('dot')
  return designing.design.value
}

describe('new shapes', () => {
  it.each(['front', 'spine', 'back'] as const)('each get their own place on the %s', (part) => {
    for (const on of [book, { ...book, title: 'Dune', summary: undefined }]) {
      const places = fill(part, on)[part].items.map(({ x, y }) => `${x} ${y}`)
      expect(new Set(places).size).toBe(5)
    }
  })

  it('are not hidden behind a long title or summary', () => {
    const isBehind = ({ x, y }: { x: number; y: number }, box: { x: number; y: number; width: number; height: number }) =>
      x >= box.x && x <= box.x + box.width && y >= box.y && y <= box.y + box.height
    const front = fill('front', book)
    const back = fill('back', book)
    const spine = fill('spine', book)
    expect(front.front.items.filter((item) => isBehind(item, frontLettering(front, book).box))).toEqual([])
    expect(back.back.items.filter((item) => isBehind(item, backLettering(back, book.summary!.text)!.box))).toEqual([])
    // There is only room for two next to a title that is as long as the spine.
    const { box } = spineLettering(spine, long, 40)
    expect(spine.spine.items.slice(0, 2).filter((item) => isBehind(item, box))).toEqual([])
  })
})
