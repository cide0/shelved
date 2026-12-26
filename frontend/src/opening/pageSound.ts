// The sound of a turning page. It is made of filtered noise, so there is no audio file.

/** What it is at some seconds after the start. In between, it changes evenly. */
type Steps = [seconds: number, value: number][]

const seconds = 0.7
let audio: AudioContext | undefined

export function playPageSound(): void {
  // Some browsers have no sound at all.
  if (!window.AudioContext) return
  audio ??= new AudioContext()
  if (audio.state === 'suspended') void audio.resume()
  const context = audio
  const start = context.currentTime + 0.01

  const buffer = context.createBuffer(1, Math.floor(context.sampleRate * seconds), context.sampleRate)
  const samples = buffer.getChannelData(0)
  // The paper rustles at random moments, louder than the rest.
  let rustle = 0
  for (let i = 0; i < samples.length; i++) {
    if (Math.random() < 0.004) rustle = 0.4 + Math.random() * 0.8
    rustle *= 0.9965
    samples[i] = (Math.random() * 2 - 1) * (0.35 + rustle)
  }

  function addLayer(type: BiquadFilterType, quality: number, frequencies: Steps, volumes: Steps) {
    const source = context.createBufferSource()
    const filter = context.createBiquadFilter()
    const volume = context.createGain()
    source.buffer = buffer
    filter.type = type
    filter.Q.value = quality
    frequencies.forEach(([after, value], i) => {
      if (i) filter.frequency.exponentialRampToValueAtTime(value, start + after)
      else filter.frequency.setValueAtTime(value, start)
    })
    volumes.forEach(([after, value], i) => {
      if (i) volume.gain.linearRampToValueAtTime(value, start + after)
      else volume.gain.setValueAtTime(value, start)
    })
    source.connect(filter).connect(volume).connect(context.destination)
    source.start(start)
    source.stop(start + seconds)
  }

  // The page that moves through the air, and its soft landing.
  addLayer('bandpass', 0.8, [[0, 1100], [0.22, 4200], [0.55, 1900]], [[0, 0], [0.07, 0.45], [0.2, 0.6], [0.36, 0.2], [0.62, 0]])
  addLayer('lowpass', 0.5, [[0, 500], [0.6, 260]], [[0, 0], [0.4, 0], [0.43, 0.75], [0.58, 0]])
}
