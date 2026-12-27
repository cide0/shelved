// The sound of a turning book page. It is made of filtered noise, so there is no audio file.
import { startAudio } from '../audio.ts'

/** What it is at some seconds after the start. In between, it changes evenly. */
type Steps = [seconds: number, value: number][]

const seconds = 0.46

/** About 1, a little different each time, so that no two pages sound the same. */
const vary = (share: number) => 1 + (Math.random() * 2 - 1) * share

export function playPageSound(): void {
  const audio = startAudio()
  if (!audio) return
  const context = audio
  const start = context.currentTime + 0.01
  const length = vary(0.07)
  const pitch = vary(0.06)
  const loudness = vary(0.08)

  const buffer = context.createBuffer(1, Math.ceil(context.sampleRate * seconds * length), context.sampleRate)
  const samples = buffer.getChannelData(0)
  // The page flutters gently in the air: two slow waves that never quite meet.
  const flutter = 2 * Math.PI * vary(0.15) / context.sampleRate
  const phase = Math.random() * 2 * Math.PI
  for (let i = 0; i < samples.length; i++) {
    const wave = Math.sin(i * flutter * 13 + phase) + Math.sin(i * flutter * 21)
    samples[i] = (Math.random() * 2 - 1) * (0.8 + 0.1 * wave)
  }

  // Thick paper has no sharp highs.
  const softener = context.createBiquadFilter()
  softener.type = 'lowpass'
  softener.Q.value = 0
  softener.frequency.value = 5500
  softener.connect(context.destination)

  function addLayer(type: BiquadFilterType, quality: number, frequencies: Steps, volumes: Steps) {
    const source = context.createBufferSource()
    const filter = context.createBiquadFilter()
    const volume = context.createGain()
    source.buffer = buffer
    filter.type = type
    filter.Q.value = quality
    frequencies.forEach(([after, value], i) => {
      if (i) filter.frequency.exponentialRampToValueAtTime(value * pitch, start + after * length)
      else filter.frequency.setValueAtTime(value * pitch, start)
    })
    volumes.forEach(([after, value], i) => {
      if (i) volume.gain.linearRampToValueAtTime(value * loudness, start + after * length)
      else volume.gain.setValueAtTime(value * loudness, start)
    })
    source.connect(filter).connect(volume).connect(softener)
    source.start(start)
    source.stop(start + seconds * length)
  }

  // The finger slides under the page.
  addLayer('bandpass', 1, [[0, 3000]], [[0, 0], [0.03, 0.13], [0.1, 0]])
  // The page swishes through the air.
  addLayer('bandpass', 0.7, [[0, 900], [0.17, 2300], [0.34, 1000]], [[0, 0], [0.08, 0.16], [0.17, 0.32], [0.26, 0.17], [0.34, 0.06], [0.4, 0]])
  // It lands on the other pages: a soft low pat, with a tiny tick of paper on top.
  addLayer('bandpass', 0.7, [[0, 280]], [[0, 0], [0.335, 0], [0.35, 1], [0.38, 0.45], [0.45, 0]])
  addLayer('bandpass', 1, [[0, 2400]], [[0, 0], [0.338, 0], [0.344, 0.15], [0.365, 0]])
}
