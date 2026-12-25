import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { user } from '../session.ts'
import ProfileMenu from './ProfileMenu.vue'

enableAutoUnmount(afterEach)

beforeEach(() => {
  vi.useFakeTimers()
  user.value = { id: 7, username: 'mira', isAdmin: false }
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

function show() {
  const menu = mount(ProfileMenu, { attachTo: document.body })
  const button = menu.get<HTMLButtonElement>('button')
  return {
    menu,
    button,
    entries: () => menu.findAll('li button').map((entry) => entry.text()),
    entry: () => menu.get<HTMLButtonElement>('li button'),
    pointer: (type: string, pointerType = 'mouse') => menu.trigger(type, { pointerType }),
    esc: async () => {
      document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
      await flushPromises()
    },
  }
}

describe('profile menu', () => {
  it('shows the first letter of the username', () => {
    const { button, entries } = show()
    expect(button.text()).toBe('M')
    expect(button.attributes('aria-expanded')).toBe('false')
    expect(entries()).toEqual([])
  })

  it('opens and closes with a click, a tap or the keyboard, which all arrive as a click', async () => {
    const { button, entries } = show()
    await button.trigger('click')
    expect(entries()).toEqual(['Log out'])
    expect(button.attributes('aria-expanded')).toBe('true')
    await button.trigger('click')
    expect(entries()).toEqual([])
  })

  it('opens while the mouse is over it, and gives the mouse a moment to come back', async () => {
    const { entries, pointer } = show()
    await pointer('pointerenter')
    expect(entries()).toEqual(['Log out'])
    await pointer('pointerleave')
    await vi.advanceTimersByTimeAsync(100)
    await pointer('pointerenter')
    await vi.advanceTimersByTimeAsync(1000)
    expect(entries()).toEqual(['Log out'])
    await pointer('pointerleave')
    await vi.advanceTimersByTimeAsync(1000)
    expect(entries()).toEqual([])
  })

  it('stays open after a click when the mouse leaves', async () => {
    const { button, entries, pointer } = show()
    await pointer('pointerenter')
    await button.trigger('click')
    await pointer('pointerleave')
    await vi.advanceTimersByTimeAsync(1000)
    expect(entries()).toEqual(['Log out'])
  })

  it('opens with one tap, although a finger also enters and leaves it', async () => {
    const { button, entries, pointer } = show()
    await pointer('pointerenter', 'touch')
    await pointer('pointerleave', 'touch')
    expect(entries()).toEqual([])
    await button.trigger('click')
    await vi.advanceTimersByTimeAsync(1000)
    expect(entries()).toEqual(['Log out'])
  })

  it('closes with Esc and gives the focus back', async () => {
    const { button, entries, entry, esc } = show()
    await button.trigger('click')
    entry().element.focus()
    await esc()
    expect(entries()).toEqual([])
    expect(document.activeElement).toBe(button.element)
  })

  it('closes with Esc when only the mouse opened it, and leaves the focus alone', async () => {
    const { entries, pointer, esc } = show()
    await pointer('pointerenter')
    await esc()
    expect(entries()).toEqual([])
    expect(document.activeElement).toBe(document.body)
  })

  it('closes with a click beside it, but not inside', async () => {
    const { menu, button, entries } = show()
    await button.trigger('click')
    await menu.get('ul').trigger('pointerdown')
    expect(entries()).toEqual(['Log out'])
    document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }))
    await flushPromises()
    expect(entries()).toEqual([])
  })

  it('closes when the keyboard moves on to something else', async () => {
    const { button, entries, entry } = show()
    const other = document.body.appendChild(document.createElement('button'))
    await button.trigger('click')
    button.element.focus()
    entry().element.focus()
    expect(entries()).toEqual(['Log out'])
    other.focus()
    await flushPromises()
    expect(entries()).toEqual([])
    expect(document.activeElement).toBe(other)
    other.remove()
  })

  it('logs out', async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => new Response(null, { status: 204 }))
    vi.stubGlobal('fetch', fetchMock)
    const { button, entry, entries } = show()
    await button.trigger('click')
    await entry().trigger('click')
    await flushPromises()
    expect(fetchMock).toHaveBeenCalledExactlyOnceWith(
      '/api/logout',
      expect.objectContaining({ method: 'POST' }),
    )
    expect(user.value).toBeNull()
    expect(entries()).toEqual([])
  })
})
