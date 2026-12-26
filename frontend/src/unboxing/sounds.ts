// The sounds of the box with a new cover.
import { startAudio } from '../audio.ts'
import { noise, tone } from '../wheel/sounds.ts'

const sounds = {
  /** The box lands. */
  thud(context: AudioContext, start: number, volume: number) {
    tone(context, start, 140, 60, 0.5 * volume, 0.2)
    noise(context, start, { length: 0.09, type: 'lowpass', frequency: 900, quality: 0.7, peak: 0.35 * volume, attack: 0.002 })
  },
  /** Something moves inside of it. */
  rattle(context: AudioContext, start: number, volume: number) {
    for (let i = 0; i < 4; i++) {
      const frequency = 1400 + Math.random() * 800
      const own = start + i * 0.045 + Math.random() * 0.02
      noise(context, own, { length: 0.04, type: 'bandpass', frequency, quality: 3, peak: 0.25 * volume, attack: 0.002 })
    }
  },
  /** The lid slides off. */
  slide(context: AudioContext, start: number) {
    noise(context, start, { length: 0.4, type: 'bandpass', frequency: 900, quality: 0.9, peak: 0.3, attack: 0.12, to: 2400 })
    noise(context, start + 0.3, { length: 0.05, type: 'lowpass', frequency: 700, quality: 0.7, peak: 0.2, attack: 0.003 })
  },
  peek(context: AudioContext, start: number) {
    noise(context, start, { length: 0.25, type: 'bandpass', frequency: 1500, quality: 1.4, peak: 0.12, attack: 0.08, to: 3200 })
    tone(context, start, 520, 780, 0.08, 0.16, 'triangle')
  },
  /** The book falls back into the box. */
  sink(context: AudioContext, start: number) {
    noise(context, start, { length: 0.2, type: 'bandpass', frequency: 2600, quality: 1.4, peak: 0.1, attack: 0.05, to: 1100 })
    tone(context, start + 0.16, 130, 70, 0.3, 0.14)
  },
  /** The book is out. */
  pop(context: AudioContext, start: number) {
    noise(context, start, { length: 0.08, type: 'bandpass', frequency: 1800, quality: 1.5, peak: 0.6, attack: 0.002 })
    tone(context, start, 300, 900, 0.25, 0.12, 'triangle')
    noise(context, start + 0.05, { length: 0.7, type: 'bandpass', frequency: 500, quality: 1.2, peak: 0.18, attack: 0.25, to: 4000 })
  },
  reveal(context: AudioContext, start: number) {
    tone(context, start, 90, 45, 0.45, 0.6)
    ;[784, 988, 1175, 1568, 1976].forEach((note, i) => tone(context, start + 0.05 + i * 0.07, note, note, 0.06, 0.8))
    for (let i = 0; i < 8; i++) {
      const note = [3136, 3951, 4699, 5274][Math.floor(Math.random() * 4)]!
      tone(context, start + 0.5 + i * 0.09, note, note, 0.02, 0.25)
    }
  },
}

/** `delay` is in seconds. */
export function play(name: keyof typeof sounds, delay = 0, volume = 1) {
  const context = startAudio()
  if (context) sounds[name](context, context.currentTime + delay, volume)
}
