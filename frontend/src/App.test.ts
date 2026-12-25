import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App.vue'

const fetchMock = vi.fn<typeof fetch>()
let page: VueWrapper | undefined

const answer = (database: string) => async () => Response.json({ database })

function rows(): string[] {
  return page!.findAll('li').map((row) => row.text().replace(/\s+/g, ' '))
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(() => {
  page?.unmount()
  fetchMock.mockReset()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('start page', () => {
  it('says that it is checking until the first answer', () => {
    fetchMock.mockReturnValue(new Promise(() => {}))
    page = mount(App)
    expect(rows()).toEqual(['Backend Checking…', 'Database Checking…'])
  })

  it('shows backend and database as connected', async () => {
    fetchMock.mockImplementation(answer('connected'))
    page = mount(App)
    await flushPromises()
    expect(fetchMock.mock.calls[0]![0]).toBe('/api/status')
    expect(rows()).toEqual(['Backend Connected', 'Database Connected'])
  })

  it('shows only the database as not connected when the backend says so', async () => {
    fetchMock.mockImplementation(answer('disconnected'))
    page = mount(App)
    await flushPromises()
    expect(rows()).toEqual(['Backend Connected', 'Database Not connected'])
  })

  it.each([
    ['cannot be reached', async () => Promise.reject(new TypeError('Failed to fetch'))],
    ['answers with an error', async () => new Response('', { status: 502 })],
  ])('shows the backend as not connected when it %s', async (_name, response) => {
    fetchMock.mockImplementation(response)
    page = mount(App)
    await flushPromises()
    expect(rows()).toEqual(['Backend Not connected', 'Database Unknown'])
  })

  it('updates by itself, and stops when the page is left', async () => {
    fetchMock.mockImplementation(answer('disconnected'))
    page = mount(App)
    await flushPromises()
    fetchMock.mockImplementation(answer('connected'))
    await vi.advanceTimersByTimeAsync(3000)
    expect(rows()).toEqual(['Backend Connected', 'Database Connected'])

    const calls = fetchMock.mock.calls.length
    page.unmount()
    await vi.advanceTimersByTimeAsync(10_000)
    expect(fetchMock).toHaveBeenCalledTimes(calls)
  })
})
