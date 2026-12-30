import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { loanNews } from '../borrowing.ts'
import NotificationsOverlay from './NotificationsOverlay.vue'
import { letTimePass } from './testClock.ts'
import { addDialogs } from './testDialog.ts'

enableAutoUnmount(afterEach)

const note = (id: number, kind: string, username: string, isNew: boolean) => ({
  id,
  kind,
  person: { id: id * 10, username, picture: null },
  bookTitle: null,
  borrowRequest: null,
  isNew,
})
type Answer = () => Response | Promise<Response>
const json = (status: number, body: unknown) => () => Response.json(body, { status })
const done = () => new Response(null, { status: 204 })

let answers: Record<string, Answer>
const fetchMock = vi.fn<typeof fetch>(async (path, options) => answers[`${options?.method ?? 'GET'} ${path}`]!())

beforeEach(() => {
  addDialogs()
  letTimePass()
  answers = {
    'GET /api/notifications': json(200, [
      note(4, 'friend_request', 'anna', true),
      note(3, 'friend_request', 'theo', true),
      note(2, 'friend_accepted', 'leni', false),
    ]),
    'POST /api/notifications/seen': json(200, { count: 0 }),
    'POST /api/friends/requests/40/accept': done,
    'DELETE /api/friends/requests/30': done,
  }
  fetchMock.mockClear()
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => vi.unstubAllGlobals())

async function open() {
  const page = mount(NotificationsOverlay, { attachTo: document.body })
  await flushPromises()
  const rows = () => page.findAll('li')
  return {
    page,
    rows,
    texts: () => rows().map((row) => row.get('p').text()),
    count: () => page.find('header .badge'),
    click: async (row: number, text: string) => {
      const { element } = rows()[row]!.findAll('button').find((button) => button.text() === text)!
      element.focus()
      element.click()
      await flushPromises()
    },
  }
}

it('shows all notifications and marks the loaded ones as seen, but keeps the labels', async () => {
  const { rows, texts, count } = await open()
  expect(texts()).toEqual([
    'anna would like to be your friend.',
    'theo would like to be your friend.',
    'leni accepted your friend request.',
  ])
  expect(rows().map((row) => row.get('strong').text())).toEqual(['anna', 'theo', 'leni'])
  expect(rows().map((row) => row.find('.new').exists())).toEqual([true, true, false])
  expect(rows().map((row) => row.findAll('button').length)).toEqual([2, 2, 0])
  expect(count().text()).toBe('2')
  expect(fetchMock.mock.lastCall![0]).toBe('/api/notifications/seen')
  expect(fetchMock.mock.lastCall![1]!.body).toBe('{"ids":[4,3]}')
})

it('removes a request after the answer, and moves the focus on', async () => {
  const { page, rows, texts, count, click } = await open()
  await click(0, 'Accept')
  expect(texts()).toHaveLength(2)
  expect(count().text()).toBe('1')
  expect(document.activeElement).toBe(rows()[0]!.element)
  await click(0, 'Decline')
  expect(texts()).toEqual(['leni accepted your friend request.'])
  expect(count().exists()).toBe(false)
  expect(page.findAll('[role="alert"]')).toHaveLength(0)
})

it('ignores a double click that would hit the next row', async () => {
  const { rows, texts, click } = await open()
  await click(0, 'Accept')
  const second = rows()[0]!.get('button')
  await second.trigger('click', { detail: 2 })
  await flushPromises()
  expect(texts()[0]).toBe('theo would like to be your friend.')
  expect(fetchMock.mock.calls.map(([path]) => path)).not.toContain('/api/friends/requests/30/accept')
})

it('sends an answer only once', async () => {
  let finish = (_response: Response) => {}
  answers['POST /api/friends/requests/40/accept'] = () => new Promise((resolve) => (finish = resolve))
  const { rows, click } = await open()
  fetchMock.mockClear()
  await click(0, 'Accept')
  await click(0, 'Accept')
  await click(0, 'Decline')
  expect(fetchMock).toHaveBeenCalledTimes(1)
  finish(done())
  await flushPromises()
  expect(rows()).toHaveLength(2)
})

it('says when a request is gone, and leaves nothing to answer', async () => {
  const { rows, click } = await open()
  answers['POST /api/friends/requests/40/accept'] = json(500, {})
  await click(0, 'Accept')
  expect(rows()[0]!.get('[role="alert"]').text()).toBe('Something went wrong. Try again in a moment.')
  expect(rows()[0]!.findAll('button')).toHaveLength(2)
  answers['POST /api/friends/requests/40/accept'] = json(404, { errors: { request: 'This request no longer exists.' } })
  await click(0, 'Accept')
  expect(rows()[0]!.get('[role="alert"]').text()).toBe('This request no longer exists.')
  expect(rows()[0]!.findAll('button')).toHaveLength(0)
  expect(document.activeElement).toBe(rows()[0]!.element)
})

it('says when there are none', async () => {
  answers['GET /api/notifications'] = json(200, [])
  const { page, count } = await open()
  expect(page.get('[role="status"]').text()).toBe('All quiet here. Friend requests, requests for your books and quote offs will show up in this list.')
  expect(count().exists()).toBe(false)
  expect(fetchMock).toHaveBeenCalledTimes(1)
})

describe('about books', () => {
  const about = (id: number, kind: string, username: string, more: object = {}) => ({
    ...note(id, kind, username, false),
    bookTitle: 'Momo',
    borrowRequest: null,
    ...more,
  })

  it('say what happened to which book', async () => {
    answers['GET /api/notifications'] = json(200, [
      about(4, 'borrow_request', 'theo', { borrowRequest: 7 }),
      about(3, 'borrow_accepted', 'jonas'),
      about(2, 'borrow_declined', 'sofia'),
      about(1, 'borrow_missed', 'leni'),
    ])
    const { rows, texts } = await open()
    expect(texts().map((text) => text.replace(/\s+/g, ' '))).toEqual([
      'theo would like to borrow Momo.',
      'You received Momo from jonas. It is on your shelf now.',
      'sofia declined your request for Momo.',
      'Momo was lent to someone else.',
    ])
    expect(rows().map((row) => row.findAll('button').map((button) => button.text()))).toEqual([
      ['Lend it', 'Decline'],
      [],
      [],
      [],
    ])
  })

  it.each([['borrow_declined', 1], ['borrow_missed', 1], ['borrow_request', 0]])(
    'let the open shelf load again when a book can be requested there or no longer: %s',
    async (kind, times) => {
      answers['GET /api/notifications'] = json(200, [about(1, kind, 'theo')])
      const before = loanNews.value
      await open()
      expect(loanNews.value - before).toBe(times)
    },
  )

  it('say who gave a book back, and name nobody whose account is gone', async () => {
    answers['GET /api/notifications'] = json(200, [
      about(4, 'book_returned', 'theo'),
      about(3, 'book_marked_returned', 'jonas'),
      about(2, 'borrower_deleted', '', { person: null }),
      about(1, 'owner_deleted', '', { person: null }),
    ])
    const { rows, texts } = await open()
    expect(texts().map((text) => text.replace(/\s+/g, ' '))).toEqual([
      'theo gave back Momo. It is on your shelf again.',
      'jonas marked Momo as given back. Open it on your shelf to keep or remove it.',
      'Momo is on your shelf again, as the account of its borrower was deleted.',
      'Momo is gone from your shelf, as the account of its owner was deleted.',
    ])
    expect(rows().map((row) => row.find('.book').exists())).toEqual([false, false, true, true])
  })

  it('are answered by the number of the request, and say when it is gone', async () => {
    answers['GET /api/notifications'] = json(200, [7, 8, 9].map((borrowRequest) =>
      about(borrowRequest, 'borrow_request', 'theo', { borrowRequest })))
    answers['POST /api/borrowing/requests/7/accept'] = done
    answers['DELETE /api/borrowing/requests/8'] = done
    answers['POST /api/borrowing/requests/9/accept'] = json(404, { errors: { request: 'This request no longer exists.' } })
    const { rows, click } = await open()
    await click(0, 'Lend it')
    expect(rows()).toHaveLength(2)
    await click(0, 'Decline')
    expect(rows()).toHaveLength(1)
    await click(0, 'Lend it')
    expect(rows()[0]!.get('[role="alert"]').text()).toBe('This request no longer exists.')
    expect(rows()[0]!.findAll('button')).toHaveLength(0)
  })
})
