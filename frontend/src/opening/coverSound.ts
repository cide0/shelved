// The sounds of a hardcover that is opened and closed, made in the browser. Unlike paper, a board covered with cloth is
// so dull that filtered noise is close enough to it: everything stays low, as higher noise would be a newspaper again.
import { startAudio } from '../audio.ts'
import { noise, tone } from '../wheel/sounds.ts'

/** A little different each time, like the pages. */
const vary = (value: number, by = 0.1) => value * (1 - by + Math.random() * by * 2)

/** Something soft moves along, or the air with it. The noise fades so fast that only the time around `at` is heard. */
function brush(context: AudioContext, start: number, at: number, length: number, frequency: number, peak: number) {
  noise(context, start, { length, type: 'bandpass', frequency, quality: 0.8, peak, attack: at, to: frequency * 1.7 })
}

/** The cover comes off the pages, and its joint rubs and creaks a little while it swings around. */
function opening(context: AudioContext, start: number) {
  noise(context, start + 0.02, { length: 0.2, type: 'lowpass', frequency: vary(560), quality: 0.6, peak: vary(0.6), attack: 0.03 })
  tone(context, start + 0.03, vary(150), 95, 0.09, 0.1)
  const rub = vary(420)
  brush(context, start + 0.03, 0.14, 0.45, rub, vary(0.32))
  brush(context, start + 0.12, 0.26, 0.6, rub * 1.2, vary(0.42))
  // A creak is many tiny jerks, which come slower and slower.
  const wood = vary(680)
  let at = start + vary(0.2)
  for (let i = 0; i < 8; i++) {
    const peak = vary(0.42, 0.35) * Math.sin(((i + 1) / 9) * Math.PI)
    noise(context, at, { length: 0.045, type: 'bandpass', frequency: vary(wood, 0.06), quality: 5, peak, attack: 0.003 })
    at += vary(0.026 + i * 0.004, 0.25)
  }
}

/** The air below the cover, and then the board lands on the pages. */
function closing(context: AudioContext, start: number, seconds: number, strength: number) {
  // The cover slows down at the end. To the eye, it is already on the pages a moment before.
  const landing = start + seconds * 0.92
  const length = Math.min(0.45, landing - start)
  if (length > 0.1) {
    const air = vary(340)
    const begin = landing - length
    brush(context, begin, length * 0.45, length, air, vary(0.24) * strength)
    // It is pressed out until the cover is down.
    brush(context, begin + length * 0.2, length * 0.65, length, air * 1.3, vary(0.38) * strength)
  }
  tone(context, landing, vary(125), 60, vary(0.2) * strength, 0.16)
  noise(context, landing, { length: 0.15, type: 'lowpass', frequency: vary(620), quality: 0.6, peak: vary(0.75) * strength, attack: 0.006 })
  // The pages give way a little.
  noise(context, landing + 0.02, { length: 0.18, type: 'bandpass', frequency: 850, quality: 0.8, peak: vary(0.2) * strength, attack: 0.02, to: 420 })
}

function play(sound: (context: AudioContext) => void) {
  try {
    const context = startAudio()
    if (context) sound(context)
  } catch {
    // This browser can't play sounds right now. The cover moves without them.
  }
}

/** When the cover starts to open. */
export const playCoverOpening = () => play((context) => opening(context, context.currentTime))

/**
 * When the cover starts to close, which takes this many seconds: 0 if it is closed at once. `from` is how far it was
 * open, from 0 to 1. The less it was, the softer it lands.
 */
export function playCoverClosing(seconds: number, from = 1): void {
  if (from > 0) play((context) => closing(context, context.currentTime, seconds, from))
}
