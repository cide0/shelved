let audio: AudioContext | undefined

/** Where all sounds of the app are made. Browsers only let it start after a click, and phones pause it when they are locked. */
export function startAudio(): AudioContext | undefined {
  // Some browsers have no sound at all.
  if (!window.AudioContext) return
  audio ??= new AudioContext()
  // Without a click, it stays silent.
  if (audio.state !== 'running') audio.resume().catch(() => {})
  return audio
}

/** For sounds that start by themselves. While the browser doesn't allow any, they would wait and all come with the next click. */
export function runningAudio(): AudioContext | undefined {
  const context = startAudio()
  return context?.state === 'running' ? context : undefined
}
