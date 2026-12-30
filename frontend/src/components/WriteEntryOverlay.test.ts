// The window in which a quote or a note is written or changed.
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import type { Entry, EntryKind } from '../../../shared/entries.ts'
import WriteEntryOverlay from './WriteEntryOverlay.vue'
import { addDialogs } from './testDialog.ts'
import { useDevice } from './testDevice.ts'

beforeEach(addDialogs)
enableAutoUnmount(afterEach)
afterEach(() => vi.unstubAllGlobals())

const open = (kind: EntryKind, entry?: Entry) =>
  mount(WriteEntryOverlay, { props: { kind, entry, save: async () => undefined }, attachTo: document.body })

/** What a screen reader says about the text field besides its name. */
const described = (overlay: ReturnType<typeof open>) =>
  (overlay.get('textarea').attributes('aria-describedby')?.split(' ') ?? []).map((id) => overlay.get(`[id="${id}"]`).text())

describe('tip how to scan a quote', () => {
  it.each(['iPhone', 'iPadAsMac'] as const)('explains the scanner of an %s below the field of a new quote', (device) => {
    useDevice(device)
    const overlay = open('quote')
    expect(described(overlay)).toEqual([
      'Scan it: hold the empty field and choose “Scan Text”, maybe under “AutoFill”.',
    ])
  })

  it('explains the one of the Google keyboard on Android', () => {
    useDevice('android')
    expect(described(open('quote'))).toEqual([
      'Scan it: on the Google keyboard, tap the four squares on top, then “Scan text”.',
    ])
  })

  it.each(['mac', 'windowsWithTouch', 'otherPhone'] as const)('is not there on %s', (device) => {
    useDevice(device)
    const overlay = open('quote')
    expect(overlay.text()).not.toContain('Scan')
    expect(overlay.get('textarea').attributes('aria-describedby')).toBeUndefined()
  })

  it('is not there for a note', () => {
    useDevice('iPhone')
    expect(open('note').text()).not.toContain('Scan')
  })

  it('is not there when a quote is changed', () => {
    useDevice('iPhone')
    expect(open('quote', { id: 1, page: 3, text: 'Old' }).text()).not.toContain('Scan')
  })

  it('stays while the user types, and leaves the hint and the error of the field', async () => {
    useDevice('iPhone')
    const overlay = open('quote')
    await overlay.get('textarea').setValue('a'.repeat(500))
    expect(described(overlay)).toEqual(['Limit of 500 characters reached.', expect.stringContaining('Scan it')])

    await overlay.get('textarea').setValue('')
    await overlay.get('form').trigger('submit')
    await nextTick()
    expect(described(overlay)).toEqual([expect.not.stringContaining('Scan'), expect.stringContaining('Scan it')])
    expect(overlay.find('[role="alert"]').exists()).toBe(true)
  })
})
