// Only loaded when the scanner opens, as it is large.
import { BarcodeDetector, prepareZXingModule } from 'barcode-detector/ponyfill'
import programUrl from 'zxing-wasm/reader/zxing_reader.wasm?url'

export type ReadBarcodes = (video: HTMLVideoElement) => Promise<string[]>

/** Loads the program that reads barcodes. Some browsers have their own, but this one works the same in all of them. */
export async function loadReader(): Promise<ReadBarcodes> {
  // Without this address, it would come from a server outside of the app.
  await prepareZXingModule({ overrides: { locateFile: () => programUrl }, fireImmediately: true })
  // Books have the first one. The others are read to tell the user that they are the wrong ones.
  const detector = new BarcodeDetector({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128'] })
  const canvas = document.createElement('canvas')
  const context = canvas.getContext('2d', { willReadFrequently: true })!

  return async (video) => {
    if (video.readyState < video.HAVE_CURRENT_DATA) return []
    // Only what the user sees, as the page cuts off the sides of the picture.
    const { videoWidth, videoHeight, clientWidth, clientHeight } = video
    const scale = Math.min(videoWidth / clientWidth, videoHeight / clientHeight)
    const width = Math.round(clientWidth * scale)
    const height = Math.round(clientHeight * scale)
    if (!width || !height) return []
    canvas.width = width
    canvas.height = height
    context.drawImage(video, (width - videoWidth) / 2, (height - videoHeight) / 2)
    return (await detector.detect(canvas)).map(({ rawValue }) => rawValue)
  }
}
