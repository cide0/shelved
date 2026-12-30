// Which kind of phone it is.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { textScanner } from './device.ts'
import { useDevice } from './components/testDevice.ts'

afterEach(() => vi.unstubAllGlobals())

describe('text scanner of the phone', () => {
  it.each([
    ['iPhone', 'apple'],
    ['iPadAsMac', 'apple'],
    ['android', 'android'],
    ['otherPhone', undefined],
    ['mac', undefined],
    ['windowsWithTouch', undefined],
    ['androidWithMouse', undefined],
  ] as const)('%s: %s', (device, scanner) => {
    useDevice(device)
    expect(textScanner()).toBe(scanner)
  })
})
