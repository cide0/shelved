import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { OwnBookmarks } from '../../../shared/bookmarks.ts'
import { user } from '../session.ts'
import SettingsOverlay from './SettingsOverlay.vue'
import { addDialogs } from './testDialog.ts'

enableAutoUnmount(afterEach)

const mira = { id: 7, username: 'Mira', isAdmin: false, picture: null, bookLanguage: 'en' as const }

let answer: () => Response | Promise<Response>
const fetchMock = vi.fn<typeof fetch>(async () => answer())
let bookmarks: OwnBookmarks
const json = (status: number, body: unknown) => () => Response.json(body, { status })

beforeEach(() => {
  addDialogs()
  user.value = { ...mira }
  fetchMock.mockClear()
  bookmarks = { standard: 'classic', won: ['dragon'] }
  // The bookmarks are always asked for, which is no matter of the other tests.
  vi.stubGlobal('fetch', async (path: string, options?: RequestInit) =>
    path === '/api/bookmarks' ? Response.json(bookmarks) : fetchMock(path, options),
  )
})
afterEach(() => vi.unstubAllGlobals())

function open() {
  const page = mount(SettingsOverlay, { attachTo: document.body })
  const button = (text: string) => page.findAll('button').find((button) => button.text() === text)!
  const input = (label: string) => {
    const id = page.findAll('label').find((element) => element.text() === label)!.attributes('for')
    return page.get<HTMLInputElement>(`[id="${id}"]`)
  }
  const texts = (role: string) =>
    page.findAll(`[role="${role}"]`).map((element) => element.text()).filter(Boolean)
  return {
    page,
    button,
    input,
    errors: () => texts('alert'),
    messages: () => texts('status'),
    disabled: (text: string) => button(text).element.disabled,
    /** Sends the form around a button, as a click on it does in a browser. */
    submit: async (text: string) => {
      button(text).element.focus()
      button(text).element.click()
      await flushPromises()
    },
    choose: async (file: File) => {
      const input = page.get<HTMLInputElement>('input[type="file"]')
      Object.defineProperty(input.element, 'files', { value: [file], configurable: true })
      await input.trigger('change')
      await flushPromises()
    },
  }
}

const sent = () => {
  const [path, options] = fetchMock.mock.lastCall!
  return { path, method: options!.method, body: JSON.parse(options!.body as string) }
}

/** An answer that comes when it is told to. */
function wait() {
  let finish = (_response: Response) => {}
  answer = () => new Promise((resolve) => (finish = resolve))
  return async (response: () => Response) => {
    finish(response())
    await flushPromises()
  }
}

describe('settings', () => {
  it('have all parts in their order', () => {
    const { page } = open()
    expect(page.get('h2').text()).toBe('Settings')
    expect(page.findAll('h3, label, form button[type=submit], section button').map((e) => e.text())).toEqual([
      'Profile picture',
      'Upload picture',
      'Username',
      'Save username',
      'Language of recommended books',
      'English',
      'German',
      'Your usual bookmark',
      'Password',
      'Current password',
      'New password',
      'Change password',
      'Account',
      'Delete account',
    ])
  })

  it('work with password managers', () => {
    const { page, input } = open()
    expect(input('Username').attributes('autocomplete')).toBe('username')
    expect(input('Current password').attributes('autocomplete')).toBe('current-password')
    expect(input('New password').attributes('autocomplete')).toBe('new-password')
    // The form with the passwords says whose they are.
    const hint = input('New password').element.form!.querySelector<HTMLInputElement>('[autocomplete=username]')!
    expect(hint.value).toBe('Mira')
    expect(hint.hidden).toBe(true)
    expect(page.findAll('form')).toHaveLength(2)
  })
})

describe('the language of recommended books', () => {
  const choose = async (page: ReturnType<typeof open>['page'], value: string) => {
    await page.get(`input[type=radio][value=${value}]`).setValue()
    await flushPromises()
  }
  const chosen = (page: ReturnType<typeof open>['page']) => page.get<HTMLInputElement>('input[type=radio]:checked').element.value

  it('is saved with a click', async () => {
    const { page, messages } = open()
    expect(chosen(page)).toBe('en')
    answer = json(200, { ...mira, bookLanguage: 'de' })
    await choose(page, 'de')
    expect(sent()).toEqual({ path: '/api/me/book-language', method: 'PUT', body: { language: 'de' } })
    expect(user.value!.bookLanguage).toBe('de')
    expect(chosen(page)).toBe('de')
    expect(messages()).toEqual(['Saved.'])
  })

  it('stays as it was when it can’t be saved', async () => {
    const { page, errors } = open()
    answer = json(500, {})
    await choose(page, 'de')
    expect(errors()).toHaveLength(1)
    expect(chosen(page)).toBe('en')
  })

  it('is the last one that was clicked', async () => {
    const { page } = open()
    const finish = wait()
    await choose(page, 'de')
    await choose(page, 'en')
    expect(chosen(page)).toBe('en')
    answer = json(200, mira)
    await finish(json(200, { ...mira, bookLanguage: 'de' }))
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(sent().body).toEqual({ language: 'en' })
    expect(user.value!.bookLanguage).toBe('en')
  })
})

describe('username', () => {
  it('is saved, shown everywhere and confirmed', async () => {
    const { page, input, submit, messages } = open()
    expect(input('Username').element.value).toBe('Mira')
    await input('Username').setValue(' noah ')
    answer = json(200, { ...mira, username: 'noah' })
    await submit('Save username')
    expect(sent()).toEqual({ path: '/api/me/username', method: 'PUT', body: { username: ' noah ' } })
    expect(user.value!.username).toBe('noah')
    expect(input('Username').element.value).toBe('noah')
    expect(messages()).toEqual(['Saved.'])
    expect(page.get('span[aria-hidden]').text()).toBe('N')

    await input('Username').setValue('noah b')
    expect(messages()).toEqual([])
  })

  it('shows what is wrong below the field and goes there', async () => {
    const { input, submit, errors, messages } = open()
    await input('Username').setValue('noah')
    answer = json(400, { errors: { username: 'This username is already taken.' } })
    await submit('Save username')
    expect(errors()).toEqual(['This username is already taken.'])
    expect(messages()).toEqual([])
    expect(document.activeElement).toBe(input('Username').element)
    expect(input('Username').element.value).toBe('noah')
    expect(user.value!.username).toBe('Mira')
  })

  it('is sent once, and gives the focus back to the button', async () => {
    const { page, button, submit, disabled } = open()
    const finish = wait()
    await submit('Save username')
    expect(disabled('Save username')).toBe(true)
    expect(disabled('Change password')).toBe(false)
    // Browsers take the focus from a disabled button. jsdom only does it before.
    const { element } = button('Save username')
    element.disabled = false
    element.blur()
    element.disabled = true
    expect(document.activeElement).toBe(document.body)
    await page.get('form').trigger('submit')
    expect(fetchMock).toHaveBeenCalledOnce()
    await finish(json(200, mira))
    expect(disabled('Save username')).toBe(false)
    expect(document.activeElement).toBe(button('Save username').element)
  })

  it('says when the backend cannot be reached', async () => {
    const { submit, errors } = open()
    answer = () => Promise.reject(new TypeError('Failed to fetch'))
    await submit('Save username')
    expect(errors()).toEqual(['Something went wrong. Try again in a moment.'])
  })
})

describe('password', () => {
  it('is changed and confirmed, and the fields are emptied', async () => {
    const { input, submit, messages } = open()
    await input('Current password').setValue('correct horse')
    await input('New password').setValue('better horse')
    answer = json(200, mira)
    await submit('Change password')
    expect(sent()).toEqual({
      path: '/api/me/password',
      method: 'PUT',
      body: { currentPassword: 'correct horse', newPassword: 'better horse' },
    })
    expect(input('Current password').element.value).toBe('')
    expect(input('New password').element.value).toBe('')
    expect(messages()).toEqual(['Changed.'])
  })

  it('shows errors below both fields, keeps what was typed and goes to the first one', async () => {
    const { input, submit, errors } = open()
    await input('New password').setValue('short')
    answer = json(400, { errors: { currentPassword: 'a', newPassword: 'b' } })
    await submit('Change password')
    expect(errors()).toEqual(['a', 'b'])
    expect(document.activeElement).toBe(input('Current password').element)
    expect(input('New password').element.value).toBe('short')
  })
})

describe('profile picture', () => {
  const photo = new File(['photo'], 'photo.jpg', { type: 'image/jpeg' })

  it('is chosen with the button, which also works with the keyboard', async () => {
    const { page, button } = open()
    const input = page.get<HTMLInputElement>('input[type="file"]')
    expect(input.attributes('accept')).toBe('image/jpeg,image/png,image/webp')
    const click = vi.spyOn(input.element, 'click').mockImplementation(() => {})
    await button('Upload picture').trigger('click')
    expect(click).toHaveBeenCalledOnce()
  })

  it('is uploaded and shown at once', async () => {
    const { page, choose, messages, disabled } = open()
    expect(page.find('img[src^="/api"]').exists()).toBe(false)
    const finish = wait()
    await choose(photo)
    expect(messages()).toEqual(['Uploading…'])
    expect(disabled('Upload picture')).toBe(true)
    const [path, options] = fetchMock.mock.lastCall!
    expect(path).toBe('/api/me/picture')
    expect(options).toMatchObject({ method: 'PUT', body: photo })
    expect(options!.headers).toEqual({ 'Content-Type': 'application/octet-stream' })

    await finish(json(200, { ...mira, picture: 'abc' }))
    expect(messages()).toEqual(['Saved.'])
    expect(page.get('img[src^="/api"]').attributes('src')).toBe('/api/users/7/picture?v=abc')
  })

  it('says why a file cannot be used, and keeps the old picture', async () => {
    user.value = { ...mira, picture: 'abc' }
    const { page, choose, errors, messages, disabled } = open()
    answer = json(400, { errors: { picture: 'This file can’t be used.' } })
    await choose(new File(['x'], 'x.txt'))
    expect(errors()).toEqual(['This file can’t be used.'])
    expect(messages()).toEqual([])
    expect(disabled('Upload picture')).toBe(false)
    expect(page.get('img').attributes('src')).toContain('v=abc')
  })

  it('does not send a file that is too large', async () => {
    const { choose, errors } = open()
    const file = new File(['x'], 'photo.jpg')
    Object.defineProperty(file, 'size', { value: 20 * 1024 * 1024 + 1 })
    await choose(file)
    expect(errors()).toEqual(['This file is too large. Use at most 20 MB.'])
    expect(fetchMock).not.toHaveBeenCalled()
  })
})

describe('deleting the account', () => {
  it('asks first, and goes back with "Cancel"', async () => {
    const { page, button, submit } = open()
    await submit('Delete account')
    const question = page.get('[role="group"]')
    const text = (attribute: string) => page.get(`[id="${question.attributes(attribute)}"]`).text()
    expect(text('aria-labelledby')).toBe('Delete your account?')
    expect(text('aria-describedby')).toBe('Your account and shelf will be gone for good.')
    expect(button('Delete account')).toBeUndefined()
    expect(document.activeElement).toBe(button('Cancel').element)

    await submit('Cancel')
    expect(page.find('[role="group"]').exists()).toBe(false)
    expect(document.activeElement).toBe(button('Delete account').element)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('deletes it once and ends the login', async () => {
    const { submit, disabled } = open()
    await submit('Delete account')
    const finish = wait()
    await submit('Delete')
    expect([disabled('Delete'), disabled('Cancel')]).toEqual([true, true])
    expect(fetchMock).toHaveBeenCalledExactlyOnceWith('/api/me', expect.objectContaining({ method: 'DELETE' }))
    expect(user.value).not.toBeNull()
    await finish(() => new Response(null, { status: 204 }))
    expect(user.value).toBeNull()
  })

  it('says when it did not work', async () => {
    const { submit, errors } = open()
    await submit('Delete account')
    answer = json(500, { error: 'Something went wrong.' })
    await submit('Delete')
    expect(errors()).toEqual(['Something went wrong. Try again in a moment.'])
    expect(user.value).toEqual(mira)
    await submit('Cancel')
    expect(errors()).toEqual([])
  })

  it('is not there for the admin', () => {
    user.value = { ...mira, isAdmin: true }
    const { page } = open()
    expect(page.text()).toContain('Change password')
    expect(page.text()).not.toContain('Account')
    expect(page.text()).not.toContain('Delete')
  })
})

describe('the usual bookmark', () => {
  it('can be one of those that the user has, and is saved at once', async () => {
    const { page } = open()
    await flushPromises()
    const choices = page.findAll<HTMLInputElement>('input[type="radio"][value="classic"], input[type="radio"][value="dragon"]')
    expect(choices.map(({ element }) => element.checked)).toEqual([true, false])
    expect(page.find('input[value="phoenix"]').exists()).toBe(false)
    answer = json(200, { standard: 'dragon', won: ['dragon'] })
    await choices[1]!.setValue()
    await flushPromises()
    expect(sent()).toEqual({ path: '/api/bookmarks/standard', method: 'PUT', body: { bookmark: 'dragon' } })
    expect(choices[1]!.element.checked).toBe(true)
  })

  it('stays the same if that goes wrong', async () => {
    const { page, errors } = open()
    await flushPromises()
    answer = json(500, {})
    await page.get('input[value="dragon"]').setValue()
    await flushPromises()
    expect(errors()).toEqual(['Something went wrong. Try again in a moment.'])
    expect(page.get<HTMLInputElement>('input[value="classic"]').element.checked).toBe(true)
  })
})
