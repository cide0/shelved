import { afterEach, beforeEach, expect, test, vi } from 'vitest'

/** When every noise and tone starts and stops. */
let started: { at: number; end: number }[]
/** How loud each of them gets, and the frequencies of the filters. */
let peaks: number[]
let filters: number[]

const param = () => ({ value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {} })
const node = (more = {}) => ({ connect: (to: unknown) => to, ...more })
const source = () => {
  const times = { at: 0, end: 0 }
  return node({
    frequency: param(),
    start: (at: number) => started.push(Object.assign(times, { at })),
    stop: (end: number) => (times.end = end),
  })
}

class FakeAudio {
  state = 'running'
  destination = {}
  currentTime = 10
  sampleRate = 100
  createBuffer = (_: number, length: number) => ({ getChannelData: () => new Float32Array(length) })
  createBufferSource = () => source()
  createOscillator = () => source()
  createGain = () => {
    const values: number[] = []
    // It rises to its peak first, and fades away then.
    const exponentialRampToValueAtTime = (value: number) => values.push(value) === 1 && peaks.push(value)
    return node({ gain: { ...param(), exponentialRampToValueAtTime } })
  }
  createBiquadFilter = () =>
    node({ Q: param(), frequency: { ...param(), setValueAtTime: (value: number) => filters.push(value) } })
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
  peaks = []
  filters = []
  vi.stubGlobal('AudioContext', FakeAudio)
})
afterEach(() => vi.unstubAllGlobals())

const first = () => Math.min(...started.map(({ at }) => at))
const end = () => Math.max(...started.map(({ end }) => end))

test('a cover that opens is one short, dull thump at once, a little different each time', async () => {
  const { playCoverOpening } = await start()
  playCoverOpening()
  expect(first()).toBe(10)
  expect(end()).toBeLessThan(10.25)
  playCoverOpening()
  expect(filters).toHaveLength(2)
  expect(filters[0]).not.toBe(filters[1])
  expect(Math.max(...filters)).toBeLessThan(450)
})

test('a cover that closes is silent until it lands at the end of its way', async () => {
  const { playCoverClosing } = await start()
  playCoverClosing(0.7)
  expect(first()).toBeGreaterThan(10.6)
  expect(first()).toBeLessThanOrEqual(10.7)
  expect(end() - first()).toBeLessThan(0.35)
  expect(Math.max(...filters)).toBeLessThan(450)
})

test('a cover that is closed at once lands at once', async () => {
  const { playCoverClosing } = await start()
  playCoverClosing(0)
  expect(first()).toBe(10)
})

test('the less a cover was open, the softer it lands', async () => {
  const { playCoverClosing } = await start()
  playCoverClosing(0.7, 1)
  const loud = Math.max(...peaks)
  peaks = []
  playCoverClosing(0.21, 0.3)
  expect(Math.max(...peaks)).toBeLessThan(loud * 0.5)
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
