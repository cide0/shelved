export const cameraBusy =
  'The camera can’t be used right now. Close other apps that use it, then open the scanner again.'

let lastCamera: Promise<unknown> = Promise.resolve()

/**
 * Asks for the camera, which runs until the signal is aborted. Returns nothing if that has happened
 * before the user has answered. The next one is only asked for after that, so there are never two.
 */
export function openCamera(signal: AbortSignal): Promise<MediaStream | undefined> {
  const camera = lastCamera.then(async () => {
    if (signal.aborted) return
    // Small stripes need a sharp picture. Without a camera on the back, any other is taken.
    const video = { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } }
    const stream = await navigator.mediaDevices.getUserMedia({ video })
    const stop = () => stream.getTracks().forEach((track) => track.stop())
    if (signal.aborted) return stop()
    signal.addEventListener('abort', stop)
    return stream
  }) as Promise<MediaStream | undefined>
  lastCamera = camera.catch(() => {})
  return camera
}

/** Says why there is no camera and what to do. */
export function describeCameraError(error: unknown): string {
  if (!window.isSecureContext) return 'The camera only works at a secure address, which starts with https://.'
  const { name } = error as Error
  if (name === 'NotAllowedError') {
    return 'shelved may not use your camera. Allow it in the settings of your browser, then open the scanner again.'
  }
  // Without the second one, the browser has no camera functions at all.
  if (name === 'NotFoundError' || !navigator.mediaDevices) return 'No camera was found on this device.'
  return cameraBusy
}
