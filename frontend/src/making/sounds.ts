// The sounds of a cover that is being made, all of them from noise and simple tones.
import { startAudio } from '../audio.ts'
import { fillWithNoise } from '../wheel/sounds.ts'

/** Values with their time in seconds. In between, they change evenly. */
type Curve = [at: number, value: number][]

/** Where the sounds go until the cover is finished. */
let output: GainNode | undefined
let noise: AudioBuffer | undefined

function follow(param: AudioParam, curve: Curve, start: number) {
  curve.forEach(([at, value], i) => {
    if (i) param.linearRampToValueAtTime(value, start + at)
    else param.setValueAtTime(value, start + at)
  })
}

function hiss(context: AudioContext, start: number, type: BiquadFilterType, quality: number, frequency: Curve, volume: Curve) {
  noise ??= fillWithNoise(context.createBuffer(1, context.sampleRate * 2, context.sampleRate))
  const source = context.createBufferSource()
  source.buffer = noise
  source.loop = true
  const filter = context.createBiquadFilter()
  filter.type = type
  filter.Q.value = quality
  const gain = context.createGain()
  follow(filter.frequency, frequency, start)
  follow(gain.gain, volume, start)
  source.connect(filter).connect(gain).connect(output!)
  source.start(start, Math.random())
  source.stop(start + volume.at(-1)![0] + 0.05)
}

function tone(context: AudioContext, start: number, from: number, to: number, length: number, peak: number, type: OscillatorType = 'sine') {
  const source = context.createOscillator()
  source.type = type
  source.frequency.setValueAtTime(from, start)
  source.frequency.exponentialRampToValueAtTime(to, start + length)
  const gain = context.createGain()
  gain.gain.setValueAtTime(0, start)
  gain.gain.linearRampToValueAtTime(peak, start + 0.006)
  gain.gain.exponentialRampToValueAtTime(0.0001, start + length)
  source.connect(gain).connect(output!)
  source.start(start)
  source.stop(start + length + 0.05)
}

const sounds = {
  cut(context: AudioContext, start: number) {
    hiss(context, start, 'bandpass', 1.6, [[0, 2200], [0.28, 3600]], [[0, 0], [0.04, 0.22], [0.24, 0.28], [0.32, 0]])
  },
  /** Something is put down. */
  land(context: AudioContext, start: number) {
    tone(context, start, 160, 70, 0.12, 0.25)
    hiss(context, start, 'lowpass', 0.6, [[0, 900]], [[0, 0], [0.01, 0.25], [0.12, 0]])
  },
  roll(context: AudioContext, start: number) {
    hiss(context, start, 'lowpass', 1.2, [[0, 420], [0.45, 760], [0.95, 420]], [[0, 0], [0.08, 0.4], [0.8, 0.4], [0.95, 0]])
  },
  stamp(context: AudioContext, start: number) {
    tone(context, start, 150, 55, 0.14, 0.4)
    hiss(context, start, 'lowpass', 0.7, [[0, 1500], [0.08, 300]], [[0, 0], [0.004, 0.4], [0.1, 0]])
  },
  slide(context: AudioContext, start: number) {
    hiss(context, start, 'bandpass', 0.7, [[0, 900], [0.3, 1700], [0.5, 700]], [[0, 0], [0.12, 0.22], [0.45, 0]])
  },
  glue(context: AudioContext, start: number) {
    const strokes: Curve = [[0, 0], [0.07, 0.26], [0.18, 0.1], [0.28, 0.26], [0.44, 0]]
    hiss(context, start, 'bandpass', 0.9, [[0, 500], [0.13, 900], [0.26, 500], [0.4, 850]], strokes)
  },
  /** The book closes. */
  thud(context: AudioContext, start: number) {
    tone(context, start, 110, 42, 0.26, 0.55)
    hiss(context, start, 'lowpass', 0.7, [[0, 700], [0.15, 160]], [[0, 0], [0.005, 0.45], [0.2, 0]])
  },
  done(context: AudioContext, start: number) {
    ;[523.25, 659.25, 783.99, 1046.5].forEach((note, i) => tone(context, start + i * 0.09, note, note, 0.9, 0.11, 'triangle'))
  },
}
export type Sound = keyof typeof sounds

export function play(name: Sound) {
  const context = startAudio()
  if (!context) return
  if (!output) {
    output = context.createGain()
    output.connect(context.destination)
  }
  try {
    sounds[name](context, context.currentTime + 0.01)
  } catch {
    // Some browsers can't make every sound. The cover is made without it.
  }
}

/** Nothing can be heard any more, also of what has already begun. */
export function silence() {
  output?.disconnect()
  output = undefined
}
