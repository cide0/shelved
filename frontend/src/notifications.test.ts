import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { distantLoanNews } from './borrowing.ts'
import FriendsOverlay from './components/FriendsOverlay.vue'
import NotificationsOverlay from './components/NotificationsOverlay.vue'
import ProfileMenu from './components/ProfileMenu.vue'
import { addDialogs } from './components/testDialog.ts'
import { addEvents } from './components/testEvents.ts'
import { createTestRouter } from './components/testRouter.ts'
import { newCount } from './notifications.ts'
import { user } from './session.ts'

enableAutoUnmount(afterEach)

const person = (id: number, username: string) => ({ id, username, picture: null })
const note = (id: number, username: string, isNew = true) => ({
  id,
  kind: 'friend_request',
  person: person(id * 10, username),
  bookTitle: null,
  borrowRequest: null,
  isNew,
})

let events: ReturnType<typeof addEvents>
let list: ReturnType<typeof note>[]
let latestLoan: number
let friends: ReturnType<typeof person>[]
let asked: string[]
let isHidden: boolean

beforeEach(() => {
  vi.useFakeTimers()
  addDialogs()
  events = addEvents()
  list = []
  latestLoan = 3
  friends = []
  asked = []
  isHidden = false
  vi.spyOn(document, 'hidden', 'get').mockImplementation(() => isHidden)
  user.value = { ...person(7, 'mira'), isAdmin: false, bookLanguage: 'en' }
  vi.stubGlobal('fetch', async (path: string, { body }: RequestInit = {}) => {
    asked.push(path)
    if (path === '/api/friends') return Response.json({ code: 'K7M4-2QXP', friends })
    if (path === '/api/notifications') return Response.json(list)
    if (path.endsWith('/seen')) {
      const { ids } = JSON.parse(body as string)
      list = list.map((note) => (ids.includes(note.id) ? { ...note, isNew: false } : note))
    }
    return Response.json({ count: list.filter(({ isNew }) => isNew).length, latestLoan })
  })
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const show = async (isHiddenNow: boolean) => {
  isHidden = isHiddenNow
  document.dispatchEvent(new Event('visibilitychange'))
  await flushPromises()
}

describe('the number of new notifications', () => {
  it('appears as soon as the backend says that something is new', async () => {
    const menu = mount(ProfileMenu)
    await flushPromises()
    expect(events.all().map(({ path }) => path)).toEqual(['/api/events'])
    expect(menu.find('.badge').exists()).toBe(false)
    list = [note(1, 'anna')]
    asked = []
    await events.say('news')
    expect(menu.get('.badge').text()).toBe('1')
    // What somebody else has done may have paid the user.
    expect(asked).toContain('/api/me/coins')
  })

  it('is asked for again if something else happens while the answer is on its way', async () => {
    const menu = mount(ProfileMenu)
    await flushPromises()
    asked = []
    events.all()[0]!.onmessage({ data: 'news' })
    events.all()[0]!.onmessage({ data: 'news' })
    list = [note(1, 'anna')]
    await flushPromises()
    expect(asked.filter((path) => path.endsWith('/count'))).toHaveLength(2)
    expect(menu.get('.badge').text()).toBe('1')
  })

  it('only has a connection while the page can be seen, and looks for what it has missed', async () => {
    const menu = mount(ProfileMenu)
    await flushPromises()
    await show(true)
    expect(events.open()).toBe(0)
    list = [note(1, 'anna')]
    await show(false)
    expect(events.open()).toBe(1)
    expect(menu.get('.badge').text()).toBe('1')
    menu.unmount()
    expect(events.open()).toBe(0)
  })

  it('connects again after an error of the backend, and still looks each minute without a connection', async () => {
    const menu = mount(ProfileMenu)
    await flushPromises()
    const [first] = events.all()
    // The browser tries again by itself.
    first!.readyState = 0
    first!.onerror()
    await vi.advanceTimersByTimeAsync(11_000)
    expect(events.all()).toHaveLength(1)
    first!.close()
    first!.onerror()
    await flushPromises()
    list = [note(1, 'anna')]
    await vi.advanceTimersByTimeAsync(10_000)
    expect(events.all()).toHaveLength(2)
    expect(menu.find('.badge').exists()).toBe(false)
    await vi.advanceTimersByTimeAsync(60_000)
    expect(menu.get('.badge').text()).toBe('1')
  })
})

describe('the news about loans', () => {
  it('reach the shelf at once, but it doesn’t load again for anything else', async () => {
    mount(ProfileMenu)
    await flushPromises()
    const before = distantLoanNews.value
    await events.say('news')
    expect(distantLoanNews.value).toBe(before)
    await events.say('loans')
    expect(distantLoanNews.value).toBe(before + 1)
  })

  it('also reach it when they were missed', async () => {
    mount(ProfileMenu)
    await flushPromises()
    const before = distantLoanNews.value
    await show(true)
    latestLoan = 4
    await show(false)
    expect(distantLoanNews.value).toBe(before + 1)
    await show(true)
    await show(false)
    expect(distantLoanNews.value).toBe(before + 1)
  })
})

describe('an open list', () => {
  it('of notifications shows what is new, and the number never appears for it', async () => {
    vi.useRealTimers()
    list = [note(2, 'anna'), note(1, 'theo', false)]
    mount(ProfileMenu)
    const overlay = mount(NotificationsOverlay, { attachTo: document.body })
    await flushPromises()
    const rows = () => overlay.findAll('li')
    const names = () => rows().map((row) => row.get('strong').text())
    const numbers = [newCount.value]
    const element = rows()[0]!.element
    rows()[0]!.get('button').element.focus()
    const focused = document.activeElement

    list = [note(3, 'leni'), ...list]
    events.all()[0]!.onmessage({ data: 'news' })
    for (let i = 0; i < 50; i++) {
      await Promise.resolve()
      numbers.push(newCount.value)
    }
    await flushPromises()
    expect(names()).toEqual(['leni', 'anna', 'theo'])
    expect(Math.max(...numbers, newCount.value)).toBe(0)
    // The labels stay, and so does the focus.
    expect(rows().map((row) => row.find('.new').exists())).toEqual([true, true, false])
    expect(rows()[1]!.element).toBe(element)
    expect(document.activeElement).toBe(focused)

    // A click that was meant for what was there until now.
    asked = []
    rows()[0]!.get('button').element.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }))
    await flushPromises()
    expect(asked).toEqual([])

    list = list.filter(({ id }) => id !== 2)
    await events.say('news')
    expect(names()).toEqual(['leni', 'theo'])
    expect(document.activeElement).toBe(rows()[1]!.element)
  })

  it('of friends shows the new one', async () => {
    mount(ProfileMenu)
    const overlay = mount(FriendsOverlay, { attachTo: document.body, global: { plugins: [createTestRouter()] } })
    await flushPromises()
    expect(overlay.findAll('li')).toHaveLength(0)
    friends = [person(8, 'jonas')]
    await events.say('news')
    expect(overlay.findAll('li')).toHaveLength(1)
  })
})
