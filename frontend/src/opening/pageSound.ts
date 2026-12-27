// The sound of a turning book page: four recordings of a real small book, as filtered noise always sounded like a
// newspaper. They are "Page Turn 3" and three turns out of "Page Turn Fast", from the pack "Books, Paper, and Pencils"
// by Ben Burnes (Abstraction), shortened and made a little softer. Everybody may use them without conditions (CC0):
// https://ben-burnes.gumroad.com/l/MicroPacks2021
import first from '../assets/page-turn-1.mp3'
import second from '../assets/page-turn-2.mp3'
import third from '../assets/page-turn-3.mp3'
import fourth from '../assets/page-turn-4.mp3'
import { startAudio } from '../audio.ts'

let recordings: AudioBuffer[] = []
let isLoading = false
let last: AudioBuffer | undefined

/** Called when a book is opened, so that its first page can already be heard. Without the recordings, pages are silent. */
export async function loadPageSound(): Promise<void> {
  if (isLoading || recordings.length) return
  isLoading = true
  try {
    const audio = startAudio()
    if (!audio) return
    const load = async (address: string) => audio.decodeAudioData(await (await fetch(address)).arrayBuffer())
    const results = await Promise.allSettled([first, second, third, fourth].map(load))
    recordings = results.flatMap((result) => (result.status === 'fulfilled' ? [result.value] : []))
  } catch {
    // This browser can't play sounds right now. The next book tries it again.
  } finally {
    isLoading = false
  }
}

export function playPageSound(): void {
  // Never the same one twice in a row.
  const others = recordings.filter((recording) => recording !== last)
  const recording = others[Math.floor(Math.random() * others.length)] ?? last
  const audio = recording && startAudio()
  if (!audio) return
  last = recording
  const source = audio.createBufferSource()
  source.buffer = recording
  // Slightly slower than recorded, as the pages on the screen are larger, and a little different each time.
  source.playbackRate.value = 0.9 + Math.random() * 0.1
  source.connect(audio.destination)
  source.start()
}
