// The sounds of coins.
import { runningAudio, startAudio } from '../audio.ts'
import { fadingVolume, fillWithNoise, outputOf } from './sounds.ts'

const between = (min: number, max: number) => min + Math.random() * (max - min)

let trim: BiquadFilterNode | undefined

/** Only the sharpest part is taken away, as metal needs its brightness. */
function coinOutput(context: AudioContext): AudioNode {
  if (!trim) {
    trim = context.createBiquadFilter()
    trim.type = 'lowpass'
    trim.frequency.value = 11000
    trim.connect(outputOf(context))
  }
  return trim
}

// A coin rings like a thin disc of metal, with several tones that don't belong to one chord.
const tones: [ratio: number, peak: number, length: number][] = [
  [1, 0.05, 0.55],
  [1.73, 0.035, 0.4],
  [2.33, 0.03, 0.32],
  [3.91, 0.018, 0.2],
  [4.11, 0.016, 0.18],
]

function ring(context: BaseAudioContext, output: AudioNode, start: number, frequency: number, peak: number, length: number) {
  const source = context.createOscillator()
  source.frequency.value = frequency
  source.connect(fadingVolume(context, start, peak, 0.001, length)).connect(output)
  source.start(start)
  source.stop(start + length + 0.02)
}

let clickNoise: AudioBuffer | undefined

/** One coin that is hit once. `base` is its lowest tone. */
function strike(context: BaseAudioContext, output: AudioNode, start: number, base: number, loudness: number) {
  const click = context.createBufferSource()
  click.buffer = clickNoise ??= fillWithNoise(context.createBuffer(1, Math.floor(context.sampleRate * 0.1), context.sampleRate))
  const filter = context.createBiquadFilter()
  filter.type = 'highpass'
  filter.frequency.value = 3500
  const volume = context.createGain()
  volume.gain.setValueAtTime(0.22 * loudness, start)
  volume.gain.exponentialRampToValueAtTime(0.0001, start + 0.006)
  click.connect(filter).connect(volume).connect(output)
  click.start(start, Math.random() * 0.09)
  click.stop(start + 0.01)

  for (const [ratio, peak, length] of tones) {
    // Each tone is there twice, a hair apart, which makes it shimmer.
    ring(context, output, start, base * ratio, peak * loudness, length)
    ring(context, output, start, base * ratio * between(1.003, 1.008), peak * 0.8 * loudness, length * 0.9)
  }
}

/** One coin that drops onto others: it bounces once or twice, and sometimes hits another one. */
function drop(): [after: number, base: number, loudness: number][] {
  const base = between(2450, 3400)
  const gap = between(0.07, 0.11)
  const strikes: ReturnType<typeof drop> = [
    [0, base, 1],
    [gap, base, 0.45],
  ]
  if (Math.random() < 0.7) strikes.push([gap * 1.6, base, 0.2])
  if (Math.random() < 0.5) strikes.push([between(0.02, 0.08), between(2350, 3600), 0.3])
  return strikes
}

const wait = (milliseconds = 0) => new Promise((resolve) => setTimeout(resolve, milliseconds))

let clinks: AudioBuffer[] = []
let preparing: Promise<void> | undefined

async function record({ sampleRate }: AudioContext) {
  const recorded: AudioBuffer[] = []
  while (recorded.length < 10) {
    const recorder = new OfflineAudioContext(1, Math.ceil(sampleRate * 0.8), sampleRate)
    for (const [after, base, loudness] of drop()) {
      // All of them at once would hold up the coins that are flying already.
      await wait()
      strike(recorder, recorder.destination, after, base, loudness)
    }
    recorded.push(await recorder.startRendering())
  }
  clinks = recorded
}

/** Many coins at once would be too much work for some devices. So a few clinks are recorded once and played again. */
const prepare = (context: AudioContext) => (preparing ??= record(context).catch(() => {}))

export function prepareClinks() {
  const context = startAudio()
  if (context) void prepare(context)
}

let last = -1

function clinkAt(context: AudioContext, start: number, loudness: number) {
  if (!clinks.length) {
    for (const [after, base, part] of drop()) strike(context, coinOutput(context), start + after, base, part * loudness)
    return
  }
  // Never the same one twice in a row.
  const next = Math.floor(Math.random() * (clinks.length - 1))
  last = next >= last ? next + 1 : next
  const source = context.createBufferSource()
  source.buffer = clinks[last]!
  source.playbackRate.value = between(0.95, 1.05)
  const volume = context.createGain()
  volume.gain.value = loudness
  source.connect(volume).connect(coinOutput(context))
  source.start(start)
}

/** Two coins, for users who don't see the others fly. */
export function clinkTwice() {
  const context = runningAudio()
  if (!context) return
  clinkAt(context, context.currentTime, 1)
  clinkAt(context, context.currentTime + 0.12, 0.6)
}

/** The time of the sounds for a time of performance.now(). */
function soundTime(context: AudioContext, time: number): number {
  const { contextTime = 0, performanceTime = 0 } = context.getOutputTimestamp()
  const at = performanceTime
    ? contextTime + (time - performanceTime) / 1000
    : context.currentTime + (time - performance.now()) / 1000
  return Math.max(context.currentTime, at)
}

/** Clinks for coins that will land at these times, but not for all of them if there are more coins than clinks. */
export async function clinkLandings(landings: number[], count: number) {
  const context = runningAudio()
  if (!context) return
  const sorted = [...landings].sort((a, b) => a - b)
  const times: number[] = []
  sorted.forEach((time, i) => {
    const isDue = Math.floor(((i + 1) * count) / landings.length) > Math.floor((i * count) / landings.length)
    // Closer together, they would sound like one coin that stutters.
    if (isDue) times.push(Math.max(time, (times.at(-1) ?? 0) + 25))
  })
  // The first coin needs a second, which is enough time for this.
  await prepare(context)
  const loudness = Math.max(0.35, 1 - count * 0.025)
  for (const time of times) {
    // Each one is only made shortly before it is heard, as there can be a hundred.
    const early = time - performance.now() - 300
    if (early > 0) await wait(early)
    clinkAt(context, soundTime(context, time), loudness)
  }
}

/** Coins that spill out. */
export async function spill(count: number) {
  const context = runningAudio()
  if (!context) return
  const first = context.currentTime
  for (let i = 0; i < count; i++) {
    const start = Math.max(context.currentTime, first + i * 0.035 + Math.random() * 0.02)
    strike(context, coinOutput(context), start, between(2350, 3600), between(0.3, 0.45))
    // The coins that spill out with these sounds must not wait for all of them.
    await wait()
  }
}
