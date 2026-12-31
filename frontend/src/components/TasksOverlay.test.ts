import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { Tasks } from '../../../shared/tasks.ts'
import { balance, loadCoins } from '../coins.ts'
import { user } from '../session.ts'
import TasksOverlay from './TasksOverlay.vue'
import { addDialogs } from './testDialog.ts'

enableAutoUnmount(afterEach)

const zone = Intl.DateTimeFormat().resolvedOptions().timeZone

let coins: number
let tasks: Tasks
/** What the backend says to the next change. */
let answer: () => Response
let sent: [method: string, path: string, body: unknown][]

beforeEach(() => {
  addDialogs()
  vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] })
  vi.setSystemTime(new Date(2026, 11, 24, 12))
  vi.stubGlobal('matchMedia', () => ({ matches: true }))
  coins = 1000
  tasks = { pages: { goal: null, done: false, read: 0 }, books: { goal: null, done: false, read: 0 } }
  sent = []
  vi.stubGlobal('fetch', async (path: string, options?: RequestInit) => {
    if (path === '/api/me/coins') return Response.json({ coins })
    if (path === `/api/tasks?zone=${encodeURIComponent(zone)}`) return Response.json(tasks)
    sent.push([options!.method!, path, JSON.parse(options!.body as string)])
    return answer()
  })
  user.value = { id: 7, username: 'mira', isAdmin: false, picture: null, bookLanguage: 'en' }
})
afterEach(() => {
  user.value = null
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

async function open() {
  await loadCoins()
  const page = mount(TasksOverlay, { attachTo: document.body })
  await flushPromises()
  const card = (index: number) => page.findAll('section')[index]!
  const button = (index: number, name: string) => card(index).findAll('button').find((one) => one.text().startsWith(name))
  return {
    page,
    pages: () => card(0),
    books: () => card(1),
    button,
    click: async (index: number, name: string) => {
      const { element } = button(index, name)!
      element.focus()
      element.click()
      await flushPromises()
    },
    submit: async (index: number, goal: string) => {
      card(index).get('input').element.focus()
      await card(index).get('input').setValue(goal)
      await card(index).get('form').trigger('submit')
      await flushPromises()
    },
  }
}
const saved = (more: Partial<Tasks>) => () => Response.json((tasks = { ...tasks, ...more }))

it('asks for the goals as long as there are none', async () => {
  const { pages, books, button } = await open()
  expect(pages().text()).toContain('How many pages would you like to read every day?')
  expect(books().text()).toContain('How many books would you like to read this year?')
  expect(books().text()).toContain('Books that you add as already read don’t count.')
  expect([button(0, 'Set goal'), button(1, 'Set goal')].every(Boolean)).toBe(true)
  expect(button(0, 'Done')).toBeUndefined()
})

it('sets a goal for the pages, and pays when it is ticked off', async () => {
  const { pages, button, submit, click } = await open()
  answer = saved({ pages: { goal: 30, done: false, read: 0 } })
  await submit(0, '30')
  expect(sent).toEqual([['PUT', '/api/tasks/pages', { goal: '30', zone }]])
  expect(pages().get('strong').text()).toBe('0 of 30 pages today')
  expect(document.activeElement).toBe(pages().get('.state').element)

  coins = 1100
  answer = saved({ pages: { goal: 30, done: true, read: 0 } })
  await click(0, 'Done')
  await import('../wheel/flyingCoins.ts')
  await flushPromises()
  expect(sent[1]).toEqual(['POST', '/api/tasks/pages/done', { zone }])
  expect(pages().text()).toContain('Done for today')
  expect(pages().get('.earned').text()).toBe('+100 coins')
  expect(button(0, 'Done')).toBeUndefined()
  expect(balance.value).toBe(1100)
})

it('shows how much of the goal for the pages was read today', async () => {
  tasks.pages = { goal: 40, done: false, read: 10 }
  const { pages } = await open()
  expect(pages().get('strong').text()).toBe('10 of 40 pages today')
  expect(pages().get<HTMLElement>('.bar i').element.style.width).toBe('25%')
})

it('says what is wrong with a goal, and keeps what was typed', async () => {
  const { pages, submit } = await open()
  answer = () => Response.json({ errors: { goal: 'Use a number from 1 to 999.' } }, { status: 400 })
  await submit(0, '0')
  expect(pages().get('[role="alert"]').text()).toBe('Use a number from 1 to 999.')
  expect(pages().get('input').element.value).toBe('0')
  expect(document.activeElement).toBe(pages().get('input').element)
})

it('shows how many books were read this year', async () => {
  tasks.books = { goal: 12, done: false, read: 3 }
  const { books } = await open()
  expect(books().get('strong').text()).toBe('3 of 12 books')
  expect(books().get<HTMLElement>('.bar i').element.style.width).toBe('25%')
  expect(books().find('.done').exists()).toBe(false)
})

it('says when the goal for the year is reached', async () => {
  tasks.books = { goal: 3, done: true, read: 4 }
  const { books } = await open()
  expect(books().get('strong').text()).toBe('4 of 3 books')
  expect(books().get<HTMLElement>('.bar i').element.style.width).toBe('100%')
  expect(books().get('.done').text()).toBe('Reached. Starts again on January 1.')
})

it('changes and removes a goal', async () => {
  tasks.books = { goal: 12, done: false, read: 3 }
  const { books, button, click, submit } = await open()
  await click(1, 'Change')
  expect(document.activeElement).toBe(books().get('input').element)
  expect(books().get('input').element.value).toBe('12')
  await click(1, 'Cancel')
  expect(document.activeElement).toBe(button(1, 'Change')!.element)
  expect(sent).toEqual([])

  await click(1, 'Change')
  answer = saved({ books: { goal: 20, done: false, read: 3 } })
  await submit(1, '20')
  expect(books().get('strong').text()).toBe('3 of 20 books')
  answer = saved({ books: { goal: null, done: false, read: 3 } })
  await click(1, 'Remove')
  expect(sent.at(-1)).toEqual(['PUT', '/api/tasks/books', { goal: null, zone }])
  expect(button(1, 'Set goal')).toBeDefined()
  expect(books().get('input').element.value).toBe('')
})

it('opens the task again on the next day', async () => {
  tasks.pages = { goal: 30, done: true, read: 0 }
  const { button } = await open()
  tasks = { ...tasks, pages: { goal: 30, done: false, read: 0 } }
  await vi.advanceTimersByTimeAsync(60_000)
  expect(button(0, 'Done')).toBeUndefined()
  vi.setSystemTime(new Date(2026, 11, 25, 0, 0, 1))
  document.dispatchEvent(new Event('visibilitychange'))
  await flushPromises()
  expect(button(0, 'Done')).toBeDefined()
})
