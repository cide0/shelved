// The sounds of the wheel, made in the browser. clinks.ts has those of the coins, and
// unboxing/sounds.ts those of the box with a new cover.
import { startAudio } from '../audio.ts'

let limiter: DynamicsCompressorNode | undefined

/** Where all sounds of the wheel go. Many at once would be too loud without the limiter. */
export function outputOf(context: AudioContext): AudioNode {
  if (!limiter) {
    limiter = context.createDynamicsCompressor()
    limiter.threshold.value = -6
    limiter.ratio.value = 12
    limiter.attack.value = 0.001
    limiter.release.value = 0.05
    limiter.connect(context.destination)
  }
  return limiter
}

/** Starts at once and fades away. */
export function fadingVolume(context: BaseAudioContext, start: number, peak: number, attack: number, length: number): GainNode {
  const volume = context.createGain()
  volume.gain.setValueAtTime(0.0001, start)
  volume.gain.exponentialRampToValueAtTime(Math.max(peak, 0.0002), start + attack)
  volume.gain.exponentialRampToValueAtTime(0.0001, start + length)
  return volume
}

export function fillWithNoise(buffer: AudioBuffer): AudioBuffer {
  const samples = buffer.getChannelData(0)
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1
  return buffer
}

/** A tone that slides from one frequency to another. */
export function tone(context: AudioContext, start: number, from: number, to: number, peak: number, length: number, type: OscillatorType = 'sine') {
  const source = context.createOscillator()
  source.type = type
  source.frequency.setValueAtTime(from, start)
  source.frequency.exponentialRampToValueAtTime(to, start + length)
  source.connect(fadingVolume(context, start, peak, 0.004, length)).connect(outputOf(context))
  source.start(start)
  source.stop(start + length + 0.02)
}

interface Noise {
  length: number
  type: BiquadFilterType
  frequency: number
  quality: number
  peak: number
  attack: number
  /** The frequency at the end, if it changes. */
  to?: number
}

export function noise(context: AudioContext, start: number, { length, type, frequency, quality, peak, attack, to }: Noise) {
  const source = context.createBufferSource()
  source.buffer = fillWithNoise(context.createBuffer(1, Math.floor(context.sampleRate * length), context.sampleRate))
  const filter = context.createBiquadFilter()
  filter.type = type
  filter.Q.value = quality
  filter.frequency.setValueAtTime(frequency, start)
  if (to) filter.frequency.exponentialRampToValueAtTime(to, start + length)
  source.connect(filter).connect(fadingVolume(context, start, peak, attack, length)).connect(outputOf(context))
  source.start(start)
  source.stop(start + length + 0.01)
}

/** Little bells, one after the other. */
function chime(context: AudioContext, start: number, notes: number[]) {
  notes.forEach((note, i) => {
    tone(context, start + i * 0.07, note, note, 0.06, 1.1)
    tone(context, start + i * 0.07, note * 2.76, note * 2.76, 0.018, 0.5)
  })
}

function sparkle(context: AudioContext, start: number, count: number) {
  for (let i = 0; i < count; i++) {
    const note = [3136, 3951, 4699, 5274][Math.floor(Math.random() * 4)]!
    tone(context, start + i * 0.07 + Math.random() * 0.04, note, note, 0.02, 0.25)
  }
}

const sounds = {
  /** A peg that knocks the pointer aside. */
  tick(context: AudioContext, start: number) {
    noise(context, start, { length: 0.018, type: 'highpass', frequency: 2800, quality: 0.8, peak: 0.28, attack: 0.001 })
    tone(context, start, 1900, 1100, 0.07, 0.03, 'triangle')
  },
  /** The wheel starts to turn. */
  whoosh(context: AudioContext, start: number) {
    noise(context, start, { length: 0.7, type: 'bandpass', frequency: 300, quality: 1.2, peak: 0.25, attack: 0.2, to: 2600 })
  },
  /** A sad trombone: notes that slide down, the last one trembling. */
  none(context: AudioContext, start: number) {
    const notes = [[392, 370], [370, 349], [349, 330]] as const
    notes.forEach(([from, to], i) => tone(context, start + i * 0.32, from, to, 0.2, 0.3, 'triangle'))
    for (let i = 0; i < 6; i++) {
      tone(context, start + 0.96 + i * 0.13, 330 - i * 4, 318 - i * 5, 0.19 - i * 0.02, 0.16, 'triangle')
    }
  },
  common(context: AudioContext, start: number) {
    chime(context, start, [784, 988, 1175, 1568])
  },
  /** A small fanfare that runs up, then the chord rings out. */
  rare(context: AudioContext, start: number) {
    tone(context, start, 100, 45, 0.4, 0.5)
    ;[523, 659, 784, 1047].forEach((note, i) => tone(context, start + i * 0.09, note, note, 0.08, 0.35, 'triangle'))
    chime(context, start + 0.4, [1047, 1319, 1568, 2093])
    sparkle(context, start + 0.7, 8)
  },
  /** A big fanfare with a boom. */
  epic(context: AudioContext, start: number) {
    tone(context, start, 90, 35, 0.55, 0.9)
    noise(context, start, { length: 0.5, type: 'lowpass', frequency: 600, quality: 0.7, peak: 0.35, attack: 0.004 })
    const notes = [[523, 0, 0.3], [659, 0.12, 0.3], [784, 0.24, 0.3], [1047, 0.42, 1.2]] as const
    for (const [note, after, length] of notes) {
      tone(context, start + after, note, note, 0.1, length, 'sawtooth')
      tone(context, start + after, note * 2, note * 2, 0.04, 0.4, 'triangle')
    }
    chime(context, start + 0.45, [1047, 1319, 1568, 2093, 2637])
    sparkle(context, start + 0.8, 16)
  },
  /** The same and once more, higher, with bells that ring on. */
  jackpot(context: AudioContext, start: number) {
    sounds.epic(context, start)
    const notes = [[698, 1.1, 0.3], [880, 1.22, 0.3], [1047, 1.34, 0.3], [1397, 1.5, 1.4]] as const
    for (const [note, after, length] of notes) tone(context, start + after, note, note, 0.09, length, 'sawtooth')
    for (let i = 0; i < 12; i++) {
      const bell = [1568, 2093, 2637, 3136][i % 4]!
      tone(context, start + 1.6 + i * 0.1, bell, bell, 0.04, 0.5)
    }
    sparkle(context, start + 1.6, 24)
  },
  /** Something magical: a harp that runs up twice, a deep swell and a chord that rings for long. */
  exclusive(context: AudioContext, start: number) {
    tone(context, start, 60, 40, 0.5, 1.4)
    noise(context, start, { length: 1.5, type: 'bandpass', frequency: 400, quality: 1.5, peak: 0.16, attack: 0.9, to: 7000 })
    const harp = [523, 622, 784, 932, 1047, 1245, 1568, 1865, 2093, 2489]
    harp.forEach((note, i) => tone(context, start + i * 0.06, note, note, 0.09, 0.9, 'triangle'))
    harp.forEach((note, i) => tone(context, start + 0.85 + i * 0.05, note * 1.125, note * 1.125, 0.08, 0.9, 'triangle'))
    for (const note of [587, 740, 880, 1109, 1175]) tone(context, start + 1.5, note, note, 0.07, 2.4, 'triangle')
    tone(context, start + 1.5, 147, 146, 0.25, 2.2, 'triangle')
    chime(context, start + 1.5, [1175, 1480, 1760, 2217, 2349, 2960])
    sparkle(context, start + 0.9, 40)
  },
}

export function play(name: keyof typeof sounds) {
  const context = startAudio()
  if (context) sounds[name](context, context.currentTime)
}
