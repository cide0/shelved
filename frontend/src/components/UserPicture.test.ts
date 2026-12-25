import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import UserPicture from './UserPicture.vue'

const show = (user: object) =>
  mount(UserPicture, { props: { user: { id: 7, username: 'mira', picture: null, ...user }, size: 48 } })

describe('user picture', () => {
  it('shows the first letter of the username without a picture', () => {
    expect(show({}).text()).toBe('M')
    expect(show({ username: '😀 mira' }).text()).toBe('😀')
    expect(show({}).find('img').exists()).toBe(false)
  })

  it('shows the picture, which gets a new address when it changes', async () => {
    const picture = show({ picture: 'abc' })
    expect(picture.text()).toBe('')
    expect(picture.get('img').attributes('src')).toBe('/api/users/7/picture?v=abc')
    await picture.setProps({ user: { id: 7, username: 'mira', picture: 'def' } })
    expect(picture.get('img').attributes('src')).toBe('/api/users/7/picture?v=def')
  })

  it('has the wanted size, and leaves the name to the text next to it', () => {
    expect(show({}).attributes('style')).toContain('48px')
    expect(show({}).attributes('aria-hidden')).toBe('true')
  })
})
