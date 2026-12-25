import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import InputField from './InputField.vue'

const props = { label: 'Password', modelValue: '' }

/** The text a screen reader reads out for the input after its label. */
function description(field: ReturnType<typeof mount>): string | undefined {
  const id = field.get('input').attributes('aria-describedby')
  return id && field.get(`[id="${id}"]`).text()
}

describe('input field', () => {
  it('connects the label with the input', () => {
    const field = mount(InputField, { props })
    expect(field.get('label').text()).toBe('Password')
    expect(field.get('label').attributes('for')).toBe(field.get('input').attributes('id'))
  })

  it('gives every input its own id', () => {
    const form = mount({
      components: { InputField },
      template: '<InputField label="A" model-value="" /><InputField label="B" model-value="" />',
    })
    const [a, b] = form.findAll('input').map((input) => input.attributes('id'))
    expect(a).toBeTruthy()
    expect(a).not.toBe(b)
  })

  it('shows its value and reports what is typed', async () => {
    const field = mount(InputField, { props: { ...props, modelValue: 'elias' } })
    expect(field.get('input').element.value).toBe('elias')
    await field.get('input').setValue('mira')
    expect(field.emitted('update:modelValue')).toEqual([['mira']])
  })

  it('is a text input unless it is for a password', () => {
    expect(mount(InputField, { props }).get('input').attributes('type')).toBe('text')
    const password = mount(InputField, { props: { ...props, type: 'password' } })
    expect(password.get('input').attributes('type')).toBe('password')
  })

  it('passes other attributes on to the input', () => {
    const field = mount(InputField, { props, attrs: { autocomplete: 'new-password' } })
    expect(field.get('input').attributes('autocomplete')).toBe('new-password')
    expect(field.attributes('autocomplete')).toBeUndefined()
  })

  it('has no description without a hint or an error', () => {
    const field = mount(InputField, { props })
    expect(description(field)).toBeUndefined()
    expect(field.get('input').attributes('aria-invalid')).toBeUndefined()
    expect(field.find('p').exists()).toBe(false)
  })

  it('connects the hint with the input', () => {
    const field = mount(InputField, { props: { ...props, hint: 'At least 8 characters' } })
    expect(description(field)).toBe('At least 8 characters')
    expect(field.get('input').attributes('aria-invalid')).toBeUndefined()
  })

  it('shows an error in place of the hint, connects it with the input and announces it', async () => {
    const field = mount(InputField, { props: { ...props, hint: 'At least 8 characters' } })
    await field.setProps({ error: 'This password is too short.' })
    expect(description(field)).toBe('This password is too short.')
    expect(field.get('input').attributes('aria-invalid')).toBe('true')
    expect(field.get('[role="alert"]').text()).toBe('This password is too short.')
    expect(field.text()).not.toContain('At least 8 characters')

    await field.setProps({ error: '' })
    expect(description(field)).toBe('At least 8 characters')
    expect(field.get('input').attributes('aria-invalid')).toBeUndefined()
    expect(field.find('[role="alert"]').exists()).toBe(false)
  })
})
