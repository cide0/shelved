import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import BarcodeScanner from './BarcodeScanner.vue'

enableAutoUnmount(afterEach)

/** What the picture shows. */
let codes: string[]
let loadReader: () => Promise<() => Promise<string[]>>
vi.mock('../barcodes.ts', () => ({ loadReader: () => loadReader() }))

class Camera {
  isRunning = true
  track = Object.assign(new EventTarget(), { stop: () => (this.isRunning = false) })
  getTracks = () => [this.track]
  getVideoTracks = () => [this.track]
}
let cameras: Camera[]
const running = () => cameras.filter(({ isRunning }) => isRunning).length
const addCamera = () => cameras[cameras.push(new Camera()) - 1]!
const getUserMedia = vi.fn<(wanted: MediaStreamConstraints) => Promise<Camera>>()

let isHidden: boolean
function setHidden(hidden: boolean) {
  isHidden = hidden
  document.dispatchEvent(new Event('visibilitychange'))
}

const wait = async (time: number) => {
  await vi.advanceTimersByTimeAsync(time)
  await flushPromises()
}
async function open() {
  const page = mount(BarcodeScanner)
  // The import takes a little longer the first time.
  await vi.dynamicImportSettled()
  await flushPromises()
  return page
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
  codes = []
  cameras = []
  isHidden = false
  loadReader = async () => async () => codes
  getUserMedia.mockReset().mockImplementation(async () => addCamera())
  vi.stubGlobal('navigator', { mediaDevices: { getUserMedia } })
  vi.stubGlobal('isSecureContext', true)
  vi.spyOn(document, 'hidden', 'get').mockImplementation(() => isHidden)
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('the scanner', () => {
  it('asks for the camera on the back and shows its picture', async () => {
    const page = await open()
    expect(getUserMedia.mock.calls[0]![0].video).toMatchObject({ facingMode: 'environment' })
    expect(page.get('video').element.srcObject).toBe(cameras[0])
    expect(page.text()).toBe('Hold the barcode on the back of the book inside the frame.')
  })

  it('finds an ISBN between other barcodes, once, and stops the camera at once', async () => {
    const page = await open()
    codes = ['51299', '9783522202107']
    await wait(1000)
    expect(page.emitted('found')).toEqual([['9783522202107']])
    expect(running()).toBe(0)
  })

  it.each(['4006381333931', '9783522202108', '3522202104', '012345678905'])('ignores %s', async (code) => {
    const page = await open()
    codes = [code]
    await wait(1000)
    expect(page.emitted('found')).toBeUndefined()
    expect(page.get('[role="status"]').text()).toMatch(/^Hold the barcode/)
  })

  it('says after a while that there is no ISBN, until the other barcode is gone', async () => {
    const page = await open()
    codes = ['4006381333931']
    await wait(1500)
    // A blurred picture in between.
    codes = []
    await wait(300)
    codes = ['4006381333931']
    await wait(600)
    expect(page.get('[role="status"]').text()).toMatch(/^This barcode is no ISBN/)
    codes = []
    await wait(2500)
    expect(page.get('[role="status"]').text()).toMatch(/^Hold the barcode/)
    expect(running()).toBe(1)
  })
})

describe('the camera', () => {
  it('stops when the scanner closes', async () => {
    const page = await open()
    expect(running()).toBe(1)
    page.unmount()
    expect(running()).toBe(0)
  })

  it('stops while the page is hidden and goes on after that', async () => {
    const page = await open()
    setHidden(true)
    await wait(1000)
    expect(running()).toBe(0)
    setHidden(false)
    await wait(0)
    expect(cameras).toHaveLength(2)
    expect(running()).toBe(1)
    codes = ['9783522202107']
    await wait(1000)
    expect(page.emitted('found')).toHaveLength(1)
  })

  it('never runs twice when the scanner is closed and opened before the user has answered', async () => {
    const answers: (() => void)[] = []
    getUserMedia.mockImplementation(() => new Promise((resolve) => answers.push(() => resolve(addCamera()))))
    const first = await open()
    first.unmount()
    ;(await open()).unmount()
    await open()
    expect(answers).toHaveLength(1)
    answers[0]!()
    await flushPromises()
    expect(running()).toBe(0)
    // Only the scanner that is open asks again.
    expect(answers).toHaveLength(2)
    answers[1]!()
    await flushPromises()
    expect(running()).toBe(1)
  })
})

describe('without a picture', () => {
  const refuse = (name: string) => getUserMedia.mockRejectedValue(new DOMException('', name))

  it.each([
    ['NotAllowedError', /Allow it in the settings/],
    ['NotFoundError', /^No camera was found/],
    ['NotReadableError', /Close other apps/],
  ])('says what to do after a %s', async (name, text) => {
    refuse(name)
    const page = await open()
    expect(page.get('[role="alert"]').text()).toMatch(text)
    await page.get('button').trigger('click')
    expect(page.emitted('type')).toHaveLength(1)
  })

  it('says that the address is not secure', async () => {
    vi.stubGlobal('navigator', {})
    vi.stubGlobal('isSecureContext', false)
    expect((await open()).get('[role="alert"]').text()).toMatch(/https:/)
  })

  it('says that the scanner could not be loaded, and stops the camera', async () => {
    loadReader = async () => Promise.reject(new Error('offline'))
    expect((await open()).get('[role="alert"]').text()).toMatch(/could not be loaded/)
    expect(running()).toBe(0)
  })

  it('says so when something else ends the camera', async () => {
    const page = await open()
    cameras[0]!.track.dispatchEvent(new Event('ended'))
    await flushPromises()
    expect(page.get('[role="alert"]').text()).toMatch(/Close other apps/)
  })

  it('tries again when the user comes back from the settings', async () => {
    refuse('NotAllowedError')
    const page = await open()
    setHidden(true)
    getUserMedia.mockImplementation(async () => addCamera())
    setHidden(false)
    await wait(0)
    expect(page.find('[role="alert"]').exists()).toBe(false)
    expect(page.get('video').element.srcObject).toBe(cameras[0])
  })
})
