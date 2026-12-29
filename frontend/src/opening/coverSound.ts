// The sounds of a hardcover that is opened and closed, made in the browser: one short, dull thump each, like a board
// covered with cloth on a stack of paper. Everything is muffled, as higher noise would be a newspaper again, and longer
// noise would be air or a creak. Most of it is above 200 Hz, as phones can hardly play anything lower.
import { startAudio } from '../audio.ts'
import { noise, tone } from '../wheel/sounds.ts'

/** A little different each time, like the pages. */
const vary = (value: number, by = 0.06) => value * (1 - by + Math.random() * by * 2)

/** The cover comes off the pages. */
function opening(context: AudioContext, start: number) {
  noise(context, start, { length: 0.21, type: 'lowpass', frequency: vary(300), quality: 2, peak: vary(1.5), attack: 0.018 })
  tone(context, start + 0.008, vary(230), 180, 0.14, 0.13)
}

/** The board lands on the pages. */
function closing(context: AudioContext, start: number, seconds: number, strength: number) {
  // The cover slows down at the end. To the eye, it is already on the pages a moment before.
  const landing = start + seconds * 0.92
  noise(context, landing, { length: 0.29, type: 'lowpass', frequency: vary(340), quality: 2, peak: vary(2.3) * strength, attack: 0.012 })
  // A little weight below the noise, too short to be heard as a note.
  tone(context, landing + 0.006, vary(240), 170, vary(0.26) * strength, 0.17)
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
