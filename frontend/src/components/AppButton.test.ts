import { mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import AppButton from './AppButton.vue'

describe('button', () => {
  it('is an accent button that does not submit a form unless told to', () => {
    const button = mount(AppButton, { slots: { default: 'Log in' } })
    expect(button.text()).toBe('Log in')
    expect(button.classes()).toContain('accent')
    expect(button.attributes('type')).toBe('button')
    expect(mount(AppButton, { attrs: { type: 'submit' } }).attributes('type')).toBe('submit')
  })

  it.each(['outlined', 'danger'] as const)('can be %s', (variant) => {
    const button = mount(AppButton, { props: { variant } })
    expect(button.classes()).toContain(variant)
    expect(button.classes()).not.toContain('accent')
  })

  it('reacts to clicks, but not while it is disabled', async () => {
    const onClick = vi.fn()
    const button = mount(AppButton, { attrs: { onClick } })
    await button.trigger('click')
    expect(onClick).toHaveBeenCalledTimes(1)

    const disabled = mount(AppButton, { attrs: { onClick, disabled: true } })
    disabled.element.click()
    expect(disabled.attributes()).toHaveProperty('disabled')
    expect(onClick).toHaveBeenCalledTimes(1)
  })
})
