import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import FriendsOverlay from './FriendsOverlay.vue'
import { letTimePass } from './testClock.ts'
import { addDialogs } from './testDialog.ts'
import { createTestRouter } from './testRouter.ts'

enableAutoUnmount(afterEach)

const person = (id: number, username: string) => ({ id, username, picture: null })
type Answer = () => Response | Promise<Response>
const json = (status: number, body: unknown) => () => Response.json(body, { status })
const done = () => new Response(null, { status: 204 })

let answers: Record<string, Answer>
const fetchMock = vi.fn<typeof fetch>(async (path, options) => answers[`${options?.method ?? 'GET'} ${path}`]!())
const writeText = vi.fn<(text: string) => Promise<void>>()

beforeEach(() => {
  addDialogs()
  letTimePass()
  answers = {
    'GET /api/friends': json(200, { code: 'K7M4-2QXP', friends: [person(1, 'jonas'), person(2, 'leni'), person(3, 'mira')] }),
    'GET /api/notifications/count': json(200, { count: 0 }),
    'POST /api/friends/requests': json(200, { username: 'theo', areFriends: false }),
    'POST /api/friends/code': json(200, { code: '9WZT-HC4D' }),
    'DELETE /api/friends/2': done,
  }
  fetchMock.mockClear()
  writeText.mockReset().mockResolvedValue()
  vi.stubGlobal('fetch', fetchMock)
  vi.stubGlobal('navigator', { clipboard: { writeText } })
})
afterEach(() => vi.unstubAllGlobals())

async function open() {
  const page = mount(FriendsOverlay, { attachTo: document.body, global: { plugins: [createTestRouter()] } })
  await flushPromises()
  const button = (label: string) =>
    page.findAll('button').find((button) => (button.attributes('aria-label') ?? button.text()) === label)!
  const texts = (role: string) =>
    page.findAll(`[role="${role}"]`).map((element) => element.text()).filter(Boolean)
  return {
    page,
    button,
    names: () => page.findAll('li .name').filter((name) => name.isVisible()).map((name) => name.text()),
    errors: () => texts('alert'),
    messages: () => texts('status'),
    code: () => page.findAll('input')[1]!.element,
    enter: async (code: string) => {
      await page.get('input').setValue(code)
      await page.get('form').trigger('submit')
      await flushPromises()
    },
    click: async (label: string) => {
      button(label).element.focus()
      button(label).element.click()
      await flushPromises()
    },
  }
}

describe('adding a friend', () => {
  it('sends the code and says to whom the request went', async () => {
    const { page, enter, messages } = await open()
    await enter('abcd efgh')
    expect(fetchMock.mock.lastCall![1]!.body).toBe('{"code":"abcd efgh"}')
    expect(messages()).toEqual(['Your request was sent to theo.'])
    expect(page.get('input').element.value).toBe('')
    await page.get('input').setValue('x')
    expect(messages()).toEqual([])
  })

  it('shows a new friend at once when both have asked', async () => {
    const { enter, messages, names } = await open()
    answers['POST /api/friends/requests'] = json(200, { username: 'theo', areFriends: true })
    answers['GET /api/friends'] = json(200, { code: 'K7M4-2QXP', friends: [person(4, 'theo')] })
    await enter('abcdefgh')
    expect(messages()).toEqual(['You and theo are friends now.'])
    expect(names()).toEqual(['theo'])
    // The request of the other one is gone, and with it its notification.
    expect(fetchMock.mock.calls.map(([path]) => path)).toContain('/api/notifications/count')
  })

  it('says below the field what is wrong, and keeps the code', async () => {
    const { page, enter, errors, messages } = await open()
    answers['POST /api/friends/requests'] = json(404, { errors: { code: 'Nobody has this friend code.' } })
    await enter('abcdefgh')
    expect(errors()).toEqual(['Nobody has this friend code.'])
    expect(messages()).toEqual([])
    expect(page.get('input').element.value).toBe('abcdefgh')
    answers['POST /api/friends/requests'] = json(500, {})
    await enter('abcdefgh')
    expect(errors()).toEqual(['Something went wrong. Try again in a moment.'])
  })
})

describe('own code', () => {
  it('can be copied', async () => {
    const { click, code, messages } = await open()
    expect(code().value).toBe('K7M4-2QXP')
    await click('Copy your friend code')
    expect(writeText).toHaveBeenCalledExactlyOnceWith('K7M4-2QXP')
    expect(messages()).toEqual(['Code copied.'])
  })

  it('is selected when the browser does not copy it', async () => {
    writeText.mockRejectedValue(new Error('no'))
    const { click, code, messages } = await open()
    await click('Copy your friend code')
    expect(messages()).toEqual(['Your browser did not copy the code. It is selected now, so you can copy it yourself.'])
    expect(document.activeElement).toBe(code())
    expect(code().selectionEnd).toBe(9)
  })

  it('can be replaced', async () => {
    const { click, code, messages, errors } = await open()
    await click('Copy your friend code')
    await click('Get a new friend code')
    expect(code().value).toBe('9WZT-HC4D')
    expect(messages()).toEqual(['This is your new code. The old one no longer works.'])
    answers['POST /api/friends/code'] = json(500, {})
    await click('Get a new friend code')
    expect(errors()).toHaveLength(1)
    await click('Copy your friend code')
    expect(errors()).toEqual([])
  })
})

describe('list of friends', () => {
  it('asks before a friend is removed, and moves the focus on', async () => {
    const { page, button, click, names, enter, messages } = await open()
    await enter('abcdefgh')
    expect(messages()).toHaveLength(1)
    await click('Remove leni')
    expect(page.get('.question').text()).toContain('Remove leni?')
    expect(document.activeElement).toBe(button('Cancel').element)
    await click('Cancel')
    expect(document.activeElement).toBe(button('Remove leni').element)
    await click('Remove leni')
    await click('Remove')
    expect(names()).toEqual(['jonas', 'mira'])
    expect(messages()).toEqual([])
    expect(document.activeElement).toBe(page.findAll('li')[1]!.element)
  })

  it('keeps the friend when that did not work', async () => {
    answers['DELETE /api/friends/2'] = json(500, {})
    const { click, names, errors } = await open()
    await click('Remove leni')
    await click('Remove')
    expect(errors()).toEqual(['Something went wrong. Try again in a moment.'])
    await click('Cancel')
    expect(names()).toEqual(['jonas', 'leni', 'mira'])
  })

  it('can be searched by name', async () => {
    answers['GET /api/friends'] = json(200, { code: 'K7M4-2QXP', friends: [person(1, 'Jörg'), person(2, 'leni'), person(3, 'Lena')] })
    const { page, names, messages, click } = await open()
    const search = page.get('[role="search"] input')
    await search.setValue('LEN')
    expect(names()).toEqual(['leni', 'Lena'])
    await search.setValue('jorg')
    expect(names()).toEqual(['Jörg'])
    await search.setValue('x')
    expect(names()).toEqual([])
    expect(messages()).toEqual(['No matching friends'])
    await click('Clear')
    expect(names()).toEqual(['Jörg', 'leni', 'Lena'])
    expect(messages()).toEqual([])
  })

  it('ends the search with Esc, before Esc closes the overlay', async () => {
    const { page, names } = await open()
    const search = page.get<HTMLInputElement>('[role="search"] input')
    // The browser only closes a dialog when the key was not used for something else.
    const press = () => {
      const event = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
      search.element.dispatchEvent(event)
      return event.defaultPrevented
    }
    await search.setValue('leni')
    expect(press()).toBe(true)
    await flushPromises()
    expect(search.element.value).toBe('')
    expect(names()).toEqual(['jonas', 'leni', 'mira'])
    expect(press()).toBe(false)
  })

  it('moves the focus on among those that a search shows', async () => {
    answers['DELETE /api/friends/1'] = done
    answers['DELETE /api/friends/3'] = done
    const { page, names, messages, click } = await open()
    // In "jonas" and "mira", but not in "leni".
    await page.get('[role="search"] input').setValue('a')
    await click('Remove jonas')
    await click('Remove')
    expect(names()).toEqual(['mira'])
    expect(document.activeElement!.textContent).toContain('mira')
    await click('Remove mira')
    await click('Remove')
    expect(messages()).toEqual(['No matching friends'])
    expect(document.activeElement!.textContent).toBe('No matching friends')
    await click('Clear')
    expect(names()).toEqual(['leni'])
  })

  it('has no search without friends', async () => {
    answers['GET /api/friends'] = json(200, { code: 'K7M4-2QXP', friends: [] })
    const { page } = await open()
    expect(page.find('[role="search"]').exists()).toBe(false)
  })

  it('leads to their shelves and closes then, but not when a shelf opens in another tab', async () => {
    const { page } = await open()
    const link = page.findAll('li a')[1]!
    expect(link.attributes('href')).toBe('/shelf/2')
    expect(link.text()).toContain('leni')
    // The browser of the tests can't open tabs.
    link.element.addEventListener('click', (event) => event.preventDefault())
    await link.trigger('click', { ctrlKey: true })
    expect(page.emitted('close')).toBeUndefined()
    await link.trigger('click')
    expect(page.emitted('close')).toHaveLength(1)
  })

  it('says when it is empty, but not when it cannot be loaded', async () => {
    answers['GET /api/friends'] = json(200, { code: 'K7M4-2QXP', friends: [] })
    const empty = await open()
    expect(empty.messages()).toEqual(['No friends here yet. Send someone your code, or enter theirs.'])
    empty.page.unmount()
    answers['GET /api/friends'] = json(500, {})
    const failed = await open()
    expect(failed.messages()).toEqual([])
    expect(failed.errors()).toEqual(['Something went wrong. Try again in a moment.'])
    expect(failed.button('Copy your friend code')).toBeUndefined()
  })
})
