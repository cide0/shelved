import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import AdminOverlay from './AdminOverlay.vue'
import { addDialogs } from './testDialog.ts'

enableAutoUnmount(afterEach)

const person = (id: number, username: string, isAdmin = false) => ({ id, username, isAdmin, picture: null })
const everybody = [person(1, 'admin', true), person(4, 'Anna'), person(2, 'jonas'), person(3, 'Leni')]

type Answer = () => Response | Promise<Response>
const json = (status: number, body: unknown) => () => Response.json(body, { status })
const gone = () => new Response(null, { status: 204 })
const token = 'x'.repeat(43)
const address = `${location.origin}/reset/${token}`

let answers: Record<string, Answer>
const fetchMock = vi.fn<typeof fetch>(async (path, options) =>
  answers[`${options?.method ?? 'GET'} ${path}`]!(),
)
const writeText = vi.fn<(text: string) => Promise<void>>()

// jsdom has no layout and no scrolling.
const scrollIntoView = vi.fn<(this: Element) => void>()

beforeEach(() => {
  addDialogs()
  scrollIntoView.mockClear()
  Element.prototype.scrollIntoView = scrollIntoView
  answers = {
    'GET /api/admin/users': json(200, everybody),
    'DELETE /api/admin/users/2': gone,
    'POST /api/admin/users/2/reset-link': json(200, { token, replaced: false }),
  }
  fetchMock.mockClear()
  writeText.mockReset().mockResolvedValue()
  vi.stubGlobal('fetch', fetchMock)
  vi.stubGlobal('navigator', { clipboard: { writeText } })
})
afterEach(() => vi.unstubAllGlobals())

async function open() {
  const page = mount(AdminOverlay, { attachTo: document.body })
  await flushPromises()
  const button = (label: string) =>
    page.findAll('button').find((button) => (button.attributes('aria-label') ?? button.text()) === label)!
  const rows = () => page.findAll('li').filter((row) => row.isVisible())
  const texts = (role: string) =>
    page.findAll(`[role="${role}"]`).map((element) => element.text()).filter(Boolean)
  return {
    page,
    button,
    names: () => rows().map((row) => row.get('.name').text()),
    row: (name: string) => rows().find((row) => row.text().includes(name))!,
    search: async (text: string) => {
      page.get('input').element.focus()
      await page.get('input').setValue(text)
    },
    errors: () => texts('alert'),
    messages: () => texts('status'),
    link: () => page.find<HTMLInputElement>('li input'),
    /** Works like the mouse or the keyboard: the button has the focus then. */
    click: async (label: string) => {
      button(label).element.focus()
      button(label).element.click()
      await flushPromises()
    },
  }
}

describe('list of users', () => {
  it('shows everybody with picture, name and buttons', async () => {
    answers['GET /api/admin/users'] = json(200, [...everybody, { ...person(5, 'mira'), picture: 'abc' }])
    const { page, names, row } = await open()
    expect(page.get('h2').text()).toBe('Admin')
    expect(names()).toEqual(['admin', 'Anna', 'jonas', 'Leni', 'mira'])
    expect(row('jonas').get('span[aria-hidden]').text()).toBe('J')
    expect(row('mira').get('img').attributes('src')).toBe('/api/users/5/picture?v=abc')
    const labels = row('jonas').findAll('button').map((button) => button.attributes('aria-label'))
    expect(labels).toEqual(['Create a reset link for jonas', 'Delete jonas'])
  })

  it('has no delete button for the admin', async () => {
    const { row } = await open()
    const labels = row('admin').findAll('button').map((button) => button.attributes('aria-label'))
    expect(labels).toEqual(['Create a reset link for admin'])
  })

  it('says when it cannot be loaded', async () => {
    answers['GET /api/admin/users'] = json(500, { error: 'Something went wrong.' })
    const { errors, messages } = await open()
    expect(errors()).toEqual(['Something went wrong. Try again in a moment.'])
    expect(messages()).toEqual([])
  })
})

describe('search', () => {
  it('finds a part of the username, whatever its upper and lower case', async () => {
    const { page, names, search, messages } = await open()
    expect(page.get('input').attributes('aria-label')).toBe('Search by username')
    await search('N')
    expect(names()).toEqual(['admin', 'Anna', 'jonas', 'Leni'])
    await search(' AN ')
    expect(names()).toEqual(['Anna'])
    expect(messages()).toEqual([])
    await search('')
    expect(names()).toHaveLength(4)
  })

  it('says when nobody matches', async () => {
    const { names, search, messages } = await open()
    await search('xyz')
    expect(names()).toEqual([])
    expect(messages()).toEqual(['No matching users.'])
  })

  it('keeps links and questions, and the cursor in the field', async () => {
    const { page, search, click, link } = await open()
    await click('Create a reset link for jonas')
    await click('Delete Leni')
    await search('anna')
    await search('')
    expect(link().element.value).toBe(address)
    expect(page.find('[role="group"]').exists()).toBe(true)
    expect(document.activeElement).toBe(page.get('input').element)
  })
})

describe('deleting a user', () => {
  it('asks first in place of the row, and goes back with "Cancel"', async () => {
    const { page, button, click, row } = await open()
    await click('Delete jonas')
    const question = page.get('[role="group"]')
    const text = (attribute: string) => page.get(`[id="${question.attributes(attribute)}"]`).text()
    expect(text('aria-labelledby')).toBe('Delete jonas?')
    expect(text('aria-describedby')).toBe('Account and shelf will be gone for good.')
    expect(row('jonas').find('.name').exists()).toBe(false)
    expect(document.activeElement).toBe(button('Cancel').element)

    await click('Cancel')
    expect(page.find('[role="group"]').exists()).toBe(false)
    expect(document.activeElement).toBe(button('Delete jonas').element)
    expect(fetchMock).toHaveBeenCalledOnce()
  })

  it('removes the row and goes on with the next one', async () => {
    const { page, names, click } = await open()
    await click('Delete jonas')
    await click('Delete')
    expect(names()).toEqual(['admin', 'Anna', 'Leni'])
    expect(document.activeElement!.textContent).toContain('Leni')
    expect(page.find('dialog').exists()).toBe(true)
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('goes to the row before the last one, and to the note when nobody is left', async () => {
    answers['DELETE /api/admin/users/3'] = gone
    const { click, search, messages } = await open()
    await click('Delete Leni')
    await click('Delete')
    expect(document.activeElement!.textContent).toContain('jonas')
    await search('jonas')
    await click('Delete jonas')
    await click('Delete')
    expect(messages()).toEqual(['No matching users.'])
    expect(document.activeElement!.textContent).toBe('No matching users.')
  })

  it('does not take the cursor out of the search field', async () => {
    let finish = (_response: Response) => {}
    answers['DELETE /api/admin/users/2'] = () => new Promise((resolve) => (finish = resolve))
    const { page, click, button, search, names } = await open()
    await click('Delete jonas')
    await click('Delete')
    expect([button('Delete').element.disabled, button('Cancel').element.disabled]).toEqual([true, true])
    await search('n')
    finish(gone())
    await flushPromises()
    expect(names()).toEqual(['admin', 'Anna', 'Leni'])
    expect(document.activeElement).toBe(page.get('input').element)
  })

  it('says when it did not work, and keeps the user', async () => {
    answers['DELETE /api/admin/users/2'] = () => Promise.reject(new TypeError('Failed to fetch'))
    const { click, errors, names } = await open()
    await click('Delete jonas')
    await click('Delete')
    expect(errors()).toEqual(['Something went wrong. Try again in a moment.'])
    await click('Cancel')
    expect(errors()).toEqual([])
    expect(names()).toHaveLength(4)
  })
})

describe('reset link', () => {
  it('appears below the name with its own copy button, which has the focus then', async () => {
    const { page, click, row, link, messages, button } = await open()
    await click('Create a reset link for jonas')
    expect(row('jonas').find('input').exists()).toBe(true)
    expect(link().element.value).toBe(address)
    expect(link().element.readOnly).toBe(true)
    expect(link().attributes('aria-label')).toBe('Reset link for jonas')
    expect(messages()).toEqual(['Works once and for 24 hours.'])
    const copy = button('Copy the reset link for jonas')
    expect(document.activeElement).toBe(copy.element)
    const text = page.get(`[id="${copy.attributes('aria-describedby')}"]`)
    expect(text.text()).toBe('Works once and for 24 hours.')
    // In the last visible row, it would appear below the edge.
    expect(scrollIntoView.mock.contexts).toEqual([row('jonas').element])
  })

  it('is copied', async () => {
    const { click, messages } = await open()
    await click('Create a reset link for jonas')
    await click('Copy the reset link for jonas')
    expect(writeText).toHaveBeenCalledExactlyOnceWith(address)
    expect(messages()).toEqual(['Link copied.'])
  })

  it.each([
    ['refuses', () => writeText.mockRejectedValue(new DOMException('Not allowed'))],
    ['has no clipboard', () => vi.stubGlobal('navigator', {})],
  ])('is selected when the browser %s', async (_name, refuse) => {
    refuse()
    const { click, messages, link } = await open()
    await click('Create a reset link for jonas')
    await click('Copy the reset link for jonas')
    const { element } = link()
    expect(document.activeElement).toBe(element)
    expect([element.selectionStart, element.selectionEnd]).toEqual([0, address.length])
    expect(messages()).toEqual(['Your browser did not copy the link. It is selected now, so you can copy it yourself.'])
  })

  it('says when it replaced an older one, also after copying that one', async () => {
    const { click, messages, link } = await open()
    await click('Create a reset link for jonas')
    await click('Copy the reset link for jonas')
    answers['POST /api/admin/users/2/reset-link'] = json(200, { token: 'new', replaced: true })
    await click('Create a reset link for jonas')
    expect(link().element.value).toBe(`${location.origin}/reset/new`)
    expect(messages()).toEqual(['This is a new link. The older one no longer works.'])
  })

  it('says when the user is already gone', async () => {
    const form = 'This account no longer exists.'
    answers['POST /api/admin/users/2/reset-link'] = json(404, { errors: { form } })
    const { click, errors, link, button } = await open()
    await click('Create a reset link for jonas')
    expect(errors()).toEqual([form])
    expect(scrollIntoView).toHaveBeenCalledOnce()
    expect(link().exists()).toBe(false)
    expect(document.activeElement).toBe(button('Create a reset link for jonas').element)
  })
})
