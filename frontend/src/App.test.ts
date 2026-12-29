import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { effectScope } from 'vue'
import { createMemoryHistory, type Router } from 'vue-router'
import App from './App.vue'
import { addDialogs } from './components/testDialog.ts'
import { createAppRouter } from './router.ts'
import { plainShelf } from '../../shared/shelf.ts'
import html from '../index.html?raw'
import { api, unreachable, user } from './session.ts'

// The real widget needs a browser. Its events are sent by hand below.
vi.mock('altcha/external', () => {
  vi.stubGlobal('$altcha', { algorithms: new Map() })
  return {}
})

const mira = { id: 7, username: 'Mira', isAdmin: false, picture: null, bookLanguage: 'en' as const }

type Answer = () => Response | Promise<Response>
const ownBooks = (books: unknown[]) => ({ books, shelf: { ...plainShelf, owned: [] } })
const json = (status: number, body: unknown) => () => Response.json(body, { status })

let answers: Record<string, Answer>
const fetchMock = vi.fn<typeof fetch>(async (path) => answers[path as string]!())
let page: VueWrapper
let router: Router
// Ends the router's watcher after each test.
let scope = effectScope()

async function open(address: string): Promise<void> {
  const history = createMemoryHistory()
  history.replace(address)
  scope = effectScope()
  router = scope.run(() => createAppRouter(history))!
  page = mount(App, { global: { plugins: [router] }, attachTo: document.body })
  await flushPromises()
}

const address = () => router.currentRoute.value.fullPath
const button = (text: string) => page.findAll('button').find((button) => button.text() === text)!
const input = (label: string) => {
  const id = page.findAll('label').find((element) => element.text() === label)!.attributes('for')
  return page.get<HTMLInputElement>(`[id="${id}"]`)
}
const errors = () => page.findAll('[role="alert"]').map((element) => element.text())
const submit = async () => {
  await page.get('form').trigger('submit')
  await flushPromises()
}
const sent = (path: string) => {
  const [call] = fetchMock.mock.calls.filter(([called]) => called === path)
  return JSON.parse(call![1]!.body as string)
}

beforeEach(() => {
  addDialogs()
  user.value = undefined
  answers = {
    '/api/me': json(401, { error: 'Log in first.' }),
    '/api/books': json(200, ownBooks([])),
  }
  vi.stubGlobal('fetch', fetchMock)
  // jsdom has no layout, so the shelf is never measured here.
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} })
})

afterEach(() => {
  page.unmount()
  scope.stop()
  fetchMock.mockClear()
  vi.useRealTimers()
})

describe('pages', () => {
  it.each(['/', '/some/page', '/shelf/7', '/login'])('without a login, %s leads to the login page', async (path) => {
    await open(path)
    expect(address()).toBe('/login')
    expect(page.text()).toContain('Forgot your password? Contact an admin.')
  })

  it('shows the sign-up page without a login', async () => {
    await open('/sign-up')
    expect(address()).toBe('/sign-up')
    expect(page.text()).toContain('At least 8 characters')
  })

  it.each(['/shelf/7', '/', '/some/page', '/login', '/sign-up', '/shelf', '/shelf/7/', '/shelf/07'])(
    'with a login, %s leads to the own shelf',
    async (path) => {
      answers['/api/me'] = json(200, mira)
      await open(path)
      expect(address()).toBe('/shelf/7')
      expect(page.get('h1').text()).toBe('Your shelf')
    },
  )

  const shelfOf = (id: number, username: string) =>
    json(200, { owner: { id, username, picture: null }, books: [] })

  it('shows the shelf of a friend, and loads the one of another friend anew', async () => {
    answers['/api/me'] = json(200, mira)
    answers['/api/shelves/8'] = shelfOf(8, 'Jonas')
    let answerLate = (_answer: Response) => {}
    answers['/api/shelves/9'] = () => new Promise((resolve) => (answerLate = resolve))
    await open('/shelf/8')
    expect(address()).toBe('/shelf/8')
    expect(page.get('h1').text()).toBe('Jonas’s shelf')
    await router.push('/shelf/9')
    await flushPromises()
    expect(page.text()).not.toContain('Jonas')
    await router.push('/shelf/8')
    await flushPromises()
    answerLate(shelfOf(9, 'Leni')() as Response)
    await flushPromises()
    expect(page.get('h1').text()).toBe('Jonas’s shelf')
    await page.get('header a').trigger('click')
    await flushPromises()
    expect(address()).toBe('/shelf/7')
    expect(page.get('h1').text()).toBe('Your shelf')
  })

  it.each(['8', 'x'])('says that there is no shelf at /shelf/%s, and leads back', async (id) => {
    answers['/api/me'] = json(200, mira)
    answers[`/api/shelves/${id}`] = json(404, { errors: { shelf: 'This shelf isn’t here.' } })
    await open(`/shelf/${id}`)
    expect(errors()).toEqual(['This shelf isn’t here.'])
    expect(page.find('[aria-label="Books"]').exists()).toBe(false)
    await page.get('main a').trigger('click')
    await flushPromises()
    expect(address()).toBe('/shelf/7')
  })

  it('leads back to the own shelf with a click on the logo', async () => {
    answers['/api/me'] = json(200, mira)
    await open('/')
    const logo = page.get('header a')
    expect(logo.attributes('href')).toBe('/')
    expect(logo.get('img').attributes('alt')).toBe('shelved')
    await logo.trigger('click')
    await flushPromises()
    expect(address()).toBe('/shelf/7')
  })

  it('leads to the login page after logging out', async () => {
    answers['/api/me'] = json(200, mira)
    answers['/api/logout'] = () => new Response(null, { status: 204 })
    await open('/')
    await page.get('[aria-label="Your profile"]').trigger('click')
    await button('Log out').trigger('click')
    await flushPromises()
    expect(address()).toBe('/login')
  })

  it('leads to the login page when a later call is refused', async () => {
    answers['/api/me'] = json(200, mira)
    await open('/')
    answers['/api/something'] = json(401, { error: 'Log in first.' })
    await api('/something')
    await flushPromises()
    expect(address()).toBe('/login')
  })

  it('says that the app cannot be reached, and tries again', async () => {
    vi.useFakeTimers()
    answers['/api/me'] = () => Promise.reject(new TypeError('Failed to fetch'))
    await open('/')
    expect(page.text()).toBe('shelved can’t be reached. Trying again…')
    answers['/api/me'] = json(502, {})
    await vi.advanceTimersByTimeAsync(3000)
    expect(unreachable.value).toBe(true)
    answers['/api/me'] = json(200, mira)
    await vi.advanceTimersByTimeAsync(3000)
    await flushPromises()
    expect(address()).toBe('/shelf/7')
  })
})

describe('login page', () => {
  it('logs in and leads to the own shelf', async () => {
    await open('/login')
    await input('Username').setValue('mira')
    await input('Password').setValue('correct horse')
    answers['/api/login'] = json(200, mira)
    await submit()
    expect(sent('/api/login')).toEqual({ username: 'mira', password: 'correct horse' })
    expect(user.value).toEqual(mira)
    expect(address()).toBe('/shelf/7')
  })

  it('works with password managers', async () => {
    await open('/login')
    expect(input('Username').attributes('autocomplete')).toBe('username')
    expect(input('Password').attributes('autocomplete')).toBe('current-password')
    expect(button('Log in').attributes('type')).toBe('submit')
    expect(button('Sign up').attributes('type')).toBe('button')
  })

  it('shows an error below its field, keeps the values and goes to the field', async () => {
    await open('/login')
    await input('Username').setValue('mira')
    await input('Password').setValue('wrong horse')
    answers['/api/login'] = json(400, { errors: { password: 'Wrong username or password.' } })
    await submit()
    expect(errors()).toEqual(['Wrong username or password.'])
    expect(input('Password').attributes('aria-invalid')).toBe('true')
    expect(document.activeElement).toBe(input('Password').element)
    expect(input('Username').element.value).toBe('mira')
    expect(address()).toBe('/login')
  })

  it('blocks the buttons while it waits, and sends the form once', async () => {
    await open('/login')
    let finish = (_response: Response) => {}
    answers['/api/login'] = () => new Promise((resolve) => (finish = resolve))
    fetchMock.mockClear()
    await submit()
    await submit()
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(button('Log in').attributes()).toHaveProperty('disabled')
    expect(button('Sign up').attributes()).toHaveProperty('disabled')
    finish(Response.json({ errors: { password: 'x' } }, { status: 400 }))
    await flushPromises()
    expect(button('Log in').attributes()).not.toHaveProperty('disabled')
  })

  it.each<[string, Answer]>([
    ['cannot be reached', () => Promise.reject(new TypeError('Failed to fetch'))],
    ['answers with something else', () => new Response('Bad gateway', { status: 502 })],
    ['answers without a reason', json(500, { error: 'Something went wrong.' })],
  ])('says so when the backend %s', async (_name, answer) => {
    await open('/login')
    answers['/api/login'] = answer
    await submit()
    expect(errors()).toEqual(['Something went wrong. Try again in a moment.'])
  })

  it('leads to the sign-up page and back', async () => {
    await open('/login')
    await button('Sign up').trigger('click')
    await flushPromises()
    expect(address()).toBe('/sign-up')
    await button('Log in').trigger('click')
    await flushPromises()
    expect(address()).toBe('/login')
  })
})

describe('page behind a reset link', () => {
  const boss = { ...mira, id: 1, username: 'Boss', isAdmin: true }
  const old = json(404, { errors: { link: 'This link no longer works.' } })
  const title = () => page.get('h2').text()
  const save = async (password = 'better horse') => {
    await input('New password').setValue(password)
    await submit()
  }

  beforeEach(() => {
    answers['/api/reset-link'] = json(200, { username: 'Mira' })
    answers['/api/reset-password'] = () => new Response(null, { status: 204 })
  })

  it('sets a new password and leads to the login page', async () => {
    await open('/reset/secret')
    expect(address()).toBe('/reset/secret')
    expect(sent('/api/reset-link')).toEqual({ token: 'secret' })
    expect(title()).toBe('Set a new password')
    expect(page.text()).toContain('for the account Mira')
    expect(page.text()).toContain('At least 8 characters')
    expect(button('Log in')).toBeUndefined()

    await save()
    expect(sent('/api/reset-password')).toEqual({ token: 'secret', password: 'better horse' })
    expect(title()).toBe('Password changed')
    expect(document.activeElement).toBe(page.get('h2').element)
    expect(page.find('form').exists()).toBe(false)
    expect(address()).toBe('/reset/secret')
    await button('Log in').trigger('click')
    await flushPromises()
    expect(address()).toBe('/login')
  })

  it('works with password managers', async () => {
    await open('/reset/secret')
    expect(input('New password').attributes('autocomplete')).toBe('new-password')
    const hint = page.get<HTMLInputElement>('form [autocomplete="username"]').element
    expect(hint.value).toBe('Mira')
    // Nobody else notices it.
    expect(hint.tabIndex).toBe(-1)
    expect(hint.ariaHidden ?? hint.getAttribute('aria-hidden')).toBe('true')
    // KeePassXC only uses a field like this. Otherwise, its icon covers the eye.
    expect([hint.hidden, hint.readOnly]).toEqual([false, false])
  })

  it.each([null, boss])('says when the link no longer works, with the login %o', async (login) => {
    if (login) answers['/api/me'] = json(200, login)
    answers['/api/reset-link'] = old
    await open('/reset/old')
    expect(title()).toBe('This link no longer works')
    expect(page.text()).toContain('Contact an admin to get a new one.')
    expect(page.find('form').exists()).toBe(false)
    await button('Log in').trigger('click')
    await flushPromises()
    // Whoever is logged in already is led on to their shelf.
    expect(address()).toBe(login ? '/shelf/1' : '/login')
  })

  it('says so too when the link stops working while the page is open', async () => {
    await open('/reset/secret')
    answers['/api/reset-password'] = old
    await save()
    expect(title()).toBe('This link no longer works')
    expect(document.activeElement).toBe(page.get('h2').element)
  })

  it('shows what is wrong with the password below the field', async () => {
    await open('/reset/secret')
    answers['/api/reset-password'] = json(400, { errors: { newPassword: 'Use at least 8 characters.' } })
    await save('short')
    expect(errors()).toEqual(['Use at least 8 characters.'])
    expect(document.activeElement).toBe(input('New password').element)
    expect(input('New password').element.value).toBe('short')
  })

  it('says when the backend does not answer', async () => {
    const problem = ['Something went wrong. Try again in a moment.']
    await open('/reset/secret')
    answers['/api/reset-password'] = json(500, { error: 'x' })
    await save()
    expect(errors()).toEqual(problem)
    expect(title()).toBe('Set a new password')
    page.unmount()
    answers['/api/reset-link'] = json(500, { error: 'x' })
    await open('/reset/secret')
    expect(errors()).toEqual(problem)
  })

  it('keeps the login of somebody else', async () => {
    answers['/api/me'] = json(200, boss)
    await open('/reset/secret')
    expect(title()).toBe('Set a new password')
    await save()
    expect(title()).toBe('Password changed')
    expect(user.value).toEqual(boss)
  })

  it('stays on the confirmation when it ended the own login', async () => {
    answers['/api/me'] = json(200, mira)
    await open('/reset/secret')
    answers['/api/me'] = json(401, { error: 'Log in first.' })
    await save()
    expect(user.value).toBeNull()
    expect(title()).toBe('Password changed')
    await button('Log in').trigger('click')
    await flushPromises()
    expect(address()).toBe('/login')
  })

  it('does not tell other websites its address', () => {
    expect(html).toContain('<meta name="referrer" content="same-origin" />')
  })
})

describe('sign-up page', () => {
  const reset = vi.fn()
  const box = () => page.get<HTMLInputElement>('altcha-widget input')

  async function widget(state: string, payload: string | null = null): Promise<void> {
    const event = new CustomEvent('statechange', { detail: { state, payload } })
    page.get('altcha-widget').element.dispatchEvent(event)
    await flushPromises()
  }

  beforeEach(async () => {
    reset.mockReset()
    await open('/sign-up')
    // The real widget brings its own checkbox.
    const element = page.get('altcha-widget').element
    element.innerHTML = '<input type="checkbox" />'
    Object.assign(element, { reset })
  })

  it('sends the solved captcha with the form', async () => {
    await input('Username').setValue('Mira')
    await input('Password').setValue('correct horse')
    await widget('verified', 'solved')
    answers['/api/sign-up'] = json(201, mira)
    await submit()
    expect(sent('/api/sign-up')).toEqual({
      username: 'Mira',
      password: 'correct horse',
      captcha: 'solved',
    })
    expect(address()).toBe('/shelf/7')
  })

  it('waits for the calculation', async () => {
    await widget('verifying')
    expect(button('Sign up').attributes()).toHaveProperty('disabled')
    await widget('verified', 'solved')
    expect(button('Sign up').attributes()).not.toHaveProperty('disabled')
  })

  it('suggests a new password to password managers', () => {
    expect(input('Username').attributes('autocomplete')).toBe('username')
    expect(input('Password').attributes('autocomplete')).toBe('new-password')
  })

  it('keeps the captcha when only a name or password is wrong', async () => {
    await widget('verified', 'solved')
    answers['/api/sign-up'] = json(400, { errors: { username: 'This username is already taken.' } })
    await submit()
    expect(errors()).toEqual(['This username is already taken.'])
    expect(reset).not.toHaveBeenCalled()
  })

  it('lets the user tick again when the captcha is refused', async () => {
    await widget('verified', 'solved')
    const captcha = 'This check is no longer valid. Tick the box again.'
    answers['/api/sign-up'] = json(400, { errors: { captcha } })
    await submit()
    expect(errors()).toEqual([captcha])
    expect(reset).toHaveBeenCalledOnce()
    await widget('unverified')
    expect(errors()).toEqual([captcha])
    await widget('verifying')
    expect(errors()).toEqual([])
  })

  it('goes to the box when only the captcha is wrong, and connects it with the error', async () => {
    const captcha = 'Tick the box to show that you are not a robot.'
    answers['/api/sign-up'] = json(400, { errors: { captcha } })
    await submit()
    expect(document.activeElement).toBe(box().element)
    expect(box().attributes('aria-invalid')).toBe('true')
    expect(page.get(`[id="${box().attributes('aria-describedby')}"]`).text()).toBe(captcha)

    await widget('verifying')
    expect(box().attributes('aria-invalid')).toBeUndefined()
    expect(box().attributes('aria-describedby')).toBeUndefined()
  })

  it('goes to the first wrong field when the captcha is wrong too', async () => {
    answers['/api/sign-up'] = json(400, { errors: { captcha: 'x', password: 'y' } })
    await submit()
    expect(document.activeElement).toBe(input('Password').element)
    expect(box().attributes('aria-invalid')).toBe('true')
  })

  it('says so when the calculation is too old or fails', async () => {
    await widget('expired')
    expect(errors()).toEqual(['This check is no longer valid. Tick the box again.'])
    await widget('error')
    expect(errors()).toEqual(['The check did not work. Tick the box again.'])
    await widget('verifying')
    expect(errors()).toEqual([])
  })
})

describe('own shelf', () => {
  const momo = {
    id: 1,
    title: 'Momo',
    author: 'Michael Ende',
    pages: 304,
    height: 130,
    spineColor: '#7A5BD0',
    textColor: '#FFFFFF',
  }
  const found = () => page.findAll('[aria-label="Books"] li')

  it('shows the books of the user', async () => {
    answers['/api/me'] = json(200, mira)
    answers['/api/books'] = json(200, ownBooks([momo, { ...momo, id: 2, title: 'Jim Knopf' }]))
    await open('/')
    // The drawn title is not read out.
    const read = found().map((book) => book.findAll('.hidden').map((text) => text.text()).join(' '))
    expect(read).toEqual(['Momo by Michael Ende', 'Jim Knopf by Michael Ende'])
    expect(found().map((book) => book.get('.title').text())).toEqual(['Momo', 'Jim Knopf'])
    expect(found()[0]!.get('.spine').attributes('style')).toMatch(/height: 130px/)
  })

  it('says so when they cannot be loaded', async () => {
    answers['/api/me'] = json(200, mira)
    answers['/api/books'] = json(500, {})
    await open('/')
    expect(errors()).toEqual(['Your books can’t be loaded. Reload the page to try again.'])
  })

  it('highlights a new book, says its title and closes the overlay', async () => {
    answers['/api/me'] = json(200, mira)
    answers['/api/books'] = json(200, ownBooks([{ ...momo, id: 2, title: 'Jim Knopf' }]))
    await open('/')
    const plus = page.get<HTMLButtonElement>('button[aria-label="Add a book"]')
    plus.element.focus()
    await plus.trigger('click')
    await button('Type it in').trigger('click')
    answers['/api/books'] = json(201, momo)
    await page.get('form.book').trigger('submit')
    await flushPromises()
    expect(page.find('dialog').exists()).toBe(false)
    expect(document.activeElement).toBe(plus.element)
    expect(found().map((book) => book.classes('new'))).toEqual([false, true])
    expect(page.get('[role="status"]').text()).toBe('“Momo” is on your shelf now.')
  })
})
