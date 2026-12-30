import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { watch } from 'vue'
import type { Book, BookForm } from '../../shared/books.ts'
import { addBook, deleteBook, editBook, saveMoves, saveOpinion } from './books.ts'
import { answerBorrowRequest, giveBack, keepReturned, removeReturned } from './borrowing.ts'
import { buying, coins, loadCoins, releaseBalance } from './coins.ts'
import MenuBar from './components/MenuBar.vue'
import { addDialogs } from './components/testDialog.ts'
import { createTestRouter } from './components/testRouter.ts'
import { saveEntry, saveLike } from './entries.ts'
import { answerRequest } from './friends.ts'
import { user } from './session.ts'
import { saveGoal, tickOff } from './tasks.ts'
import { addWish, shelveWish } from './wishes.ts'

enableAutoUnmount(afterEach)

const path = '/api/me/coins'
let balance: number
let isCalm: boolean
const fetchMock = vi.fn(async (called: string) => Response.json(called === path ? { coins: balance } : { count: 0 }))
const asked = () => fetchMock.mock.calls.filter(([called]) => called === path).length
const animate = vi.fn()

beforeEach(() => {
  addDialogs()
  balance = 1000
  isCalm = false
  fetchMock.mockReset()
  animate.mockClear()
  vi.stubGlobal('fetch', fetchMock)
  vi.stubGlobal('matchMedia', () => ({ matches: isCalm }))
  HTMLElement.prototype.animate = animate
  user.value = { id: 7, username: 'mira', isAdmin: false, picture: null, bookLanguage: 'en' }
})
afterEach(() => {
  user.value = null
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const show = () =>
  mount(MenuBar, { attachTo: document.body, global: { plugins: [createTestRouter()] }, slots: { default: '<button>Add</button>' } })
/** The code that lets coins fly is only loaded when it is needed. */
async function flightLoaded() {
  await flushPromises()
  await import('./wheel/flyingCoins.ts')
  await flushPromises()
}
async function showBalance() {
  const bar = show()
  await flushPromises()
  const button = bar.get('[data-balance]')
  async function earn(newBalance: number) {
    balance = newBalance
    await loadCoins()
    await flightLoaded()
  }
  return { button, icon: button.get('svg').element as unknown as SVGElement, earn }
}

describe('the balance in the menu bar', () => {
  it('is the button for the shop, to the left of the others', async () => {
    balance = 1234567
    const bar = show()
    expect(bar.find('[data-balance]').exists()).toBe(false)
    await flushPromises()
    const [shop, wheel, recommendations, add] = bar.findAll('button')
    expect(shop!.attributes()).toHaveProperty('data-balance')
    expect(shop!.text()).toBe('Shop, you have 1,234,567 coins')
    expect(shop!.element.nextElementSibling).toBe(wheel!.element)
    expect(wheel!.element.nextElementSibling).toBe(recommendations!.element)
    expect(recommendations!.attributes('aria-label')).toBe('Recommendations')
    expect(recommendations!.element.nextElementSibling).toBe(add!.element)
    expect(add!.text()).toBe('Add')
  })

  it('has a marker while a spin is waiting, which only phones show', async () => {
    const wait = (milliseconds: number) =>
      fetchMock.mockImplementation(async (path: string) =>
        Response.json(path === '/api/me/coins' ? { coins: 1000 } : { count: 0, wait: milliseconds, respins: 0 }),
      )
    wait(0)
    const bar = show()
    await flushPromises()
    const shop = bar.get('[data-balance]')
    expect(shop.classes()).toContain('ready')
    expect(shop.text()).toBe('Shop, you have 1,000 coins, a spin is waiting')
    wait(3_600_000)
    window.dispatchEvent(new Event('focus'))
    await flushPromises()
    expect(shop.classes()).not.toContain('ready')
    expect(shop.text()).toBe('Shop, you have 1,000 coins')
  })

  it('lets only the coin wiggle and glow when coins are earned, but not at first and not for less', async () => {
    vi.useFakeTimers()
    const { button, icon, earn } = await showBalance()
    expect(button.classes()).not.toContain('still')
    await earn(1500)
    expect(button.text()).toBe('Shop, you have 1,500 coins')
    await vi.advanceTimersByTimeAsync(80)
    // Pointing at the button changes nothing meanwhile.
    expect(button.classes()).toContain('still')
    expect(icon.style.filter).toContain('drop-shadow')
    expect(Number(icon.style.scale)).toBeGreaterThan(1)
    expect(button.attributes('style')).toBeUndefined()
    expect(animate).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(2000)
    expect(button.classes()).not.toContain('still')
    expect(icon.hasAttribute('style')).toBe(false)
    await earn(700)
    expect(button.classes()).not.toContain('still')
  })

  it('goes on wiggling without a new start while more coins arrive', async () => {
    vi.useFakeTimers()
    const { icon, earn } = await showBalance()
    const sizes: number[] = []
    for (let i = 1; i <= 12; i++) {
      await earn(1000 + i)
      await vi.advanceTimersByTimeAsync(100)
      sizes.push(Number(icon.style.scale))
    }
    for (const size of sizes.slice(3)) expect(size).toBeGreaterThan(1.12)
  })

  it('only glows for users who want no movement', async () => {
    isCalm = true
    vi.useFakeTimers()
    const { button, icon, earn } = await showBalance()
    await earn(1500)
    await vi.advanceTimersByTimeAsync(80)
    expect(button.text()).toBe('Shop, you have 1,500 coins')
    expect(icon.style.filter).toContain('drop-shadow')
    expect([icon.style.rotate, icon.style.scale].filter(Boolean)).toEqual([])
  })

  it('also changes with the check for new notifications', async () => {
    vi.useFakeTimers()
    const bar = show()
    await flushPromises()
    balance = 1500
    await vi.advanceTimersByTimeAsync(60_000)
    await flightLoaded()
    expect(bar.get('[data-balance]').text()).toBe('Shop, you have 1,500 coins')
  })
})

describe('asking for the balance', () => {
  /** Lets the test answer each request itself. */
  function answerLater() {
    const answers: ((coins: number) => Promise<void>)[] = []
    const later = () =>
      new Promise<Response>((resolve) =>
        answers.push(async (coins) => {
          resolve(Response.json({ coins }))
          await flushPromises()
        }),
      )
    fetchMock.mockImplementationOnce(later).mockImplementationOnce(later)
    return answers
  }

  it('waits for an older answer and then asks again, so that the last number is the newest', async () => {
    const answers = answerLater()
    void loadCoins()
    void loadCoins()
    void loadCoins()
    expect(answers).toHaveLength(1)
    await answers[0]!(1000)
    expect(answers).toHaveLength(2)
    await answers[1]!(1500)
    expect(coins.value).toBe(1500)
    expect(asked()).toBe(2)
  })

  it('never shows the balance of somebody who has logged out', async () => {
    await loadCoins()
    expect(coins.value).toBe(1000)
    const answers = answerLater()
    void loadCoins()
    user.value = null
    expect(coins.value).toBeUndefined()
    user.value = { id: 8, username: 'jonas', isAdmin: false, picture: null, bookLanguage: 'en' }
    await answers[0]!(1000)
    expect(coins.value).toBeUndefined()
  })
})

const use = () => {}
const form = {} as BookForm
const page = { text: '', page: '' }
it.each<[name: string, isEarning: boolean, act: () => Promise<unknown>]>([
  ['adding a book', true, () => addBook(form, use)],
  ['changing a book', true, () => editBook(1, form, use)],
  ['saying something about a borrowed book', true, () => saveOpinion(1, form, use)],
  ['putting a wish on the shelf', true, () => shelveWish(1, use)],
  ['adding a quote', true, () => saveEntry(1, 'quote', undefined, page, use)],
  ['lending a book', true, () => answerBorrowRequest(1, true)],
  ['giving a book back', true, () => giveBack({ id: 1 } as Book, use)],
  ['keeping a book', true, () => keepReturned(1, use)],
  ['declining to lend a book', false, () => answerBorrowRequest(1, false)],
  ['answering a friend request', false, () => answerRequest(1, 'accept')],
  ['changing a quote', false, () => saveEntry(1, 'quote', 2, page, use)],
  ['ticking off a task', true, () => tickOff(use)],
  ['a goal for the books', true, () => saveGoal('books', '3', use)],
  ['a goal for the pages', false, () => saveGoal('pages', '3', use)],
  ['adding a note', false, () => saveEntry(1, 'note', undefined, page, use)],
  ['adding a wish', false, () => addWish(form, use)],
  ['moving books', false, () => saveMoves(new Map())],
  ['liking a quote', false, () => saveLike(1, 2, true)],
  ['deleting a book', false, () => deleteBook(1)],
  ['removing a book that was given back', false, () => removeReturned(1, use)],
])('%s asks for the new balance: %s', async (_name, isEarning, act) => {
  await act()
  await flushPromises()
  expect(asked()).toBe(isEarning ? 1 : 0)
})

// The last ones here, as the canvas is kept once there is one.
describe('coins that fly to the balance', () => {
  const label = () => document.querySelector<HTMLElement>('.wheel-effects .amount')
  const labelPlace = () => [label()!.textContent, label()!.style.left, label()!.style.top]
  /** What the browser would find at every point, as jsdom has no layout. */
  let onTop: Element | null
  function press(clientX: number, clientY: number) {
    const button = document.createElement('button')
    const icon = button.appendChild(document.createElement('span'))
    let box = new DOMRect(clientX - 50, clientY - 20, 100, 40)
    button.getBoundingClientRect = () => (button.isConnected ? box : new DOMRect())
    document.body.append(button)
    onTop = icon
    icon.dispatchEvent(new MouseEvent('pointerdown', { clientX, clientY, bubbles: true }))
    return { button, move: (x: number, y: number) => (box = new DOMRect(box.x + x, box.y + y, box.width, box.height)) }
  }
  const text = (button: { text: () => string }) => button.text().replace('Shop, you have ', '')

  beforeEach(() => {
    vi.useFakeTimers()
    vi.spyOn(document.documentElement, 'clientWidth', 'get').mockReturnValue(800)
    vi.spyOn(document.documentElement, 'clientHeight', 'get').mockReturnValue(600)
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (this: HTMLCanvasElement) {
      const nothing = () => {}
      const createRadialGradient = () => ({ addColorStop: nothing })
      return { canvas: this, createRadialGradient, setTransform: nothing, clearRect: nothing, fillRect: nothing, drawImage: nothing } as never
    })
    onTop = null
    document.elementFromPoint = () => onTop
    // jsdom has none. The canvas always has the same size here.
    vi.stubGlobal('ResizeObserver', class { observe() {} })
    // The amount stays for the whole flight.
    animate.mockImplementation(() => ({ finished: new Promise((resolve) => setTimeout(resolve, 1600)) }))
    fetchMock.mockImplementation(async (called: string) => Response.json(called === path ? { coins: balance } : { count: 0 }))
  })
  afterEach(async () => {
    await vi.advanceTimersByTimeAsync(5000)
    animate.mockReset()
    vi.restoreAllMocks()
    Reflect.deleteProperty(document, 'elementFromPoint')
    document.body.replaceChildren()
  })

  it('start where the user has clicked, and are counted one by one', async () => {
    const { button } = await showBalance()
    press(300, 400)
    balance = 1200
    await saveEntry(1, 'quote', undefined, page, use)
    // The user goes on with a key while the balance is on its way.
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab' }))
    await flightLoaded()
    expect(labelPlace()).toEqual(['+200', '300px', '400px'])
    expect(text(button)).toBe('1,000 coins')
    const seen = new Set<string>()
    for (let i = 0; i < 300; i++) {
      await vi.advanceTimersByTimeAsync(10)
      seen.add(text(button))
    }
    // Six coins at most, even if they are found one at a time.
    expect(seen.size).toBeGreaterThan(3)
    expect(seen.size).toBeLessThanOrEqual(7)
    expect([...seen].at(-1)).toBe('1,200 coins')
    // The copy of the balance fades away last.
    await vi.advanceTimersByTimeAsync(2000)
    expect(document.querySelector('.wheel-effects')).toBeNull()
    await loadCoins()
    await flightLoaded()
    expect(label()).toBeNull()
    expect(text(button)).toBe('1,200 coins')
  })

  it('start in the middle of the screen if they were earned in another window, or after a key', async () => {
    const { earn } = await showBalance()
    press(300, 400)
    await earn(1500)
    expect(labelPlace()).toEqual(['+500', '400px', '300px'])
    await vi.advanceTimersByTimeAsync(5000)
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }))
    balance = 2000
    await addBook(form, use)
    await flightLoaded()
    expect(labelPlace()).toEqual(['+500', '400px', '300px'])
  })

  const middle = ['+200', '400px', '300px']
  it.each<[what: string, change: (pressed: ReturnType<typeof press>) => void, place: string[]]>([
    ['at a button that is disabled now, has another text and moved by a pixel', ({ button, move }) => {
      button.disabled = true
      button.textContent = 'Saved'
      onTop = button
      move(0, 1)
    }, ['+200', '300px', '400px']],
    ['in the middle if the button is gone', ({ button }) => button.remove(), middle],
    ['in the middle if the button was replaced', ({ button }) => {
      const other = button.cloneNode(true) as Element
      button.replaceWith(other)
      onTop = other
    }, middle],
    ['in the middle if the button has moved', ({ move }) => move(0, 60), middle],
    ['in the middle if an overlay covers the button', () => {
      onTop = document.body.appendChild(document.createElement('dialog'))
    }, middle],
    ['in the middle if the button is in a closed overlay', ({ button }) => {
      const dialog = document.body.appendChild(document.createElement('dialog'))
      dialog.append(button)
      // The browser gives it no box then.
      button.getBoundingClientRect = () => new DOMRect()
    }, middle],
    ['in the middle if the keyboard covers the button', () => {
      vi.stubGlobal('visualViewport', { offsetLeft: 0, offsetTop: 0, width: 800, height: 350 })
    }, middle],
  ])('start %s', async (_what, change, place) => {
    await showBalance()
    const pressed = press(300, 400)
    balance = 1200
    // As late as possible: the answer is here, but the flight is still being loaded.
    watch(coins, () => change(pressed), { flush: 'sync', once: true })
    await addBook(form, use)
    await flightLoaded()
    expect(labelPlace()).toEqual(place)
  })

  it('never start where something else was earned or bought', async () => {
    const { earn } = await showBalance()
    press(300, 400)
    await addBook(form, use)
    await flushPromises()
    await earn(1200)
    expect(labelPlace()).toEqual(middle)
    await vi.advanceTimersByTimeAsync(5000)
    press(300, 400)
    fetchMock.mockImplementationOnce(async () => Response.json({ coins: 700 }))
    balance = 900
    await buying('/shelf/dog', {}, use)
    await flightLoaded()
    expect(labelPlace()).toEqual(middle)
  })

  it('start at their own place while an older answer is on its way', async () => {
    await showBalance()
    const answers: (() => void)[] = []
    const real = fetchMock.getMockImplementation()!
    fetchMock.mockImplementation(async (called) => {
      if (called !== path) return real(called)
      const now = Response.json({ coins: balance })
      await new Promise<void>((resolve) => answers.push(resolve))
      return now
    })
    const { button } = press(300, 400)
    await addBook(form, use)
    button.remove()
    press(200, 150)
    balance = 1200
    await addBook(form, use)
    answers[0]!()
    await flushPromises()
    answers[1]!()
    await flightLoaded()
    expect(labelPlace()).toEqual(['+200', '200px', '150px'])
  })

  it('are never more than the amount, and show all of it at the edge of the screen', async () => {
    const { button } = await showBalance()
    press(799, 2)
    balance = 1002
    await addBook(form, use)
    await flightLoaded()
    expect(labelPlace()).toEqual(['+2', '740px', '60px'])
    await vi.advanceTimersByTimeAsync(5000)
    expect(text(button)).toBe('1,002 coins')
  })

  it('stay above an overlay that opens in the meantime', async () => {
    const { earn } = await showBalance()
    await earn(1500)
    const dialog = document.createElement('dialog')
    dialog.open = true
    document.body.append(dialog)
    expect(document.body.lastElementChild).toBe(dialog)
    await vi.advanceTimersByTimeAsync(50)
    expect(document.body.lastElementChild!.className).toBe('wheel-effects')
    dialog.remove()
  })

  it('let the coin wiggle on their canvas and not on the page, which is slow on phones', async () => {
    const { icon, earn } = await showBalance()
    await earn(1500)
    const styles = new Set<string>()
    for (let i = 0; i < 300; i++) {
      await vi.advanceTimersByTimeAsync(16)
      styles.add(icon.style.cssText)
    }
    // It is only hidden once, and there again as soon as the canvas is gone.
    expect([...styles]).toEqual(['', 'visibility: hidden;'])
    expect(icon.hasAttribute('style')).toBe(false)
    expect(document.querySelector('.wheel-effects')).toBeNull()
  })

  it('never cover the coin that still wiggles after the last one has landed', async () => {
    const { button, icon, earn } = await showBalance()
    await earn(1500)
    let hidden = 0
    let hiddenAfterLanding = 0
    for (let i = 0; i < 300; i++) {
      await vi.advanceTimersByTimeAsync(16)
      if (!icon.style.visibility) continue
      hidden++
      if (text(button) === '1,500 coins') hiddenAfterLanding++
      // Only the canvas shows it now, so the copy of the balance has to stay below it.
      const parts = [...document.querySelector('.wheel-effects')!.children]
      const canvas = parts.findIndex((part) => part.matches('canvas.coin'))
      expect(canvas).toBeGreaterThanOrEqual(0)
      expect(parts.slice(canvas).some((part) => part.matches('.balance'))).toBe(false)
    }
    expect(hidden).toBeGreaterThan(hiddenAfterLanding)
    expect(hiddenAfterLanding).toBeGreaterThan(10)
  })

  it('don’t fly for the first balance or for less', async () => {
    const { button, earn } = await showBalance()
    await earn(700)
    expect(label()).toBeNull()
    expect(text(button)).toBe('700 coins')
  })

  it('also fly for what was earned while the wheel was asked, but without the win', async () => {
    const { button } = await showBalance()
    balance = 1700
    releaseBalance({ coins: 1700, win: 500 })
    await flightLoaded()
    expect(label()!.textContent).toBe('+200')
    await vi.advanceTimersByTimeAsync(5000)
    expect(text(button)).toBe('1,200 coins')
  })
})
