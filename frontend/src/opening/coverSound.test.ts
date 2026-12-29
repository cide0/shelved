import { afterEach, beforeEach, expect, test, vi } from 'vitest'

/** When every noise and tone starts, and which of them is a tone. */
let started: { at: number; isTone: boolean }[]

const param = () => ({ value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {} })
const node = (more = {}) => ({ connect: (to: unknown) => to, ...more })
const source = (isTone: boolean) =>
  node({ frequency: param(), start: (at: number) => started.push({ at, isTone }), stop() {} })

class FakeAudio {
  state = 'running'
  destination = {}
  currentTime = 10
  sampleRate = 100
  createBuffer = (_: number, length: number) => ({ getChannelData: () => new Float32Array(length) })
  createBufferSource = () => source(false)
  createOscillator = () => source(true)
  createGain = () => node({ gain: param() })
  createBiquadFilter = () => node({ Q: param(), frequency: param() })
  createDynamicsCompressor = () =>
    node({ threshold: param(), ratio: param(), attack: param(), release: param() })
}

/** Fresh each time, as the app only has one place for all sounds. */
async function start() {
  vi.resetModules()
  return import('./coverSound.ts')
}

beforeEach(() => {
  started = []
  vi.stubGlobal('AudioContext', FakeAudio)
})
afterEach(() => vi.unstubAllGlobals())

const thump = () => started.find(({ isTone }) => isTone)!.at

test('a cover that opens can be heard at once, and differently each time', async () => {
  const { playCoverOpening } = await start()
  playCoverOpening()
  const first = started.map(({ at }) => at)
  expect(Math.min(...first)).toBeLessThan(10.1)
  expect(Math.max(...first)).toBeLessThan(10.9)
  started = []
  playCoverOpening()
  expect(started.map(({ at }) => at)).not.toEqual(first)
})

test('a cover that closes lands at the end of its way, and swishes before', async () => {
  const { playCoverClosing } = await start()
  playCoverClosing(0.7)
  expect(thump()).toBeGreaterThan(10.6)
  expect(thump()).toBeLessThanOrEqual(10.7)
  const first = Math.min(...started.map(({ at }) => at))
  expect(first).toBeGreaterThanOrEqual(10)
  expect(first).toBeLessThan(10.4)
})

test('a cover that is closed at once only lands', async () => {
  const { playCoverClosing } = await start()
  playCoverClosing(0)
  expect(thump()).toBe(10)
  expect(Math.min(...started.map(({ at }) => at))).toBe(10)
})

test('a cover that was not open yet makes no sound', async () => {
  const { playCoverClosing } = await start()
  playCoverClosing(0, 0)
  expect(started).toEqual([])
})

test('a browser that can play no sound stays silent', async () => {
  const failing = class {
    constructor() {
      throw new Error()
    }
  }
  for (const audio of [failing, undefined]) {
    vi.stubGlobal('AudioContext', audio)
    const { playCoverClosing, playCoverOpening } = await start()
    playCoverOpening()
    playCoverClosing(0.7)
  }
  expect(started).toEqual([])
})
