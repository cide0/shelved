import { enableAutoUnmount, flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { allBookmarksCoins, allChances, prizes, type SpinResult } from '../../shared/wheel.ts'
import { coins, loadCoins } from './coins.ts'
import MenuBar from './components/MenuBar.vue'
import { letTimePass } from './components/testClock.ts'
import { addDialogs } from './components/testDialog.ts'
import { createTestRouter } from './components/testRouter.ts'
import WheelOverlay from './components/WheelOverlay.vue'
import { user } from './session.ts'
import { countdown, spinsLeft, turning } from './spins.ts'
import { fieldAt, fields, landingAngle } from './wheel/fields.ts'

enableAutoUnmount(afterEach)

/** What the backend knows. */
let state: { coins: number; wait: number; respins: number }
let prize: string
/** The bookmark that comes with the exclusive prize, as long as there are any left. */
let bookmark: SpinResult['bookmark']
let isCalm: boolean
/** Lets the test answer the spin itself. */
let answer: ((response?: Response) => Promise<void>) | undefined

function book(): SpinResult {
  const won = prizes.find(({ id }) => id === prize)!
  if (state.wait) state.respins--
  else state.wait = 3_600_000
  state.coins += prize === 'exclusive' && !bookmark ? allBookmarksCoins : won.coins
  state.respins += won.respins
  return { prize, ...state, ...(prize === 'exclusive' && bookmark && { bookmark }) }
}

const fetchMock = vi.fn(async (path: string, _options?: RequestInit): Promise<Response> => {
  if (path === '/api/bookmarks') return Response.json({ standard: 'classic', won: ['koi'] })
  if (path === '/api/me/coins') return Response.json({ coins: state.coins })
  if (path.startsWith('/api/wheel?')) return Response.json({ wait: state.wait, respins: state.respins })
  if (path !== '/api/wheel/spin') return Response.json({ count: 0 })
  const result = Response.json(book())
  return new Promise((resolve) => {
    answer = async (response = result) => {
      resolve(response)
      await flushPromises()
    }
  })
})
const spinsSent = () => fetchMock.mock.calls.filter(([path]) => path === '/api/wheel/spin')

/** The pictures of an animation, which the test draws itself. */
let pictures: FrameRequestCallback[]
let time: number
async function draw(milliseconds: number) {
  for (const end = time + milliseconds; time < end; ) {
    time += 50
    for (const picture of pictures.splice(0)) picture(time)
    await Promise.resolve()
  }
  await flushPromises()
}

beforeEach(() => {
  addDialogs()
  // Before the clock stands still for the tests of the countdown.
  letTimePass()
  state = { coins: 1000, wait: 0, respins: 0 }
  prize = 'coins-500-a'
  bookmark = undefined
  isCalm = false
  answer = undefined
  pictures = []
  time = 0
  vi.stubGlobal('fetch', fetchMock)
  vi.stubGlobal('matchMedia', () => ({ matches: isCalm }))
  vi.stubGlobal('requestAnimationFrame', (picture: FrameRequestCallback) => pictures.push(picture))
  // jsdom has no canvas. Without one, the coins land at once.
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
  HTMLElement.prototype.animate = vi.fn()
  user.value = { id: 7, username: 'mira', isAdmin: false, picture: null, bookLanguage: 'en' }
})
afterEach(() => {
  user.value = null
  fetchMock.mockClear()
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const showBar = async () => {
  const bar = mount(MenuBar, { global: { plugins: [createTestRouter()] }, attachTo: document.body })
  await flushPromises()
  return bar
}
const show = async () => {
  const bar = await showBar()
  const overlay = mount(WheelOverlay, { attachTo: document.body })
  await flushPromises()
  return { bar, overlay, wheel: overlay.get('.machine') }
}
const balance = (bar: VueWrapper) => bar.get('[data-balance]').text().replace(/^Shop, you have |, a spin is waiting$/g, '')
const button = (bar: VueWrapper) => bar.get('button[aria-label="Wheel of Fortune"]')
/** The code that lets other coins fly is only loaded when they are there. */
const flightLoaded = async () => {
  await import('./wheel/flyingCoins.ts')
  await flushPromises()
}
const texts = (overlay: VueWrapper) => [overlay.get('.count').text(), overlay.get('.result').text()]

describe('the fields', () => {
  it('are as wide as their chances and fill the whole wheel', () => {
    for (const { prize, start, end } of fields) expect(end - start).toBeCloseTo((prize.chance / allChances) * 360)
    expect(fields.at(-1)!.end).toBeCloseTo(360)
  })

  it('stop below the pointer, clear of their edges, after at least five rounds', () => {
    for (const field of fields) {
      for (const random of [0, 0.3, 0.999]) {
        vi.spyOn(Math, 'random').mockReturnValue(random)
        const angle = landingAngle(1234.5, field.prize)
        expect(angle - 1234.5).toBeGreaterThanOrEqual(1800)
        expect(fields[fieldAt(-angle)]).toBe(field)
        expect(fields[fieldAt(-angle - 2)]).toBe(field)
        expect(fields[fieldAt(-angle + 2)]).toBe(field)
      }
    }
  })
})

describe('the button in the menu bar', () => {
  it('is to the right of the balance and has a border while any spin is waiting', async () => {
    const bar = await showBar()
    expect(bar.get('[data-balance]').element.nextElementSibling).toBe(button(bar).element)
    expect(button(bar).classes()).toContain('ready')
    state = { ...state, wait: 5000, respins: 1 }
    window.dispatchEvent(new Event('focus'))
    await flushPromises()
    expect(button(bar).classes()).toContain('ready')
    state.respins = 0
    window.dispatchEvent(new Event('focus'))
    await flushPromises()
    expect(button(bar).classes()).not.toContain('ready')
  })

  it('opens the wheel, which is loaded only then', async () => {
    const bar = await showBar()
    await button(bar).trigger('click')
    await vi.waitFor(() => expect(document.querySelector('dialog h2')?.textContent).toBe('Wheel of Fortune'))
    expect(document.activeElement?.className).toBe('machine')
  })

  it('sends the time zone of the device', async () => {
    await showBar()
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone
    expect(fetchMock).toHaveBeenCalledWith(`/api/wheel?zone=${encodeURIComponent(zone)}`, expect.anything())
  })
})

describe('the countdown', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
    vi.useFakeTimers()
  })

  it.each([
    [18_249_000, '5h 04m 09s'],
    [18_248_001, '5h 04m 09s'],
    [90_000_000, '25h 00m 00s'],
    [65_000, '1m 05s'],
    [1, '0m 01s'],
    [0, undefined],
  ])('for %i milliseconds is %s', async (wait, text) => {
    state.wait = wait
    await showBar()
    expect(countdown.value).toBe(text)
  })

  it('brings the free spin back at zero, without a new request', async () => {
    state.wait = 3000
    const { bar, overlay, wheel } = await show()
    expect(overlay.get('.countdown').text()).toBe('Next free spin in 0m 03s')
    expect(wheel.classes()).toContain('empty')
    fetchMock.mockClear()
    await vi.advanceTimersByTimeAsync(3000)
    expect(overlay.get('.countdown').text()).toBe('')
    expect(wheel.attributes()).toMatchObject({ 'aria-disabled': 'false', tabindex: '0' })
    expect(button(bar).classes()).toContain('ready')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('also is over when the app comes back to the foreground on the next day', async () => {
    state.wait = 3_600_000
    const bar = await showBar()
    expect(button(bar).classes()).not.toContain('ready')
    vi.setSystemTime(Date.now() + 4_000_000)
    // Also before the backend can be reached again.
    vi.stubGlobal('fetch', () => Promise.reject(new Error()))
    document.dispatchEvent(new Event('visibilitychange'))
    await flushPromises()
    expect(button(bar).classes()).toContain('ready')
  })
})

describe('a spin', () => {
  it.each(['click', 'keydown.enter', 'keydown.space'])('starts with %s, and only once', async (event) => {
    const { wheel } = await show()
    await wheel.trigger(event)
    await wheel.trigger(event)
    await answer!()
    await wheel.trigger(event)
    await draw(7500)
    expect(spinsSent()).toHaveLength(1)
    expect(JSON.parse(spinsSent()[0]![1]!.body as string)).toEqual({
      zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    })
  })

  it.each([
    ['coins-500-a', '+500 coins', '1,500 coins', '0'],
    ['nothing-b', 'Nothing this timeBetter luck next spin.', '1,000 coins', '0'],
    ['respins', '+3 respins!Saved for whenever you like.', '1,000 coins', '3'],
  ])('that wins %s says nothing about it before the wheel stands still', async (id, text, newBalance, spins) => {
    prize = id
    const { bar, overlay, wheel } = await show()
    await wheel.trigger('click')
    const isSecret = async () => {
      // The check for notifications already gets the new balance and the won spins.
      window.dispatchEvent(new Event('focus'))
      await flushPromises()
      expect(balance(bar)).toBe('1,000 coins')
      expect(overlay.get('.result').text()).toBe('')
      expect(Number(overlay.get('.count').text())).toBeLessThan(2)
      expect(overlay.html()).not.toContain('class="panel common"')
    }
    await isSecret()
    await answer!()
    await isSecret()
    await draw(6000)
    await isSecret()
    await draw(1500)
    expect(texts(overlay)).toEqual([spins, text])
    expect(balance(bar)).toBe(newBalance)
    // Nothing is counted twice.
    await loadCoins()
    expect(balance(bar)).toBe(newBalance)
  })

  it('counts what was earned elsewhere in the meantime on its own', async () => {
    const { bar, wheel } = await show()
    await wheel.trigger('click')
    await answer!()
    state.coins += 200
    await loadCoins()
    await flightLoaded()
    expect(balance(bar)).toBe('1,200 coins')
    await draw(7500)
    expect(balance(bar)).toBe('1,700 coins')
  })

  it('goes on at its end after a tab was in the background', async () => {
    const { overlay, wheel } = await show()
    await wheel.trigger('click')
    await answer!()
    await draw(1000)
    time += 60_000
    await draw(1000)
    expect(texts(overlay)).toEqual(['0', '+500 coins'])
  })

  it('is over at once for users who want no movement', async () => {
    isCalm = true
    const { bar, overlay, wheel } = await show()
    await wheel.trigger('click')
    await answer!()
    expect(texts(overlay)).toEqual(['0', '+500 coins'])
    expect(balance(bar)).toBe('1,500 coins')
  })

  it('loses nothing when the page is left while the wheel turns', async () => {
    const { bar, overlay, wheel } = await show()
    await wheel.trigger('click')
    await answer!()
    await draw(500)
    overlay.unmount()
    await draw(50)
    expect(turning.value).toBe(false)
    expect(balance(bar)).toBe('1,500 coins')
  })

  it('loses nothing when the page is left before the answer', async () => {
    prize = 'respins'
    const { overlay, wheel } = await show()
    await wheel.trigger('click')
    overlay.unmount()
    await answer!()
    await draw(50)
    expect(turning.value).toBe(false)
    expect(spinsLeft.value).toBe(3)
  })

  it('shows nothing of it to somebody else', async () => {
    const { wheel } = await show()
    await wheel.trigger('click')
    user.value = { id: 8, username: 'jonas', isAdmin: false, picture: null, bookLanguage: 'en' }
    state = { coins: 300, wait: 5000, respins: 2 }
    await answer!()
    expect([coins.value, spinsLeft.value, turning.value]).toEqual([300, 2, false])
  })
})

describe('the exclusive prize', () => {
  const spin = async () => {
    // For the light, the confetti and all else that flies around.
    HTMLElement.prototype.animate = vi.fn(() => ({ finished: Promise.resolve() }) as unknown as Animation)
    prize = 'exclusive'
    const shown = await show()
    await shown.wheel.trigger('click')
    await answer!()
    await draw(7500)
    return shown
  }

  it('is a new bookmark, with its picture in front of the wheel', async () => {
    bookmark = 'phoenix'
    const { bar, overlay } = await spin()
    expect(overlay.get('.result .win').text()).toBe('New bookmark: Phoenix')
    expect(overlay.find('.trophy img').exists()).toBe(true)
    expect(balance(bar)).toBe('1,000 coins')
  })

  it('is a lot of coins once the user has all bookmarks', async () => {
    const { bar, overlay } = await spin()
    await flightLoaded()
    expect(overlay.get('.result').text()).toBe('+10,000 coinsYou already have all exclusive bookmarks.')
    expect(overlay.find('.trophy').exists()).toBe(false)
    expect(balance(bar)).toBe('11,000 coins')
  })

  it('can be looked at with the bookmark button, with all ten bookmarks', async () => {
    const { overlay, wheel } = await show()
    const button = () => overlay.get<HTMLButtonElement>('[aria-label="The exclusive bookmarks"]')
    await button().trigger('click')
    await flushPromises()
    const window = overlay.findAll('dialog').at(-1)!
    expect(window.get('h2').text()).toBe('Exclusive bookmarks')
    const choices = window.findAll<HTMLInputElement>('[type="radio"]').map(({ element }) => element)
    expect(choices).toHaveLength(11)
    expect(choices.filter(({ disabled }) => !disabled).map(({ value }) => value)).toEqual(['classic', 'koi'])
    window.element.dispatchEvent(new Event('cancel', { cancelable: true }))
    await flushPromises()
    expect(overlay.findAll('dialog')).toHaveLength(1)
    expect(overlay.emitted('close')).toBeUndefined()
    await wheel.trigger('click')
    expect(button().element.disabled).toBe(true)
    await answer!()
    await draw(7500)
  })
})

describe('an error', () => {
  it('is said in red, with the spins that are really left', async () => {
    const { overlay, wheel } = await show()
    await wheel.trigger('click')
    // Another window was faster.
    const errors = { form: 'You have no spins left.' }
    await answer!(Response.json({ errors }, { status: 409 }))
    expect(overlay.get('[role=alert]').text()).toBe(errors.form)
    expect(overlay.get('.count').text()).toBe('0')
    expect(wheel.classes()).toContain('empty')
    expect(overlay.get('.close').attributes()).not.toHaveProperty('disabled')
  })

  it('shows the win of a spin whose answer was lost', async () => {
    const { bar, overlay, wheel } = await show()
    await wheel.trigger('click')
    await answer!(new Response('', { status: 502 }))
    await flightLoaded()
    expect(overlay.get('[role=alert]').text()).toBe('Something went wrong. Try again in a moment.')
    expect(overlay.get('.count').text()).toBe('0')
    expect(balance(bar)).toBe('1,500 coins')
  })
})

describe('closing', () => {
  const ways: [string, (overlay: VueWrapper) => unknown][] = [
    ['the X', (overlay) => (overlay.get('.close').element as HTMLButtonElement).click()],
    ['the Esc key', (overlay) => overlay.get('dialog').element.dispatchEvent(new Event('cancel', { cancelable: true }))],
    [
      'a click beside it',
      async (overlay) => {
        await overlay.get('dialog').trigger('mousedown')
        await overlay.get('dialog').trigger('mouseup')
        await overlay.get('dialog').trigger('click')
      },
    ],
  ]

  it.each(ways)('works with %s, but not while the wheel turns', async (_name, close) => {
    const { overlay, wheel } = await show()
    await wheel.trigger('click')
    await close(overlay)
    await answer!()
    await draw(3000)
    await close(overlay)
    expect(overlay.emitted('close')).toBeUndefined()
    await draw(4500)
    await close(overlay)
    expect(overlay.emitted('close')).toHaveLength(1)
  })

  it('opens again when a browser closes it anyway while the wheel turns', async () => {
    const { overlay, wheel } = await show()
    await wheel.trigger('click')
    const dialog = overlay.get('dialog').element as HTMLDialogElement
    dialog.close()
    dialog.dispatchEvent(new Event('close'))
    expect(dialog.open).toBe(true)
    expect(overlay.emitted('close')).toBeUndefined()
    await answer!()
    await draw(7500)
  })
})
