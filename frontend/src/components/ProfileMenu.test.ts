import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { user } from '../session.ts'
import ProfileMenu from './ProfileMenu.vue'
import { addDialogs } from './testDialog.ts'

enableAutoUnmount(afterEach)

beforeEach(() => {
  vi.useFakeTimers()
  addDialogs()
  user.value = { id: 7, username: 'mira', isAdmin: false, picture: null }
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const all = ['Settings', 'Log out']

function show() {
  const menu = mount(ProfileMenu, { attachTo: document.body })
  const button = menu.get<HTMLButtonElement>('button')
  const list = () => menu.findAll<HTMLButtonElement>('li button')
  return {
    menu,
    button,
    entries: () => list().map((entry) => entry.text()),
    entry: (text = 'Settings') => list().find((entry) => entry.text() === text)!,
    pointer: (type: string, pointerType = 'mouse') => menu.get('.menu').trigger(type, { pointerType }),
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

  it('shows the profile picture', () => {
    user.value!.picture = 'abc'
    const { button } = show()
    expect(button.text()).toBe('')
    expect(button.get('img').attributes('src')).toBe('/api/users/7/picture?v=abc')
    expect(button.attributes('aria-label')).toBe('Your profile')
  })

  it('opens and closes with a click, a tap or the keyboard, which all arrive as a click', async () => {
    const { button, entries } = show()
    await button.trigger('click')
    expect(entries()).toEqual(all)
    expect(button.attributes('aria-expanded')).toBe('true')
    await button.trigger('click')
    expect(entries()).toEqual([])
  })

  it('opens while the mouse is over it, and gives the mouse a moment to come back', async () => {
    const { entries, pointer } = show()
    await pointer('pointerenter')
    expect(entries()).toEqual(all)
    await pointer('pointerleave')
    await vi.advanceTimersByTimeAsync(100)
    await pointer('pointerenter')
    await vi.advanceTimersByTimeAsync(1000)
    expect(entries()).toEqual(all)
    await pointer('pointerleave')
    await vi.advanceTimersByTimeAsync(1000)
    expect(entries()).toEqual([])
  })

  it('stays closed if the mouse is only over it because something above it is gone', async () => {
    const { menu, entries } = show()
    const pointer = (type: string, clientX: number) =>
      menu.get('.menu').trigger(type, { pointerType: 'mouse', clientX, clientY: 40 })
    document.dispatchEvent(new MouseEvent('pointermove', { clientX: 900, clientY: 40 }))
    await pointer('pointerenter', 900)
    expect(entries()).toEqual([])
    await pointer('pointerleave', 700)
    await pointer('pointerenter', 901)
    expect(entries()).toEqual(all)
  })

  it('stays open after a click when the mouse leaves', async () => {
    const { button, entries, pointer } = show()
    await pointer('pointerenter')
    await button.trigger('click')
    await pointer('pointerleave')
    await vi.advanceTimersByTimeAsync(1000)
    expect(entries()).toEqual(all)
  })

  it('opens with one tap, although a finger also enters and leaves it', async () => {
    const { button, entries, pointer } = show()
    await pointer('pointerenter', 'touch')
    await pointer('pointerleave', 'touch')
    expect(entries()).toEqual([])
    await button.trigger('click')
    await vi.advanceTimersByTimeAsync(1000)
    expect(entries()).toEqual(all)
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
    expect(entries()).toEqual(all)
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
    expect(entries()).toEqual(all)
    other.focus()
    await flushPromises()
    expect(entries()).toEqual([])
    expect(document.activeElement).toBe(other)
    other.remove()
  })

  it('opens the settings, and gives the focus back after them', async () => {
    const { menu, button, entries, entry } = show()
    await button.trigger('click')
    entry().element.focus()
    // In a browser, the overlay is there before the click arrives at the list around the entry.
    entry().element.dispatchEvent(new MouseEvent('click'))
    await flushPromises()
    expect(entries()).toEqual([])
    expect(menu.get('dialog h2').text()).toBe('Settings')
    // The mouse over the overlay is not over the menu.
    expect(menu.find('.menu dialog').exists()).toBe(false)

    await menu.get('[aria-label="Close"]').trigger('click')
    expect(menu.find('dialog').exists()).toBe(false)
    expect(document.activeElement).toBe(button.element)
  })

  it('has the admin page only for the admin, right above "Log out"', async () => {
    vi.stubGlobal('fetch', async () => Response.json([]))
    user.value!.isAdmin = true
    const { menu, button, entries, entry } = show()
    await button.trigger('click')
    expect(entries()).toEqual(['Settings', 'Admin', 'Log out'])
    entry('Admin').element.focus()
    await entry('Admin').trigger('click')
    await flushPromises()
    expect(entries()).toEqual([])
    expect(menu.get('dialog h2').text()).toBe('Admin')
    await menu.get('[aria-label="Close"]').trigger('click')
    expect(menu.find('dialog').exists()).toBe(false)
    expect(document.activeElement).toBe(button.element)
  })

  it('closes the settings when the login ends', async () => {
    const { menu, button, entry } = show()
    await button.trigger('click')
    await entry().trigger('click')
    user.value = null
    await flushPromises()
    expect(menu.find('dialog').exists()).toBe(false)
  })

  it('logs out', async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => new Response(null, { status: 204 }))
    vi.stubGlobal('fetch', fetchMock)
    const { button, entry, entries } = show()
    await button.trigger('click')
    await entry('Log out').trigger('click')
    await flushPromises()
    expect(fetchMock).toHaveBeenCalledExactlyOnceWith(
      '/api/logout',
      expect.objectContaining({ method: 'POST' }),
    )
    expect(user.value).toBeNull()
    expect(entries()).toEqual([])
  })
})
