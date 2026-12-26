import { mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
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

  it('can have an icon in place of a visible label', () => {
    const field = mount(InputField, {
      props: { ...props, label: 'Search', labelHidden: true },
      slots: { icon: '<svg />' },
    })
    expect(field.find('label').exists()).toBe(false)
    expect(field.get('input').attributes('aria-label')).toBe('Search')
    expect(field.find('svg').exists()).toBe(true)
    expect(mount(InputField, { props }).get('input').attributes('aria-label')).toBeUndefined()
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

  it('can have several lines', async () => {
    const field = mount(InputField, { props: { ...props, modelValue: 'a', multiline: true, error: 'Too long.' } })
    const area = field.get('textarea')
    expect(field.find('input').exists()).toBe(false)
    expect(area.element.value).toBe('a')
    expect(area.attributes()).toMatchObject({ id: field.get('label').attributes('for'), 'aria-invalid': 'true' })
    await area.setValue('a\nb')
    expect(field.emitted('update:modelValue')).toEqual([['a\nb']])
  })

  it('can have a button that empties it and leaves the cursor there', async () => {
    const field = mount(InputField, {
      props: { ...props, clearable: true, 'onUpdate:modelValue': (modelValue) => field.setProps({ modelValue }) },
      attachTo: document.body,
    })
    expect(field.find('button').exists()).toBe(false)
    await field.get('input').setValue('mira')
    const button = field.get('button')
    expect(button.attributes('aria-label')).toBe('Clear')
    button.element.focus()
    await button.trigger('click')
    expect(field.get('input').element.value).toBe('')
    expect(field.find('button').exists()).toBe(false)
    expect(document.activeElement).toBe(field.get('input').element)
    field.unmount()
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

describe('password field', () => {
  const open = (attrs = {}) =>
    mount(InputField, {
      props: { ...props, type: 'password', modelValue: 'correct horse' },
      attrs,
      attachTo: document.body,
    })

  it('shows and hides the typed characters', async () => {
    const field = open()
    const [input, button] = [field.get('input'), field.get('button')]
    expect(input.attributes('type')).toBe('password')
    expect(button.attributes('aria-label')).toBe('Show password')
    const eye = button.html()

    await button.trigger('click')
    expect(input.attributes('type')).toBe('text')
    expect(button.attributes('aria-label')).toBe('Hide password')
    expect(button.html()).not.toBe(eye)
    expect(input.element.value).toBe('correct horse')

    await button.trigger('click')
    expect(input.attributes('type')).toBe('password')
    expect(button.html()).toBe(eye)
    expect(input.element.value).toBe('correct horse')
    expect(field.emitted('update:modelValue')).toBeUndefined()
    field.unmount()
  })

  it('does not send the form', async () => {
    const onSubmit = vi.fn((event: Event) => event.preventDefault())
    const form = mount(
      {
        components: { InputField },
        setup: () => ({ onSubmit }),
        template:
          '<form @submit="onSubmit"><InputField label="A" type="password" model-value="" /></form>',
      },
      { attachTo: document.body },
    )
    await form.get('button').trigger('click')
    expect(form.get('input').attributes('type')).toBe('text')
    expect(onSubmit).not.toHaveBeenCalled()
    form.unmount()
  })

  it('keeps the cursor in the field when the button is pressed', () => {
    const field = open()
    const press = new MouseEvent('mousedown', { bubbles: true, cancelable: true })
    field.get('button').element.dispatchEvent(press)
    // Otherwise the browser would move the focus to the button.
    expect(press.defaultPrevented).toBe(true)
    field.unmount()
  })

  it('stays a password for browsers and phones while it is shown', async () => {
    const field = open({ autocomplete: 'current-password' })
    await field.get('button').trigger('click')
    // No capital first letter, no corrections, and nothing sent to a spell checker.
    expect(field.get('input').attributes()).toMatchObject({
      autocomplete: 'current-password',
      autocapitalize: 'none',
      autocorrect: 'off',
      spellcheck: 'false',
    })
    field.unmount()
  })

  it('is the only type with the button', () => {
    const field = mount(InputField, { props })
    expect(field.find('button').exists()).toBe(false)
    expect(field.get('input').attributes('spellcheck')).toBeUndefined()
  })
})
