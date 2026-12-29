import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { loadFile, loadJson, logFailure, paused, within } from './outside.ts'

const fetchMock = vi.fn<typeof fetch>()
beforeEach(() => void vi.stubGlobal('fetch', fetchMock))
afterEach(() => {
  fetchMock.mockReset()
  vi.unstubAllGlobals()
})

const limits = { hosts: ['covers.example', '.pictures.example'], maxSize: 10 }
const redirect = (location: string) => new Response(null, { status: 302, headers: { location } })
const asked = () => fetchMock.mock.calls.map(([address]) => String(address))

it('loads a file and says only that it is shelved', async () => {
  fetchMock.mockResolvedValue(new Response('cover'))
  expect((await loadFile('https://covers.example/1.jpg', limits)).toString()).toBe('cover')
  expect(new Headers(fetchMock.mock.lastCall![1]!.headers).get('user-agent')).toBe('shelved')
})

it('follows redirects to known hosts', async () => {
  fetchMock.mockResolvedValueOnce(redirect('https://eu.pictures.example/a'))
  fetchMock.mockResolvedValueOnce(redirect('/b'))
  fetchMock.mockResolvedValueOnce(new Response('cover'))
  await loadFile('https://covers.example/1.jpg', limits)
  expect(asked()).toEqual([
    'https://covers.example/1.jpg',
    'https://eu.pictures.example/a',
    'https://eu.pictures.example/b',
  ])
})

it.each([
  'https://other.example/1.jpg',
  'http://covers.example/1.jpg',
  'https://covers.example:8080/1.jpg',
  'https://me@covers.example/1.jpg',
  'https://covers.example.other.example/',
  'https://otherpictures.example/',
  'https://127.0.0.1/',
  'http://169.254.169.254/latest/meta-data',
  'file:///etc/passwd',
])('never loads %s, also not after a redirect', async (address) => {
  await expect(loadFile(address, limits)).rejects.toThrow('not allowed')
  expect(fetchMock).not.toHaveBeenCalled()
  fetchMock.mockResolvedValueOnce(redirect(address))
  await expect(loadFile('https://covers.example/1.jpg', limits)).rejects.toThrow('not allowed')
  expect(fetchMock).toHaveBeenCalledTimes(1)
})

it('gives up after a few redirects', async () => {
  fetchMock.mockImplementation(async () => redirect('/again'))
  await expect(loadFile('https://covers.example/', limits)).rejects.toThrow('too many redirects')
  expect(fetchMock.mock.calls.length).toBeLessThan(6)
})

it('stops when a file is too large', async () => {
  const cancel = vi.fn()
  const endless = new ReadableStream({ pull: (stream) => stream.enqueue(new Uint8Array(6)), cancel })
  fetchMock.mockResolvedValue(new Response(endless))
  await expect(loadFile('https://covers.example/', limits)).rejects.toThrow('too large')
  expect(cancel).toHaveBeenCalled()
})

it('names only the host when a service refuses, never the address', async () => {
  fetchMock.mockResolvedValue(new Response('{"error":"q=secret"}', { status: 429 }))
  const error = await loadJson('https://covers.example/?q=secret', limits).catch(String)
  expect(error).toBe('Error: covers.example answered with 429')
})

it('stops after the time limit and when the request is no longer needed', async () => {
  fetchMock.mockImplementation(
    (_address, options) =>
      new Promise((_resolve, reject) => {
        options!.signal!.addEventListener('abort', () => reject(options!.signal!.reason))
      }),
  )
  await expect(loadFile('https://covers.example/', { ...limits, seconds: 0.02 })).rejects.toThrow('timeout')
  const controller = new AbortController()
  const loading = loadFile('https://covers.example/', { ...limits, signal: controller.signal })
  controller.abort(new Error('gone'))
  await expect(loading).rejects.toThrow('gone')
})

it('sends a question with POST, and never on to another address', async () => {
  fetchMock.mockResolvedValueOnce(Response.json({ data: 1 }))
  await loadJson('https://covers.example/ask', { ...limits, body: '{}' }).catch(() => {})
  expect(fetchMock.mock.lastCall![1]).toMatchObject({ method: 'POST', body: '{}' })
  fetchMock.mockResolvedValueOnce(redirect('https://eu.pictures.example/a'))
  await expect(loadFile('https://covers.example/ask', { ...limits, body: '{}' })).rejects.toThrow('answered with 302')
  expect(fetchMock).toHaveBeenCalledTimes(2)
})

it('does not wait longer than wanted', async () => {
  await expect(within(0.01, new Promise(() => {}))).rejects.toThrow('It took too long')
  expect(await within(5, Promise.resolve('cover'))).toBe('cover')
  await expect(within(5, Promise.reject(new Error('fetch failed')))).rejects.toThrow('fetch failed')
})

it('logs a failure, but nothing for a service that is left alone', () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {})
  logFailure('No cover', new Error('fetch failed'))
  logFailure('No cover', new Error('The limit is reached', { cause: paused }))
  expect(log.mock.calls).toEqual([['No cover: fetch failed']])
  log.mockRestore()
})
