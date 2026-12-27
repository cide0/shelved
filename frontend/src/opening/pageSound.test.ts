import { afterEach, beforeEach, expect, test, vi } from 'vitest'

/** What was played, in this order. */
let played: unknown[]
const decodeAudioData = vi.fn()
const fetchFile = vi.fn()

class FakeAudio {
  state = 'running'
  destination = {}
  decodeAudioData = decodeAudioData
  createBufferSource() {
    const source = {
      buffer: undefined as unknown,
      playbackRate: { value: 1 },
      connect: vi.fn(),
      start: () => played.push(source.buffer),
    }
    return source
  }
}

/** Fresh each time, as the recordings are only loaded once. */
async function start() {
  vi.resetModules()
  return import('./pageSound.ts')
}

beforeEach(() => {
  played = []
  fetchFile.mockReset().mockImplementation(async (address: string) => ({ arrayBuffer: async () => address }))
  decodeAudioData.mockReset().mockImplementation(async (file: string) => ({ file }))
  vi.stubGlobal('AudioContext', FakeAudio)
  vi.stubGlobal('fetch', fetchFile)
})
afterEach(() => vi.unstubAllGlobals())

test('the recordings are loaded once, and never sound the same twice in a row', async () => {
  const { loadPageSound, playPageSound } = await start()
  await Promise.all([loadPageSound(), loadPageSound()])
  await loadPageSound()
  expect(fetchFile).toHaveBeenCalledTimes(4)

  for (let i = 0; i < 40; i++) playPageSound()
  expect(played).toHaveLength(40)
  expect(new Set(played).size).toBe(4)
  expect(played.some((recording, i) => i > 0 && recording === played[i - 1])).toBe(false)
})

test('a page is silent until the recordings are there', async () => {
  const { playPageSound } = await start()
  playPageSound()
  expect(played).toEqual([])
})

test('one recording is enough', async () => {
  decodeAudioData.mockRejectedValueOnce(new Error()).mockRejectedValueOnce(new Error()).mockRejectedValueOnce(new Error())
  const { loadPageSound, playPageSound } = await start()
  await loadPageSound()
  playPageSound()
  playPageSound()
  expect(played).toHaveLength(2)
})

test('without a connection it stays silent, and the next book tries again', async () => {
  fetchFile.mockRejectedValue(new TypeError())
  const { loadPageSound, playPageSound } = await start()
  await loadPageSound()
  playPageSound()
  expect(played).toEqual([])

  fetchFile.mockImplementation(async (address: string) => ({ arrayBuffer: async () => address }))
  await loadPageSound()
  playPageSound()
  expect(played).toHaveLength(1)
})

test('a browser that can play no sound stays silent', async () => {
  vi.stubGlobal('AudioContext', class {
    constructor() {
      throw new Error()
    }
  })
  const failing = await start()
  await failing.loadPageSound()
  failing.playPageSound()

  vi.stubGlobal('AudioContext', undefined)
  const missing = await start()
  await missing.loadPageSound()
  missing.playPageSound()
  expect(fetchFile).not.toHaveBeenCalled()
  expect(played).toEqual([])
})
