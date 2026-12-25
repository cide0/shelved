import { mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import IconButton from './IconButton.vue'

describe('round icon button', () => {
  it('has a name for screen readers and shows its icon', () => {
    const button = mount(IconButton, { props: { label: 'Add a book' }, slots: { default: '<svg />' } })
    expect(button.attributes('aria-label')).toBe('Add a book')
    expect(button.attributes('type')).toBe('button')
    expect(button.find('svg').exists()).toBe(true)
  })

  it('is neutral, accent or for deleting', () => {
    expect(mount(IconButton, { props: { label: 'Close' } }).classes()).toContain('neutral')
    const accent = mount(IconButton, { props: { label: 'Add', variant: 'accent' } })
    expect(accent.classes()).toContain('accent')
    const danger = mount(IconButton, { props: { label: 'Delete', variant: 'danger' } })
    expect(danger.classes()).toContain('danger')
  })

  it('reacts to clicks', async () => {
    const onClick = vi.fn()
    await mount(IconButton, { props: { label: 'Close' }, attrs: { onClick } }).trigger('click')
    expect(onClick).toHaveBeenCalledTimes(1)
  })
})
