import { enableAutoUnmount, flushPromises, mount, RouterLinkStub } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { addDialogs } from './components/testDialog.ts'
import ShelfPage from './ShelfPage.vue'

enableAutoUnmount(afterEach)

const book = { author: 'Michael Ende', pages: 9999, spineColor: '#7A5BD0', textColor: '#FFFFFF' }
// 17 of them fit on a board, so the last one is on the second board.
const books = Array.from({ length: 18 }, (_, id) => ({ ...book, id, title: `Book ${id}`, height: 110 + 2 * id }))

// jsdom has no layout. The shelf is drawn at half its size, 10 to the right and 100 down.
const shelf = { left: 10, top: 100, width: 550 }
let resize: () => void

beforeEach(() => {
  addDialogs()
  vi.stubGlobal('fetch', async () => Response.json(books))
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(callback: () => void) {
        resize = callback
      }
      observe() {
        resize()
      }
      disconnect() {}
    },
  )
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(1100)
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(664)
  vi.spyOn(HTMLUListElement.prototype, 'getBoundingClientRect').mockReturnValue(shelf as DOMRect)
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

async function open() {
  const page = mount(ShelfPage, {
    attachTo: document.body,
    global: { stubs: { RouterLink: RouterLinkStub } },
  })
  await flushPromises()
  const items = () => page.findAll('[aria-label="Books"] li')
  const info = () => document.querySelector<HTMLElement>('.info')

  async function send(target: Element, type: string, x: number, y: number, more: PointerEventInit = {}) {
    const init = { bubbles: true, isPrimary: true, pointerId: 1, clientX: x, clientY: y, ...more }
    target.dispatchEvent(new PointerEvent(type, init))
    await flushPromises()
  }
  const mouse = (id: number, type: string, more: PointerEventInit = {}) =>
    send(items()[id]!.element, type, 0, 0, { pointerType: 'mouse', ...more })
  const finger = (type: string, x: number, y: number, more: PointerEventInit = {}) =>
    send(page.get('.view').element, type, x, y, {
      pointerType: 'touch',
      buttons: type === 'pointerup' ? 0 : 1,
      ...more,
    })
  return {
    page,
    info,
    mouse,
    finger,
    lit: () => items().flatMap((item, id) => (item.classes('lit') ? [id] : [])),
    height: () => info()!.style.getPropertyValue('--y'),
    tap: async (x: number, y: number) => {
      await finger('pointerdown', x, y)
      await finger('pointerup', x, y)
    },
  }
}

// In the middle of the first and the second book. They are 56 wide and 2 apart.
const first = [10 + (44 + 28) / 2, 180] as const
const second = [10 + (102 + 28) / 2, 180] as const

describe('the mouse over a book', () => {
  it('highlights it and shows its title and author until it leaves', async () => {
    const { mouse, lit, info } = await open()
    expect(info()).toBeNull()
    await mouse(1, 'pointermove')
    expect(lit()).toEqual([1])
    expect([...info()!.children].map((line) => line.textContent)).toEqual(['Book 1', 'Michael Ende'])
    expect(info()!.style.getPropertyValue('--x')).toBe(`${second[0]}px`)
    await mouse(1, 'pointerleave')
    expect(lit()).toEqual([])
    expect(info()).toBeNull()
  })

  it('shows them at the same height for each board', async () => {
    const { mouse, height } = await open()
    const heights = []
    for (const id of [0, 9, 16, 17]) {
      await mouse(id, 'pointermove')
      heights.push(height())
    }
    expect(heights).toEqual(['207px', '207px', '207px', '304px'])
  })

  it('never misses between two books that stand side by side', async () => {
    const { page } = await open()
    const [one, two] = page.findAll<HTMLElement>('[aria-label="Books"] li').map(({ element }) => {
      const { left, paddingLeft, paddingRight } = getComputedStyle(element)
      return { left: parseFloat(left), width: parseFloat(paddingLeft) + 56 + parseFloat(paddingRight) }
    })
    expect(one!.left + one!.width).toBe(two!.left)
  })

  it('does nothing while it moves the shelf', async () => {
    const { mouse, lit } = await open()
    await mouse(1, 'pointermove', { buttons: 1 })
    expect(lit()).toEqual([])
  })

  it('does nothing new with a click', async () => {
    const { mouse, lit } = await open()
    await mouse(1, 'pointermove')
    await mouse(1, 'pointerdown', { buttons: 1 })
    await mouse(1, 'pointerup')
    expect(lit()).toEqual([1])
  })

  it.each([
    ['zooming', () => document.querySelector('.view')!.dispatchEvent(new WheelEvent('wheel', { deltaY: -100 }))],
    ['a new window size', () => resize()],
  ])('is forgotten after %s, as the book is somewhere else then', async (_name, change) => {
    const { mouse, lit, info } = await open()
    await mouse(1, 'pointermove')
    change()
    await flushPromises()
    expect(lit()).toEqual([])
    expect(info()).toBeNull()
  })
})

describe('a tap', () => {
  it('highlights a book, also when the finger leaves the screen', async () => {
    const { tap, finger, lit, info } = await open()
    await tap(...first)
    await finger('pointerleave', ...first)
    expect(lit()).toEqual([0])
    expect(info()!.textContent).toContain('Book 0')
    await tap(...second)
    expect(lit()).toEqual([1])
  })

  it('does nothing new the second time', async () => {
    const { tap, lit } = await open()
    await tap(...first)
    await tap(...first)
    expect(lit()).toEqual([0])
  })

  it('beside the books takes the highlight away', async () => {
    const { tap, lit } = await open()
    await tap(...first)
    await tap(500, 270)
    expect(lit()).toEqual([])
  })

  it.each(['header', 'h1', 'main', '.page'])('on %s takes the highlight away', async (place) => {
    const { page, tap, lit } = await open()
    await tap(...first)
    await page.get(place).trigger('pointerdown')
    expect(lit()).toEqual([])
  })

  it('may tremble a little', async () => {
    const { finger, lit } = await open()
    const [x, y] = first
    await finger('pointerdown', x, y)
    await finger('pointermove', x + 3, y - 3)
    await finger('pointerup', x + 3, y - 3)
    expect(lit()).toEqual([0])
  })

  it('counts where the finger went down', async () => {
    const { finger, lit } = await open()
    // Close to the right edge of the first book. It lifts over the second one.
    const [x, y] = [10 + 98 / 2, 180]
    await finger('pointerdown', x, y)
    await finger('pointermove', x + 6, y)
    await finger('pointerup', x + 6, y)
    expect(lit()).toEqual([0])
  })

  it('is none after a swipe, even if it ends where it started', async () => {
    const { tap, finger, lit } = await open()
    const [x, y] = first
    await tap(...second)
    await finger('pointerdown', x, y)
    await finger('pointermove', x + 40, y)
    expect(lit()).toEqual([])
    await finger('pointermove', x, y)
    await finger('pointerup', x, y)
    expect(lit()).toEqual([])
  })

  it('is none with two fingers or when the browser takes over', async () => {
    const { finger, lit } = await open()
    const other = { pointerId: 2, isPrimary: false }
    await finger('pointerdown', ...first)
    await finger('pointerdown', ...second, other)
    await finger('pointerup', ...second, other)
    await finger('pointerup', ...first)
    expect(lit()).toEqual([])
    await finger('pointerdown', ...first)
    await finger('pointercancel', ...first)
    expect(lit()).toEqual([])
  })
})
