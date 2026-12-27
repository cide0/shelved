import { enableAutoUnmount, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { nextTick } from 'vue'
import AppOverlay from './AppOverlay.vue'
import { addDialogs } from './testDialog.ts'

beforeEach(addDialogs)
enableAutoUnmount(afterEach)

function open(): VueWrapper {
  return mount(AppOverlay, {
    props: { title: 'Settings' },
    slots: { default: '<input /><p>Text</p>' },
    attachTo: document.body,
  })
}

const closings = (overlay: VueWrapper) => overlay.emitted('close')?.length ?? 0

/** Presses the mouse on one element and lets go on another, with the events a browser sends. */
function drag(from: Element, to: Element, detail = 1) {
  from.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))
  to.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }))
  let shared = from
  while (!shared.contains(to)) shared = shared.parentElement!
  shared.dispatchEvent(new MouseEvent('click', { bubbles: true, detail }))
}

describe('overlay', () => {
  it('is a modal dialog named by its title', () => {
    const overlay = open()
    const dialog = overlay.get('dialog')
    expect(dialog.element.open).toBe(true)
    expect(overlay.get(`[id="${dialog.attributes('aria-labelledby')}"]`).text()).toBe('Settings')
    expect(overlay.get('h2').text()).toBe('Settings')
  })

  it('closes with the X', async () => {
    const overlay = open()
    await overlay.get('button[aria-label="Close"]').trigger('click')
    expect(closings(overlay)).toBe(1)
  })

  it('closes with the Esc key, and leaves it to the app to remove it', () => {
    const overlay = open()
    // What a browser sends to the topmost dialog when Esc is pressed.
    const esc = new Event('cancel', { cancelable: true })
    overlay.element.dispatchEvent(esc)
    expect(closings(overlay)).toBe(1)
    expect(esc.defaultPrevented).toBe(true)
  })

  it('also tells the app when the browser closes it without asking', () => {
    const overlay = open()
    overlay.element.dispatchEvent(new Event('close'))
    expect(closings(overlay)).toBe(1)
  })

  it('stays open when a file selection inside is cancelled', () => {
    const overlay = open()
    overlay.get('input').element.dispatchEvent(new Event('cancel', { bubbles: true }))
    expect(closings(overlay)).toBe(0)
  })

  it('closes with a click beside it', () => {
    const overlay = open()
    drag(overlay.element, overlay.element)
    expect(closings(overlay)).toBe(1)
  })

  it('stays open after the second click of a double click, as the first one may have opened it', () => {
    const overlay = open()
    drag(overlay.element, overlay.element, 2)
    expect(closings(overlay)).toBe(0)
    drag(overlay.element, overlay.element)
    expect(closings(overlay)).toBe(1)
  })

  it('stays open after a click inside', () => {
    const overlay = open()
    for (const inside of ['h2', 'p', 'input']) {
      drag(overlay.get(inside).element, overlay.get(inside).element)
    }
    expect(closings(overlay)).toBe(0)
  })

  it('stays open when the mouse is dragged from inside to beside it or back', () => {
    const overlay = open()
    drag(overlay.get('input').element, overlay.element)
    drag(overlay.element, overlay.get('input').element)
    expect(closings(overlay)).toBe(0)
  })

  it('takes the focus and gives it back to the button that opened it', async () => {
    const page = mount(
      {
        components: { AppOverlay },
        data: () => ({ open: false }),
        template: `
          <button id="opener" @click="open = true">Open</button>
          <AppOverlay v-if="open" title="Settings" @close="open = false" />`,
      },
      { attachTo: document.body },
    )
    const opener = page.get<HTMLButtonElement>('#opener').element
    opener.focus()
    opener.click()
    await nextTick()
    expect(page.get('dialog').element.contains(document.activeElement)).toBe(true)

    await page.get('button[aria-label="Close"]').trigger('click')
    expect(page.find('dialog').exists()).toBe(false)
    expect(document.activeElement).toBe(opener)
  })

  it('has a button that leads back only when there is somewhere to go', async () => {
    const overlay = open()
    expect(overlay.find('button[aria-label="Back"]').exists()).toBe(false)
    await overlay.setProps({ canGoBack: true })
    await overlay.get('button[aria-label="Back"]').trigger('click')
    expect(overlay.emitted('back')).toHaveLength(1)
    expect(closings(overlay)).toBe(0)
  })

  it('closes only the inner one when two are open', async () => {
    const page = mount(
      {
        components: { AppOverlay },
        data: () => ({ outer: true, inner: true }),
        template: `
          <AppOverlay v-if="outer" title="Outer" @close="outer = false">
            <AppOverlay v-if="inner" title="Inner" @close="inner = false" />
          </AppOverlay>`,
      },
      { attachTo: document.body },
    )
    const titles = () => page.findAll('h2').map((title) => title.text())
    const inner = page.get('dialog dialog').element
    drag(inner, inner)
    await nextTick()
    expect(titles()).toEqual(['Outer'])
  })
})
